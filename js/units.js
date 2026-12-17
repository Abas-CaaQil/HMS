import {esc,heading,icon,action,empty,today,dateLabel,money} from "./ui.js";
import {paths,commitTask,uniqueKey} from "./workflow.js";

export const units={
  lab:["Laboratory","flask-conical","Track requests and attach reviewed results to the originating medical record.","Request test"],
  rx:["Pharmacy","pill","Check each prescription against the selected batch. Dispensing reduces stock.","Queue prescription"],
  bed:["Ward map","bed-double","Select a bed to admit a patient, record nursing notes or discharge.","Add bed"],
  claim:["Insurance","shield-check","Track decisions and settlement references. Record actual payments separately in Billing.","Submit claim"]
};
const finish=["Cancelled","Reviewed","Dispensed","Settled"];
const tone=s=>["Available","Reviewed","Dispensed","Settled"].includes(s)?"green":["Denied","Cleaning","Cancelled"].includes(s)?"amber":"blue";
const state=s=>`<span class="badge ${tone(s.split(" · ")[0])}">${esc(s)}</span>`;
export function unitPage(kind,m){
  const [title,symbol,description,create]=units[kind];
  if(!m.ops) return empty(m.missing.has("careOps")?"Service unavailable":"Loading records…","loader");
  const rows=m.ops.filter(r=>r.kind===kind).sort((a,b)=>Number(finish.includes(a.status))-Number(finish.includes(b.status))||String(b.history.at(-1)?.stamp).localeCompare(a.history.at(-1)?.stamp));
  const card=r=>`<button class="unit-card" data-state="${esc(r.status)}" data-act="inspectTask" data-id="${esc(r.id)}">
    <span class="split">${icon(symbol)}${state(r.status)}</span>
    <strong translate="no">${esc(r.label)}</strong>
    <span>${r.patientId?esc(m.patientCode(r.patientId)+" · "+m.nameOf("patients",r.patientId)):esc(r.ward)}</span>
    ${r.amount?money(r.amount/100):""}<small>${esc(r.history.at(-1)?.stamp?.slice(0,10))}</small></button>`;
  const wards=[...new Set(rows.map(r=>r.ward))].sort();
  return heading(title,description,m.preview?"":action("newTask","plus",create,"primary",kind))+
    `<div class="ops-counts">${[...new Set(rows.map(r=>r.status))].map(s=>state(s+" · "+rows.filter(r=>r.status===s).length)).join("")}</div>`+
    (!rows.length?empty("No entries yet",symbol):kind==="bed"?wards.map(w=>`<section class="panel unit-ward"><div class="split"><h3>${esc(w)}</h3><small>${rows.filter(r=>r.ward===w&&r.status==="Occupied").length} / ${rows.filter(r=>r.ward===w).length} occupied</small></div><div class="unit-grid">${rows.filter(r=>r.ward===w).sort((a,b)=>a.label.localeCompare(b.label)).map(card).join("")}</div></section>`).join(""):
    `<section class="unit-grid">${rows.map(card).join("")}</section>`);
}
const field=(label,key,type="text",extra="")=>`<label class="wide">${label}<input required maxlength="120" name="${key}" type="${type}" ${extra}></label>`;
const select=(label,key,rows,format)=>`<label class="wide">${label}<select name="${key}" required><option value="">Choose…</option>${rows.map(r=>`<option value="${esc(r.id)}">${esc(format(r))}</option>`).join("")}</select></label>`;
const note=label=>`<label class="wide">${label}<textarea name="note" required maxlength="2500"></textarea></label>`;
const stages={Occupied:"Admit",Cleaning:"Discharge",Available:"Mark cleaned",Dispensed:"Dispense",Collected:"Collect",Reviewed:"Attach reviewed result","Result entered":"Enter result",Cancelled:"Cancel order",Submitted:"Resubmit",Revoked:"Revoke review"};
export function taskActions({model,open,find,toast,ask}){
  const get=id=>model().ops?.find(r=>r.id===id);
  const writable=()=>!model().preview && model().me.role==="admin" && !!model().ops;
  function newTask(kind){
    if(!writable())return;
    const m=model(),d=m.data;
    const patient=r=>m.patientCode(r.patientId)+" · "+m.nameOf("patients",r.patientId);
    const rows=kind==="claim"?d.bills.filter(b=>b.total>b.paid&&!m.ops.some(r=>r.billId===b.id)):
      d.records.filter(r=>kind!=="rx"||r.prescription&&!m.ops.some(t=>t.kind==="rx"&&t.recordId===r.id));
    if(kind!=="bed"&&!rows.length)return toast(kind==="claim"?"No unclaimed balances.":kind==="rx"?"No unqueued prescriptions.":"Add a medical record first.");
    const form=kind==="bed"?field("Ward","ward")+field("Room and bed","label"):
      kind==="claim"?select("Unpaid bill","billId",rows,r=>patient(r)+" · "+r.description+" · "+money(r.total-r.paid))+field("Insurer","label")+field("Claim reference","reference")+field("Claim amount (USD)","amount","number",'min="0.01" step="0.01"'):
      select("Medical record","recordId",rows,r=>patient(r)+" · "+r.date+" · "+(kind==="rx"?r.prescription:r.diagnosis))+(kind==="lab"?field("Requested test","label"):"");
    open(units[kind][3],form,async v=>{
      for(const k in v) if(!(v[k]=v[k].trim()))throw Error("Complete all fields.");
      const row=rows.find(r=>r.id===(v.billId||v.recordId));
      if(kind!=="bed"&&!row)throw Error("Select a record.");
      const info={kind,...v,status:{bed:"Available",rx:"Pending",lab:"Requested",claim:"Submitted"}[kind]};
      if(row)info.patientId=row.patientId;
      if(kind==="bed")info.id=uniqueKey(kind,v.ward+" · "+v.label);
      if(kind==="rx"){
        info.label=row.prescription;
        info.id="rx-"+row.id;
      }
      if(kind==="claim"){
        info.amount=Math.round(Number(v.amount)*100);
        info.id="claim-"+row.id;
      }
      await commitTask(info);
    });
  }
  function inspectTask(id){
    const r=get(id),m=model();
    if(!r)return;
    const trail=r.history.map(e=>`<li><strong>${esc(e.status)}</strong> · ${esc(e.stamp.slice(0,10))}
      <small>${esc(m.accounts.find(a=>a.id===e.actor)?.name||"Staff")}</small>
      ${e.patientId?`<p>${esc(m.patientCode(e.patientId))}</p>`:""}<p translate="no">${esc(e.note)}</p></li>`).join("");
    const choices=[...(paths[r.kind]?.[r.status]||[])];
    if(r.kind==="bed"&&r.status==="Occupied")choices.unshift("Nursing note");
    open(esc(r.label),`${state(r.status)} ${esc(r.ward||r.reference||"")} ${r.amount?money(r.amount/100):""}
      ${r.patientId?action("view","user",esc(m.patientCode(r.patientId)+" · "+m.nameOf("patients",r.patientId)),"link",r.patientId):""}
      ${r.quantity?`<p>${esc(r.medicine)} · ${esc(r.batch)} × ${esc(r.quantity)}</p>`:""}
      <ol class="timeline">${trail}</ol><div class="actions">${writable()?choices.map((s,i)=>action("stepTask","arrow-right",stages[s]||s,i?"":"primary",JSON.stringify([id,s,r.version]))).join(""):""}</div>`);
  }
  async function stepTask(key){
    if(!writable())return;
    const [id,step,version]=JSON.parse(key),r=get(id),m=model();
    if(!r||r.version!==version)throw Error("Entry changed. Reopen it.");
    let body="";
    if(step==="Occupied")body=select("Active patient","patientId",m.data.patients.filter(p=>!p.archived),p=>m.patientCode(p.id)+" · "+p.name);
    if(step==="Dispensed")body=select("Inventory batch","batchId",m.data.medicines.filter(b=>b.quantity>0&&b.expiry>=today()),b=>b.name+" · "+b.batch+" · "+b.quantity+" left")+field("Units","qty","number",'min="1" step="1"');
    const labels={"Nursing note":"Nursing note",Cleaning:"Discharge summary","Result entered":"Result",Reviewed:"Reviewer and confirmation",Denied:"Reason",Revoked:"Reason",Settled:"Payment reference"};
    if(labels[step])body+=note(labels[step]);
    const save=async v=>{
      if(step==="Dispensed"){
        const b=find("medicines",v.batchId);
        Object.assign(v,{batch:b.batch,medicine:b.name,qty:Number(v.qty)});
      }
      await commitTask(v,r,step);
    };
    if(body)open(stages[step]||step,`<p class="wide">${esc(r.label)} · ${r.patientId?esc(m.patientCode(r.patientId)):""} ${esc(r.result||"")}</p>`+body,save);
    else if(await ask((stages[step]||step)+" · "+r.label+"?")){
      await save({});document.querySelector("#dialog").close();
    }
  }
  function reviewDoctor(id){
    const d=find("doctors",id);
    if(!writable()||!d||d.demo||!d.degree)return toast("Record a real qualification first.");
    open("Record credential check",`<p class="wide">${esc(d.name)} · ${esc(d.degree)}. Save only after checking the issuing authority.</p>`+field("Issuing authority","authority")+field("Verification reference","reference")+field("Valid through","expires","date",'min="'+today()+'"'),v=>commitTask({...v,kind:"credential",doctorId:id,doctorName:d.name,degree:d.degree,label:d.name,status:"Reviewed"}));
  }
  return {newTask,inspectTask,stepTask,reviewDoctor};
}
export function credential(d,m){
  if(!m.ops || m.me.role!=="admin" || d.demo)return "";
  const r=m.ops.find(r=>r.kind==="credential"&&r.doctorId===d.id&&r.doctorName===d.name&&r.degree===d.degree&&r.status==="Reviewed"&&r.expires>=today());
  return r?`<div>${state("Checked by hospital")} ${esc(r.authority)} · ${esc(r.reference)} · ${dateLabel(r.expires)} ${action("inspectTask","history","Review history","link",r.id)}</div>`:
    `<div>${state("Not verified")} ${!m.preview?action("reviewDoctor","shield-check","Record verification","link",d.id):""}</div>`;
}
export function demoOps(){
  const rows=[
   ["bed","Room 101 · A","Available",{ward:"General"}],["bed","Room 101 · B","Occupied",{ward:"General",patientId:"pat1"}],
   ["bed","Room 203 · A","Cleaning",{ward:"Pediatrics"}],["bed","Room 203 · B","Available",{ward:"Pediatrics"}],
   ["lab","Routine laboratory review","Requested",{patientId:"pat1"}],["lab","Follow-up panel","Collected",{patientId:"pat2"}],
   ["rx","Sample prescription A","Pending",{patientId:"pat2"}],["rx","Sample prescription B","Dispensed",{patientId:"pat1"}],
   ["claim","Sample insurer","Submitted",{patientId:"pat2",amount:2000}],["claim","Example health plan","Settled",{patientId:"pat4",amount:3500}]];
  return rows.map(([kind,label,status,extra],i)=>({id:"sample"+i,kind,label,status,...extra,version:1,history:[{stamp:today(),status,actor:"preview"}]}));
}
