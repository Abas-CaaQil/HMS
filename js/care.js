import { credential } from "./units.js";
import {vitalText} from "./hub.js";
import { qrcode } from "../assets/qrcode.js";
import { $, esc, today, badge, patientStatus, action, button, icon, dateLabel, brand, empty, money, avatar } from "./ui.js";
import { weekdays, schedule, doctorState, shortId, timeChoice, localTime, nextOpening } from "./domain.js";
import { visitLabel } from "./ui.js";
import { dialNumber } from "./domain.js";
export function contact(row) {
  const n=dialNumber(row.phone);
  if(!n || n!==row.approvedPhone) return esc(row.phone||"—");
  return `<details class="contact"><summary translate="no">${esc(row.phone)}</summary>
    <a href="tel:${n}">${icon("phone")}Call</a>
    <a href="https://wa.me/${n.slice(1)}" target="_blank" rel="noopener noreferrer">${icon("message-circle")}WhatsApp</a></details>`;
}
import { SCHEMA } from "./schema.js";

// Preserve the existing 1–3 demo IDs. Missing photos get a stable illustration
// across searches, pagination and devices, without writing to the database.
const portraits = ["teal","sky","lilac","aqua","navy","violet","scrubs","ice"];
const portraitUrl = key => ["aqua","navy","violet"].includes(key)?"images/demo-doctors.jpg":
  ["scrubs","ice"].includes(key)?"images/team.jpg":`images/doctor-${key}.webp`;
const uploaded = d => typeof d.photo==="string" && /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(d.photo);
function portraitChoice(d) {
  if (uploaded(d) && !d.usePortrait) return "uploaded";
  if (Number.isInteger(d.portrait) && portraits[d.portrait-1]) return d.portrait;
  if (/^doc[123]$/.test(d.id)) return Number(d.id.slice(-1));
  let hash=0;
  for(const char of String(d.id || d.name || "")) hash=(Math.imul(hash,31)+char.charCodeAt(0))>>>0;
  return [2,1,3][hash%3];
}

export function portrait(d) {
  const choice=portraitChoice(d);
  if (choice==="uploaded") return `<img class="portrait" alt="" src="${d.photo}">`;
  return `<img class="portrait face-${choice}" alt="" src="${portraitUrl(portraits[choice-1])}">`;
}

export function profileAvatar(me,doctor) {
  if (uploaded(me)) return `<img class="portrait" alt="" src="${me.photo}">`;
  return doctor ? portrait(doctor) : avatar(me.name);
}

function portraitPicker(old,count) {
  const selected=old.id ? portraitChoice(old) : [2,1,3][count%3];
  const option=(value,source,label)=>`<label>
    <input type="radio" name="portraitChoice" value="${value}" ${selected===value?"checked":""}>
    <img class="face-${value}" src="${source}" alt=""><span>${label}</span></label>`;
  return `<fieldset class="wide portrait-picker"><legend>Profile picture</legend>
    <div class="portrait-options">
      ${uploaded(old)?option("uploaded",old.photo,"Uploaded photo"):""}
      ${portraits.map((key,i)=>option(i+1,portraitUrl(key),["Teal","Blue","Plum","Aqua","Navy","Violet","Scrubs","Ice"][i])).join("")}
    </div>
    <p>Select a portrait or upload a photo.</p>
    <label>Doctor photograph<input id="photo" type="file" accept="image/png,image/jpeg,image/webp"></label>
  </fieldset>`;
}

