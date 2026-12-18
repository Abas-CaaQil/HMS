import {widgets,comparison,coverage,briefing} from "./dashboard.js";
import {workspace,reconciliation,insight} from "./insights.js";
import { STATUSES, METHODS } from "./schema.js";
import { isLive, worksOn, availableNow, dailyRevenue, stockFlags, shortId } from "./domain.js";
import { activityPanel } from "./workspace.js";
import { visitLabel, zone, locale, shiftDay, esc, icon, action, empty, stat, table, sum, money, today, localDate, dateLabel, person, heading, brand, badge } from "./ui.js";

const palette = ["#2563eb", "#0d9488", "#ed806a"];
const byStatus = list => STATUSES.map(s => [s, list.filter(a => a.status === s).length]);
function byMethod(bills) {
  const payments = bills.flatMap(b => b.payments || []);
  return METHODS.map(m => [m, sum(payments.filter(p => p.method === m), p => p.amount)]);
}

function ring(title, items, unit) {
  const total = sum(items, i => i[1]);
  let end = 0;
  const stops = items.map(([, count], i) => {
    const start = end;
    end += total ? count / total * 100 : 0;
    return `${palette[i]} ${start}% ${end}%`;
  });
  const legend = items.map(([text, count], i) =>
    `<li><i style="background:${palette[i]}"></i>${text}<b>${count}</b></li>`).join("");
  return `<section class="panel chart"><h3>${title}</h3>
    ${total ? `<div class="distribution"><div class="ring" style="background:conic-gradient(${stops})">
      <span><strong>${total}</strong>${unit}</span></div><ul class="legend">${legend}</ul></div>`
      : empty(`No ${unit.toLowerCase()} yet`, "chart-pie")}</section>`;
}

function week(appointments, range) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const key = shiftDay(today(), i - (range === "past" ? 6 : 0));
    const date = new Date(key + "T12:00:00Z");
    return {
      key, day: date.toLocaleDateString(locale(), { weekday: "short" }),
      count: appointments.filter(a => a.date === key && a.status !== "Cancelled").length
    };
  });
  const max = Math.max(...days.map(d => d.count), 1);
  return `<section class="panel chart">
    <div class="split"><h3>Appointment volume</h3>
      <select class="compact" id="range" aria-label="Appointment period">
        <option value="next">Next 7 days</option><option value="past" ${range === "past" ? "selected" : ""}>Last 7 days</option>
      </select>
    </div>
    <div class="bars">${days.map(({ key, day, count }) =>
      `<div class="bar ${key === today() ? "current" : ""}" title="${key} · ${count}">
        <time datetime="${key}">${day}</time><span style="height:${count / max * 74}%"><b>${count}</b></span>
      </div>`).join("")}</div>
    <small>Excludes cancelled appointments</small></section>`;
}

function paymentChart(bills) {
  const items = byMethod(bills);
  const max = Math.max(...items.map(item => item[1]), 1);
  return `<section class="panel chart"><h3>Revenue by payment method</h3>
    <ul class="breakdown">${items.map(([name, value]) =>
      `<li tabindex="0" role="button" data-act="methodDetail" data-id="${name}">${name}<span><i style="width:${100 * value / max}%"></i></span><strong>${money(value)}</strong></li>`
    ).join("")}</ul></section>`;
}

