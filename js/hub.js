import {esc as e,action,table,heading,empty,money,today,roleName,visitLabel,brand,avatar,zone} from "./ui.js";
import {queueOrder,shortId} from "./domain.js";
import {ledger} from "./insights.js";

export const extra={paymentState:[],attendance:[],shifts:[],expenses:[],closures:[],leaveRequests:[],branches:[],access:[],ratings:[],vitals:[],visitIndex:[],identity:{}};
const btn=(key,label,id="",style="")=>action(key,"arrow-up-right",label,style,id);
const card=(title,body)=>`<section class="panel station"><h3>${title}</h3>${body}</section>`;
const grid=(cols,rows)=>table(cols,rows,empty("No entries yet"));
const cash=n=>money(n/100);
const sum=(rows,value)=>rows.reduce((n,r)=>n+value(r),0);
const amount=p=>Math.round(p.amount*100);
const time=t=>t?.toDate?.().toLocaleTimeString("en-GB",{timeZone:zone,hour:"2-digit",minute:"2-digit"})||"—";
const branchOf=(m,pid)=>m.data.patients.find(p=>p.id===pid)?.branchId||"main";
export const sites=()=>[{id:"main",name:extra.identity.name||"Main hospital",address:extra.identity.address||"Mogadishu"},...extra.branches];
export const options=(rows,id)=>rows.map(r=>`<option value="${e(r.id)}" ${r.id===id?"selected":""}>${e(r.name)}</option>`).join("");
export const vitalText=v=>`${e(v.systolic)}/${e(v.diastolic)} mmHg · ${e(v.temp)} °C · ${e(v.weight)} kg · ${e(v.pulse)} bpm`;
export function estimate(a,live){
  const same=live.filter(x=>x.doctorId===a.doctorId && (x.checkedIn||x.date)===(a.checkedIn||a.date));
  const waiting=same.filter(x=>x.stage==="Waiting"),index=waiting.findIndex(x=>x.id===a.id);
  if(index<0)return "—";
  const ahead=[...same.filter(x=>x.stage!=="Waiting"),...waiting.slice(0,index)];
  return ahead.length+" ahead · ~"+sum(ahead,x=>(Number(x.durationMinutes)||30)+5)+" min";
}
export function focusStrip(m){
  const {data:d,me}=m;
  const now=d.appointments.filter(a=>a.date===today() && a.status==="Scheduled");
  const lines={
    admin:["Operations",now.length+" open visits · "+extra.leaveRequests.filter(x=>x.status==="Pending").length+" leave requests","team","Review team"],
    doctor:["Clinical desk",now.filter(a=>a.stage).length+" checked in · "+now.length+" scheduled","consultation","Review patients"],
    staff:["Reception", (m.requests||[]).length+" booking requests · "+now.filter(a=>!a.stage).length+" expected","journey","Manage arrivals"],
    cashier:["Cash desk",money(sum(ledger(d.bills,today(),today()).filter(p=>p.actor===m.uid),amount)/100)+" collected by you today","cashdesk","Review drawer"]
  };
  const [title,detail,key,label]=lines[me.role]||lines.staff;
  return `<section class="panel focus-strip"><div><strong>${title} · ${e(me.name)}</strong><p>${detail}</p></div><a href="#${key}">${label} ↗</a><a href="#journey">Visit flow ↗</a></section>`;
}
export function journey(m){
  const {data,me,nameOf,canWrite}=m,front=canWrite("appointments"),clinical=canWrite("records"),finance=canWrite("bills");
  const visits=me.role==="cashier"?extra.visitIndex.filter(a=>a.status==="Completed"):data.appointments;
  const sorted=visits.filter(a=>a.status!=="Cancelled").sort((a,b)=>Number(b.date===today())-Number(a.date===today())||b.date.localeCompare(a.date)||a.time.localeCompare(b.time));
  const live=queueOrder(visits,m.policy);
  return heading("Visit flow","Today first · Each row is one appointment. Estimates include a five-minute break.",front?'<a href="#requests">Booking requests ↗</a>':"")+
    '<div class="route-line">Online booking → Reception → Check-in → Vital signs → Consultation → Prescription → Payment → Completed</div>'+
    card("Patient handoffs",grid(["Visit","Patient","Next step","Details","Actions"],sorted.map(a=>{
      const v=extra.vitals.find(x=>x.id===a.id && x.patientId===a.patientId && x.doctorId===a.doctorId);
      const r=data.records.find(x=>x.appointmentId===a.id && x.patientId===a.patientId && x.doctorId===a.doctorId);
      const bills=data.bills.filter(b=>b.appointmentId===a.id && b.patientId===a.patientId);
      const due=bills.find(b=>b.total>b.paid),buttons=[];
      let step="Reception · Check in";
      if(a.status==="Completed"){
        step=finance && bills.length && !due?"Completed":finance?"Cashier · Payment":"Consultation complete · Sent to cashier";
        const state=extra.paymentState.filter(p=>p.appointmentId===a.id && p.patientId===a.patientId);
        if(!finance && state.length)step=state.every(s=>s.settled)?"Completed":"Cashier · Awaiting payment";
        if(finance)buttons.push(due?btn("pay","Pay "+money(due.total-due.paid),due.id,"primary"):bills.length?btn("receipt","Receipt",bills[0].id):btn("visitBill","Create bill",a.id,"primary"));
      }else if(!a.stage){
        if(front && a.date===today())buttons.push(btn("arrive","Check in",a.id,"primary"));
      }else{
        step=a.stage==="In consultation"?"Doctor · Consultation":a.stage==="Called"?"Doctor · Start visit":v?"Reception · Call next":"Intake · Vital signs";
        buttons.push(btn("measure",v?"Update vitals":"Record vitals",a.id));
        if(a.stage==="Waiting" && front)buttons.push('<a href="#queue">Queue ↗</a>');
        if(a.stage==="Called" && clinical)buttons.push(btn("consult","Start",a.id,"primary"));
        if(a.stage==="In consultation" && clinical)buttons.push(btn("finish","End consultation",a.id));
      }
      if(clinical)buttons.push(btn("room","Consultation room",a.id));
      if(clinical && (a.stage==="In consultation" || a.status==="Completed"))buttons.unshift(r?btn("visitNote","Edit note",a.id):btn("visitNote","Note & prescription",a.id,"primary"));
      if(r?.prescription)buttons.push(btn("prescription","Print Rx",r.id));
      return [visitLabel(a)+"<small>"+e(a.date+" · "+a.time)+"</small>",btn("view",e(nameOf("patients",a.patientId)),a.patientId,"link")+"<small>"+e(nameOf("doctors",a.doctorId))+"</small>",step,
        [a.bookingKey?"Online booking":"",v?vitalText(v):"",a.stage==="Waiting" && m.policy?estimate(a,live):"",r?.prescription?"Prescription recorded":""].filter(Boolean).join("<br>")||"—",'<div class="actions">'+buttons.join("")+'</div>'];
    })));
}
export function drawer(row,bills){
  const payments=ledger(bills,row.date,row.date).filter(p=>p.actor===row.actor);
  return {total:sum(payments,amount),expected:row.opening+sum(payments.filter(p=>p.method==="Cash"),amount)};
}
export function cashdesk(m){
  const {uid,data,me}=m,admin=me.role==="admin";
  const name=id=>m.accounts.find(a=>a.id===id)?.name||(id===uid?me.name:shortId(id));
  const rows=extra.shifts.slice().sort((a,b)=>b.date.localeCompare(a.date));
  const mine=rows.find(s=>s.actor===uid && !s.closed);
  let html=heading("Cash desk","One drawer per cashier per day · Cash only in expected balance. All methods in collections.",
    mine?btn("seal","Close drawer",mine.id,"primary"):rows.some(s=>s.date===today()&&s.actor===uid)?'<span class="badge green" role="status">Closed today</span>':btn("begin","Open drawer","","primary"));
  html+=card("Daily reconciliation",grid(["Cashier","Day","Opening","Collected","Expected cash","Counted","Difference"],rows.map(s=>{
    const d=drawer(s,data.bills);
    return [e(name(s.actor)),e(s.date),cash(s.opening),cash(d.total),cash(d.expected),s.closed?cash(s.counted):"Open",s.closed?cash(s.counted-d.expected):"—"];
  })));
  const payments=ledger(data.bills),legacy=payments.filter(p=>!p.actor);
  if(legacy.length)html+="<p>Unassigned historical payments · "+cash(sum(legacy,amount))+" excluded from drawers.</p>";
  if(!admin)return html;
  const months=[...new Set([today(),...payments.map(p=>p.date),...extra.expenses.map(x=>x.date)].map(d=>String(d).slice(0,7)))].sort().reverse();
  html+=card("Monthly cash result",grid(["Month","Collections","Expenses including payroll","Net cash"],months.map(month=>{
    const incoming=sum(payments.filter(p=>p.date?.startsWith(month)),amount),out=sum(extra.expenses.filter(x=>x.date.startsWith(month)),x=>x.cents);
    return [e(month),cash(incoming),cash(out),cash(incoming-out)];
  })));
  return html+card("Expense register",btn("expense","Record expense","","primary")+grid(["Date","Branch","Category","Description","Amount"],extra.expenses.map(x=>[e(x.date),e(sites().find(b=>b.id===x.branch)?.name),e(x.kind),e(x.label),cash(x.cents)])));
}