export function setupPortraitPicker() {
  const file=$("#photo");
  const options=document.querySelectorAll(".portrait-options input");
  for(const option of options) option.onchange=()=>{file.value="";};
  file.onchange=()=>{
    if(file.files.length) for(const option of options) option.checked=false;
  };
}
export function availability(d,model){
  const own=model.me.role==="doctor" && d.id===model.me.doctorId;
  const visits=model.canWrite("appointments")||own?model.data.appointments:model.extra?.busyToday;
  const label=!visits||model.missing?.has("closures")||model.missing?.has("appointments")?"Unknown":doctorState(d,visits);
  const color={Available:"green",Busy:"red","On break":"amber",Away:"gray"}[label]||"gray";
  return `<span class="badge presence ${color}" data-duty="${esc(d.id)}"><span>${label}</span></span>`;
}
function opening(d,model) {
  if (!model.canWrite("appointments") || d.onLeave) return "";
  const slot = nextOpening(d, model.data.appointments);
  return slot ? `<div class="next-slot">${icon("calendar-clock")}<span>Next opening</span>
    <strong>${slot.day===today()?"<span>Today</span>":dateLabel(slot.day)} · ${esc(slot.time)}</strong></div>` :
    '<small>No openings in the next 60 days.</small>';
}
function hours(d) {
  const s = schedule(d);
  return `<div class="weekdays">${[6,0,1,2,3,4,5].map(i =>
    `<span class="${s.days.includes(i) && !d.onLeave ? "working" : ""}">${weekdays[i]}</span>`).join("")}</div>
    <small>${icon("clock")} ${esc(s.start)} – ${esc(s.end)} · ${esc(s.interval)} min + 5 min break</small>`;
}
function book(d,model) {
  return model.canWrite("appointments") && !d.onLeave ? action("book","calendar-plus","Book appointment","primary",d.id) : "";
}
export function doctorCards(list,model) {
  return `<div class="doctor-grid">${list.map(d => `<article class="doctor-card panel">
    <div class="split"><div class="doc-photo">${portrait(d)}</div>${availability(d,model)}</div>
    <h3 translate="no">${esc(d.name)}</h3><p translate="no">${esc(d.specialty)} · ${esc(model.nameOf("departments",d.departmentId))}</p>
    <div class="credentials">
      ${d.degree ? `<span>${icon("graduation-cap")}<b translate="no">${esc(d.degree)}</b></span>` : ""}
      ${d.experience != null ? `<span>${icon("briefcase-medical")}${esc(d.experience)} <span>years</span></span>` : ""}
    </div>
    ${(d.demo||d.directorySetup)?'<small class="sample-tag">Training profile</small>':""}
    ${d.phone?contact(d):""}
    ${hours(d)}${opening(d,model)}
    <footer>${action("profile","contact","Profile","",d.id)}${book(d,model)}
      ${model.canWrite("doctors") ? button("doctorEdit",d.id,"pencil","Edit") : ""}</footer>
    </article>`).join("")}</div>`;
}
export function doctorProfile(d,model) {
  return `<div class="doc-summary"><div class="doc-photo">${portrait(d)}</div><div>${availability(d,model)}
    <h3 translate="no">${esc(d.specialty)}</h3><p translate="no">${esc(model.nameOf("departments",d.departmentId))}</p></div></div>
    ${(d.demo||d.directorySetup)?'<small class="sample-tag">Training profile</small>':""}
    ${credential(d,model)}
    ${d.bio?`<p translate="no">${esc(d.bio)}</p>`:""}
    <dl>${[["Degree",d.degree],["Years of experience",d.experience],["Age",d.age],["Nationality",d.nationality],
      ["Languages",d.languages],["Phone",d.phone],["Email",d.email],["University",d.university]]
      .map(([label,value])=>`<div><dt>${label}</dt><dd>${label==="Phone"?contact(d):esc(value ?? "") || "—"}</dd></div>`).join("")}</dl>
    <h3>Weekly availability</h3>${hours(d)}${opening(d,model)}
    <div class="actions">${book(d,model)}${model.canWrite("doctors") ? action("doctorEdit","pencil","Edit","",d.id) : ""}</div>`;
}
export function doctorFields(old,count) {
  const s = schedule(old);
  return `${portraitPicker(old,count)}
    <label>Years of experience<input type="number" name="experience" min="0" max="80" value="${esc(old.experience)}"></label>
    <label>Age<input type="number" name="age" min="18" max="120" step="1" value="${esc(old.age)}"></label>
    ${[["degree","Degree"],["nationality","Nationality"],["university","University"],["languages","Languages"],["email","Email"]]
       .map(([key,label])=>`<label>${label}<input type="${key==="email"?"email":"text"}" name="${key}" maxlength="120" value="${esc(old[key])}"></label>`).join("")}
    <label>Professional biography<textarea name="bio" rows="3" maxlength="600">${esc(old.bio)}</textarea></label>
    <fieldset class="wide"><legend>Weekly availability</legend><div class="days-edit">${[6,0,1,2,3,4,5].map(i=>
      `<label><input type="checkbox" value="${i}" ${s.days.includes(i)?"checked":""}>${weekdays[i]}</label>`).join("")}</div></fieldset>
    <label>Start time<input type="time" name="start" required value="${esc(s.start)}"></label>
    <label>End time<input type="time" name="end" required value="${esc(s.end)}"></label>
    <label>Consultation minutes (+5 min break)<input type="number" name="interval" required min="5" max="120" value="${esc(s.interval)}"></label>
    <label>Availability<select name="leave"><option value="">On schedule</option><option value="leave" ${old.onLeave?"selected":""}>On leave</option></select></label>`;
}
export async function doctorValues(values) {
  const days = Array.from(document.querySelectorAll(".days-edit input:checked"),input=>Number(input.value));
  const {start,end,interval,leave} = values;
  const minutes = t => Number(t.slice(0,2))*60+Number(t.slice(3));
  if (!days.length || minutes(end)-minutes(start)<Number(interval)) throw Error("Select working days and valid hours.");
  values.schedule = {days,start,end,interval:Number(interval)};
  values.onLeave = Boolean(leave);
  for (const key of ["start","end","interval","leave"]) delete values[key];
  for (const key of ["experience","age"]) values[key] = values[key] ? Number(values[key]) : null;
  for (const key of ["degree","nationality","university","languages","email"]) values[key]=values[key].trim();
  if (values.age && values.experience>values.age-18) throw Error("Check the age and years of experience.");
  const file = $("#photo").files[0];
  const choice=values.portraitChoice;
  delete values.portraitChoice;
  if (!file) {
    if (choice==="uploaded") values.usePortrait=false;
    else if (/^[1-8]$/.test(choice)) {
      values.portrait=Number(choice);
      values.usePortrait=true;
    } else throw Error("Select a portrait or upload a photo.");
    return;
  }
  values.photo = await squarePhoto(file);
  values.usePortrait=false;
}