function somaliDate(day) {
  const days = ["Axad","Isniin","Talaado","Arbaco","Khamiis","Jimce","Sabti"];
  const months = ["Jannaayo","Febraayo","Maarso","Abriil","Maajo","Juun","Luulyo","Agoosto","Sebtembar","Oktoobar","Nofembar","Diseembar"];
  const date = new Date(day + "T12:00:00Z");
  return days[date.getUTCDay()] + ", " + date.getUTCDate() + " " + months[date.getUTCMonth()] + " " + date.getUTCFullYear();
}
function welcome(model) {
  const {me,canWrite,data}=model;
  const date = new Date();
  const h = Number(date.toLocaleTimeString("en-GB",{hour:"2-digit",hourCycle:"h23",timeZone:zone}));
  const greeting = locale()==="so-SO"
    ? (h<12 ? "Subax wanaagsan" : h<18 ? "Galab wanaagsan" : "Fiid wanaagsan")
    : (h<12 ? "Good morning" : h<18 ? "Good afternoon" : "Good evening");
  const dateText = locale()==="so-SO" ? somaliDate(today()) :
    date.toLocaleDateString(locale(), { timeZone:zone, weekday:"long", day:"numeric", month:"long", year:"numeric" });
  const actions = [];
  if (canWrite("patients")) actions.push(action("quick", "user-plus", "Register patient", "primary", "patients"));
  if (canWrite("appointments")) actions.push(action("quick", "calendar-plus", "Book appointment", "", "appointments"));
  if (me.role === "doctor") actions.push(action("quick", "clipboard-plus", "Add medical record", "primary", "records"));
  if (me.role === "cashier") actions.push(action("quick", "receipt", "Create bill", "primary", "bills"));
  if (canWrite("bills") && me.role !== "cashier") actions.push(action("quick","receipt","Create bill","","bills"));
  return `<section class="hero">
    <img class="hero-photo" src="${model.hospital && model.hospital.id!=="mhc"?model.hospital.art:"images/dashboard-team.webp"}" alt="" fetchpriority="high">
    <strong class="hero-hospital" translate="no">${esc(model.hospital?.name||"Mogadishu Health Cluster")}</strong>
    <div class="date">${icon("calendar-days")}${dateText}</div>
    ${Object.values(data).some(rows=>rows.some(row=>row.demo))?'<small class="demo-marker">Training records included</small>':""}
    <h2>${greeting}, <span translate="no">${esc(me.name || "team")}</span></h2>
    <p class="daily-brief">${esc(briefing(model))}</p>
    <div class="actions hero-actions">${actions.join("")}</div>
  </section>`;
}

function todaySchedule({data,nameOf,canWrite,patientCode}) {
  const day = today();
  const rows = data.appointments.filter(a=>a.date===day && a.status!=="Cancelled")
    .sort((a,b)=>a.time.localeCompare(b.time));
  return `<section class="panel day-plan"><div class="split panel-head"><h3>Today’s schedule</h3>
    <span class="tag">${rows.filter(a=>a.status==="Completed").length} <span>Completed</span></span></div>
    <div class="day-list">${rows.map(a=>`<div class="day-row">
      <strong>${esc(a.time)}</strong><button class="link" data-act="view" data-id="${esc(a.patientId)}">
      <span translate="no">${visitLabel(a)} · ${esc(patientCode(a.patientId))} · ${esc(nameOf("patients",a.patientId))}</span>
      <small translate="no">${esc(nameOf("doctors",a.doctorId))}</small></button>
      ${canWrite("appointments") && a.status==="Scheduled" && !a.stage
        ? action("arrive","user-check","Check in","",a.id):badge(a.stage||a.status)}
    </div>`).join("") || empty("No visits today","calendar-check")}</div></section>`;
}

function recentPatients({data}) {
  const patients = data.patients.filter(p=>p.registered && !p.archived)
    .sort((a,b)=>b.registered.localeCompare(a.registered) || (b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)).slice(0,5);
  return `<section class="panel recent"><div class="split panel-head"><h3>Recent patients</h3>
    <a class="link" href="#patients">View all ${icon("arrow-right")}</a></div>
    ${patients.map(p=>`<button data-act="view" data-id="${esc(p.id)}">${person(p.name)}
      <small>${dateLabel(p.registered)} · ${esc(p.hospitalId||"Pending ID")}</small></button>`).join("") ||
      empty("No dated registrations","user-plus")}</section>`;
}

import {focusStrip} from "./hub.js";
function revenueTrend(bills) {
  const days = dailyRevenue(bills);
  const max = Math.max(.01,...days.map(d=>d.amount));
  return `<section class="panel chart collections"><div class="split"><h3>Payments received</h3><small>Last 7 days</small></div>
    <strong>${money(sum(days,d=>d.amount))}</strong>
    <div class="bars">${days.map(({date,amount})=>`<div class="bar ${date===today()?"current":""}" role="button" tabindex="0" data-act="dailyDetail" data-id="${esc(date)}" aria-label="${esc(date)} · ${money(amount)}">
      <time datetime="${date}">${date.slice(-2)}</time>
      <span title="${date} · ${money(amount)}" style="height:${amount/max*72}%"></span></div>`).join("")}</div>
    <details><summary>Daily totals</summary>${table(["Date","Amount"],days.map(d=>[dateLabel(d.date),money(d.amount)]))}</details>
    <small>By payment date, including partial payments.</small></section>`;
}

