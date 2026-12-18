import { visitLabel, esc, icon, action, button, badge, brand, stat, table, empty, heading, today, dateLabel, person, roleName, zone, locale } from "./ui.js";
import { queueStages, stockFlags, shortId, schedule } from "./domain.js";
import { portrait, profileAvatar, availability } from "./care.js";
import {estimate} from "./hub.js";
import { queueRows } from "./display.js";

const ready = a => a.status === "Scheduled" && !a.stage && a.date === today();
export function queueOptions(model) {
  return queueRows(model,model.department).visits.filter(ready).sort((a,b)=>a.time.localeCompare(b.time))
    .map(a => `<option value="${esc(a.id)}">${visitLabel(a)} · ${esc(model.patientCode(a.patientId))} · ${esc(a.time)} · ${esc(model.nameOf("patients",a.patientId))} · ${esc(model.nameOf("doctors",a.doctorId))}</option>`).join("");
}

export function queuePage(model) {
  const { data, nameOf, canWrite, policy } = model;
  const orderLabel = !policy ? "Check-in order only" : policy==="boost" ? "30-minute urgent boost" : "Urgent cases first";
  const front = canWrite("appointments");
  const {desks,doctors,visits,live} = queueRows(model,model.department);
  const serving = live.filter(a=>a.stage!=="Waiting");
  const waiting = live.filter(a=>a.stage==="Waiting");
  const dates=[...new Set([today(),model.queueDay,...data.appointments.filter(a=>a.checkedIn).map(a=>a.checkedIn)])].sort().reverse();
  const finished = visits.filter(a=>a.checkedIn===model.queueDay && ["Cancelled","Completed"].includes(a.stage));
  const all = [...serving,...waiting,...finished];
  const stats = queueStages.map((s,i)=>stat(s,all.filter(a=>a.stage===s).length,
    ["clock","megaphone","stethoscope","circle-check","circle-x"][i],["amber","purple","blue","green","red"][i])).join("");
  const actions = row => {
    const buttons = [];
    if(model.canWrite("records") && row.status!=="Cancelled")buttons.push(action("room","stethoscope","Open chart","",row.id));
    if(row.status==="Scheduled")buttons.push(action("measure","heart-pulse","Vitals","",row.id));
    if (row.stage==="Waiting" && front) buttons.push(action("urgent","siren",row.urgent?"Clear emergency":"Emergency","",row.id));
    if (model.canWrite("records") && row.stage==="Called") buttons.push(action("consult","stethoscope","Start visit","primary",row.id));
    if (model.canWrite("records") && row.stage==="In consultation") buttons.push(action("finish","check","Complete","primary",row.id));
    if (front && row.status==="Scheduled") buttons.push(button("cancelVisit",row.id,"x","Cancel visit"));
    return `<div class="row-actions">${buttons.join("") || "—"}</div>`;
  };
  return `${heading("Patient queue","Active visits and today’s completed or cancelled check-ins.",
    front ? (policy && model.queueDay===today() ? action("board","monitor","Queue board","") : "")+(model.queueDay===today()?action("checkin","user-check","Check in patient"):"") : "")}
    ${!policy ? '<p class="warning-line">Queue positions, calls and the board are paused until priority settings load.</p>' : ""}
    <div class="panel queue-tools"><label>Queue date<select id="queue-date">${dates.map(d=>`<option value="${esc(d)}" ${model.queueDay===d?"selected":""}>${esc(d)}</option>`).join("")}</select></label>
    ${front?`<label>Department<select id="queue-department">
      <option value="">All departments</option>${data.departments.map(d=>`<option translate="no" value="${esc(d.id)}" ${model.department===d.id?"selected":""}>${esc(d.name)}</option>`).join("")}</select></label>
      ${model.queueDay===today()?`<label>Board display<select id="board-names">
        <option value="number">Number only</option>
        <option value="short" ${model.boardNames?"selected":""}>Number and short name</option>
      </select></label>`:""}
      <p>${icon("shield-check")}<span>Use the daily appointment number. Only show short names with patient permission. Priority can change the order.</span></p>
    `:""}</div>
    ${serving.length?`<section class="now-serving panel"><h3>${icon("radio")}Now serving</h3>
      ${serving.map(a=>`<article><strong>${visitLabel(a)}</strong><div><b translate="no">${esc(nameOf("patients",a.patientId))}</b>
      <small>${esc(model.patientCode(a.patientId))} · ${esc(a.time)}</small></div>
      <div>${esc(nameOf("doctors",a.doctorId))}<small>${esc(model.departmentName(a))}</small></div>${badge(a.stage)}</article>`).join("")}</section>`:""}
    <div class="stats flow-stats">${stats}</div>
    <section class="panel queue-doctors"><div class="split panel-head"><h3>${front?"Call next patient":"My queue"}</h3>
      <span class="sync-label">${dateLabel(model.queueDay)} · EAT</span></div>
      <div class="call-grid">${doctors.map(d=>{
        const queue = waiting.filter(a=>a.doctorId===d.id);
        const busy = serving.find(a=>a.doctorId===d.id);
        return `<article><div class="doc-photo">${portrait(d)}</div><div><strong translate="no">${esc(d.name)}</strong> ${availability(d,model)}
          <p><span>Desk</span> ${desks.get(d.id)} · ${busy ? badge(busy.stage) : `<span>Waiting</span> · ${queue.length}`}</p></div>
          ${front ? `<button class="primary" data-act="call" data-id="${esc(queue[0]?.id)}" ${!policy || !queue.length || busy?"disabled":""}>${icon("megaphone")}Call next</button>`:""}
          </article>`;
      }).join("") || empty("No doctors yet","stethoscope")}</div>
    </section>
    <section class="panel directory">
      <div class="split panel-head"><h3>Patient flow</h3><small>${orderLabel}</small></div>
      ${table(["Estimated wait","Appointment No.","Patient","Doctor","Appointment time","Check-in","Status","Actions"],all.map(a=>[
        policy && a.stage==="Waiting" ? estimate(a,live) : "—",
        visitLabel(a),`<div class="visit-detail">`+person(nameOf("patients",a.patientId))+`<small class="visit-reason">${esc(model.patientCode(a.patientId))}</small>`+(a.urgent?`<span class="badge red">Emergency</span>`:"")+"</div>",`<div class="visit-detail">${esc(nameOf("doctors",a.doctorId))}<small class="visit-reason">${esc(model.departmentName(a))}</small></div>`,esc(a.time),
        a.queuedAt? new Date(a.queuedAt).toLocaleString(locale(),{timeZone:zone,day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):"—",
        badge(a.stage),actions(a)
      ]),empty("No check-ins yet","list-ordered",front?action("quick","calendar-plus","Book appointment","link","appointments"):""))}
    </section>`;
}