export async function squarePhoto(file) {
  if (file.size > 5000000 || !["image/jpeg","image/png","image/webp"].includes(file.type))
    throw Error("Choose a JPG, PNG or WebP under 5 MB.");
  const image = await createImageBitmap(file);
  const size = Math.min(image.width,image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 280;
  canvas.getContext("2d").drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,280,280);
  image.close();
  return canvas.toDataURL("image/jpeg",.82);
}

export function setupSlots(old,model,initial={}) {
  const form = $("#dialog form");
  const {doctorId,date,time} = form.elements;
  const summary=()=>{
    $("#patient-code").textContent=form.elements.patientId.value==="__new__"?"Patient ID assigned on save":form.elements.patientId.value?model.patientCode(form.elements.patientId.value):"Patient ID";
    $("#visit-code").textContent=old.dayNumber && date.value===old.date ? visitLabel(old) : "Appointment number assigned on save";
  };
  form.elements.patientId.addEventListener("change",summary);
  const doctor = () => model.data.doctors.find(d=>d.id===doctorId.value);
  const help = $("#slot-help");
  const department = $("#booking-department");
  const doctors = Array.from(doctorId.options);
  const byId = new Map(model.data.doctors.map(d=>[d.id,d]));
  department.value = doctor()?.departmentId || "";
  function filterDoctors() {
    const selected = doctorId.value;
    const options = doctors.filter(o=>!o.value || !department.value || byId.get(o.value)?.departmentId===department.value);
    doctorId.replaceChildren(...options);
    doctorId.value = options.some(o=>o.value===selected)?selected:"";
  }
  filterDoctors();
  department.onchange = () => {
    filterDoctors();
    if (doctorId.options.length===2) doctorId.selectedIndex=1;
    refresh();
  };
  let followClock=false;
  function refresh(){
    if(followClock){date.value=today();time.value=localTime();}
    const d=doctor();
    const original=old.id && old.doctorId===doctorId.value && old.date===date.value && old.time===time.value;
    summary();
    const choice=timeChoice(d,date.value,time.value,model.data.appointments,old.id);
    const ok=original||choice.ok;
    time.setCustomValidity(!time.value||ok?"":"Choose an available time.");
    help.innerHTML=(d?timingHint(choice,time.value,original?old.durationMinutes||schedule(d).interval:schedule(d).interval,original):"Select a doctor to check availability.")+
      '<button type="button" data-now>Use current time</button>';
  }
  help.refresh=refresh;
  help.onclick=e=>{
    const b=e.target.closest("button");
    if(!b)return;
    followClock=b.hasAttribute("data-now");
    if(b.dataset.time)time.value=b.dataset.time;
    refresh();
  };
  date.min=old.date && old.date<today()?old.date:today();
  time.value=old.time||initial.time||"";
  doctorId.addEventListener("change",refresh);
  const manual=()=>{followClock=false;refresh();};
  date.addEventListener("change",manual);
  time.addEventListener("input",manual);
  time.addEventListener("change",refresh);
  const timer=setInterval(()=>{if(form.isConnected)refresh();else clearInterval(timer);},15000);
  $("#dialog").addEventListener("close",()=>clearInterval(timer),{once:true});
  refresh();
}