function upcoming({ data, nameOf,patientCode }) {
  const next = data.appointments.filter(a => a.status === "Scheduled" && a.date > today())
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 6);
  return `<section class="panel upcoming"><div class="split panel-head"><h3>Upcoming appointments</h3>
    <a class="link" href="#appointments">View all ${icon("arrow-right")}</a></div>
    ${table(["No.","Patient ID","Patient", "Doctor", "Date", "Time", "Status"], next.map(a => [
      visitLabel(a),esc(patientCode(a.patientId)),person(nameOf("patients", a.patientId)), esc(nameOf("doctors", a.doctorId)), dateLabel(a.date), esc(a.time), badge(a.status)
    ]), empty("No upcoming appointments", "calendar-check"))}</section>`;
}

function growth({data,canRead,chartDays=7}) {
  const labels = Array.from({length:chartDays},(_,i)=>shiftDay(today(),i-chartDays+1));
  const series = [["New patients",data.patients.map(p=>p.registered),"#2563eb"]];
  if(canRead("appointments")) series.push(["Completed visits",data.appointments.filter(a=>a.status==="Completed").map(a=>a.date),"#0d9488"]);
  const points = series.map(([,dates])=>labels.map(day=>dates.filter(d=>d===day).length));
  const max = Math.max(...points.flat(),1);
  return `<section class="panel chart growth"><div class="split"><h3>Patient activity</h3><select id="chart-days" aria-label="Comparison period">${[7,14,28].map(n=>`<option value="${n}" ${n===chartDays?"selected":""}>${n} days</option>`).join("")}</select></div>
    <div class="plot-key">${series.map(([label,,color],i)=>`<span style="--dot:${color}"><i></i><span>${label}</span> <b>${sum(points[i],x=>x)}</b></span>`).join("")}</div>
    <svg class="trend" viewBox="0 0 510 130" preserveAspectRatio="none" role="img" aria-label="Patient activity">
      <defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="#3385ff" stop-opacity=".2"/><stop offset="1" stop-color="#3385ff" stop-opacity="0"/></linearGradient></defs>
      ${[10,45,80,115].map(y=>`<path d="M10 ${y} H500" stroke="var(--line)" stroke-dasharray="4 4"/>`).join("")}
      ${series.map(([label,,color],s)=>{
        const pairs=points[s].map((n,i)=>[10+i*489/(chartDays-1),115-104*n/max]);
        return `<g stroke="${color}">${s===0?`<polygon points="10,116 ${pairs.join(" ")} 499,116" fill="url(#area)" stroke="none"/>`:""}
        <polyline points="${pairs.join(" ")}" stroke-width="3" stroke-linejoin="round" fill="none"/>
        ${pairs.map(([x,y],i)=>`<circle tabindex="0" data-point="${esc(labels[i]+' · '+label+' · '+points[s][i])}" aria-label="${esc(labels[i]+' · '+label+' · '+points[s][i])}" cx="${x}" cy="${y}" r="4" fill="var(--white)" stroke-width="2"><title>${labels[i]} · ${label} · ${points[s][i]}</title></circle>`).join("")}</g>`;
      }).join("")}</svg>
    <div class="ticks">${labels.filter((_,i)=>i%Math.ceil(chartDays/7)===0).map(day=>`<small>${day.slice(-2)}</small>`).join("")}</div>
    <output aria-live="polite">Hover or focus a point for details</output>
    <small>Previous ${chartDays} days · ${series.map(([name,dates])=>name+" "+dates.filter(d=>d>=shiftDay(labels[0],-chartDays)&&d<labels[0]).length).join(" · ")}</small>
    <details><summary>Daily totals</summary>${table(["Date",...series.map(s=>s[0])],labels.map((day,i)=>[dateLabel(day),...points.map(p=>p[i])]))}</details>
    <small>Only dated registrations are counted.</small></section>`;
}

