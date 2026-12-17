import {units,unitPage,taskActions,demoOps} from "./units.js";
import {notify,inbox,bookingDesk,localBrief} from "./insights.js";
import {archiveActions} from "./vault.js";
// The public preview loads only local UI modules and fictional fixtures.
const preview=new URLSearchParams(location.search).get("demo")==="1";
const { auth, db, signupAuth } = preview ? {} : await import("./firebase.js");
const { onAuthStateChanged, signOut, createUserWithEmailAndPassword, deleteUser, setPersistence, inMemoryPersistence } =
  preview ? {} : await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js");
const { collection, doc, getDoc, deleteDoc, onSnapshot, orderBy, limit, query:dbQuery, where, serverTimestamp } =
  preview ? {} : await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");
import { SCHEMA, LINKS, METHODS } from "./schema.js";
import { sampleData, previewData } from "./sample.js";

import { $, esc, money, today, dateLabel, avatar, roleName, icons, icon, button, table, empty, brand, badge } from "./ui.js";
import { dashboard, reports, backup, totals } from "./overview.js";
import { directory, renderRows } from "./directory.js";

const { saveEntity,saveVisit,recordPayment,logEvent } = preview ? {} : await import("./operations.js");
import { doctorFields, doctorValues, setupPortraitPicker, portrait, profileAvatar, setupSlots, doctorProfile, patientDetail } from "./care.js";
import { queuePage, settingsPage, activityPanel, inventoryStats } from "./workspace.js";
import { slotKey, validateStock, shortId, dialNumber } from "./domain.js";
import { patientCard, prescription, invoice } from "./care.js";

const { workspaceActions } = preview ? {} : await import("./commands.js");
import { queueRows, projection, presenter } from "./display.js";
import { scanPatient } from "./scanner.js";

const data = Object.fromEntries(Object.keys(SCHEMA).map(k => [k, []]));
const dialog = $("#dialog");
const sure = $("#confirm");
// Styled replacement for the browser's confirm(); resolves true only on "Confirm".
const ask = text => new Promise(done => {
  $("#ask").textContent = text;
  sure.returnValue = "";
  sure.onclose = () => done(sure.returnValue === "yes");
  sure.showModal();
});
const finder = $("#finder");
// Discard patient details, form values and previous searches after the dialog closes.
dialog.addEventListener("close", () => {
  if (!dialog.open) dialog.replaceChildren();
});
finder.addEventListener("close", () => {
  if (!finder.open) {
    $("#lookup").value = "";
    $("#matches").replaceChildren();
  }
});
const indexes = {};
const mobile = matchMedia("(max-width: 900px)");
let me, view = "dashboard", accounts = [], nav = [], page = 1, range = "next";
let linkedPatient = "", policy = null, activity = [];
const defaultReport = () => ({from:"",to:"",search:""});
let filters = defaultReport();
const missing = new Map();
let ops=preview?demoOps():null,requests=preview?[{id:"demo",patientId:"pat1",date:today(),period:"Morning"}]:null,chartDays=7;
const serviceLabels = {careOps:"Care operations",bookingRequests:"Booking requests",activity:"Activity log",settings:"Queue priority",medicines:"Inventory"};
const patientLink = () => location.hash.startsWith("#patient/") ? location.hash : "";
function updateServiceNotice() {
  const reasons = {
    "permission-denied": "Access denied. Ask an administrator to check your role and the published Firestore rules.",
    "unauthenticated": "Sign in again to restore access.",
    "unavailable": "Check your connection and try again.",
    "resource-exhausted": "The Firestore quota may be exhausted. Contact the administrator."
  };
  const lines = Array.from(missing, ([area,{code,busy}])=>{
    const message = busy ? "Retrying…" : reasons[code] || "The request failed. Try again.";
    const project = db.app.options.projectId;
    const adminHelp = !busy && me.role==="admin" && code==="permission-denied";
    const path = area==="settings" ? "settings/queue" : area;
    const help = adminHelp ? `<span>Compare the published rules with firestore.rules.</span>
      <a class="link" target="_blank" rel="noopener noreferrer" href="https://console.firebase.google.com/project/${encodeURIComponent(project)}/firestore/rules">
        <span>Open Firestore rules</span></a> <code translate="no">${esc(project)} / (default) / ${path}</code>`
      : `<span>${message}</span>`;
    return `<li><b>${serviceLabels[area]}</b> <code translate="no">(${esc(code)})</code> ${help}</li>`;
  });
  $("#service-errors").innerHTML=lines.join("");
  $("#setup-hint").hidden=!missing.size;
  $("#setup-hint button").disabled=[...missing.values()].every(s=>s.busy);
}

// Firestore stops a listener after an error. Reattach only failed listeners,
// keeping the rest of the workspace and any unsaved form intact.
function watchService(area, source, receive, refresh) {
  function listen() {
    onSnapshot(source,{includeMetadataChanges:true},snap=>{
      if (snap.metadata.fromCache) return;
      receive(snap);
      if (missing.delete(area)) updateServiceNotice();
      refresh();
    },error=>{
      missing.set(area,{code:error.code || "unknown",busy:false,listen});
      receive(null);
      updateServiceNotice();
      refresh();
    });
  }
  listen();
}
function retryServices() {
  for (const service of missing.values()) {
    if (service.busy) continue;
    service.busy=true;
    service.listen();
  }
  updateServiceNotice();
}
const canRead = c => SCHEMA[c].read.includes(me.role);
const canWrite = c => SCHEMA[c].write.includes(me.role);
const find = (c, id) => indexes[c]?.get(id);
const nameOf = (c, id) => find(c, id)?.name ?? "Unknown";
let department = "", queueDay="", visitsOnline = false;
const model = () => ({ data, accounts, me, ops, requests,chartDays, nameOf, canRead, canWrite, policy, activity, department, missing,preview,queueDay:queueDay||today(),
  patientCode:id=>find("patients",id)?.hospitalId || "Pending ID",
  departmentName:a=>nameOf("departments",a.departmentId || find("doctors",a.doctorId)?.departmentId) });
