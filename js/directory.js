import { SCHEMA, STATUSES, ROLES, roleGroup, duties } from "./schema.js";
import { totals } from "./overview.js";
import { $, esc, icon, action, button, badge, patientStatus, empty, table, money, dateLabel, person, heading, roleName } from "./ui.js";

import { visitLabel } from "./ui.js";
import { doctorCards, portrait, contact, availability } from "./care.js";
import { inventoryStats } from "./workspace.js";
import { shortId, stockFlags } from "./domain.js";

const titles = {
  patients: ["Patient directory", "Find patient details and review visit history.", "Register patient", "user-plus"],
  doctors: ["Doctor directory", "Find clinicians by name, specialty or department.", "Add doctor", "user-plus"],
  departments: ["Hospital departments", "Manage departments and their locations.", "Add department", "building-2"],
  appointments: ["Appointment schedule", "Browse visits by patient, doctor, date or status.", "Book appointment", "calendar-plus"],
  records: ["Medical history", "Review diagnoses and treatments by patient or clinician.", "Add record", "clipboard-plus"],
  bills: ["Billing overview", "Track charges, record payments and print receipts.", "Create bill", "plus"],
  medicines: ["Medicine inventory","Review low stock and batches expiring within 30 days.","Add medicine","package-plus"],
  accounts: ["Staff access", "Manage staff logins and assigned roles.", "Add staff login", "user-plus"]
};
const filterFields = {
  patients: ["gender", "All genders", ["Female", "Male"]],
  appointments: ["status", "All statuses", STATUSES],
  bills: ["payment", "All balances", ["Paid", "Partial", "Unpaid"]],
  medicines: ["alert","All batches",["Low stock","Expires soon","Expired","In stock"]],
  accounts: ["role", "All roles", ROLES]
};
const staffFields = [{ key: "name", label: "Name" }, { key: "email", label: "Email" }, { key: "role", label: "Role" }, { key:"duties", label:"Duties" }];
const payment = row => row.total <= row.paid ? "Paid" : row.paid ? "Partial" : "Unpaid";
const pageSize = 10;
function listLabel(view) {
  if (view === "accounts") return "staff accounts";
  if (view === "appointments") return "appointments";
  if (view === "bills") return "bills";
  if (view === "medicines") return "medicines";
  return SCHEMA[view].title.toLowerCase();
}
const isDated = view => ["appointments", "records", "bills"].includes(view);

export function directory(view, { me, canWrite, data }) {
  const staff = view === "accounts";
  const [title, desc, label, symbol] = titles[view];
  const buttons = [];
  if (view==="patients") buttons.push(action("scan","scan-line","Scan patient ID",""));
  if (view === "doctors" && me.role === "admin") {
    buttons.push(action("account", "contact", "Create doctor login", ""));
  }
  if(staff && me.hospitalSuper)buttons.push(action("hospitalAdmin","shield-plus","Create hospital admin",""));
  if (staff || canWrite(view)) buttons.push(action(staff ? "staff" : "add", symbol, label));
  const filter = view === "doctors" ? ["specialty","All specialties",[]] : filterFields[view];
  const toggle = (act,options) => `<div class="switcher">${options.map(([id,label,symbol],i)=>
    `<button data-act="${act}" data-id="${id}" aria-pressed="${i===0}">${icon(symbol)}${label}</button>`).join("")}</div>`;
  const placeholder = listLabel(view);
  return `${heading(title, desc, buttons.join(""))}
    ${view==="doctors" && me.role==="admin" && !data.doctors.some(d=>!d.demo&&!d.directorySetup)?'<p class="panel">Reception can take appointment requests. To confirm visits, register a doctor. To offer the doctor online, open Booking requests → Online directory.</p>':""}
    ${view === "bills" ? `<div id="totals">${totals(data.bills)}</div>` : ""}
    ${view==="medicines" ? `<div id="stock-totals">${inventoryStats(data.medicines)}</div>` : ""}
    ${view==="patients"?toggle("archiveTab",[["all","All patients","users"],["active","Active","user-check"],["archived","Inactive","archive"]]):""}
    <section class="panel directory ${view==="doctors"?"doctor-directory":""}">
      <div class="toolbar">
        <div class="control"><i data-lucide="search"></i><input id="search" type="search" placeholder="Search ${placeholder}" aria-label="Search ${placeholder}" autocomplete="off"></div>
        ${isDated(view) ? '<input type="date" id="date-filter" aria-label="Filter by date">' : ""}
        ${filter ? `<select id="filter" aria-label="Filter by ${filter[0]}"><option value="">${filter[1]}</option>${filter[2].map(v =>
          `<option value="${esc(v)}" ${view==="doctors"?'translate="no"':""}>${staff ? roleName(v) : esc(v)}</option>`).join("")}</select>` : ""}
        ${view==="appointments"?'<select id="sort-order" aria-label="Sort appointments"><option value="new">Newest date</option><option value="old">Earliest date</option><option value="number">Daily number</option></select>':""}
        ${view==="doctors"?toggle("layout",[["cards","Cards","layout-grid"],["table","Table","list"]]):""}
        <button class="link" data-act="clear" hidden>Clear filters</button>
      </div>
      <div id="list"></div>
    </section>`;
}