export function timingHint(choice,time,duration,original=false,so=false){
  const t=(en,som)=>so?som:en;
  const {ok,next,live,delay}=choice;
  const label=original?t("Current appointment","Ballanta hadda"):ok?t("Available","Bannaan"):
    live?t("Doctor is with a patient","Dhakhtarku bukaan ayuu la joogaa"):
    !time?t("Choose a start time","Dooro waqtiga bilowga"):
    choice.past?t("This time has passed","Waqtigan wuu dhaafay"):
    choice.closed?t("Outside working hours","Ka baxsan saacadaha shaqada"):
    choice.pause?t("Busy · Five-minute break","Mashquul · Shan daqiiqo nasasho"):
    t("Busy · Another appointment","Mashquul · Ballan kale");
  const waiting=delay>0 && !choice.past?` (+${delay} ${t("min","daqiiqo")})`:"";
  const alternate=next?`<button type="button" data-time="${esc(next)}">${t("Use","Dooro")} ${esc(next)}${waiting}</button>`:
    `<small>${t("No later opening. Try a different day.","Ma jiro waqti dambe. Dooro maalin kale.")}</small>`;
  return `<div class="timing ${ok||original?"free":time?"busy":""}"><strong>${label}</strong>
    <small>${esc(duration)} ${t("min consultation · 5 min break","daqiiqo la-talin · 5 daqiiqo nasasho")}</small>
    ${ok||original?"":alternate}</div>`;
}