function departments(model,appointments) {
  const {data,canRead} = model;
  const show = canRead("appointments");
  const rows = data.departments.map(d=>{
    const ids = new Set(data.doctors.filter(x=>x.departmentId===d.id).map(x=>x.id));
    const visits = appointments.filter(a=>ids.has(a.doctorId));
    return [`<strong translate="no">${esc(d.name)}</strong>`,ids.size,...(show?[visits.length,visits.filter(a=>a.status==="Completed").length]:[])];
  });
  return `<section class="panel directory"><h3 class="panel-head">Department activity</h3>
    ${table(["Department","Doctors",...(show?["Visits","Completed"]:[])],rows,empty("No departments yet","building-2"))}</section>`;
}

export function dashboard(model, range) {
  const { data,canRead,me } = model;
  const visits = canRead("appointments"), billing = canRead("bills");
  const current = data.appointments.filter(a=>a.date===today() && a.status!=="Cancelled");
  const pending = data.appointments.filter(a=>a.status==="Scheduled" && !a.stage);
  const live = data.appointments.filter(a=>isLive(a) && (a.checkedIn||a.date)===today());
  const metric = (label,n,symbol,color,href,detail) => stat(label,n,symbol,color,href)
    .replace("</strong>",`</strong><small>${detail}</small>`);
  const stats = [
    metric(me.role==="doctor"?"My patients":"Total patients",data.patients.length,"users","blue","patients",`${data.patients.filter(p=>!p.archived).length} <span>Active</span>`),
    metric("Total doctors",data.doctors.length,"stethoscope","green","doctors",model.canWrite("appointments")
      ? `${data.doctors.filter(d=>availableNow(d,data.appointments)).length} <span>On shift and free</span>`
      : `${data.doctors.filter(d=>worksOn(d,today())).length} <span>On duty today</span>`)
  ];
  if(visits) stats.push(metric("Today's visits",current.length,"calendar-days","purple","appointments",
    `${pending.length} <span>Pending overall</span>`));
  if(billing) stats.push(metric("Total revenue",money(sum(data.bills,b=>b.paid)),"wallet","amber","reports",
    `${money(sum(data.bills,b=>b.total-b.paid))} <span>Outstanding</span>`));
  if(!billing) stats.push(metric("Live queue",live.length,"list-ordered","amber","queue",`${live.filter(a=>a.urgent).length} <span>Urgent</span>`));
  if(!visits) stats.push(metric("Unpaid bills",data.bills.filter(b=>b.total>b.paid).length,"receipt","purple","bills","Includes partial payments"));
  const alerts = data.medicines.filter(m=>stockFlags(m).length);
  const queue = visits ? `<section class="panel chart queue-snapshot">
    <div class="split"><h3>Live queue</h3><a href="#queue" class="link">Manage ${icon("arrow-up-right")}</a></div>
    <div class="queue-number">${live.length}<small>Active visits</small>
      ${live.some(a=>a.urgent)?`<a href="#queue" class="priority-alert">${icon("siren")}${live.filter(a=>a.urgent).length} <span>Urgent</span></a>`:""}</div>
    <div class="segments">${["Waiting","Called","In consultation"].map((stage,i)=>{
      const n=live.filter(a=>a.stage===stage).length;
      return `<div><b>${n}</b><span>${stage}</span><div><i style="background:${["#e7a12a","#8057cf","#0d9488"][i]};width:${100*n/Math.max(live.length,1)}%"></i></div></div>`;
    }).join("")}</div><small>${current.filter(a=>a.status==="Completed").length} <span>Completed today</span> · ${current.length} <span>Today's visits</span></small></section>` : "";
  return `${welcome(model)}${workspace(model)}${focusStrip(model)}<div class="stats metrics">${stats.join("")}</div>
    ${alerts.length?`<a class="warning-line" href="#medicines">${icon("triangle-alert")} ${alerts.length} <span>inventory batches need attention</span>${icon("arrow-right")}</a>`:""}
    ${widgets(model,[
      ["compare",comparison(model),true],
      ["coverage",coverage(model)],
      ["queue",queue],
      ["growth",growth(model)],
      ["schedule",visits&&todaySchedule(model)],
      ["collections",billing&&revenueTrend(data.bills)],
      ["methods",billing&&paymentChart(data.bills)],
      ["insight",insight(model),true],
      ["recent",recentPatients(model)],
      ["gender",ring("Patients by gender",["Female","Male"].map(g=>[g,data.patients.filter(p=>p.gender===g).length]),"Patients")],
      ["upcoming",visits&&upcoming(model),true],
      ["week",visits&&week(data.appointments,range)],
      ["status",visits&&ring("Appointment status",byStatus(data.appointments),"Appointments")],
      ["departments",departments(model,data.appointments),true],
      ["activity",me.role==="admin"&&activityPanel(model,true),true]
    ])}`;
}

