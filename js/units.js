import {esc,heading,icon,action,empty,today,dateLabel,money} from "./ui.js";
import {isPaused} from "./coming-soon.js";
import {paths,commitTask} from "./workflow.js";

export const units={
  rx:["Pharmacy","pill","Queue prescriptions from medical records and track dispensing by inventory batch.","Queue prescription"],
  claim:["Insurance","shield-check","Track decisions and settlement references. Record actual payments separately in Billing.","Submit claim"]
};
const finish=["Cancelled","Reviewed","Dispensed","Settled"];
const tone=s=>["Available","Reviewed","Dispensed","Settled"].includes(s)?"green":["Denied","Cleaning","Cancelled"].includes(s)?"amber":"blue";
const state=s=>`<span class="badge ${tone(s.split(" · ")[0])}">${esc(s)}</span>`;
// Local examples never resolve to a hospital patient or a writable order.
const examples=[
  ["Sterile gauze","Pending","Sahra Nur","Awaiting review"],
  ["Adhesive dressings","Dispensed","Mohamed Abdi","DEMO-C · 2 units issued"],
  ["Saline solution","Cancelled","Bashir Hassan","Duplicate request · No stock issued"]
];
function sampleOrders(expanded){
  return `<details class="panel unit-ward" ${expanded?"open":""}><summary>Sample prescriptions · Fictional, read-only</summary>
    <div class="unit-grid">${examples.map(([label,status,name,info],i)=>`<button class="unit-card" data-act="sampleRx" data-id="${i}">
      <span class="split">${icon("pill")}${state(status)}</span><strong>${label}</strong>
      <span translate="no">DEMO-0${i+1} · ${name}</span><small>${info}</small></button>`).join("")}</div></details>`;
}
export function unitPage(kind,m){
  const [title,symbol,description,create]=units[kind];
  if(!m.ops) return empty(m.missing.has("careOps")?"Service unavailable":"Loading records…","loader");
  const rows=m.ops.filter(r=>r.kind===kind).sort((a,b)=>Number(finish.includes(a.status))-Number(finish.includes(b.status))||String(b.history.at(-1)?.stamp).localeCompare(a.history.at(-1)?.stamp));
  const card=r=>`<button class="unit-card" data-state="${esc(r.status)}" data-act="inspectTask" data-id="${esc(r.id)}">
    <span class="split">${icon(symbol)}${state(r.status)}</span>
    <strong translate="no">${esc(r.label)}</strong>
    <span>${r.patientId?esc(m.patientCode(r.patientId)+" · "+m.nameOf("patients",r.patientId)):esc(r.ward)}</span>
    ${r.amount?money(r.amount/100):""}<small>${esc(r.history.at(-1)?.stamp?.slice(0,10))}</small></button>`;
  const inventory=kind==="rx"?'<a class="link" href="#medicines">View inventory</a>':"";
  return heading(title,description,inventory+(m.preview?"":action("newTask","plus",create,"primary",kind)))+
    (kind==="rx" && !rows.length?sampleOrders(true):"")+
    `<div class="ops-counts">${[...new Set(rows.map(r=>r.status))].map(s=>state(s+" · "+rows.filter(r=>r.status===s).length)).join("")}</div>`+
    (!rows.length?(kind==="rx"&&m.preview?"":empty(kind==="rx"?"No live prescriptions in the queue":"No entries yet",symbol)):
    `<section class="unit-grid">${rows.map(card).join("")}</section>`+(kind==="rx"?sampleOrders(false):""));
}
const field=(label,key,type="text",extra="")=>`<label class="wide">${label}<input required maxlength="120" name="${key}" type="${type}" ${extra}></label>`;
const select=(label,key,rows,format)=>`<label class="wide">${label}<select name="${key}" required><option value="">Choose…</option>${rows.map(r=>`<option value="${esc(r.id)}">${esc(format(r))}</option>`).join("")}</select></label>`;
const note=label=>`<label class="wide">${label}<textarea name="note" required maxlength="2500"></textarea></label>`;
const stages={Dispensed:"Dispense",Cancelled:"Cancel order",Submitted:"Resubmit",Revoked:"Revoke review"};
export function taskActions({model,open,find,toast,ask}){
  const get=id=>model().ops?.find(r=>r.id===id && !isPaused(r.kind) && ["claim","credential","rx"].includes(r.kind));
  function sampleRx(id){
    if(isPaused("rx"))return;
    const [label,status,name,info]=examples[Number(id)];
    open(label,`<p>Fictional example · No changes to live inventory</p><h3>${name}</h3>
      <ol class="timeline"><li>Prescription queued</li><li>${state(status)} <p>${info}</p></li></ol>`);
  }
  const writable=()=>!model().preview && model().me.role==="admin" && !!model().ops;
  function newTask(kind){
    if(isPaused(kind)||!writable())return;
    const m=model(),d=m.data;
    const patient=r=>m.patientCode(r.patientId)+" · "+m.nameOf("patients",r.patientId);
    if(kind==="rx"){
      const queued=new Set(m.ops.filter(r=>r.kind==="rx").map(r=>r.recordId));
      const records=d.records.filter(r=>{
        const p=find("patients",r.patientId);
        return p && !p.archived && !p.demo && !r.demo && r.prescription?.trim() && !queued.has(r.id);
      });
      if(!records.length)return toast("No new prescriptions. Add one to an active patient’s medical record first.");
      return open(units.rx[3],select("Prescription","recordId",records,r=>patient(r)+" · "+r.date+" · "+r.prescription),async v=>{
        const row=records.find(r=>r.id===v.recordId);
        if(!row)throw Error("Choose a prescription.");
        await commitTask({id:"rx-"+row.id,kind,recordId:row.id,patientId:row.patientId,label:row.prescription,status:"Pending"});
      });
    }
    if(kind!=="claim")return;
    const rows=d.bills.filter(b=>b.total>b.paid&&!m.ops.some(r=>r.billId===b.id));
    if(!rows.length)return toast("No unclaimed balances.");
    const form=select("Unpaid bill","billId",rows,r=>patient(r)+" · "+r.description+" · "+money(r.total-r.paid))
      +field("Insurer","label")+field("Claim reference","reference")+field("Claim amount (USD)","amount","number",'min="0.01" step="0.01"');
    open(units.claim[3],form,async v=>{
      for(const k in v) if(!(v[k]=v[k].trim()))throw Error("Complete all fields.");
      const row=rows.find(r=>r.id===v.billId);
      if(!row)throw Error("Select a bill.");
      await commitTask({...v,kind,status:"Submitted",patientId:row.patientId,amount:Math.round(Number(v.amount)*100),id:"claim-"+row.id});
    });
  }
  function inspectTask(id){
    const r=get(id),m=model();
    if(!r)return;
    const trail=r.history.map(e=>`<li><strong>${esc(e.status)}</strong> · ${esc(e.stamp.slice(0,10))}
      <small>${esc(m.accounts.find(a=>a.id===e.actor)?.name||"Staff")}</small>
      ${e.patientId?`<p>${esc(m.patientCode(e.patientId))}</p>`:""}<p translate="no">${esc(e.note)}</p></li>`).join("");
    const choices=[...(paths[r.kind]?.[r.status]||[])];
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
    if(step==="Dispensed"){
      const batches=m.data.medicines.filter(b=>!b.demo && b.quantity>0 && b.expiry>=today());
      if(!batches.length)return toast("No available batches. Check Inventory.",true);
      body=select("Inventory batch","batchId",batches,b=>b.name+" · "+b.batch+" · "+b.quantity+" available · "+b.expiry)
        +field("Units","qty","number",'min="1" step="1"')
        +'<label class="wide"><input type="checkbox" required> I checked the patient, prescription, product, batch and quantity.</label>';
    }
    const labels={Denied:"Reason",Revoked:"Reason",Settled:"Payment reference"};
    if(labels[step])body+=note(labels[step]);
    const save=v=>{
      if(step==="Dispensed"){
        const batch=m.data.medicines.find(b=>b.id===v.batchId);
        if(!batch)throw Error("Reopen the order to check inventory.");
        Object.assign(v,{qty:Number(v.qty),batch:batch.batch,medicine:batch.name});
      }
      return commitTask(v,r,step);
    };
    if(body)open(stages[step]||step,`<p class="wide">${esc(r.label)} · ${r.patientId?esc(m.patientCode(r.patientId)+" · "+m.nameOf("patients",r.patientId)):""} ${esc(r.result||"")}</p>`+body,save);
    else if(await ask((stages[step]||step)+" · "+r.label+"?")){
      await save({});document.querySelector("#dialog").close();
    }
  }
  function reviewDoctor(id){
    const d=find("doctors",id);
    if(!writable()||!d||d.demo||!d.degree)return toast("Record a real qualification first.");
    open("Record credential check",`<p class="wide">${esc(d.name)} · ${esc(d.degree)}. Save only after checking the issuing authority.</p>`+field("Issuing authority","authority")+field("Verification reference","reference")+field("Valid through","expires","date",'min="'+today()+'"'),v=>commitTask({...v,kind:"credential",doctorId:id,doctorName:d.name,degree:d.degree,label:d.name,status:"Reviewed"}));
  }
  return {newTask,inspectTask,stepTask,reviewDoctor,sampleRx};
}
export function credential(d,m){
  if(!m.ops || m.me.role!=="admin" || d.demo)return "";
  const r=m.ops.find(r=>r.kind==="credential"&&r.doctorId===d.id&&r.doctorName===d.name&&r.degree===d.degree&&r.status==="Reviewed"&&r.expires>=today());
  return r?`<div>${state("Checked by hospital")} ${esc(r.authority)} · ${esc(r.reference)} · ${dateLabel(r.expires)} ${action("inspectTask","history","Review history","link",r.id)}</div>`:
    `<div>${state("Not verified")} ${!m.preview?action("reviewDoctor","shield-check","Record verification","link",d.id):""}</div>`;
}
export function demoOps(){
  const rows=[
   ["claim","Sample insurer","Submitted",{patientId:"pat2",amount:2000}],["claim","Example health plan","Settled",{patientId:"pat4",amount:3500}]];
  return rows.map(([kind,label,status,extra],i)=>({id:"sample"+i,kind,label,status,...extra,version:1,history:[{stamp:today(),status,actor:"preview"}]}));
}