export function patientDetail(p, model) {
  const { data,canRead,nameOf } = model;
  const events = ["appointments","records"].filter(canRead).flatMap(c =>
    data[c].filter(r=>r.patientId===p.id).map(row=>({c,row})))
    .sort((a,b)=>(b.row.date+(b.row.time||"23:59")).localeCompare(a.row.date+(a.row.time||"23:59")));
  const vital=r=>model.extra?.vitals.find(v=>v.id===r.id && v.patientId===p.id && v.doctorId===r.doctorId);
  const records=events.filter(e=>e.c==="records");
  const visits=events.filter(e=>e.c==="appointments");
  const doctors=[...new Set(events.filter(({row})=>row.status!=="Cancelled").map(({row})=>nameOf("doctors",row.doctorId)))];
  return `<div class="split patient-intro"${p.hospitalId?"":` data-awaiting-id="${esc(p.id)}"`}><div>${patientStatus(p)} <strong>${esc(p.hospitalId||"Pending ID")}</strong></div>
    ${p.hospitalId && model.me?.role==="admin"?action("sharePatient","qr-code","Show phone QR","primary",p.id):""}</div>
    <dl>${SCHEMA.patients.fields.map(f => `<div><dt>${f.label}</dt><dd>${f.key==="phone"?contact(p):esc(p[f.key]??"—")}</dd></div>`).join("")}
    <div><dt>Registered</dt><dd>${p.registered?dateLabel(p.registered):"—"}</dd></div>
    ${doctors.length?`<div><dt>Care team</dt><dd translate="no">${esc(doctors.join(", "))}</dd></div>`:""}</dl>
    <div class="actions patient-tools">
      ${!p.archived && model.canWrite("appointments")?action("bookPatient","calendar-plus","Book appointment","primary",p.id):""}
      ${!p.archived && model.canWrite("records")?action("note","clipboard-plus","Add medical record","",p.id):""}
    </div>
    ${canRead("records") ? `<h3>Medical history</h3>
      ${!records.length ? empty("No medical records available","clipboard") : `<ol class="timeline">${records.map(({row:r}) =>
        `<li><strong>${dateLabel(r.date)}</strong><p translate="no">${esc(nameOf("doctors",r.doctorId))}</p>
        ${SCHEMA.records.fields.slice(3).filter(f=>r[f.key]).map(f=>
          `<div class="clinical-note"><b>${f.label}</b> <span translate="no">${esc(r[f.key])}</span></div>`).join("")}
        ${r.prescription ? action("prescription","printer","Prescription","link",r.id) : ""}</li>`).join("")}</ol>`}` : ""}
    ${canRead("bills") ? `<details class="patient-bills"><summary>Billing history</summary>
      ${data.bills.filter(b=>b.patientId===p.id).sort((a,b)=>b.date.localeCompare(a.date)).map(b=>
        `<button type="button" data-act="invoice" data-id="${esc(b.id)}">#${esc(shortId(b.id))} · ${dateLabel(b.date)}
        <span translate="no">${esc(b.description)}</span> ${money(b.paid)} / ${money(b.total)}</button>`).join("") || empty("No bills yet","receipt")}</details>`:""}
    ${canRead("appointments") ? `<h3>Visit timeline</h3>
      ${!visits.length ? empty("No visits recorded","history") : `<ol class="timeline">${visits.map(({row:r}) =>
        `<li><div class="split"><strong>${visitLabel(r)} · ${dateLabel(r.date)} ${esc(r.time)}</strong>
        ${badge(r.stage||r.status)}</div>${vital(r)?`<p>${vitalText(vital(r))}</p>`:""}
        <p translate="no">${esc(nameOf("doctors",r.doctorId))}</p>
        <div translate="no">${esc(r.reason)}</div></li>`).join("")}</ol>`}` : ""}
    ${p.hospitalId?`<details class="patient-bills"><summary>Staff tools · sign-in required</summary>
      ${action("card","printer","Print staff lookup card","",p.id)}</details>`:""}`;
}
export function patientCard(p) {
  const link = new URL(new URLSearchParams(location.search).get("demo")==="1"?"app.html?demo=1":"app.html",location.href);
  if(!/^A[1-9]\d{2,}$/.test(p.hospitalId)) throw Error("Assign a patient ID before printing.");
  if(globalThis.facilityQuery)link.search=globalThis.facilityQuery;
  link.hash = "patient/" + p.hospitalId + "~" + encodeURIComponent(p.id);
  const qr = qrcode(0,"M");
  qr.addData(link.href);
  qr.make();
  return `<div class="id-card">${brand}<div class="split"><div><small>Patient ID</small><h3 translate="no">${esc(p.name)}</h3>
    <strong>${esc(p.hospitalId||"Pending ID")}</strong><p>${patientStatus(p)}</p><p>Staff only · Sign-in required</p></div>
    <div class="qr" aria-label="Patient QR code">${qr.createSvgTag({cellSize:4,margin:16,scalable:true})}</div></div></div>
    ${action("print","printer","Print card","primary noprint")}`;
}
export function prescription(r,model) {
  let seal="";
  if(!model.preview && r.eventId && r.prescription){
    const qr=qrcode(0,"M");
    qr.addData(new URL("app.html"+(globalThis.facilityQuery||"")+"#verify/"+r.id+"/"+r.eventId,location.href).href);qr.make();
    seal='<div class="qr">'+qr.createSvgTag({cellSize:4,margin:16,scalable:true})+'</div><small>Scan to compare with the current record · Clinician sign-in required</small>';
  }
  return `<div class="receipt-head">${brand}${dateLabel(r.date)}</div>
    <dl><div><dt>Patient</dt><dd translate="no">${esc(model.patientCode(r.patientId))} · ${esc(model.nameOf("patients",r.patientId))}</dd></div>
    <div><dt>Doctor</dt><dd translate="no">${esc(model.nameOf("doctors",r.doctorId))}</dd></div></dl>
    <div class="rx" translate="no">${esc(r.prescription)}</div>${seal}${action("print","printer","Print prescription","primary noprint")}`;
}
export function invoice(b, model) {
  return `<div class="receipt-head">${brand}<div>#${esc(shortId(b.id))}<br>${dateLabel(b.date)}</div></div>
    <dl><div><dt>Patient</dt><dd translate="no">${esc(model.patientCode(b.patientId))} · ${esc(model.nameOf("patients",b.patientId))}</dd></div>
    <div><dt>Service</dt><dd translate="no">${esc(b.description)}</dd></div></dl>
    ${badge(b.total<=b.paid?"Paid":b.paid?"Partial":"Unpaid")}
    <div class="receipt-total"><div>Total <b>${money(b.total)}</b></div><div>Paid <b>${money(b.paid)}</b></div>
    <div>Balance <b>${money(b.total-b.paid)}</b></div></div>${action("print","printer","Print invoice","primary noprint")}`;
}