function cell(model, view, row, field) {
  const value = row[field.key];
  if (field.key==="phone") return contact(row);
  if (field.key==="dayNumber") return `<b class="visit-number">${visitLabel(row)}</b>`;
  if (field.key==="hospitalId") return esc(model.patientCode(row.patientId));
  if (field.key==="visitDepartment") return esc(model.departmentName(row));
  if (field.key==="archived") return patientStatus(row);
  if (view==="doctors" && field.key==="name")
    return `<span class="person">${portrait(row)}<strong translate="no">${esc(value)}</strong></span> ${availability(row,model)}`;
  if (field.key === "name") return view === "departments" ? `<strong>${esc(value)}</strong>` : person(value);
  if (view==="accounts" && field.key==="duties") return esc(duties[row.role] || "");
  if (field.key === "role") return `<span class="tag">${roleName(value,row.hospitalSuper)}</span>`;
  if (field.type === "ref") {
    const name = model.nameOf(field.to, value);
    if(field.to!=="patients") return esc(name);
    return `<button class="link patient-link" data-act="view" data-id="${esc(value)}">${person(name)}${view==="appointments"?"":`<small>${esc(model.patientCode(value))}</small>`}</button>`;
  }
  if (field.type === "date") return dateLabel(value);
  if (field.key === "total") return money(value);
  if (field.key === "status") {
    if (!model.canWrite(view) || model.preview) return badge(value);
    const tone = ["blue", "green", "red"][STATUSES.indexOf(value)] || "blue";
    return `<select class="status ${tone}" data-status="${esc(row.id)}" aria-label="Appointment status for ${esc(model.nameOf("patients", row.patientId))}">
      ${STATUSES.map(s => `<option value="${s}" ${s === value ? "selected" : ""}>${s}</option>`).join("")}</select>`;
  }
  if (field.type === "textarea") return `<div class="notes">${esc(value)}</div>`;
  return esc(value || (value === 0 ? 0 : "—"));
}

function rowActions(view, row, { me, canWrite, preview }) {
  if(preview && view==="appointments") return button("visitMessage",row.id,"message-circle","Message patient")+button("view",row.patientId,"eye","View patient");
  const actions = [];
  if(view==="appointments" && canWrite("records") && row.status!=="Cancelled")actions.push(button("room",row.id,"stethoscope","Consultation room"));
  if(view==="appointments" && canWrite(view)) actions.push(button("visitMessage",row.id,"message-circle","Message patient"));
  if (view === "accounts") return row.role === "admin" ? (me.hospitalSuper&&!row.hospitalSuper?button("revoke",row.id,"user-x","Revoke administrator"):"—") :
    button("role",row.id,"user-cog","Change role")+button("revoke",row.id,"user-x","Remove access");
  if (view==="doctors") actions.push(button("profile",row.id,"contact","Profile"));
  if (view==="patients" && me.role==="admin" && row.hospitalId) actions.push(button("sharePatient",row.id,"qr-code","Show phone QR"));
  if (view==="patients" && canWrite(view)) actions.push(button("archive",row.id,row.archived?"archive-restore":"archive",row.archived?"Restore patient":"Archive patient"));
  if (view==="records" && row.prescription) actions.push(button("prescription",row.id,"printer","Prescription"));
  if (view==="medicines" && canWrite(view)) actions.push(button("stock",row.id,"package-plus","Adjust stock"));
  if (view === "patients") actions.push(button("view", row.id, "eye", "View patient"));
  if (view === "bills") {
    if (row.total > row.paid) actions.push(button("pay", row.id, "wallet", "Record payment"));
    actions.push(button("invoice",row.id,"file-text","Invoice"));
    actions.push(button("receipt", row.id, "printer", "Print receipt"));
  }
  if (canWrite(view)) {
    actions.push(button("edit", row.id, "pencil", "Edit"));
    if (me.role === "admin") {
      actions.push(button("delete", row.id, "trash-2", "Delete"));
    }
  }
  return `<div class="row-actions">${actions.join("")}</div>`;
}