export function team(m){
  const {me,accounts,uid}=m,admin=me.role==="admin";
  const own=extra.attendance.filter(x=>x.actor===uid),current=own.find(x=>!x.end);
  const name=id=>accounts.find(a=>a.id===id)?.name||(id===uid?me.name:shortId(id));
  let html=heading("Team","Hours use hospital time · Mogadishu",current?btn("clockOut","Check out",current.id,"primary"):own.some(x=>x.date===today())?'<span class="badge green" role="status">Checked out</span>':btn("clockIn","Check in","","primary"));
  html+=card("Attendance",grid(["Employee","Day","In","Out","Hours"],extra.attendance.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(x=>[e(name(x.actor)),e(x.date),time(x.start),time(x.end),x.end?((x.end.toMillis()-x.start.toMillis())/3600000).toFixed(2):"On duty"])));
  if(admin||me.role==="doctor")html+=card("Doctor leave",(admin?"":btn("requestDay","Request a day off"))+grid(["Doctor","Date","Decision","Actions"],extra.leaveRequests.map(x=>[e(m.nameOf("doctors",x.doctorId)),e(x.date),e(x.status),admin?(x.status==="Pending"?btn("approveDay","Approve",x.id)+btn("denyDay","Decline",x.id):x.status==="Approved"?btn("reopenDay","Reopen date",x.id):""):""])));
  const list=admin?accounts:[{...me,id:uid}];
  return html+card("Employee cards",grid(["Name","Role","Card"],list.map(x=>[e(x.name),roleName(x.role),btn("employee","View ID",x.id)])));
}
export function network(m){
  return heading("Hospital network","Branches share staff permissions and the patient register. Assign a home branch in the patient form.",btn("identity","Brand & documents")+btn("branch","Add branch","","primary"))+
  card("Branch activity",grid(["Hospital","Location","Patients","Visits today","Collections this month","Expenses this month",""],sites().map(b=>{
    const here=id=>branchOf(m,id)===b.id,month=today().slice(0,7);
    return [e(b.name),e(b.address),m.data.patients.filter(x=>here(x.id)).length,m.data.appointments.filter(x=>here(x.patientId)&&x.date===today()&&x.status!=="Cancelled").length,
      cash(sum(ledger(m.data.bills).filter(p=>here(p.patientId)&&p.date?.startsWith(month)),amount)),cash(sum(extra.expenses.filter(x=>x.branch===b.id&&x.date.startsWith(month)),x=>x.cents)),b.id==="main"?"":btn("branch","Edit",b.id)];
  })))+card("Patient portal",'<p>Coming Soon. New links are paused. View the <a href="portal.html" target="_blank" rel="noopener">Patient portal ↗</a>.</p>'+grid(["Patient","Verified address required","Access"],extra.access.map(x=>[e(m.nameOf("patients",x.patientId)),e(x.email),btn("ungrant","Revoke",x.id)])))+
  card("Patient feedback",grid(["Doctor","Patient","Completed visit","Rating"],extra.ratings.map(x=>[e(m.nameOf("doctors",x.doctorId)),e(m.nameOf("patients",x.patientId)),e(m.data.appointments.find(a=>a.id===x.id)?.date),e(x.stars)+" / 5"])));
}
export function employee(m,id){
  const a=m.me.role==="admin"?m.accounts.find(x=>x.id===id):{...m.me,id:m.uid};
  if(!a)return "";
  return `<section class="staff-card">${brand}<div class="person">${avatar(a.name)}<div><h3>${e(a.name)}</h3>${roleName(a.role)} · ${e(a.department||"Hospital team")}</div></div><strong>${m.preview?"PREVIEW · ":""}EMPLOYEE · ${e(shortId(a.id))}</strong></section>`+action("print","printer","Print card","primary noprint");
}