export function inventoryStats(rows) {
  const alerts = rows.flatMap(stockFlags);
  return `<div class="stats">
    ${stat("Batches",rows.length,"package","blue")}
    ${["Low stock","Expires soon","Expired"].map((flag,i)=>stat(flag,alerts.filter(v=>v===flag).length,["package-minus","calendar-clock","triangle-alert"][i],["purple","amber","red"][i])).join("")}
  </div>`;
}

export function activityPanel(model,compact = false) {
  if (model.missing.has("activity")) return compact ? "" : empty("Service unavailable","cloud-off");
  const {activity,accounts} = model;
  const recordLabel=a=>{
    if(a.area==="patients") return esc(model.patientCode(a.record));
    if(a.area==="appointments"){
      const visit=model.data.appointments.find(v=>v.id===a.record);
      return visit ? visitLabel(visit)+" · "+esc(visit.date) : "—";
    }
    return "#"+esc(shortId(a.record));
  };
  const rows = (compact?activity.slice(0,5):activity).map(a=>{
    const by = accounts.find(x=>x.id===a.actor);
    const d = a.at?.toDate?.();
    return [d?d.toLocaleString(locale(),{dateStyle:"medium",timeStyle:"short",timeZone:zone}):"…",
      `<span translate="no" title="${esc(a.actor)}">${esc(by?.name || a.actor)}</span>`,esc(a.action),
      `<span>${esc(a.area)}</span> ${recordLabel(a)}`,
      a.result==="failed"?'<span class="badge red">Failed</span>':'<span class="badge green">Saved</span>'];
  });
    return `${compact?"":`${heading("Activity log","Latest 100 events · EAT")}<section class="panel unit-ward"><h3>Activity timeline</h3>
      <ol class="timeline">${rows.slice(0,8).map(([time,who,what,record,result])=>`<li><div class="split"><strong>${what}</strong>${result}</div>
      <p>${who} · ${record}</p><small>${esc(time)}</small></li>`).join("")}</ol></section>`}
      <section class="panel directory"><div class="split panel-head"><h3>Recent activity</h3>
    ${compact?'<a href="#activity" class="link">View all</a>':"<small>Latest 100 events · EAT</small>"}</div>
    ${table(["Time","User","Action","Record","Result"],rows,empty("No activity yet","history"))}</section>`;
}

