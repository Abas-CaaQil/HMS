import {isPaused} from "./coming-soon.js";
import {db,auth} from "./firebase.js";
import {doc,collection,writeBatch,serverTimestamp,runTransaction} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {audit,saveEntity,publishSummary} from "./operations.js";
import {extra,sites,options,drawer} from "./hub.js";
import {today,esc as e,money} from "./ui.js";

const field=(name,label,type="text",v="",attrs="")=>`<label>${label}<input name="${name}" type="${type}" value="${e(v)}" required maxlength="100" ${attrs}></label>`;
const amount=(name,label)=>field(name,label,"number","","min=0 step=0.01");
const cents=n=>Math.round(Number(n)*100);
const actor=()=>auth.currentUser.uid;
const daily=()=>actor()+"_"+today();
const stamped=()=>({actor:actor(),date:today()});
const create=(area,id,row)=>saveEntity(area,id,row,"Created",true);
export function teamActions({model,open,ask,find,edit}){
  const dayDecision=async(id,status)=>{
    const day=extra.leaveRequests.find(x=>x.id===id);
    if(!day)return;
    if(status==="Approved" && model().data.appointments.some(a=>a.doctorId===day.doctorId && a.date===day.date && a.status==="Scheduled"))throw Error("Reschedule existing appointments before approving leave.");
    if(!await ask(status+" · "+day.date+" · "+model().nameOf("doctors",day.doctorId)+"?"))return;
    const ref=doc(db,"leaveRequests",id),block=doc(db,"closures",id);
    await runTransaction(db.firestore||db,async tx=>{
      const current=(await tx.get(ref)).data();
      if(current?.status!==day.status)throw Error("Leave request changed.");
      if(status==="Approved"){
        const calendar=(await tx.get(doc(db,"doctorDays",id))).data();
        if(calendar?.bits.includes("1"))throw Error("This date still has reservations.");
        tx.set(block,{doctorId:day.doctorId,date:day.date});
      }
      if(status==="Reopened")tx.delete(block);
      tx.update(ref,{status,eventId:audit(tx,"Leave "+status,ref)});
    });
  };
  return {
    measure:id=>{
      const a=find("appointments",id),prior=extra.vitals.find(x=>x.id===id);
      const fields=[["systolic","Systolic (mmHg)"],["diastolic","Diastolic (mmHg)"],["temp","Temperature (°C)"],["weight","Weight (kg)"],["pulse","Pulse (bpm)"]];
      open("Vital signs",'<strong class="wide">'+e(model().nameOf("patients",a.patientId))+" · "+e(a.date+" "+a.time)+"</strong>"+fields.map(([k,label])=>field(k,label,"number",prior?.[k],["weight","temp"].includes(k)?"min=0.01 step=0.01":"min=1 step=1")).join(""),async values=>{
        const row=Object.fromEntries(fields.map(([k])=>[k,Number(values[k])]));
        if(row.systolic<=row.diastolic)throw Error("Check the blood pressure entries.");
        await create("vitals",id,{...row,actor:actor(),at:serverTimestamp(),patientId:a.patientId,doctorId:a.doctorId});
      });
    },
    visitNote:id=>{
      const a=find("appointments",id);
      const record=model().data.records.find(x=>x.appointmentId===id && x.patientId===a.patientId && x.doctorId===a.doctorId);
      edit("records",record?.id,{patientId:a.patientId,doctorId:a.doctorId,appointmentId:id,date:a.date});
    },
    visitBill:id=>{
      const a=find("appointments",id)||extra.visitIndex.find(x=>x.id===id);
      edit("bills",null,{patientId:a.patientId,appointmentId:id,description:"Consultation · "+a.date+" "+a.time});
    },
    clockIn:()=>create("attendance",daily(),{...stamped(),start:serverTimestamp()}),
    clockOut:id=>saveEntity("attendance",id,{end:serverTimestamp()},"Checked out"),
    requestDay:()=>open("Request leave",field("date","Date","date",today(),"min="+today()),({date})=>{
      const doctorId=model().me.doctorId;
      return create("leaveRequests",doctorId+"_"+date,{doctorId,date,status:"Pending"});
    }),
    approveDay:id=>dayDecision(id,"Approved"),denyDay:id=>dayDecision(id,"Declined"),reopenDay:id=>dayDecision(id,"Reopened"),
    begin:()=>open("Open drawer",amount("opening","Opening cash (USD)"),v=>create("shifts",daily(),{...stamped(),opened:serverTimestamp(),opening:cents(v.opening)})),
    seal:id=>{
      const s=extra.shifts.find(x=>x.id===id);
      const d=drawer(s,model().data.bills);
      open("Close drawer",'<p>Expected cash · '+money(d.expected/100)+"</p>"+amount("counted","Counted cash (USD)"),async v=>{
        if(d.expected!==drawer(s,model().data.bills).expected)throw Error("Collections changed. Reopen the drawer summary.");
        await saveEntity("shifts",id,{counted:cents(v.counted),closed:serverTimestamp()},"Closed drawer");
      });
    },
    expense:()=>open("Record expense",field("date","Date","date",today())+'<label>Branch<select name="branch">'+options(sites())+'</select></label><label>Category<select name="kind"><option>Salary</option><option>Supplies</option><option>Utilities</option><option>Other</option></select></label>'+field("label","Description")+amount("amount","Amount (USD)"),v=>create("expenses",null,{date:v.date,kind:v.kind,label:v.label,branch:v.branch,cents:cents(v.amount),actor:actor()})),
    branch:id=>{
      const row=extra.branches.find(b=>b.id===id);
      open("Hospital branch",field("name","Name","text",row?.name)+field("address","Address","text",row?.address),v=>create("branches",id||null,v));
    },
    identity:()=>{
      const r=extra.identity;
      open("Brand & documents",field("name","Hospital name","text",r.name||globalThis.facilityName||"Mogadishu Health Cluster")+field("address","Location","text",r.address||"Mogadishu, Somalia")+field("accent","Accent","color",r.accent||"#1956be")+field("footer","Document line","text",r.footer||"+252 61 582 0767"),v=>create("settings","identity",v));
    },
    grant:()=>isPaused("portal")?false:open("Link verified patient",'<p class="wide">Check the patient’s identity and compare both fields with the verified account shown on their device.</p>'+field("uid","Portal account ID","text","","minlength=20")+field("email","Verified email","email")+'<label class="wide">Patient<select name="patientId" required><option value="">Choose patient</option>'+options(model().data.patients.filter(p=>!p.archived && p.hospitalId).map(p=>({...p,name:p.hospitalId+" · "+p.name})))+'</select></label>',async ({uid,email,patientId})=>{
      if(!/^[a-zA-Z0-9_-]{20,100}$/.test(uid))throw Error("Check the portal account ID.");
      const patient=find("patients",patientId);
      if(!await ask("Allow "+email+" to view visits, prescriptions and receipts for "+patient.name+" ("+patient.hospitalId+")?"))throw Error("Link cancelled.");
      const rows=["appointments","records"].flatMap(area=>model().data[area].filter(r=>r.patientId===patientId).map(r=>[area,r]));
      for(let i=0;i<rows.length;i+=12){
        const batch=writeBatch(db.firestore||db);
        for(const [area,r] of rows.slice(i,i+12))publishSummary(batch,area,r.id,r);
        await batch.commit();
      }
      await create("access",uid,{patientId,email:email.trim(),at:serverTimestamp()});
    }),
    ungrant:async id=>{if(await ask("Revoke this portal account now?"))await saveEntity("access",id,null,"Access revoked");}
  };
}
