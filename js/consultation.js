import {esc as e,action,heading,badge,visitLabel,avatar,today,empty,icons,icon,dateLabel} from "./ui.js";
import {vitalText} from "./hub.js";
import {prescription} from "./care.js";

const active=a=>a.status==="Scheduled" && a.stage==="In consultation";
const available=(a,m)=>a.status!=="Cancelled" && m.canWrite("records") &&
  (m.me.role==="admin" || a.doctorId===m.me.doctorId);
const filesAPI=()=>import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");
const rank=a=>active(a)?0:a.stage==="Called"?1:a.stage==="Waiting"?2:a.date===today()?3:4;
const visits=(m,pid)=>m.data.appointments.filter(a=>available(a,m) && (!pid||pid===a.patientId))
  .sort((a,b)=>rank(a)-rank(b)||b.date.localeCompare(a.date)||a.time.localeCompare(b.time));
export function roomList(m){
  const people=new Map(m.data.patients.map(p=>[p.id,p]));
  return heading("Consultation room","Select the exact visit. Start a called visit to review the shared chart and write a note.")+
    '<section class="panel room-list"><label>Find a visit<input type="search" id="room-search" placeholder="Patient name, ID or visit date"></label>'+
    visits(m).map(a=>{
      const p=people.get(a.patientId);
      if(!p)return "";
      return `<article>${avatar(p.name)}<div><b translate="no">${e(p.name)}</b><small>${e(m.patientCode(p.id))} · ${visitLabel(a)}</small></div>
      <div>${e(a.date+" · "+a.time)}<small>${e(m.nameOf("doctors",a.doctorId))}</small></div>${badge(a.stage||a.status)}
      ${action("room","stethoscope",active(a)?"Continue":"Open chart",active(a)?"primary":"",a.id)}</article>`;
    }).join("")+'<p id="room-empty" hidden>No matching visits</p></section>';
}
export function filterRooms(input){
  const q=input.value.toLowerCase().trim();
  let count=0;
  for(const row of document.querySelectorAll(".room-list article")){
    row.hidden=!row.textContent.toLowerCase().includes(q);
    if(!row.hidden)count++;
  }
  document.querySelector("#room-empty").hidden=!!count;
}
export function patientRoom(pid,m){
  const list=visits(m,pid);
  if(!list.length)return "";
  return action("room","stethoscope","Consultation room","primary",list[0].id);
}