const board = presenter(()=>me && policy && canWrite("appointments") && visitsOnline && (preview || auth.currentUser)
  ? projection(queueRows(model(),department)) : null,preview);

function toast(text, bad) {
  const t = $("#toast");
  t.textContent = text;
  t.className = bad ? "show bad" : "show";
  clearTimeout(t.timer);
  t.timer = setTimeout(() => t.className = "", 4000);
}
const fail = e => toast(e.code === "permission-denied" ? "Your role does not allow this action." : e.message, true);

// ---------- Sign in and live data ----------
if(!preview) onAuthStateChanged(auth, async user => {
  if (!user) {
    board.close();
    for (const modal of document.querySelectorAll("dialog[open]")) modal.close();
    document.body.classList.add("locked");
    return location.replace("index.html"+patientLink());
  }
  if (me) return;
  try {
    const profile = await getDoc(doc(db, "users", user.uid));
    if (!profile.exists() || !["admin", "staff", "receptionist", "cashier", "doctor"].includes(profile.data().role)) {
      sessionStorage.setItem("loginError", "This account has no role yet. Ask the administrator.");
      return signOut(auth);
    }
    me = profile.data();
    start();
    if (me.role==="admin" && user.emailVerified && user.email && me.email!==user.email) {
      saveEntity("users",user.uid,{email:user.email},"Verified sign-in email synced")
        .catch(()=>toast("Sign-in email verified. Staff directory sync failed. Check Firestore rules.",true));
    }
    onSnapshot(doc(db,"users",user.uid), live => {
      const next = live.data();
      if (!next || next.role !== me.role || next.doctorId !== me.doctorId) {
        document.body.classList.add("locked");
        signOut(auth);
      } else if (next.eventId!==me.eventId || next.name!==me.name) {
        me = next;
        showIdentity();
        if (["settings","dashboard"].includes(view) && $("#main").dataset.view) render();
      }
    }, () => signOut(auth));
  } catch (e) {
    console.error(e);
    sessionStorage.setItem("loginError", "Could not verify your account. Contact the administrator.");
    await signOut(auth); // stay locked and return to the login page
  }
});

function showIdentity() {
  const doctor=me.role==="doctor" && find("doctors",me.doctorId);
  $("#who").innerHTML = `${profileAvatar(me,doctor)}<div><strong translate="no">${esc(me.name || "Staff")}</strong><span>${roleName(me.role)}</span></div>`;
}
let installingDoctors=false;
async function ensureDoctors(manual=false) {
  if(preview || me.role!=="admin" || installingDoctors) return;
  installingDoctors=true;
  try {
    const {installDoctors}=await import("./roster.js");
    const count=await installDoctors(data,manual);
    if(count) toast("Doctors added · "+count);
    else if(manual) toast("All eight doctors are already in the directory.");
  } catch(error) {
    toast(error.code==="permission-denied"?"Could not add doctors. Check the published Firestore rules.":"Could not add doctors. Retry from Doctors.",true);
  } finally {installingDoctors=false;}
}