export function settingsPage({me,policy,data}, email) {
  const own=me.role==="doctor" && data.doctors.find(d=>d.id===me.doctorId);
  const unnumbered=data.patients.filter(p=>!p.hospitalId).length+data.appointments.filter(a=>a.dayNumber==null).length;
  return `${heading("Account settings","Manage your profile and workspace preferences.")}
    <div class="settings-layout">
      <section class="panel"><h3>${icon("shield-check")}Profile and password</h3>
      <div class="profile-intro">${profileAvatar(me,me.role==="doctor" && data.doctors.find(d=>d.id===me.doctorId))}
        <div><strong translate="no">${esc(me.name)}</strong><small>${roleName(me.role,me.hospitalSuper)}</small></div></div>
      <dl>${[["Email",email],["Phone",me.phone],["Job title",me.title],["Department",me.department],["Address",me.address],["About me",me.bio]]
        .map(([label,value])=>`<div><dt>${label}</dt><dd translate="no">${esc(value || "—")}</dd></div>`).join("")}</dl>
      <div class="actions">${action("rename","user-pen","Edit profile")}${globalThis.authenticatorEnrollment?action("authenticator","shield-check","Authenticator",""):""}${me.hospitalSuper ? "<small>Sign-in details are protected.</small>" : `${me.role==="admin"?action("changeEmail","mail","Change sign-in email",""):""}${action("password","key-round","Change password","")}`}</div></section>
      ${own?`<section class="panel"><h3>${icon("clock")}Consultation duration</h3>
        <p>${esc(schedule(own).interval)} min per patient · 5 min break</p>
        ${action("consultationLength","timer","Change duration","")}</section>`:""}
      <section class="panel"><h3>${icon("sliders-horizontal")}Preferences</h3>
        <div class="split"><strong>Language</strong><button data-pref="language">${document.documentElement.lang==="so"?"English":"Soomaali"}</button></div>
        <div class="split"><strong>Appearance</strong><button data-pref="theme">${document.documentElement.dataset.theme==="dark"?"Light mode":"Dark mode"}</button></div>
        <p translate="no">Mogadishu, Somalia · USD</p><p class="hospital-contact"><a href="tel:+252615820767" translate="no">+252 61 582 0767</a><a href="https://wa.me/252615820767" target="_blank" rel="noopener noreferrer">WhatsApp · <span translate="no">+252 61 582 0767</span></a></p></section>
      ${me.role==="admin"?`<section class="panel"><h3>${icon("siren")}Queue priority</h3>
        ${!policy ? "<p>Queue priority unavailable</p>" : `<p>${policy==="boost"?"30-minute urgent boost":"Urgent cases first"}</p>
        <p>${policy==="boost"?"Urgent visits move ahead by 30 minutes of waiting time.":"Urgent visits are called before routine visits for the same doctor."}</p>
        ${action("priority","settings-2","Configure priority","")}`}</section>
        <section class="panel"><h3>${icon("calendar-check")}Booking reservations</h3>
        <p>Reserve slots for appointments created before this upgrade. Existing reservations stay in place.</p>
        ${action("backfill","refresh-cw","Sync reservations","")}
        <h3>${icon("hash")}Hospital IDs</h3>
        <p><b>${unnumbered}</b> <span>records without numbers</span></p>
        ${action("numberRegisters","list-ordered","Assign missing numbers","")}</section>`:""}
    </div>`;
}