const fields=[["allergies","Allergies and reactions"],["medications","Current medications"],["diagnosis","Diagnosis"],["treatment","Treatment plan"],["lab","Lab results"],["prescription","Prescription"]];
const byDate=(a,b)=>b.date.localeCompare(a.date)||(b.reviewedAt?.seconds||0)-(a.reviewedAt?.seconds||0);
const statusText=v=>v?.trim()||"Not recorded";
function timeline(records,m){
  return records.map(r=>`<li><b>${dateLabel(r.date)} · ${e(m.nameOf("doctors",r.doctorId))}</b>
    ${fields.slice(2).filter(([k])=>r[k]).map(([k,title])=>`<p><strong>${title}</strong> ${e(r[k])}</p>`).join("")}
    ${(Array.isArray(r.attachments)?r.attachments:[]).map(f=>`<button type="button" class="link" data-file="${e(f.id)}" data-note="${e(r.id)}">${icon("paperclip")}${e(f.name)}</button>`).join("")}</li>`).join("")||"<li>No notes recorded</li>";
}
async function attachment(file){
  if(!file)return null;
  if(file.size>768000 || !file.size || file.name.length>180)throw Error("Choose a file up to 750 KB with a shorter name.");
  const bytes=new Uint8Array(await file.arrayBuffer());
  const signatures={"application/pdf":[37,80,68,70,45],"image/jpeg":[255,216,255],"image/png":[137,80,78,71,13,10,26,10]};
  if(!signatures[file.type]?.every((v,i)=>bytes[i]===v))throw Error("Select a PDF, JPEG or PNG file.");
  const {Bytes}=await filesAPI();
  return {name:file.name,type:file.type,bytes:Bytes.fromUint8Array(bytes)};
}
export async function showRoom(id,{model,ask,saveVisit,toast}){
  const m=model(),a=m.data.appointments.find(x=>x.id===id);
  if(!a||!available(a,m))throw Error("Visit unavailable.");
  const p=m.data.patients.find(x=>x.id===a.patientId);
  if(!p)throw Error("Patient unavailable.");
  const modal=document.createElement("dialog");
  modal.className="consult-room";modal.setAttribute("aria-label","Consultation room");
  const q=s=>modal.querySelector(s);
  let rows=m.data.records.filter(r=>r.patientId===p.id).sort(byDate);
  let prior=rows.find(r=>r.appointmentId===id && r.doctorId===a.doctorId);
  let dirty=false,busy=false,stop,closed=false;
  const editable=active(a)&&!p.archived&&!m.preview;
  const choices=visits(m,p.id);
  modal.innerHTML=`<div class="room-head"><div>${avatar(p.name)}<div><h2 translate="no">${e(p.name)}</h2>
    <small>${e(m.patientCode(p.id))} · ${e(p.age)} years · ${e(p.gender)} · Blood group ${e(p.blood||"Unknown")}</small></div></div>
    <button type="button" class="icon" aria-label="Close chart" id="room-close">${icon("x")}</button></div>
    <div class="room-content"><div class="room-visit">
    <label>Visit<select aria-label="Visit" id="room-visit">${choices.map(v=>`<option value="${e(v.id)}" ${v.id===id?"selected":""}>${e(v.date+" · "+v.time+" · "+m.nameOf("doctors",v.doctorId)+" · "+(v.stage||v.status))}</option>`).join("")}</select></label>
    <div><small>Reason for visit</small><b>${e(a.reason||"Not recorded")}</b></div>${badge(a.stage||a.status)}</div>
    <div class="room-layout"><section><div class="room-block"><h3>${icon("heart-pulse")}Vital signs</h3><p id="room-vitals"></p></div>
    <div class="room-block" id="room-safety"></div>
    <div class="room-block"><h3>${icon("history")}Clinical history</h3><small id="history-label"></small>
    <ol class="timeline" id="room-history"></ol></div></section>
    <section class="room-block"><h3>${icon("clipboard-pen")}Consultation note</h3>
    ${m.preview?"<p>Training preview · Saving and printing disabled</p>":p.archived?"<p>Archived patient · Read only</p>":a.stage==="Called"?'<button id="start-room" class="primary">Start consultation</button>':!editable?"<p>Read only · Notes can be saved during an active consultation.</p>":""}
    <form id="room-form" autocomplete="off"><fieldset ${editable?"":"disabled"}>
    ${fields.map(([key,label])=>`<label>${label}${["diagnosis","treatment"].includes(key)?" *":""}<textarea name="${key}" rows="${key==="prescription"?4:2}" maxlength="6000" ${["diagnosis","treatment"].includes(key)?"required":""}>${e(prior?.[key])}</textarea></label>`).join("")}
    <label>Medical attachment · PDF, JPEG or PNG up to 750 KB<input type="file" accept="application/pdf,image/jpeg,image/png"></label>
    </fieldset></form></section></div></div>
    <div class="room-foot"><span role="status" id="room-status"></span>
    <button type="button" id="room-print" hidden>${icon("printer")}Print prescription</button>
    ${editable?'<button type="submit" class="primary" form="room-form">Save consultation</button><button type="button" id="end-room">End consultation</button>':""}</div>`;
  document.body.append(modal);
  modal.showModal();
  const form=q("form"),message=q("#room-status");
  const close=()=>modal.close();
  const canLeave=async()=>!busy && (!dirty || await ask("Discard the unsaved consultation changes?"));
  function beforeExit(ev){if(dirty){ev.preventDefault();ev.returnValue="";}}
  window.addEventListener("beforeunload",beforeExit);
  modal.onclose=()=>{closed=true;stop?.();window.removeEventListener("beforeunload",beforeExit);modal.remove();};
  q("#room-close").onclick=async()=>{if(await canLeave())close();};
  modal.oncancel=ev=>{ev.preventDefault();q("#room-close").click();};
  const reopen=key=>{close();showRoom(key,{model,ask,saveVisit,toast}).catch(err=>toast(err.message,true));};
  q("#room-visit").onchange=async ev=>{
    if(await canLeave())reopen(ev.target.value);else ev.target.value=id;
  };
  const paint=()=>{
    q("#room-safety").innerHTML=fields.slice(0,2).map(([key,label])=>{
      const last=rows.find(r=>r[key]?.trim());
      return `<div><h3>${label}</h3><p>${e(statusText(last?.[key]))}</p><small>${last?"Last documented · "+e(last.date):"Verify with the patient"}</small></div>`;
    }).join("");
    q("#room-history").innerHTML=timeline(rows,m);
    q("#room-print").hidden=m.preview||!prior?.prescription;
    icons();
  };
  modal.refresh=()=>{
    const latest=model(),v=latest.data.appointments.find(x=>x.id===id);
    if(!v || v.patientId!==p.id || v.doctorId!==a.doctorId || v.status!==a.status || v.stage!==a.stage ||
      !latest.data.patients.some(x=>x.id===p.id && !!x.archived===!!p.archived)){
      if(!busy){close();toast("Visit changed. Reopen the current chart.",true);}
      return;
    }
    const vitals=latest.extra.vitals.find(x=>x.id===id && x.patientId===p.id && x.doctorId===a.doctorId);
    q("#room-vitals").textContent=latest.missing.has("vitals")?"Vital signs unavailable":vitals?vitalText(vitals):"Not recorded for this visit";
  };
  modal.refresh();
  q("#history-label").textContent=m.me.role==="doctor"?"Your notes · Shared history opens during consultation":"Patient notes and attachments";
  paint();
  form.oninput=()=>{dirty=true;message.textContent="Unsaved changes";};
  form.onchange=form.oninput;
  const work=async fn=>{
    if(busy)return;
    busy=true;
    try{await fn();}catch(err){message.textContent=err.code==="permission-denied"?"Access denied. Check your active visit.":err.message;}
    finally{busy=false;if(modal.open)modal.refresh();}
  };
  if(q("#start-room"))q("#start-room").onclick=()=>work(async()=>{
    await saveVisit(model(),id,{},"consult",a);
    reopen(id);
  });
  if(q("#end-room"))q("#end-room").onclick=()=>work(async()=>{
    if(dirty||!prior)throw Error("Save the consultation before ending the visit.");
    if(await ask("End this consultation and send the visit to the cashier?")){
      await saveVisit(model(),id,{},"finish",a);close();toast("Consultation completed");
    }
  });
  form.onsubmit=ev=>{
    ev.preventDefault();
    if(!editable)return;
    work(async()=>{
      const values=Object.fromEntries(fields.map(([key])=>[key,form.elements[key].value.trim()]));
      const file=q('input[type="file"]').files[0];
      q("fieldset").disabled=true;
      try{
        message.textContent="Saving…";
        const {saveConsultation}=await import("./operations.js");
        prior=await saveConsultation(a,prior,values,await attachment(file));
        dirty=false;q('input[type="file"]').value="";
        message.textContent="Consultation saved";
        rows=[prior,...rows.filter(r=>r.id!==prior.id)];paint();
      }finally{q("fieldset").disabled=false;}
    });
  };
  q("#room-print").onclick=()=>work(async()=>{
    if(dirty)throw Error("Save your changes before printing.");
    const print=document.createElement("dialog");
    print.className="room-rx";
    print.innerHTML='<div class="dialog-body">'+prescription(prior,model())+'<button class="noprint" type="button" id="back-chart">Back to chart</button></div>';
    document.body.append(print);print.onclose=()=>print.remove();
    print.querySelector("#back-chart").onclick=()=>print.close();print.showModal();icons();
  });
  q("#room-history").onclick=ev=>{
    const b=ev.target.closest("[data-file]");
    if(!b||m.preview)return;
    work(async()=>{
      const {db}=await import("./firebase.js"),{getDocFromServer,doc}=await filesAPI();
      const f=(await getDocFromServer(doc(db,"records",b.dataset.note,"files",b.dataset.file))).data();
      if(!f || f.patientId!==p.id || !modal.open)throw Error("Attachment unavailable.");
      const ext={"image/jpeg":"jpg","image/png":"png","application/pdf":"pdf"}[f.type];
      if(!ext)throw Error("Unsupported file.");
      const link=document.createElement("a");
      link.href=URL.createObjectURL(new Blob([f.bytes.toUint8Array()],{type:"application/octet-stream"}));
      link.download="medical-attachment."+ext;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    });
  };
  if(!m.preview && (active(a)||m.me.role==="admin")){
    const {db}=await import("./firebase.js"),{collection,onSnapshot,where,query}=await filesAPI();
    if(closed||!modal.open)return;
    q("#history-label").textContent="Loading shared history…";
    stop=onSnapshot(query(collection(db,"records"),where("patientId","==",p.id)),{includeMetadataChanges:true},snap=>{
      if(closed||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
      rows=snap.docs.map(d=>({...d.data(),id:d.id})).sort(byDate);
      q("#history-label").textContent="Shared chart · All clinicians";
      paint();
    },()=>{if(!closed){rows=m.data.records.filter(r=>r.patientId===p.id).sort(byDate);q("#history-label").textContent="Shared history unavailable · Showing local chart only";paint();}});
  }
}