function start() {
  document.body.classList.remove("locked");
  // Sign out after 10 minutes without activity, in case someone leaves a computer open.
  let idle;
  const rest = () => {
    clearTimeout(idle);
    idle = setTimeout(() => {
      sessionStorage.setItem("loginError", "You were signed out after 10 minutes of inactivity.");
      signOut(auth);
    }, 10 * 60 * 1000);
  };
  if(!preview) {
    ["click", "keydown", "mousemove", "touchstart"].forEach(e => addEventListener(e, rest, { passive: true }));
    rest();
  }
  if (me.role === "doctor") {
    SCHEMA.appointments.title = "My appointments";
    if (!me.doctorId) toast("Your login is not linked to a doctor profile. Ask the administrator.", true);
  }
  showIdentity();
  nav = [["dashboard", "Dashboard", "layout-dashboard"],
    ...Object.keys(SCHEMA).filter(c => canRead(c) && (c !== "departments" || me.role === "admin"))
      .map(c => [c, SCHEMA[c].title, SCHEMA[c].icon])];
  if (canRead("bills")) nav.push(["reports", "Reports", "chart-column"]);
  if (me.role === "admin") nav.push(["accounts", "Staff accounts", "id-card"], ["backup", "Backup", "database-backup"]);
  if (canRead("appointments")) nav.push(["queue","Patient queue","list-ordered"]);
  if (me.role === "admin") nav.push(["activity","Activity log","history"]);
  if(me.role==="admin"){
    for(const [key,[title,symbol]] of Object.entries(units))nav.push([key,title,symbol]);
    nav.push(["requests","Booking requests","calendar-clock"]);
  }
  nav.push(["settings","Settings","settings"]);
  const groups = {
    Workspace: ["dashboard", "patients", "appointments", "queue", "records"],
    Care:["requests","lab","rx","bed"],
    Directory: ["doctors", "departments", "medicines"],
    Finance: ["bills","claim","reports"],
    Administration: ["accounts", "activity", "backup", "settings"]
  };
  $("#nav").innerHTML = Object.entries(groups).map(([group, keys]) => {
    const links = keys.map(key => nav.find(entry => entry[0] === key)).filter(Boolean);
    return links.length ? `<div class="group"><h2>${group}</h2>${links.map(([key, title, symbol]) =>
      `<a href="#${key}" title="${title}" aria-label="${title}">${icon(symbol)}<span>${title}</span></a>`).join("")}</div>` : "";
  }).join("");
  mobile.addEventListener("change", () => setMenu(false));
  setMenu(false);
  const waiting = new Set(Object.keys(SCHEMA).filter(canRead));
  $(".finder").disabled = true;
  const route = () => {
    let hash = location.hash.slice(1);
    if (patientLink() && canRead("patients")) {
      try { linkedPatient = decodeURIComponent(hash.slice(8)); } catch { linkedPatient = ""; }
      history.replaceState(null,"","#patients");
      hash = "patients";
    }
    view = nav.some(n => n[0] === hash) ? hash : "dashboard";
    page = 1;
    for (const link of $("#nav").querySelectorAll("a")) {
      if (link.hash === "#" + view) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    const title = nav.find(n => n[0] === view)[1];
    $("#title").textContent = title;
    document.title = title + " | Mogadishu Health Cluster";
    if (!waiting.size) render();
    window.scrollTo(0, 0);
  };
  if (preview) {
    waiting.clear();
    addEventListener("hashchange",route);
    route();
    return;
  }
  if (me.role === "admin") onSnapshot(collection(db, "users"), snap => {
    accounts = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    if (["activity","accounts","dashboard"].includes(view) && !waiting.size) render();
  }, fail);
  if(me.role==="admin"){
    const refresh=()=>{
      if(waiting.size)return;
      notify(model());
      if(Object.hasOwn(units,view)||view==="requests")render();
    };
    watchService("careOps",collection(db,"careOps"),snap=>{
      ops=snap?snap.docs.map(d=>({...d.data(),id:d.id})):null;
    },refresh);
    watchService("bookingRequests",dbQuery(collection(db,"bookingRequests"),where("status","==","Requested")),snap=>{
      requests=snap?snap.docs.map(d=>({...d.data(),id:d.id})):null;
    },refresh);
  }
  if (me.role==="admin") watchService("activity",dbQuery(collection(db,"activity"),orderBy("at","desc"),limit(100)),
    snap=>{activity=snap ? snap.docs.map(d=>d.data()) : [];},
    ()=>{if (!waiting.size && ["activity","dashboard"].includes(view)) render();});
  if (canRead("appointments")) watchService("settings",doc(db,"settings","queue"),snap=>{
    // Only a successful read of a missing policy uses the default.
    policy = snap ? snap.data()?.policy || "first" : null;
    board.send();
  },()=>{if (!waiting.size && ["queue","settings"].includes(view)) render();});
  if (waiting.has("medicines")) {
    waiting.delete("medicines");
    watchService("medicines",collection(db,"medicines"),snap=>{
      data.medicines = snap ? snap.docs.map(d=>({...d.data(),id:d.id})) : [];
      indexes.medicines = new Map(data.medicines.map(row=>[row.id,row]));
    },()=>{if(!waiting.size){notify(model());if(["medicines","dashboard"].includes(view))render();}});
  }
  let day = today();
  setInterval(()=>{
    if (today() !== day || (["dashboard","doctors"].includes(view) && !document.querySelector("dialog[open], #main :focus, #main details[open]"))) {
      if(day!==today()){queueDay="";board.send();}
      day = today();
      if (!waiting.size) render();
    }
  },60000);
  addEventListener("hashchange", route);
  route();
  let numberPatients=me.role==="admin";
  const rosterPending=new Set(me.role==="admin"?["doctors","departments"]:[]);
  for (const c of [...waiting]) {
    // Keep the query constraints in sync with the rules, including QR lookups.
    let source = collection(db,c);
    if (me.role==="doctor" && ["appointments","records","patients"].includes(c)) {
      if (!me.doctorId) {
        waiting.delete(c);
        continue;
      }
      source = dbQuery(source,c==="patients" ? where("assignedDoctors","array-contains",me.doctorId)
        : where("doctorId","==",me.doctorId));
    }
    onSnapshot(source, {includeMetadataChanges:c==="appointments" || c==="patients" || rosterPending.has(c)}, snap => {
      if (c==="appointments") visitsOnline=!snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
      data[c] = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      if(c==="departments" && department && !data[c].some(d=>d.id===department)) department="";
      if(["departments","appointments","doctors"].includes(c)) board.send();
      indexes[c] = new Map(data[c].map(row => [row.id, row]));
      if(c==="patients") {
        const pending=dialog.open && dialog.querySelector("[data-awaiting-id]")?.dataset.awaitingId;
        if(pending && find("patients",pending)?.hospitalId) viewPatient(pending);
        if(numberPatients && !snap.metadata.fromCache && !snap.metadata.hasPendingWrites) {
          numberPatients=false;
          actions.numberRegisters("",true).catch(fail);
        }
      }
      if(!snap.metadata.fromCache && !snap.metadata.hasPendingWrites && rosterPending.delete(c) && !rosterPending.size)
        ensureDoctors();
      if (c==="doctors" && me.role==="doctor") showIdentity();
      waiting.delete(c);
      if (!waiting.size) render();
    }, e => {
      if(c==="appointments") { visitsOnline=false; board.close(); }
      waiting.add(c);
      $(".finder").disabled = true;
      $("#main").setAttribute("aria-busy", "false");
      $("#main").innerHTML = empty(`Could not load ${esc(SCHEMA[c].title.toLowerCase())}`, "cloud-off",
        `<p>${esc(e.message)}</p><button data-act="retry">Try again</button>`);
      icons();
    });
  }
  icons();
}

// ---------- Navigation and workspace search ----------
function setMenu(open) {
  const drawer = mobile.matches && open;
  document.body.classList.toggle("menu", drawer);
  $(".page").inert = drawer;
  $("#sidebar").inert = mobile.matches && !drawer;
  $("#burger").setAttribute("aria-expanded", mobile.matches ? drawer : !document.body.classList.contains("compact-nav"));
  if (drawer) $(".side-head button").focus();
}
function toggleMenu() {
  if (!mobile.matches) document.body.classList.toggle("compact-nav");
  setMenu(!document.body.classList.contains("menu"));
  if (!document.body.classList.contains("menu")) $("#burger").focus();
}
function matches() {
  const q = $("#lookup").value.trim().toLowerCase();
  const hits = nav.filter(([, title]) => [title,window.mhcText(title)].join(" ").toLowerCase().includes(q))
    .map(([key, title, symbol]) => `<a href="#${key}">${icon(symbol)}${title}</a>`);
  if (q) for (const c of ["patients", "doctors"]) {
    const list = data[c].filter(row => `${row.name} ${row.phone || ""} ${row.hospitalId || ""}`.toLowerCase().includes(q)).slice(0, 6);
    for (const row of list) hits.push(`<button type="button" data-act="${c === "patients" ? "view" : "doctor"}" data-id="${esc(row.id)}">
      ${c==="doctors"?portrait(row):avatar(row.name)}${esc(row.name)}<small>${c === "patients" ? esc(row.hospitalId||"Pending ID") : "Doctor"}</small></button>`);
  }
  if(q)for(const c of ["appointments","records","bills"]){
    if(!canRead(c))continue;
    const found=data[c].filter(row=>[row.date,row.diagnosis,row.description,row.reason,model().patientCode(row.patientId)].some(v=>String(v||"").toLowerCase().includes(q))).slice(0,4);
    for(const row of found)hits.push(`<button type="button" data-act="${c==="bills"?"invoice":"view"}" data-id="${esc(c==="bills"?row.id:row.patientId)}">${icon(SCHEMA[c].icon)}${esc(nameOf("patients",row.patientId))}<small>${esc(SCHEMA[c].one)} · ${esc(row.date)}</small></button>`);
  }
  $("#matches").innerHTML = hits.join("") || empty("No matches found", "search-x");
  icons();
}
function openFinder() {
  if (!me || $(".finder").disabled || $("dialog[open]") || document.body.classList.contains("menu")) return;
  $("#lookup").value = "";
  matches();
  finder.showModal();
}
function showDoctor(id) {
  const doctor = find("doctors",id);
  if(doctor) open(esc(doctor.name),doctorProfile(doctor,model()));
}

function updateRows(reset = true) {
  page = renderRows(view, model(), reset ? 1 : page);
  icons();
}
function render() {
  const main = $("#main");
  main.setAttribute("aria-busy", "false");
  $(".finder").disabled = false;
  const context = model();
  notify(context);
  if(Object.hasOwn(units,view))main.innerHTML=unitPage(view,context);
  else if(view==="requests")main.innerHTML=missing.has("bookingRequests")?empty("Service unavailable"):bookingDesk(context);
  else if (view === "dashboard") main.innerHTML = dashboard(context, range);
  else if (view === "reports") main.innerHTML = reports(context,filters);
  else if (view === "queue") main.innerHTML = queuePage(context);
  else if (view === "activity") main.innerHTML = activityPanel(context);
  else if (view === "settings") main.innerHTML = settingsPage(context,preview?me.email:auth.currentUser.email);
  else if (view==="medicines" && !indexes.medicines) main.innerHTML = empty("Loading records…","loader");
  else if (missing.has(view)) main.innerHTML = empty("Service unavailable","cloud-off");
  else if (view === "backup") {
    if (!$("#restore")) main.innerHTML = backup();
  } else {
    if (main.dataset.view !== view || !$("#list")) {
      main.innerHTML = directory(view, context);
      page = 1;
    } else if (view === "bills") $("#totals").innerHTML = totals(data.bills);
    if (view==="medicines") $("#stock-totals").innerHTML = inventoryStats(data.medicines);
    if (view==="doctors" && $("#filter")) {
      const select = $("#filter");
      const selected = select.value;
      const options = [...new Set(data.doctors.map(d=>d.specialty))].sort().map(s=>{
        const option = new Option(s,s);
        option.translate = false;
        return option;
      });
      select.replaceChildren(select.options[0],...options);
      select.value = [...select.options].some(o=>o.value===selected)?selected:"";
    }
    page = renderRows(view, context, page);
  }
  main.dataset.view = view;
  if (linkedPatient) { const id = linkedPatient; linkedPatient=""; viewPatient(id); }
  icons();
}

// ---------- Dialogs and forms ----------
function open(title, body, onSave) {
  if (dialog.open) dialog.close();
  dialog.className = onSave ? "editor" : "details";
  dialog.innerHTML = `<form>
    <div class="dialog-head"><h2 id="dialog-title">${title}</h2>${button("close", "", "x", "Close")}</div>
    <div class="dialog-body"><div class="${onSave ? "form-grid" : "detail-content"}">${body}</div>
    <p class="error" role="alert"></p></div><menu>
    <button type="button" data-act="close">${onSave ? "Cancel" : "Close"}</button>
    ${onSave ? '<button type="submit" class="primary">Save</button>' : ""}</menu></form>`;
  dialog.querySelector("form").onsubmit = async e => {
    e.preventDefault();
    if (!onSave) return;
    const form = e.target;
    const save = form.querySelector("menu .primary");
    if (save.disabled) return;
    save.disabled = true;
    save.textContent = "Saving…";
    form.querySelector(".error").textContent = "";
    try {
      const result=await onSave(Object.fromEntries(new FormData(form)));
      if (form.isConnected) dialog.close();
      toast(typeof result==="string"?result:"Saved");
    } catch (err) {
      if (!form.isConnected || !dialog.open) return fail(err);
      const error = form.querySelector(".error");
      error.textContent = err.code==="permission-denied"?"Access denied. Ask an administrator to check your role and the published Firestore rules.":err.message;
      error.scrollIntoView({ block: "nearest" });
      save.disabled = false;
      save.textContent = "Save";
    }
  };
  if (onSave) dialog.querySelector("input, select, textarea")?.setAttribute("autofocus", "");
  dialog.showModal();
  icons();
}

function input(field, value) {
  const attrs = `name="${field.key}" ${field.optional ? "" : "required"}`;
  if (field.type === "textarea") return `<textarea ${attrs} rows="3">${esc(value)}</textarea>`;
  if (field.type === "ref" || field.type === "select") {
    const options = field.type === "ref" ? data[field.to].filter(x=>!x.archived || x.id===value).map(x => [x.id,
      field.to==="patients" ? (x.hospitalId||"Pending ID")+" · "+x.name : x.name]).sort((a, b) => String(a[1]).localeCompare(b[1])) : field.options.map(o => [o, o]);
    return `<select ${attrs}><option value="">Choose…</option>${options.map(([v, t]) =>
      `<option ${field.type==="ref"?'translate="no"':""} value="${esc(v)}" ${v === value ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
  }
  const limits = ["quantity","threshold"].includes(field.key)?'min="0" step="1"':field.key === "age" ? `min="0" max="130" step="1"` : field.key === "total" ? `min="0.01" step="0.01"` : "";
  return `<input ${attrs} type="${field.type}" ${limits} value="${esc(value)}">`;
}

function edit(c, id, initial = {}) {
  if (!canWrite(c)) return;
  const old = id ? find(c, id) : {};
  if (!old) return toast("This entry is no longer available.", true);
  const defaults = { date: today(), status: "Scheduled", blood: "Unknown", ...initial };
  let body = SCHEMA[c].fields.map(f => {
    if (c==="records" && me.role==="doctor" && (f.key==="doctorId" || (id && f.key==="patientId"))) {
      const value = f.key==="doctorId" ? me.doctorId : old.patientId;
      return `<label>${f.label}<input readonly value="${esc(nameOf(f.to,value))}">
        <input type="hidden" name="${f.key}" value="${esc(value)}"></label>`;
    }
    if (c==="appointments" && f.key==="doctorId") return `<label>Department<select id="booking-department">
      <option value="">All departments</option>${data.departments.map(d=>`<option translate="no" value="${esc(d.id)}">${esc(d.name)}</option>`).join("")}
      </select></label><label>Doctor${input(f,old.doctorId ?? defaults.doctorId ?? "")}</label>`;
    if (c==="appointments" && !id && f.key==="status") return '<label>Status<select name="status"><option value="Scheduled">Scheduled</option></select></label>';
    if (c==="appointments" && f.key==="time") return '<label>Time<select name="time" required></select></label><div class="wide" id="slot-help"></div>';
    return `<label>${f.label}${input(f, old[f.key] ?? defaults[f.key] ?? "")}</label>`;
  }).join("");
  if(c==="doctors") body += doctorFields(old,data.doctors.length);
  if(["doctors","patients"].includes(c)) body+=`<label class="wide clear-photo"><input type="checkbox" name="verifyPhone"
    ${old.approvedPhone && old.approvedPhone===dialNumber(old.phone)?"checked":""}>Verified for calls and WhatsApp</label>`;
  if(c==="appointments") body=`<div class="booking-summary wide"><strong id="visit-code"></strong><span id="patient-code"></span></div>`+body;
  if(c==="patients") body=`<div class="booking-summary wide"><strong>Patient ID</strong><span>${esc(old.hospitalId || (id?"Pending ID":"Assigned on save"))}</span></div>`+body;
  open(`${id ? "Edit" : "Add"} ${SCHEMA[c].one}`, body, async values => {
    for (const f of SCHEMA[c].fields) {
      values[f.key] = values[f.key].trim();
      if (!values[f.key] && !f.optional) throw new Error(`Enter ${f.label.toLowerCase()}.`);
      if (f.type === "number") values[f.key] = Number(values[f.key]);
    }
    if (c === "appointments") {
      if(defaults.requestId && (values.patientId!==defaults.patientId || !requests.some(r=>r.id===defaults.requestId)))throw Error("Reopen the requested patient before booking.");
      const no=await saveVisit(model(),id,values,"save",old);
      if(defaults.requestId)await deleteDoc(doc(db,"bookingRequests",defaults.requestId)).catch(()=>toast("Booked. Dismiss the request manually.",true));
      return `${id?"Appointment updated":"Appointment booked"} · No. ${no} · ${values.date} · ${values.time} EAT`;
    }
    if(["patients","doctors"].includes(c)){
      values.approvedPhone=values.verifyPhone ? dialNumber(values.phone) : "";
      if(values.verifyPhone && !values.approvedPhone) throw Error("Enter a valid Somali or international phone number.");
      delete values.verifyPhone;
    }
    if (c === "doctors") await doctorValues(values);
    if (c === "patients" && !id) Object.assign(values,{registered:today(),createdAt:serverTimestamp()});
    if (c === "medicines") {
      validateStock(values);
      if (id) delete values.quantity;
    }
    if (c === "bills") {
      if (values.total < (old.paid || 0)) throw new Error("Total cannot be less than the amount already paid.");
      if (!id) Object.assign(values, { paid: 0, payments: [] });
    }
    if(c==="records" && me.role==="doctor" && !id) {
      const assigned=data.appointments.find(a=>a.patientId===values.patientId && a.status!=="Cancelled" && a.doctorId===me.doctorId);
      if (!assigned) throw Error("Select an assigned patient.");
      values.appointmentId=assigned.id;
    }
    const registered=await saveEntity(c,id,values);
    if(c==="patients" && !id) return "Patient registered · "+registered;
  });
  if(["patients","doctors"].includes(c)) $("#dialog [name=phone]").oninput=()=>{$("#dialog [name=verifyPhone]").checked=false;};
  if(c==="appointments") setupSlots(old,model());
  if(c==="doctors") setupPortraitPicker();
  if(c==="medicines" && id) $("#dialog [name=quantity]").readOnly = true;
}

function pay(id) {
  const bill = find("bills", id);
  const balance = (bill.total - bill.paid).toFixed(2);
  open("Record payment", `<p class="balance">${esc(nameOf("patients", bill.patientId))} · Balance due <b>${money(balance)}</b></p>
    <label>Amount<input name="amount" type="number" min="0.01" max="${balance}" step="0.01" required></label>
    <label>Method<select name="method">${METHODS.map(m => `<option value="${m}">${m}</option>`).join("")}</select></label>`,
    ({amount,method})=>recordPayment(id,Number(amount),method));
}

// Creates the login and its role profile together, keeping the admin signed in.
async function addAccount(email, password, profile) {
  await setPersistence(signupAuth, inMemoryPersistence);
  const { user } = await createUserWithEmailAndPassword(signupAuth, email.trim(), password);
  try {
    await saveEntity("users",user.uid,{...profile,email:email.trim()},"Login created",true);
  } catch (e) {
    await deleteUser(user); // do not leave a login without a role
    throw e;
  } finally {
    await signOut(signupAuth);
  }
}
const loginFields = `<label>Email<input name="email" type="email" required autocomplete="off"></label>
  <label>Temporary password (8+ characters)<input name="password" type="password" minlength="8" required autocomplete="new-password"></label>`;
const hasLogin = id => accounts.some(a => a.doctorId === id);

function createLogin() {
  const free = data.doctors.filter(d => !hasLogin(d.id));
  if (!free.length) return toast("Every doctor already has a login.", true);
  open("Create doctor login", `<label>Doctor profile<select name="doctorId" required><option value="">Choose…</option>
    ${free.map(d => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join("")}</select></label>${loginFields}`,
    async ({ doctorId, email, password }) => {
      if (hasLogin(doctorId)) throw new Error("This doctor already has a login.");
      await addAccount(email, password, { name: find("doctors", doctorId).name, role: "doctor", doctorId });
    });
}

function createStaff() {
  open("Add staff login", `<label>Full name<input name="name" required></label>
    <label>Role<select name="role"><option value="receptionist">Receptionist</option><option value="cashier">Cashier</option>
    <option value="staff">Staff</option></select></label>${loginFields}`,
    ({ name, role, email, password }) => {
      if (!name.trim()) throw new Error("Enter the name.");
      return addAccount(email, password, { name: name.trim(), role });
    });
}

async function revoke(id) {
  if (!await ask("Remove this person's access?")) return;
  await saveEntity("users",id,null,"Access removed");
  toast("Access removed");
}

function viewPatient(id) {
  const linked=/^(A[1-9]\d{2,})~(.+)$/.exec(id);
  if(linked){
    if(find("patients",linked[2])?.hospitalId!==linked[1]) return toast("Patient ID does not match this card.",true);
    id=linked[2];
  }
  const p = find("patients", id);
  if (!p) return toast("Patient no longer available.", true);
  if(!preview)logEvent("Profile viewed",doc(db,"patients",id)).catch(fail);
  open(esc(p.name),patientDetail(p,model()));
}

function receipt(id) {
  const b = find("bills", id);
  open("Payment receipt", `<div class="receipt-head">${brand}<div><strong>#${esc(shortId(id))}</strong><br>${dateLabel(b.date)}</div></div>
    <dl><div><dt>Patient</dt><dd>${esc(model().patientCode(b.patientId))} · ${esc(nameOf("patients", b.patientId))}</dd></div>
      <div><dt>Service</dt><dd>${esc(b.description)}</dd></div></dl>
    ${table(["Payment date", "Method", "Amount"], (b.payments || []).map(p => [dateLabel(p.date), esc(p.method), money(p.amount)]),
      empty("No payments yet", "receipt"))}
    <div class="receipt-total"><div>Total <b>${money(b.total)}</b></div><div>Paid <b>${money(b.paid)}</b></div>
      <div>Balance <b>${money(b.total - b.paid)}</b></div></div>
    <button type="button" class="primary noprint" data-act="print">${icon("printer")}Print receipt</button>`);
}

async function remove(c, id) {
  const [key, others] = LINKS[c] || ["", []];
  if(ops?.some(r=>r.patientId===id || r.recordId===id || r.doctorId===id || r.batchId===id || r.billId===id || r.history.some(h=>h.patientId===id)))return toast("This record has linked care history. Keep or archive it.",true);
  const used = others.find(o => data[o].some(x => x[key] === id));
  if (used) return toast(`Cannot delete: it is still used in ${SCHEMA[used].title.toLowerCase()}.`, true);
  if (!await ask(`Delete this ${SCHEMA[c].one}? This cannot be undone.`)) return;
  if (c==="appointments") await saveVisit(model(),id,null,"delete");
  else await saveEntity(c,id,null,"Deleted");
  toast("Deleted");
}

// ---------- Backup and restore ----------
async function restore(source,samples=false) {
  if(!source || typeof source!=="object" || Array.isArray(source))throw Error("Invalid backup.");
  const keys=new Set();
  const all = Object.keys(SCHEMA).flatMap(c => {
    const list = source?.[c] ?? [];
    if (!Array.isArray(list) || list.some(x => typeof x?.id !== "string" || !x.id || x.id.includes("/")))
      throw new Error(`The file has invalid ${c} data.`);
    return list.map(x => {
      const key=c+"/"+x.id;
      if(keys.has(key))throw Error("Duplicate record in "+c+".");
      keys.add(key);
      return [c,x];
    });
  });
  if (!all.length) throw new Error("The file has no hospital records.");
  // Validate duplicate appointments before writing. Let Firestore arbitrate races.
  const seen = new Set();
  for (const a of source.appointments || []) {
    const key = slotKey(a);
    if (key && seen.has(key)) throw Error("Duplicate appointment in backup.");
    if (key) seen.add(key);
  }
  for (const [c,row] of all) {
    for(const f of SCHEMA[c].fields.filter(f=>f.to)){
      if(row[f.key] && !keys.has(f.to+"/"+row[f.key]) && !find(f.to,row[f.key]))throw Error("Missing reference in "+c+".");
    }
    if(c==="bills" && (!Number.isFinite(row.total)||!Number.isFinite(row.paid)||row.paid<0||row.paid>row.total||
      (row.payments||[]).reduce((n,p)=>n+Math.round(p.amount*100),0)!==Math.round(row.paid*100)))throw Error("Payment totals do not match.");
    if(c==="medicines")validateStock(row);
    const prior=find(c,row.id);
    if(samples && prior && !prior.demo) throw Error("A sample ID is in use. Open the read-only demo instead.");
    if(c==="patients" && row.hospitalId && prior?.hospitalId!==row.hospitalId) throw Error("A numbered backup needs a matching patient register.");
    if(c==="appointments" && row.dayNumber!=null && (prior?.dayNumber!==row.dayNumber || prior?.date!==row.date))
      throw Error("A numbered backup needs a matching appointment register.");
  }
  let saved=0;
  for (const [c,{id,...fields}] of all) {
    const prior=find(c,id);
    if(samples && prior){
      if(c!=="doctors" || !["Dr. Amina Warsame","Dr. Yusuf Ali","Dr. Hodan Farah"].includes(prior.name)) continue;
      await saveEntity("doctors",id,fields,"Sample profile updated");
      saved++;continue;
    }
    if (c === "appointments") await saveVisit(model(),id,fields,"restore");
    else await saveEntity(c,id,fields,"Restored",true);
    saved++;
  }
  toast(`${saved} entries saved`);
}

// ---------- Events ----------
function changePage(step) {
  page += step;
  updateRows(false);
  $("#list").scrollIntoView({ block: "start" });
  const target = $(step > 0 ? '[data-act="next"]' : '[data-act="prev"]');
  (target.disabled ? $(".pager button:enabled") : target)?.focus({ preventScroll: true });
}
const archive=archiveActions({open,model,edit,restore,log:()=>logEvent("Backup exported",doc(db,"settings","backup"))});
const actions = {
  ...taskActions({model,open,find,toast,ask}),
  brief:()=>localBrief(model(),open),
  alerts:()=>open("Operational alerts",inbox(model())),
  scheduleRequest:id=>{
    const r=requests?.find(r=>r.id===id);
    if(me.role==="admin"&&r)edit("appointments",null,{date:r.date,patientId:r.patientId,requestId:id});
  },
  closeRequest:async id=>{
    if(me.role==="admin"&&requests?.some(r=>r.id===id)&&await ask("Dismiss this request?"))await deleteDoc(doc(db,"bookingRequests",id));
  },
  sharePatient:async id=>{
    if(me.role!=="admin") return;
    const selected=find("patients",id);
    if(!selected?.hospitalId) return toast("Patient ID unavailable.",true);
    if(!preview && !await ask(`Share ${selected.name} (${selected.hospitalId}) with their consent? Anyone with this QR can view the record without login for 10 minutes.`)) return;
    if(find("patients",id)?.hospitalId!==selected.hospitalId) return toast("Patient ID changed. Please try again.",true);
    const {showPatientQR}=await import("./share.js");
    await showPatientQR(id,model(),open);
  },
  restoreDoctors:async()=>{if(me.role==="admin" && await ask("Add missing profiles from the eight-doctor directory? Existing profiles will be kept.")) await ensureDoctors(true);},
  retryServices,
  scan:()=>{if(canRead("patients")) scanPatient(open,viewPatient);},
  board:()=>{if(canWrite("appointments")) board.launch();},
  ...(preview?{
    card:id=>open("Staff only · Sign-in required",patientCard(find("patients",id))),
    prescription:id=>open("Prescription",prescription(find("records",id),model())),
    invoice:id=>open("Invoice",invoice(find("bills",id),model())),
    layout:id=>togglePreview("layout",id),archiveTab:id=>togglePreview("archiveTab",id)
  }:workspaceActions({model,find,open,ask,edit,toast,updateRows})),
  profile: showDoctor, resetReport:()=>{filters=defaultReport();render();},
  add: () => edit(view), edit: id => edit(view, id), quick: c => edit(c), delete: id => remove(view, id),
  view: viewPatient, account: createLogin, staff: createStaff, revoke, pay, receipt, export:()=>{if(!indexes.medicines)return toast("Loading inventory.",true);archive.backup();},
  close: () => dialog.close(), print: () => window.print(), retry: () => location.reload(),
  sample: async () => (await ask("Import fictional records into Firestore? This uses permanent IDs. Existing sample doctors may be updated.")) && restore(sampleData(),true),
  logout: () => preview ? location.replace("index.html") : signOut(auth), menu: toggleMenu, find: openFinder, dismiss: () => finder.close(), doctor: showDoctor,
  prev: () => changePage(-1), next: () => changePage(1),
  clear: () => {
    for (const field of document.querySelectorAll(".toolbar input, .toolbar select")) field.value = field.id==="sort-order"?"new":"";
    updateRows();
    $("#search").focus();
  }
};

document.addEventListener("click", async e => {
  if(e.target.closest("#dialog a.notice-link"))dialog.close();
  if (e.target.closest("#sidebar a") && mobile.matches) toggleMenu();
  if (e.target.closest(".skip")) {
    e.preventDefault();
    $("#main").focus();
  }
  if (e.target.closest("#matches a, #matches button")) finder.close();
  const el = e.target.closest("[data-act]");
  if (!el) return;
  if (el.dataset.busy || (preview && !previewActions.has(el.dataset.act))) return;
  el.dataset.busy="true";
  try { await actions[el.dataset.act](el.dataset.id); } catch (err) { fail(err); }
  finally { delete el.dataset.busy; }
});
document.addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    openFinder();
  }
  if (e.key === "Escape" && document.body.classList.contains("menu")) toggleMenu();
  if (e.target.id === "lookup" && e.key === "Enter") $("#matches :is(a, button)")?.click();
});
for(const event of ["pointerover","focusin","click"])document.addEventListener(event,e=>{
  const point=e.target.closest("[data-point]");
  if(point)point.closest(".growth").querySelector("output").textContent=point.dataset.point;
});
document.addEventListener("input", e => {
  if (e.target.id === "search") updateRows();
  if (e.target.id === "lookup") matches();
});
document.addEventListener("change", async e => {
  const el = e.target;
  try {
    if(el.id==="chart-days"){chartDays=Number(el.value);render();$("#chart-days").focus();}
    if(el.id==="queue-date") {queueDay=el.value===today()?"":el.value;render();board.send();}
    if (el.id==="queue-department") {
      department=el.value;
      render();
      board.send();
      $("#queue-department").focus({preventScroll:true});
    }
    if (["filter","date-filter","sort-order"].includes(el.id)) updateRows();
    if (el.id === "range") {
      range = el.value;
      render();
      $("#range").focus({ preventScroll: true });
    }
    if(preview) return;
    if (el.dataset.status) {
      el.disabled = true;
      await saveVisit(model(),el.dataset.status,{status:el.value});
    }
    if (el.id === "restore" && el.files[0] && await ask("Restore this backup? Matching record IDs will be overwritten.")) {
      el.disabled = true;
      await archive.readFile(JSON.parse(await el.files[0].text()));
    }
  } catch (err) {
    if (el.dataset.status && view === "appointments") updateRows(false);
    fail(err);
  } finally {
    if (el.id === "restore") el.value = "";
    el.disabled = false;
  }
});
document.addEventListener("submit",e=>{
  if(e.target.id==="counted"){
    e.preventDefault();
    const diff=Math.round(Number(e.target.elements.actual.value)*100)-Number(e.target.dataset.cents);
    e.target.querySelector("output").textContent=diff?"Difference · "+money(diff/100):"Totals match";
    return;
  }
  if(e.target.id!=="report-filters") return;
  e.preventDefault();
  const values=Object.fromEntries(new FormData(e.target));
  if(values.to && values.from>values.to) return toast("End date must follow start date.",true);
  filters=values;
  render();
});
function togglePreview(name,id) {
  document.querySelectorAll(`[data-act="${name}"]`).forEach(b=>b.setAttribute("aria-pressed",b.dataset.id===id));
  updateRows();
}
const previewActions=new Set(["brief","alerts","inspectTask","sharePatient","scan","card","view","profile","doctor","prescription","invoice","receipt","layout","archiveTab","board","resetReport","close","print","logout","menu","find","dismiss","prev","next","clear"]);
if(preview) {
  const sample=previewData();
  Object.assign(data,sample.data);
  accounts=sample.accounts;activity=sample.activity;me=accounts[0];policy="first";visitsOnline=true;
  for(const [key,rows] of Object.entries(data)) indexes[key]=new Map(rows.map(row=>[row.id,row]));
  document.body.classList.add("preview");
  $("#demo-notice").hidden=false;
  $(".side-foot button span").textContent="Exit demo";
  const lockPreview=()=>{
    for(const b of document.querySelectorAll("[data-act]")) if(!previewActions.has(b.dataset.act)) b.hidden=true;
    for(const input of document.querySelectorAll("[data-status], #restore")) input.disabled=true;
    $("#restore")?.closest("label")?.setAttribute("hidden","");
  };
  new MutationObserver(lockPreview).observe(document.body,{childList:true,subtree:true});
  start();
  lockPreview();
}
window.appReady = true;