export function totals(bills) {
  return `<div class="stats">
    ${stat("Total billed", money(sum(bills, b => b.total)), "receipt", "blue")}
    ${stat("Total received", money(sum(bills, b => b.paid)), "wallet", "green")}
    ${stat("Outstanding", money(sum(bills, b => b.total - b.paid)), "clock-3", "amber")}
  </div>`;
}
export function reports(model, filters) {
  const {canRead} = model;
  const {from,to,search} = filters;
  const match = row => (!from || row.date >= from) && (!to || row.date <= to) &&
    [row.description, row.reason, model.nameOf("patients",row.patientId),model.patientCode(row.patientId),row.id].join(" ").toLowerCase().includes(search.toLowerCase());
  const data = {bills:model.data.bills.filter(match), appointments:model.data.appointments.filter(match)};
  const pairs = (title, label, value, list) => `<section class="panel"><h3 class="panel-head">${title}</h3>${table([label, value], list)}</section>`;
  return `<div class="print-brand">${brand}</div>
    ${heading("Financial summary", "<span>Generated</span> " + dateLabel(today()), action("print", "printer", "Print report"))}
    <form id="report-filters" class="panel toolbar noprint">
      <label>Patient or service<input type="search" name="search" value="${esc(search)}"></label>
      <label>From<input type="date" name="from" value="${esc(from)}"></label>
      <label>To<input type="date" name="to" value="${esc(to)}"></label>
      <button class="primary">Apply</button>${action("resetReport","rotate-ccw","Reset","link")}</form>
    <p><span>Invoice and appointment dates</span> · ${from?dateLabel(from):"…"} – ${to?dateLabel(to):"…"} ${esc(search)}</p>
    ${totals(data.bills)}<div class="reports">
      ${pairs("Received by payment method", "Method", "Amount", byMethod(data.bills).map(([m, v]) => [m, money(v)]))}
      ${canRead("appointments") ? pairs("Appointments by status", "Status", "Count", byStatus(data.appointments).map(([s, n]) => [badge(s), n])) : ""}
    </div>${reconciliation(model,filters)}${departments(model,data.appointments)}`;
}

export function backup() {
  return `${heading("Backup and restore", "Manage copies of your hospital records.")}
    <div class="backups">
      <section class="panel"><span class="tile blue">${icon("database-backup")}</span>
        <div><h3>Download records</h3><p>Encrypt core registers and a read-only care operations archive. Accounts, audit logs, counters and requests are excluded.</p></div>
        ${action("export", "download", "Download backup")}</section>
      <section class="panel"><span class="tile green">${icon("folder-up")}</span>
        <div><h3>Restore from a backup</h3><p>Restore core registers or review an offline intake draft. Matching records will be overwritten.</p></div>
        <label class="file-button">${icon("upload")}Choose JSON file<input type="file" id="restore" accept=".json,application/json"></label></section>
      <section class="panel"><span class="tile purple">${icon("flask-conical")}</span>
        <div><h3>Training records</h3><p>Import practice records for staff training.</p><a class="link" href="app.html?demo=1">Explore the workspace</a></div>
        ${action("sample", "plus", "Import training records", "")}</section>
    </div>`;
}
