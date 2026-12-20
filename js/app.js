import {hospitalById,emblem,demoFor} from "./hospitals.js";
import {connectDashboard} from "./dashboard.js";
import {availability} from "./care.js";
import {roomList,showRoom,filterRooms,patientRoom} from "./consultation.js";
import {extra,journey,team,cashdesk,network,employee,sites,options} from "./hub.js";
const params=new URLSearchParams(location.search);
let hospital=hospitalById(params.get("hospital")||"mhc");
if(!hospital || hospital.id!=="mhc" || params.has("demo")){location.replace("index.html");await new Promise(()=>{});}
const preview=false;
const {teamActions}=preview?{}:await import("./team-actions.js");
import {compose} from "./messages.js";
import {comingSoon,isPaused} from "./coming-soon.js";
import {units,unitPage,taskActions,demoOps} from "./units.js";
import {notify,inbox,localBrief} from "./insights.js";
import {archiveActions} from "./vault.js";
// The public preview loads only local UI modules and fictional fixtures.

const { auth, db, signupAuth, membership, facility, suffix } = preview ? {} : await import("./firebase.js");
if(facility)hospital=facility;
const { onAuthStateChanged, signOut, createUserWithEmailAndPassword, deleteUser, setPersistence, inMemoryPersistence } =
  preview ? {} : await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js");
const { collection, doc, getDoc, onSnapshot, orderBy, limit, query:dbQuery, where, serverTimestamp } =
  preview ? {} : await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");
import { SCHEMA, LINKS, METHODS, roleGroup } from "./schema.js";
import { previewData } from "./sample.js";

import { heading,action,$, esc, money, today, dateLabel, avatar, roleName, icons, icon, button, table, empty, brand, badge } from "./ui.js";
import { dashboard, reports, backup, totals } from "./overview.js";
import { directory, renderRows } from "./directory.js";

const { declineBooking,saveEntity,saveVisit,recordPayment,logEvent } = preview ? {} : await import("./operations.js");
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
addEventListener("pagehide",()=>document.body.classList.add("locked"));
addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
let me, view = "dashboard", accounts = [], nav = [], page = 1, range = "next";
let linkedPatient = "", policy = null, activity = [];
const defaultReport = () => ({from:"",to:"",search:""});
let filters = defaultReport();
const missing = new Map();
let ops=preview?demoOps():null,chartDays=7;
let requests=[];
const serviceLabels = {onlineRequests:"Booking requests",careOps:"Care operations",activity:"Activity log",settings:"Queue priority",medicines:"Inventory"};
let verify="";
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
    return `<li><b>${esc(serviceLabels[area]||area)}</b> <code translate="no">(${esc(code)})</code> ${help}</li>`;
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
let department = "", queueDay="", visitsOnline = false, boardNames=preview;
const model = () => ({ hospital,extra,uid:preview?hospital.id+"-"+me.id:auth.currentUser?.uid,data, accounts, requests, me, ops, boardNames, chartDays, nameOf, canRead, canWrite, policy, activity, department, missing,preview,queueDay:queueDay||today(),
  patientCode:id=>find("patients",id)?.hospitalId || "Pending ID",
  departmentName:a=>nameOf("departments",a.departmentId || find("doctors",a.doctorId)?.departmentId) });
