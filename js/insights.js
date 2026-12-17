import {today,shiftDay,esc,icon,roleName,money,table,dateLabel,action} from "./ui.js";
import {stockFlags} from "./domain.js";
export function notices(m){
  const rows=[],add=(page,count,title)=>{if(count)rows.push({page,count,title});};
  const count=(rows,fn)=>rows.filter(fn).length;
  const {data:d,ops}=m;
  if(m.canRead("appointments"))add("queue",count(d.appointments,a=>a.stage==="Waiting"&&a.status==="Scheduled"),"Waiting for consultation");
  if(m.canRead("medicines"))add("medicines",count(d.medicines,x=>stockFlags(x).length),"Stock alerts");
  if(m.canRead("bills"))add("bills",count(d.bills,x=>x.paid<x.total),"Unpaid balances");
  if(ops){
    add("requests",m.requests?.length,"Booking requests");
    add("lab",count(ops,r=>r.kind==="lab"&&r.status==="Result entered"),"Results awaiting review");
    add("rx",count(ops,r=>r.kind==="rx"&&r.status==="Pending"),"Pending prescriptions");
    add("bed",count(ops,r=>r.kind==="bed"&&r.status==="Cleaning"),"Beds to clean");
    add("claim",count(ops,r=>r.kind==="claim"&&r.status==="Denied"),"Denied claims");
  }
  return rows;
}
export function notify(m){
  const button=document.querySelector("#notices");
  const count=notices(m).reduce((n,r)=>n+r.count,0);
  button.hidden=false;
  const label=count+" operational alerts";
  if(button.getAttribute("aria-label")!==label){
    button.setAttribute("aria-label",label);
    button.querySelector("span").textContent=count||"";
  }
}
export function inbox(m){
  return notices(m).map(r=>`<a class="notice-link" href="#${r.page}">${esc(r.title)} <b>${r.count}</b>${icon("arrow-right")}</a>`).join("")||"<p>No outstanding alerts.</p>";
}
export function workspace(m){
  const shortcuts={admin:[["lab","Lab"],["bed","Ward map"],["rx","Pharmacy"],["reports","Reports"]],
    doctor:[["queue","My queue"],["records","Clinical notes"],["appointments","Schedule"]],
    receptionist:[["patients","Directory"],["queue","Check-ins"],["appointments","Schedule"]],
    cashier:[["bills","Balances"],["reports","Reconciliation"]],
    staff:[["patients","Directory"],["medicines","Stock"],["bills","Billing"]]};
  return `<div class="workspace-strip"><strong>${roleName(m.me.role)} workspace</strong>
    <svg viewBox="0 0 168 32" aria-hidden="true"><path d="M0 17H35l6-7 7 7h17l7-15 9 28 8-18 6 5h20l6-6 6 6h41"/></svg>
    ${shortcuts[m.me.role].map(([key,title])=>`<a href="#${key}">${title}</a>`).join("")}</div>`;
}
export function ledger(bills,from="",to=""){
  return bills.flatMap(b=>(b.payments||[]).filter(p=>(!from||p.date>=from)&&(!to||p.date<=to)).map(p=>({...p,bill:b.id,patientId:b.patientId})));
}
export function reconciliation(m,filters){
  const q=filters.search.toLowerCase();
  const selected=m.data.bills.filter(b=>[b.id,b.description,m.patientCode(b.patientId),m.nameOf("patients",b.patientId)].join(" ").toLowerCase().includes(q));
  const list=ledger(selected,filters.from,filters.to).sort((a,b)=>b.date.localeCompare(a.date));
  const expected=list.reduce((n,p)=>n+Math.round(p.amount*100),0);
  const mismatches=selected.filter(b=>Math.round(b.paid*100)!==(b.payments||[]).reduce((n,p)=>n+Math.round(p.amount*100),0));
  return `<section class="panel reconciliation"><h3>Payment reconciliation</h3><p>By payment date · ${money(expected/100)} collected</p>
    <form id="counted" data-cents="${expected}"><label>Statement total (USD)<input type="number" min="0" required step="0.01" name="actual"></label><button>Compare</button><output aria-live="polite"></output></form>
    ${mismatches.length?`<p>${mismatches.length} invoices have a payment history mismatch. Review before closing.</p>`:""}
    <details><summary>Payment entries (${list.length})</summary>${table(["Date","Patient ID","Method","Amount"],list.map(p=>[dateLabel(p.date),esc(m.patientCode(p.patientId)),esc(p.method),money(p.amount)]))}</details></section>`;
}
// Local least-squares model on weekly volumes. No patient-level predictions.
export function forecast(appointments,end=today()){
  const counts=Array(8).fill(0);
  for(const a of appointments){
    const i=Math.floor((Date.parse(a.date)-Date.parse(shiftDay(end,-56)))/604800000);
    if(i>=0&&i<8&&a.status==="Completed") counts[i]++;
  }
  if(counts.filter(Boolean).length<6)return null;
  const mean=counts.reduce((a,b)=>a+b,0)/8;
  const slope=counts.reduce((v,n,i)=>v+(i-3.5)*(n-mean),0)/42;
  return Math.max(0,Math.round(mean+4.5*slope));
}
export function insight(m){
  if(!m.canRead("appointments"))return "";
  const rows=m.data.appointments,estimate=forecast(rows);
  const done=rows.filter(a=>a.status==="Completed"&&a.date>=shiftDay(today(),-28)&&a.date<today());
  const byDay=Array(7).fill(0);
  for(const a of done)byDay[new Date(a.date).getUTCDay()]++;
  return `<section class="panel insight"><div class="split"><h3>Workload outlook</h3>${action("brief","sparkles","Operations briefing","link")}</div><p>${done.length} completed visits in the last 28 full days${done.length?" · Busiest day: "+["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][byDay.indexOf(Math.max(...byDay))]:""}</p>
  <p>${estimate===null?"Weekly estimate needs at least six active weeks in the last eight.":"Next 7 days · "+estimate+" visits estimated from an eight-week linear trend."}</p>
  <small>Local planning estimate only. Missing data counts as zero.</small></section>`;
}
export function bookingDesk(m){
  if(!m.requests)return "<p>Loading requests…</p>";
  return `<section class="panel unit-ward"><h3>Patient booking requests</h3><p>Confirm availability with the patient before booking. Requests do not reserve time slots.</p>
    ${m.requests.map(r=>`<article class="notice-link"><b>${esc(m.patientCode(r.patientId))} · ${esc(m.nameOf("patients",r.patientId))}</b>
    ${dateLabel(r.date)} · ${esc(r.period)}
    ${m.preview?"":action("scheduleRequest","calendar-plus","Book","primary",r.id)+action("closeRequest","check","Dismiss","",r.id)}</article>`).join("")||"<p>No pending requests.</p>"}</section>`;
}
export async function localBrief(m,open){
  const lines=notices(m).map(r=>r.title+" · "+r.count);
  for(let i=6;i>=0;i--){
    const date=shiftDay(today(),-i);
    const visits=m.data.appointments.filter(a=>a.date===date);
    lines.push(date+" · "+visits.length+" appointments, "+visits.filter(a=>a.status==="Completed").length+" completed, "+visits.filter(a=>a.status==="Cancelled").length+" cancelled.");
  }
  open("Operations briefing",`<p>Aggregate workspace totals only. Verify generated statements against the source counts.</p>
    <div class="brief-data">${lines.map(line=>`<p>${esc(line)}</p>`).join("")}</div>
    <button type="button" id="summarize" disabled>Summarize on device</button><p id="summary-output" role="status"></p>`);
  const btn=document.querySelector("#summarize"),output=document.querySelector("#summary-output");
  const options={type:"key-points",format:"plain-text",length:"short",expectedInputLanguages:["en"],outputLanguage:"en"};
  try{
    if(!window.Summarizer || await window.Summarizer.availability(options)!=="available")throw Error();
    btn.disabled=false;
  }catch{btn.hidden=true;output.textContent="On-device AI is unavailable in this browser. The source totals are shown above.";return;}
  btn.onclick=async()=>{
    let engine;
    try{
      btn.disabled=true;
      output.textContent="Preparing a local summary…";
      engine=await window.Summarizer.create(options);
      output.textContent=await engine.summarize(lines.join("\n"));
    }catch{output.textContent="Could not summarize. Review the source totals above.";}
    finally{engine?.destroy();btn.disabled=false;}
  };
}