export function renderRows(view, model, page) {
  const { data, accounts, nameOf } = model;
  const staff = view === "accounts";
  const bills = view === "bills";
  const fields = staff ? staffFields : SCHEMA[view].fields;
  let visible = fields.filter(f=>!["prescription","lab"].includes(f.key));
  if(view==="appointments") visible=[{key:"dayNumber",label:"No."},{key:"hospitalId",label:"Patient ID"},
    {...fields[0],label:"Patient name"},fields[1],{key:"visitDepartment",label:"Department"},fields[2],fields[3],fields[5]];
  const patientTab = $('[data-act="archiveTab"][aria-pressed="true"]')?.dataset.id;
  const archived = patientTab==="archived";
  if(view==="patients") visible.splice(1,0,{key:"archived",label:"Status"});
  if(view==="doctors") visible.splice(3,0,{key:"degree",label:"Degree"},{key:"age",label:"Age"},{key:"nationality",label:"Nationality"});
  const cards = $('[data-act="layout"][aria-pressed="true"]')?.dataset.id==="cards";
  const query = $("#search").value.trim().toLowerCase();
  const date = $("#date-filter")?.value;
  const filter = $("#filter")?.value;
  const filtered = query || date || filter;
  $('[data-act="clear"]').hidden = !filtered;
  const list = (staff ? accounts : data[view]).filter(row => {
    if (view==="patients" && patientTab!=="all" && Boolean(row.archived)!==archived) return false;
    if (date && date !== row.date) return false;
    if (view==="medicines" && filter) {
      const flags=stockFlags(row);
      if (filter==="In stock" ? flags.length : !flags.includes(filter)) return false;
    } else if (filter && filter !== (staff ? roleGroup(row.role) : bills ? payment(row) : view === 'doctors' ? row.specialty : row[filterFields[view][0]])) return false;
    return !query || String(row.hospitalId || (row.patientId && model.patientCode(row.patientId)) || "").toLowerCase().includes(query) ||
      (view==="appointments" && (visitLabel(row)+" "+model.departmentName(row)).toLowerCase().includes(query)) ||
      (!["patients","appointments"].includes(view) && row.id.toLowerCase().includes(query)) ||
      (view==="doctors" && [row.degree,row.nationality,row.languages,row.university,row.email].join(" ").toLowerCase().includes(query)) ||
      fields.map(f => staff && f.key==="role" ? roleGroup(row.role) : f.type === "ref" ? nameOf(f.to, row[f.key]) : row[f.key]).join(" ").toLowerCase().includes(query);
  });
  const order=$("#sort-order")?.value;
  list.sort((a,b)=>isDated(view)? (order==="old"?1:-1)*String(a.date).localeCompare(b.date) ||
    (order==="number"?(a.dayNumber||0)-(b.dayNumber||0):String(a.time).localeCompare(b.time)) :
    String(a.name).localeCompare(b.name));
  const max = Math.max(1, Math.ceil(list.length / pageSize));
  page = Math.min(max, Math.max(1, page));
  const first = pageSize * (page - 1);
  const showActions = model.preview ? ["doctors","patients","records","bills","appointments"].includes(view) : staff || ["doctors","patients"].includes(view) || (view==="appointments" && model.canWrite("records")) || model.canWrite(view);
  const head = [...visible.map(f => f.label), ...(view==="medicines"?["Alerts"]:[]), ...(bills ? ["Paid", "Balance", "Status"] : []), ...(showActions ? ["Actions"] : [])];
  const rows = list.slice(first, first + pageSize).map(row => [
    ...visible.map(f => {
      const value = cell(model,view,row,f);
      if (view==="patients" && f.key==="name") return `<button class="link patient-link" data-act="view" data-id="${esc(row.id)}">${value}<small>${esc(row.hospitalId||"Pending ID")}</small></button>`;
      if (view==="appointments" && f.key==="patientId") return `<div class="visit-detail">${value}<small class="visit-reason" translate="no">${esc(row.reason)}</small></div>`;
      if (view==="records" && f.key==="treatment") return value+["prescription","lab"].filter(k=>row[k]).map(k=>
        `<details><summary>${k==="lab"?"Lab results":"Prescription"}</summary><div class="notes" translate="no">${esc(row[k])}</div></details>`).join("");
      return value;
    }),
    ...(view==="medicines"?[stockFlags(row).map(badge).join(" ") || badge("In stock")]:[]),
    ...(bills ? [money(row.paid), `<strong>${money(row.total - row.paid)}</strong>`, badge(payment(row))] : []),
    ...(showActions ? [rowActions(view, row, model)] : [])
  ]);
  const fallback = filtered ? empty("No matching records", "search-x", "Try a different search or clear your filters.") :
    empty(archived ? "No archived patients" : `No ${listLabel(view)} yet`, staff ? "contact" : SCHEMA[view].icon);
  $("#list").innerHTML = (cards && rows.length ? doctorCards(list.slice(first,first+pageSize),model) : table(head, rows, fallback)) + (rows.length ? `<div class="pager">
    <span role="status">${first + 1}–${first + rows.length} of ${list.length}</span>
    ${max > 1 ? `<div>${button("prev", "", "chevron-left", "Previous page")}${page} / ${max}${button("next", "", "chevron-right", "Next page")}</div>` : ""}
    </div>` : "");
  if (max > 1) {
    $('[data-act="prev"]').disabled = page === 1;
    $('[data-act="next"]').disabled = page === max;
  }
  return page;
}