const board = presenter(()=>me && policy && canWrite("appointments") && visitsOnline && (preview || auth.currentUser)
  ? projection(queueRows({...model(),queueDay:today()},department),boardNames?data.patients:[]) : null,preview);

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
    return location.replace("staff.html"+suffix+(location.hash.startsWith("#verify/")?location.hash:patientLink()));
  }
  if (me) return;
  try {
    const roleRef=await membership(user);
    const profile = await getDoc(roleRef);
    if (!profile.exists() || profile.data().superAdmin || !roleGroup(profile.data().role)) {
      sessionStorage.setItem("loginError", "This account has no role yet. Ask the administrator.");
      return signOut(auth);
    }
    me = profile.data();
    start();
    if (me.role==="admin" && !me.hospitalSuper && user.emailVerified && user.email && me.email!==user.email) {
      saveEntity("users",user.uid,{email:user.email},"Verified sign-in email synced")
        .catch(()=>toast("Sign-in email verified. Staff directory sync failed. Check Firestore rules.",true));
    }
    onSnapshot(roleRef, live => {
      const next = live.data();
      if (!next || next.superAdmin || next.hospitalSuper !== me.hospitalSuper || (next.hospitalSuper && next.email !== user.email) || next.role !== me.role || next.doctorId !== me.doctorId) {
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
  $("#who").innerHTML = `${profileAvatar(me,doctor)}<div><strong translate="no">${esc(me.name || "Staff")}</strong><span>${roleName(me.role,me.hospitalSuper)}</span></div>`;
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
  if(canWrite("appointments")) nav.push(["requests","Booking requests","calendar-clock"]);
  if (canRead("bills")) nav.push(["reports", "Reports", "chart-column"]);
  if (me.role === "admin") nav.push(["accounts", "Staff accounts", "id-card"], ["backup", "Backup", "database-backup"]);
  if (canRead("appointments")) nav.push(["queue","Patient queue","list-ordered"]);
  if (me.role === "admin") nav.push(["activity","Activity log","history"]);
  if(me.role==="admin"){
    for(const [key,[title,symbol]] of Object.entries(units))nav.push([key,title,symbol]);
  }
  if(canWrite("records"))nav.push(["consultation","Consultation room","stethoscope"]);
  nav.push(["journey","Visit flow","route"],["team","Team","contact"]);
  if(canRead("bills"))nav.push(["cashdesk","Cash desk","wallet"]);
  if(me.role==="admin")nav.push(["network","Hospital network","building-2"]);
  nav.push(["settings","Settings","settings"]);
  const groups = {
    Workspace: ["dashboard","consultation","journey", "patients", "appointments", "requests", "queue", "records"],
    Directory: ["doctors", "departments", "rx", "medicines"],
    Finance: ["bills","cashdesk","claim","reports"],
    Administration: ["team","network","accounts", "activity", "backup", "settings"]
  };
  const brand=$("#sidebar .brand");
  const site=facility||hospital;
  if(site){
    const label=document.createElement("span");
    label.className="site-name";
    label.translate=false;
    label.textContent=site.name;
    const mark=document.createElement("img");
    mark.alt="";
    mark.src=site.logo||"images/daryeel.svg";
    brand.replaceChildren(mark,label);
    brand.title=site.name;
    brand.setAttribute("aria-label",site.name);
  }
  $("#nav").innerHTML = Object.entries(groups).map(([group, keys]) => {
    const links = keys.map(key => nav.find(entry => entry[0] === key)).filter(Boolean);
    return links.length ? `<div class="group"><h2>${group}</h2>${links.map(([key, title, symbol]) =>
      `<a href="#${key}" title="${title}" aria-label="${title}">${icon(symbol)}<span>${title}</span></a>`).join("")}</div>` : "";
  }).join("");
  if(me.hospitalSuper && site?.id!=="erdogan"){
    const link=document.createElement("a");
    link.href="hospitals.html";
    link.title="Switch hospital";
    link.setAttribute("aria-label",link.title);
    link.innerHTML=icon("arrow-left-right")+"<span>Switch hospital</span>";
    link.onclick=e=>{
      e.preventDefault();
      if(dialog.open)return;
      board.close();
      document.body.classList.add("locked");
      location.replace(link.href);
    };
    $("#nav .group").prepend(link);
  }
  mobile.addEventListener("change", () => setMenu(false));
  setMenu(false);
  const waiting = new Set(Object.keys(SCHEMA).filter(canRead));
  $(".finder").disabled = true;
  const route = () => {
    let hash = location.hash.slice(1);
    if(hash.startsWith("verify/")){verify=hash;hash=canRead("records")?"records":"dashboard";history.replaceState(null,"","#"+hash);}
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
    document.title = title+" | "+hospital.name+" · DaryeelHub";
    if (!waiting.size) render();
    window.scrollTo(0, 0);
  };
  if (preview) {
    waiting.clear();
    addEventListener("hashchange",route);
    route();
    return;
  }
  const admin=me.role==="admin",uid=auth.currentUser.uid;
  function attachDays(){
    for(const d of data.doctors)Object.defineProperty(d,"closedDays",{configurable:true,value:extra.closures.filter(c=>c.doctorId===d.id).map(c=>c.date)});
  }
  const sources=[...(canWrite("appointments")?["paymentState"]:[]),"attendance","branches","closures",...(canRead("appointments")?["vitals"]:[]),
    ...(canRead("bills")?["shifts"]:[]),...(me.role==="cashier"?["visitIndex"]:[]),
    ...(admin||me.role==="doctor"?["leaveRequests"]:[]),...(admin?["expenses","access","ratings"]:[])];
  for(const key of sources){
    let source=collection(db,key);
    if(!admin && ["attendance","shifts"].includes(key))source=dbQuery(source,where("actor","==",uid));
    if(me.role==="doctor" && ["vitals","leaveRequests"].includes(key))source=dbQuery(source,where("doctorId","==",me.doctorId||""));
    watchService(key,source,snap=>{
      extra[key]=snap?snap.docs.map(d=>({...d.data(),id:d.id})):[];
      if(key==="closures"){attachDays();$("#slot-help")?.refresh?.();}
    },()=>{if(!waiting.size && ["journey","dashboard","team","network","cashdesk","queue","doctors"].includes(view))render();});
  }
  watchService("identity",doc(db,"settings","identity"),snap=>{
    extra.identity=snap?.data()||{};
    const {name,accent}=extra.identity;
    if(/^#[0-9a-f]{6}$/i.test(accent))document.documentElement.style.setProperty("--blue",accent);
    const label=$("#sidebar .site-name");
    if(label){
      label.textContent=name||facility?.name||hospital?.name;
      label.parentElement.title=label.textContent;
      label.parentElement.setAttribute("aria-label",label.textContent);
    }
  },()=>{if(!waiting.size && view==="network")render();});
  if (me.role === "admin") onSnapshot(collection(db, "users"), snap => {
    accounts = snap.docs.filter(d=>!d.data().superAdmin).map(d => ({ ...d.data(), id: d.id }));
    if (["activity","accounts","dashboard","team","cashdesk"].includes(view) && !waiting.size) render();
  }, fail);
  if(me.role==="admin"){
    const refresh=()=>{
      if(waiting.size)return;
      notify(model());
      if(Object.hasOwn(units,view))render();
    };
    watchService("careOps",collection(db,"careOps"),snap=>{
      ops=snap?snap.docs.map(d=>({...d.data(),id:d.id})):null;
    },refresh);
  }
  if (me.role==="admin") watchService("activity",dbQuery(collection(db,"activity"),orderBy("at","desc"),limit(100)),
    snap=>{activity=snap ? snap.docs.map(d=>d.data()) : [];},
    ()=>{if (!waiting.size && ["activity","dashboard"].includes(view)) render();});
  if(canWrite("appointments")) watchService("onlineRequests",dbQuery(collection(db,"onlineRequests"),where("status","==","Pending")),snap=>{
    requests=snap?snap.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>a.start-b.start):[];
  },()=>{if(!waiting.size){notify(model());if(view==="requests"||view==="dashboard")render();}});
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
  let day = today(),stopBusy;
  function watchBusy(){
    if(canWrite("appointments"))return;
    stopBusy?.();extra.busyToday=null;
    stopBusy=onSnapshot(dbQuery(collection(db,"onlineBusy"),where("date","==",day)),{includeMetadataChanges:true},s=>{
      extra.busyToday=s.metadata.fromCache?null:s.docs.map(row=>row.data());
      if(!waiting.size)refreshDuty();
    },()=>{extra.busyToday=null;refreshDuty();});
  }
  function refreshDuty(){
    for(const el of document.querySelectorAll("[data-duty]")){
      const d=find("doctors",el.dataset.duty);
      if(d)el.outerHTML=availability(d,model());
    }
  }
  watchBusy();
  setInterval(()=>{
    if(day!==today()){day=today();watchBusy();queueDay="";boardNames=preview;board.send();if(!waiting.size)render();}
    refreshDuty();
    if (!waiting.size && ["dashboard","doctors"].includes(view) && !document.querySelector("dialog[open], #main :focus, #main details[open]"))render();
  },60000);
  addEventListener("hashchange", route);
  route();
  let numberPatients=me.role==="admin";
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
    onSnapshot(source, {includeMetadataChanges:c==="appointments" || c==="patients"}, snap => {
      if (c==="appointments") visitsOnline=!snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
      data[c] = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      if(c==="doctors")attachDays();
      if(c==="departments" && department && !data[c].some(d=>d.id===department)) department="";
      if(["patients","departments","appointments","doctors"].includes(c)) board.send();
      if(dialog.open && ["doctors","appointments"].includes(c)) $("#slot-help")?.refresh?.();
      indexes[c] = new Map(data[c].map(row => [row.id, row]));
      if(c==="patients") {
        const pending=dialog.open && dialog.querySelector("[data-awaiting-id]")?.dataset.awaitingId;
        if(pending && find("patients",pending)?.hospitalId) viewPatient(pending);
        if(numberPatients && !snap.metadata.fromCache && !snap.metadata.hasPendingWrites) {
          numberPatients=false;
          actions.numberRegisters("",true).catch(fail);
        }
      }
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
  if(isPaused(view))return;
  page = renderRows(view, model(), reset ? 1 : page);
  icons();
}
function render() {
  const main = $("#main");
  main.setAttribute("aria-busy", "false");
  $(".finder").disabled = false;
  const context = model();
  notify(context);
  if($("#dialog[open] [data-duty]")){
    const el=$("#dialog [data-duty]"),d=find("doctors",el.dataset.duty);
    if(d)el.outerHTML=availability(d,context);
  }
  document.querySelector(".consult-room[open]")?.refresh?.();
  if(isPaused(view)){
    // Snapshot updates should not restart the entrance animation.
    if(main.dataset.view!==view || !main.querySelector(".coming-soon"))
      main.innerHTML=comingSoon(nav.find(([key])=>key===view));
  }
  else if(Object.hasOwn(units,view))main.innerHTML=unitPage(view,context);
  else if(view==="consultation"){
    const search=$("#room-search"),value=search?.value||"",focused=document.activeElement===search;
    main.innerHTML=roomList(context);
    const input=$("#room-search");input.value=value;filterRooms(input);input.oninput=()=>filterRooms(input);
    if(focused)input.focus();
  }
  else if (["journey","network","team","cashdesk"].includes(view))main.innerHTML=({journey,network,team,cashdesk})[view](context);
  else if (view === "dashboard") {main.innerHTML = dashboard(context, range);connectDashboard(context,render,toast);}
  else if (view === "reports") main.innerHTML = reports(context,filters);
  else if(view==="requests") main.innerHTML=requestInbox(context);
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
  if(verify){
    const [,id,event]=verify.split("/");verify="";
    const r=find("records",id);
    if(!preview && r?.prescription && event && event===r.eventId)open("Current prescription · Compare with printed copy",prescription(r,model()));
    else open("Unable to verify","This version is unavailable, has changed or requires an authorized clinician.");
  }
  if (linkedPatient) { const id = linkedPatient; linkedPatient=""; viewPatient(id); }
  icons();
}

// ---------- Dialogs and forms ----------
function open(title, body, onSave) {
  if (dialog.open) dialog.close();
  dialog.className = onSave ? "editor" : "details";
  if(extra.identity.name)body=body.replaceAll(/<div class="print-brand" translate="no">.*?<\/div>/g,()=>`<div class="print-brand" translate="no"><b>${esc(extra.identity.name)}</b><small>${esc(extra.identity.address)} · ${esc(extra.identity.footer)}</small></div>`);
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

function completeRequest(r){
  return Number.isInteger(r.age) && r.gender && r.address && r.blood;
}
function patientMatches(r){
  return data.patients.filter(p=>!p.demo && dialNumber(p.phone)===r.phone);
}
function edit(c, id, initial = {}, requestKey) {
  if (isPaused(c) || !canWrite(c)) return;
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
    if (c==="appointments" && f.key==="time") return '<label>Start time · EAT<input type="time" name="time" step="60" required aria-describedby="slot-help"></label><div class="wide" id="slot-help" aria-live="polite"></div>';
    return `<label>${f.label}${input(f, old[f.key] ?? defaults[f.key] ?? "")}</label>`;
  }).join("");
  const linked=old.appointmentId||initial.appointmentId;
  if(c==="patients" && old.reportedBlood && old.reportedBlood!=="Unknown"){
    body+='<p class="wide">Patient-reported blood group · '+esc(old.reportedBlood)+' (unverified)</p>';
  }
  if(c==="patients")body+=' <label>Home branch<select name="branchId">'+options(sites(),old.branchId||"main")+'</select></label>';
  if(c==="records" && !linked && !id){
    const visits=data.appointments.filter(a=>a.status!=="Cancelled").sort((a,b)=>b.date.localeCompare(a.date));
    body+='<label class="wide">Appointment<select name="appointmentId" '+(me.role==="doctor"?"required":"")+'><option value="">Choose the correct visit</option>'+options(visits.map(a=>({id:a.id,name:nameOf("patients",a.patientId)+" · "+a.date+" "+a.time+" · "+nameOf("doctors",a.doctorId)})))+'</select></label>';
  }
  if(c==="doctors") body += doctorFields(old,data.doctors.length);
  if(["doctors","patients"].includes(c)) body+=`<label class="wide clear-photo"><input type="checkbox" name="verifyPhone"
    ${old.approvedPhone && old.approvedPhone===dialNumber(old.phone)?"checked":""}>Verified for calls and WhatsApp</label>`;
  if(c==="appointments") body=`<div class="booking-summary wide"><strong id="visit-code"></strong><span id="patient-code"></span></div>`+body;
  if(c==="patients") body=`<div class="booking-summary wide"><strong>Patient ID</strong><span>${esc(old.hospitalId || (id?"Pending ID":"Assigned on save"))}</span></div>`+body;
  open(requestKey?"Review booking":`${id ? "Edit" : "Add"} ${SCHEMA[c].one}`, body, async values => {
    for (const f of SCHEMA[c].fields) {
      values[f.key] = values[f.key].trim();
      if (!values[f.key] && !f.optional) throw new Error(`Enter ${f.label.toLowerCase()}.`);
      if (f.type === "number") values[f.key] = Number(values[f.key]);
    }
    if (c === "appointments") {
      const request=requestKey && pendingRequest(requestKey);
      const registering=!!request && values.patientId==="__new__";
      if(registering){
        if(patientMatches(request).length && !await ask("This number is already on file. Register a different patient?"))throw Error("Choose the matching patient or cancel.");
        values.patientId="";
      }
      if(request && (request.date!==values.date || request.time!==values.time || !registering) && !await ask("Have you verified the patient and agreed on "+values.date+" at "+values.time+" EAT?")) throw Error("Booking not confirmed.");
      const no=await saveVisit(model(),id,values,"save",old,requestKey,registering);
      if(request && dialog.querySelector("[name=patientId]")){
        compose(open,{...values,status:"Scheduled"},request);
      }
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
    if(["records","bills"].includes(c) && (linked||values.appointmentId)){
      const key=linked||values.appointmentId;
      const a=find("appointments",key)||extra.visitIndex.find(x=>x.id===key);
      if(!a || a.patientId!==values.patientId || a.status==="Cancelled" || (c==="records" && a.doctorId!==values.doctorId))throw Error("Check the patient, doctor and appointment match.");
      values.appointmentId=key;
    }
    const registered=await saveEntity(c,id,values);
    if(c==="patients" && !id) return "Patient registered · "+registered;
  });
  if(["patients","doctors"].includes(c)) $("#dialog [name=phone]").oninput=()=>{$("#dialog [name=verifyPhone]").checked=false;};
  if(c==="appointments") {
    if(requestKey){
      for(const option of dialog.querySelectorAll("[name=doctorId] option,[name=patientId] option")){
        const row=find(option.parentElement.name==="doctorId"?"doctors":"patients",option.value);
        if(row?.demo||row?.directorySetup)option.remove();
      }
    }
    if(requestKey){
      const r=pendingRequest(requestKey),matches=patientMatches(r);
      const patient=dialog.querySelector("[name=patientId]");
      for(const option of patient.options){
        const p=matches.find(x=>x.id===option.value);
        if(p)option.textContent="Matching phone · "+option.textContent+" · "+p.age+" · "+p.gender;
      }
      if(completeRequest(r)){
        patient.add(new Option("New patient · "+r.name,"__new__"),1);
        if(!matches.length)patient.value="__new__";
        else patient.options[0].textContent="Shared number · verify patient or choose new";
      }
      const review=document.createElement("section");
      review.className="wide booking-summary";
      review.setAttribute("translate","no");
      const details=[r.name,r.phone];
      if(completeRequest(r))details.push("Age "+r.age,r.gender,r.address,"Reported blood group · "+r.blood);
      review.textContent=details.join(" · ");
      review.style.overflowWrap="anywhere";
      patient.closest("label").before(review);
    }
    setupSlots(old,model(),initial);
    if(requestKey){
      const fields=dialog.querySelector("form").elements;
      fields.patientId.required=true;
      dialog.querySelector(".booking-summary").prepend(document.createTextNode("Confirm booking · "+(initial.doctorId?nameOf("doctors",initial.doctorId):"Assign doctor")+" · "+initial.date+" "+initial.time));
      fields.doctorId.closest("label").hidden=!!initial.doctorId;
      $("#booking-department").closest("label").hidden=!!initial.doctorId;
    }
  }
  if(c==="doctors") setupPortraitPicker();
  if(c==="medicines" && id) $("#dialog [name=quantity]").readOnly = true;
}

function pay(id) {
  if(extra.shifts.some(s=>s.actor===auth.currentUser.uid && s.date===today() && s.closed))return toast("Your cash drawer is closed for today.",true);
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
  <label>Temporary password (12+ characters)<input name="password" type="password" minlength="12" required autocomplete="new-password"></label>`;

async function revoke(id) {
  if(me.role!=="admin" || id===auth.currentUser.uid || (!me.hospitalSuper && accounts.find(a=>a.id===id)?.role==="admin")) return;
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
  open(esc(p.name),patientRoom(p.id,model())+patientDetail(p,model()));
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
  if(me.role!=="admin") return;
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
    if(samples && prior && !prior.demo) throw Error("That ID is already in use. Open the read-only workspace.");
    if(c==="patients" && row.hospitalId && prior?.hospitalId!==row.hospitalId) throw Error("A numbered backup needs a matching patient register.");
    if(c==="appointments" && row.dayNumber!=null && (prior?.dayNumber!==row.dayNumber || prior?.date!==row.date))
      throw Error("A numbered backup needs a matching appointment register.");
  }
  let saved=0;
  for (const [c,{id,...fields}] of all) {
    const prior=find(c,id);
    if(samples && prior){
      if(c!=="doctors" || !["Dr. Amina Warsame","Dr. Yusuf Ali","Dr. Hodan Farah"].includes(prior.name)) continue;
      await saveEntity("doctors",id,fields,"Training profile updated");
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
function requestInbox({requests,missing}) {
  const intro=heading("Booking requests","Check the patient details before saving. For a shared phone, verify the patient ID. Agree on any time change first.",
    '<a class="primary" href="book.html" target="_blank" rel="noopener">Book online</a>'+
    (me.role==="admin"?action("publishDoctor","globe","Online directory",""):""));
  if(missing.has("onlineRequests")) return intro+empty("Booking service unavailable","cloud-off");
  if(!requests.length) return intro+empty("No pending requests","calendar-check");
  return intro+'<div class="request-grid">'+requests.map(r=>{
    const duplicate=requests.some(x=>x!==r && x.phone===r.phone);
    const matches=patientMatches(r);
    const phone=dialNumber(r.phone);
    return `<article class="panel">
      <div class="split"><strong translate="no">${esc(r.name)}</strong><span class="badge amber">Pending</span></div>
      <div>${esc(r.doctorId==="reception"?"Reception · Assign doctor":nameOf("doctors",r.doctorId))} · ${esc(r.reason)}</div>
      <b>${esc(r.date)} · ${esc(r.time)} EAT</b>
      <div><a href="tel:${phone}">${esc(phone)}</a> · ${action("requestMessage","message-circle","Message patient","",r.id)}</div>
      <small>${duplicate?"Multiple requests from this number · ":""}${matches.length} matching patient numbers</small>
      <div class="actions">${action("confirmOnline","calendar-check","Review & confirm","primary",r.id)}
      ${completeRequest(r)?"":action("registerOnline","user-plus","Register patient","",r.id)}
      ${action("declineOnline","x","Decline","",r.id)}</div></article>`;
  }).join("")+"</div>";
}
function pendingRequest(id) {
  const row=requests.find(r=>r.id===id);
  if(!canWrite("appointments") || !row) throw Error("Request no longer pending.");
  return row;
}
const actions = {
  room:id=>{
    if(!canWrite("records"))return;
    if(dialog.open)dialog.close();
    return showRoom(id,{model,ask,saveVisit,toast});
  },
  ...(preview?{}:teamActions({open,ask,model,find,edit})),
  employee:id=>open("Employee identification",employee(model(),id)),
  methodDetail:method=>open("Payments · "+esc(method),table(["Payment date","Amount"],data.bills.flatMap(b=>(b.payments||[]).filter(p=>p.method===method).map(p=>[esc(p.date),money(p.amount)])),empty("No payments"))),
  dailyDetail:date=>open("Collections · "+esc(date),table(["Method","Amount"],data.bills.flatMap(b=>(b.payments||[]).filter(p=>p.date===date).map(p=>[esc(p.method),money(p.amount)])),empty("No collections"))),
  visitMessage:id=>{
    if(!canWrite("appointments"))return;
    const visit=find("appointments",id);
    if(!visit)return toast("Appointment unavailable",true);
    const patient=find("patients",visit.patientId);
    if(!patient)return toast("Patient unavailable",true);
    compose(open,visit,patient,preview,()=>{
      const current=find("appointments",id);
      return current && current.patientId===visit.patientId && current.date===visit.date &&
        current.time===visit.time && current.status===visit.status &&
        find("patients",visit.patientId)?.phone===patient.phone;
    });
  },
  requestMessage:id=>{
    const row=pendingRequest(id);
    compose(open,row,row,preview,()=>requests.some(r=>r.id===id && r.phone===row.phone));
  },
  publishDoctor:()=>{
    if(me.role!=="admin")return;
    open("Online directory",`<p class="wide">Publish a doctor's name, department, qualifications and hours. Confirm permission before publishing.</p>
      <label class="wide">Doctor<select required name="doctorId"><option value="">Choose…</option>
      ${data.doctors.map(d=>`<option value="${esc(d.id)}">${esc(d.name)}${d.demo||d.directorySetup?" · Training, removal only":""}</option>`).join("")}</select></label>
      <label class="wide">Visibility<select name="visibility"><option value="show">Publish or refresh listing</option><option value="hide">Remove from portal</option></select></label>`,
      async ({doctorId,visibility})=>{
        const {setDoc,deleteDoc}=await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");
        const ref=doc(db,"onlineDoctors",doctorId);
        if(visibility==="hide")return deleteDoc(ref);
        const d=find("doctors",doctorId);
        if(!d||d.demo||d.directorySetup)throw Error("Register a real doctor before publishing.");
        const {schedule}=await import("./domain.js");
        const {start,end,interval,days}=schedule(d);
        return setDoc(ref,{name:d.name,specialty:d.specialty||"",department:nameOf("departments",d.departmentId)||"",
          portrait:d.portrait||1,degree:d.degree||"",demo:!!(d.demo||d.directorySetup),onLeave:!!d.onLeave,schedule:{start,end,interval,days}});
      });
  },
  registerOnline:async id=>{
    const r=pendingRequest(id);
    if(data.patients.some(p=>!p.demo && dialNumber(p.phone)===r.phone) && !await ask("This phone number is already registered. Create a separate patient?"))return;
    edit("patients",null,{name:r.name,phone:r.phone});
  },
  confirmOnline:id=>{
    const r=pendingRequest(id);
    const eligible=data.doctors.filter(d=>!d.demo&&!d.directorySetup&&!d.archived&&(r.doctorId==="reception"||r.doctorId===d.id));
    if(!eligible.length)return toast("An administrator must register an active doctor before confirmation.",true);
    edit("appointments",null,{doctorId:eligible.length===1?eligible[0].id:"",date:r.date,time:r.time,reason:r.reason},r.id);
    dialog.querySelector("menu .primary").textContent="Save & confirm";
  },
  declineOnline:async id=>{
    const row=pendingRequest(id);
    if(await ask("Decline this appointment request?")){
      await declineBooking(row.id);
      compose(open,{...row,status:"Declined"},row);
    }
  },
  ...taskActions({model,open,find,toast,ask}),
  brief:()=>localBrief(model(),open),
  alerts:()=>open("Operational alerts",inbox(model())),
  sharePatient:async id=>{
    if(me.role!=="admin") return;
    const selected=find("patients",id);
    if(!selected?.hospitalId) return toast("Patient ID unavailable.",true);
    if(!preview && !await ask(`Share ${selected.name} (${selected.hospitalId}) with their consent? Anyone with this QR can view the record without login for 10 minutes.`)) return;
    if(find("patients",id)?.hospitalId!==selected.hospitalId) return toast("Patient ID changed. Please try again.",true);
    const {showPatientQR}=await import("./share.js");
    await showPatientQR(id,model(),open);
  },
  retryServices,
  scan:()=>{if(canRead("patients")) scanPatient(open,viewPatient);},
  board:()=>{if(canWrite("appointments")) board.launch();},
  ...(preview?{
    card:id=>open("Staff only · Sign-in required",patientCard(find("patients",id))),
    prescription:id=>open("Prescription",prescription(find("records",id),model())),
    invoice:id=>open("Invoice",invoice(find("bills",id),model())),
    layout:id=>togglePreview("layout",id),archiveTab:id=>togglePreview("archiveTab",id)
  }:workspaceActions({addAccount,loginFields,model,find,open,ask,edit,toast,updateRows})),
  profile: showDoctor, resetReport:()=>{filters=defaultReport();render();},
  add: () => edit(view), edit: id => edit(view, id), quick: c => edit(c), delete: id => remove(view, id),
  view: viewPatient, revoke, pay, receipt, export:()=>{if(!indexes.medicines)return toast("Loading inventory.",true);archive.backup();},
  close: () => dialog.close(), print: () => window.print(), retry: () => location.reload(),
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
  if(e.target.matches('[role="button"][data-act="dailyDetail"],[role="button"][data-act="methodDetail"]') && ["Enter"," "].includes(e.key)){e.preventDefault();e.target.click();return;}
  if(document.querySelector(".consult-room[open]"))return;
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
    if(el.id==="board-names"){boardNames=el.value==="short";board.send();}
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
const previewActions=new Set(["room","employee","methodDetail","dailyDetail","visitMessage","brief","alerts","inspectTask","sampleRx","sharePatient","scan","card","view","profile","doctor","prescription","invoice","receipt","layout","archiveTab","board","resetReport","close","print","logout","menu","find","dismiss","prev","next","clear"]);
if(preview) {
  const sample=demoFor(previewData(),hospital);
  if(hospital.id!=="mhc"){
    extra.identity={name:hospital.name,address:hospital.location,footer:"DaryeelHub · Training only"};
    for(const node of document.querySelectorAll(".brand"))node.innerHTML=emblem(hospital);
    document.querySelector(".site-location").textContent=hospital.name+" · DaryeelHub · Preview";
    document.querySelector("#demo-notice span").textContent=hospital.name+" · Sample data only";
    document.body.classList.add("other-hospital");

    document.querySelector("#demo-notice a").href="index.html?hospital="+hospital.id;
  }
  Object.assign(data,sample.data);
  extra.vitals=[{id:"apt1",patientId:"pat1",doctorId:"doc1",systolic:118,diastolic:75,temp:37.2,weight:62,pulse:76}];
  Object.assign(data.records[1],{allergies:"Sample allergy · latex",medications:"Training medication B"});
  accounts=sample.accounts;activity=sample.activity;me=accounts[0];policy="first";visitsOnline=true;
  for(const [key,rows] of Object.entries(data)) indexes[key]=new Map(rows.map(row=>[row.id,row]));
  document.body.classList.add("preview");
  $("#demo-notice").hidden=false;
  $(".side-foot button span").textContent="Exit preview";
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
