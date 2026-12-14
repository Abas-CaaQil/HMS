import { auth, db, signupAuth } from "./firebase.js";
import { onAuthStateChanged, signOut, createUserWithEmailAndPassword, deleteUser, setPersistence, inMemoryPersistence } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, getDoc, onSnapshot, addDoc, setDoc, updateDoc, deleteDoc, writeBatch, runTransaction, query as dbQuery, where }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { SCHEMA, LINKS, STATUSES, METHODS } from "./schema.js";
import { sampleData } from "./sample.js";

const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = n => "$" + Number(n || 0).toFixed(2);
const today = () => new Date().toLocaleDateString("en-CA");
const sum = (list, fn) => list.reduce((t, x) => t + Number(fn(x) || 0), 0);
const data = Object.fromEntries(Object.keys(SCHEMA).map(k => [k, []]));
const dialog = $("#dialog");
let me, view = "dashboard", query = "", accounts = [];

const canRead = c => SCHEMA[c].read.includes(me.role);
const canWrite = c => SCHEMA[c].write.includes(me.role);
const find = (c, id) => data[c].find(x => x.id === id);
const nameOf = (c, id) => find(c, id)?.name ?? "Unknown";
const icons = () => window.lucide?.createIcons();
const button = (act, id, icon, label) =>
  `<button class="icon" data-act="${act}" data-id="${esc(id)}" title="${label}" aria-label="${label}"><i data-lucide="${icon}"></i></button>`;

function toast(text, bad) {
  const t = $("#toast");
  t.textContent = text;
  t.className = bad ? "show bad" : "show";
  clearTimeout(t.timer);
  t.timer = setTimeout(() => t.className = "", 4000);
}
const fail = e => toast(e.code === "permission-denied" ? "Your role does not allow this action." : "Could not complete: " + e.message, true);

// ---------- Sign in and live data ----------
onAuthStateChanged(auth, async user => {
  if (!user) return location.replace("index.html");
  if (me) return;
  try {
    const profile = await getDoc(doc(db, "users", user.uid));
    if (!profile.exists() || !["admin", "staff", "receptionist", "cashier", "doctor"].includes(profile.data().role)) {
      sessionStorage.setItem("loginError", "This account has no role yet. Ask the administrator.");
      return signOut(auth);
    }
    me = profile.data();
    start();
  } catch (e) {
    console.error(e);
    sessionStorage.setItem("loginError", "Could not verify your account. Contact the administrator.");
    await signOut(auth); // stay locked and return to the login page
  }
});

function start() {
  document.body.classList.remove("locked");
  if (me.role === "doctor") {
    SCHEMA.appointments.title = "My appointments";
    if (!me.doctorId) toast("Your login is not linked to a doctor profile. Ask the administrator.", true);
  }
  $("#who").textContent = `${me.name} (${me.role})`;
  const nav = [["dashboard", "Dashboard", "layout-dashboard"],
    ...Object.keys(SCHEMA).filter(c => canRead(c) && (c !== "departments" || me.role === "admin"))
      .map(c => [c, SCHEMA[c].title, SCHEMA[c].icon])];
  if (canRead("bills")) nav.push(["reports", "Reports", "chart-column"]);
  if (me.role === "admin") nav.push(["accounts", "Staff accounts", "id-card"], ["backup", "Backup", "database-backup"]);
  $("#nav").innerHTML = nav.map(([v, t, i]) => `<a href="#${v}"><i data-lucide="${i}"></i>${t}</a>`).join("");

  const waiting = new Set(Object.keys(SCHEMA).filter(canRead));
  const route = () => {
    const hash = location.hash.slice(1);
    view = nav.some(n => n[0] === hash) ? hash : "dashboard";
    query = "";
    $("#nav").querySelectorAll("a").forEach(a => a.classList.toggle("on", a.hash === "#" + view));
    $("#title").textContent = nav.find(n => n[0] === view)[1];
    if (!waiting.size) render();
  };
  if (me.role === "admin") onSnapshot(collection(db, "users"), snap => {
    accounts = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    if (view === "accounts" && !waiting.size) render();
  }, fail);
  addEventListener("hashchange", route);
  route();
  for (const c of [...waiting]) {
    // Doctors may only request their own appointments; the rules enforce the same.
    const source = c === "appointments" && me.role === "doctor"
      ? dbQuery(collection(db, c), where("doctorId", "==", me.doctorId || "unlinked"))
      : collection(db, c);
    onSnapshot(source, snap => {
      data[c] = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      waiting.delete(c);
      if (!waiting.size) render();
    }, e => {
      $("#main").innerHTML = `<p class="error">Could not load ${c}. ${esc(e.message)} Reload to try again.</p>`;
    });
  }
  icons();
}

// ---------- Views ----------
function table(head, rows, empty) {
  if (!rows.length) return `<p class="empty">${empty}</p>`;
  return `<div class="scroll"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(r => `<tr>${r.map(v => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

function cell(c, row, field) {
  if (field.type === "ref") return esc(nameOf(field.to, row[field.key]));
  if (field.key === "total") return money(row.total);
  if (field.key === "status" && canWrite(c))
    return `<select data-status="${esc(row.id)}" aria-label="Status">${STATUSES.map(s =>
      `<option ${s === row.status ? "selected" : ""}>${s}</option>`).join("")}</select>`;
  return esc(row[field.key]);
}

function rows() {
  const { fields } = SCHEMA[view];
  const text = r => fields.map(f => f.type === "ref" ? nameOf(f.to, r[f.key]) : r[f.key]).join(" ").toLowerCase();
  const list = data[view].filter(r => text(r).includes(query))
    .sort((a, b) => fields[0].type === "ref" ? String(b.date).localeCompare(a.date) : String(a.name).localeCompare(b.name));
  const bills = view === "bills";
  const head = [...fields.map(f => f.label), ...(bills ? ["Paid", "Balance"] : []), "Actions"];
  return table(head, list.map(r => [
    ...fields.map(f => cell(view, r, f)),
    ...(bills ? [money(r.paid), `<b class="${r.total > r.paid ? "due" : ""}">${money(r.total - r.paid)}</b>`] : []),
    (view === "patients" ? button("view", r.id, "eye", "View patient") : "") +
    (bills ? (r.total > r.paid ? button("pay", r.id, "wallet", "Record payment") : "") + button("receipt", r.id, "printer", "Print receipt") : "") +
    (canWrite(view) ? button("edit", r.id, "pencil", "Edit") : "") +
    (canWrite(view) && (!bills || me.role === "admin") && !(view === "patients" && me.role === "receptionist") ? button("delete", r.id, "trash-2", "Delete") : "")
  ]), query ? "Nothing matches your search." : "No entries yet.");
}

const stat = (label, value, icon) => `<div class="stat"><i data-lucide="${icon}"></i><span>${label}</span><strong>${value}</strong></div>`;

function dashboard() {
  const next = data.appointments.filter(a => a.status === "Scheduled" && a.date >= today())
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 6);
  return `<div class="stats">
    ${stat("Total patients", data.patients.length, "users")}
    ${stat("Total doctors", data.doctors.length, "stethoscope")}
    ${stat("Total appointments", canRead("appointments") ? data.appointments.length : "Restricted", "calendar-days")}
    ${stat("Total revenue", canRead("bills") ? money(sum(data.bills, b => b.paid)) : "Restricted", "wallet")}
  </div>${canRead("appointments") ? `<section><h2>Upcoming appointments</h2>${table(["Date", "Time", "Patient", "Doctor"],
    next.map(a => [esc(a.date), esc(a.time), esc(nameOf("patients", a.patientId)), esc(nameOf("doctors", a.doctorId))]),
    "No upcoming appointments.")}</section>` : ""}`;
}

function reports() {
  const b = data.bills, payments = b.flatMap(x => x.payments || []);
  const pairs = (title, list) => `<section><h2>${title}</h2>${table(["Item", "Value"], list, "No data yet.")}</section>`;
  return `<button class="primary noprint" data-act="print"><i data-lucide="printer"></i>Print report</button>
    ${pairs("Financial summary", [["Total billed", money(sum(b, x => x.total))], ["Total received", money(sum(b, x => x.paid))],
      ["Outstanding", money(sum(b, x => x.total - x.paid))]])}
    ${pairs("Received by payment method", METHODS.map(m => [m, money(sum(payments.filter(p => p.method === m), p => p.amount))]))}
    ${canRead("appointments") ? pairs("Appointments by status", STATUSES.map(s => [s, data.appointments.filter(a => a.status === s).length])) : ""}`;
}

function staffPage() {
  return `<button class="primary" data-act="staff"><i data-lucide="user-plus"></i>Add staff login</button>
    <section>${table(["Name", "Email", "Role", "Actions"], accounts.map(a =>
      [esc(a.name), esc(a.email || "Not recorded"), esc(a.role),
       a.role === "admin" ? "" : button("revoke", a.id, "user-x", "Remove access")]), "No accounts yet.")}</section>`;
}

function backup() {
  return `<section><h2>Back up records</h2><p>Download all hospital records as a JSON file. User accounts are not included.</p>
    <button class="primary" data-act="export"><i data-lucide="download"></i>Download backup</button></section>
    <section><h2>Restore a backup</h2><p>Entries with the same ID are overwritten. Other entries are kept.</p>
    <input type="file" id="restore" accept=".json,application/json"></section>
    <section><h2>Demo data</h2><p>Add fictional patients, doctors, appointments and bills.</p>
    <button data-act="sample">Load sample data</button></section>`;
}

function render() {
  const main = $("#main");
  if (view === "dashboard") main.innerHTML = dashboard();
  else if (view === "accounts") main.innerHTML = staffPage();
  else if (view === "reports") main.innerHTML = reports();
  else if (view === "backup") { if (!$("#restore")) main.innerHTML = backup(); }
  else {
    if (main.dataset.view !== view || !$("#list")) {
      main.innerHTML = `<div class="toolbar"><input id="search" type="search" placeholder="Search ${SCHEMA[view].title.toLowerCase()}" aria-label="Search">
        ${canWrite(view) ? `<button class="primary" data-act="add"><i data-lucide="plus"></i>Add ${SCHEMA[view].one}</button>` : ""}
        ${view === "doctors" && me.role === "admin" ? `<button data-act="account"><i data-lucide="user-plus"></i>Create doctor login</button>` : ""}</div>
        <section id="list"></section>`;
    }
    $("#list").innerHTML = rows();
  }
  main.dataset.view = view;
  icons();
}

// ---------- Dialogs and forms ----------
function open(title, body, onSave) {
  dialog.innerHTML = `<form><h2>${title}</h2>${body}<p class="error" role="alert"></p><menu>
    <button type="button" data-act="close">Close</button>${onSave ? `<button class="primary">Save</button>` : ""}</menu></form>`;
  dialog.querySelector("form").onsubmit = async e => {
    e.preventDefault();
    const save = e.target.querySelector("menu .primary");
    save.disabled = true;
    save.textContent = "Saving…";
    try {
      await onSave(Object.fromEntries(new FormData(e.target)));
      dialog.close();
      toast("Saved");
    } catch (err) {
      e.target.querySelector(".error").textContent = err.message;
      save.disabled = false;
      save.textContent = "Save";
    }
  };
  dialog.showModal();
  icons();
}

function input(field, value) {
  const attrs = `name="${field.key}" required`;
  if (field.type === "textarea") return `<textarea ${attrs} rows="3">${esc(value)}</textarea>`;
  if (field.type === "ref" || field.type === "select") {
    const options = field.type === "ref" ? data[field.to].map(x => [x.id, x.name]) : field.options.map(o => [o, o]);
    return `<select ${attrs}><option value="">Choose…</option>${options.map(([v, t]) =>
      `<option value="${esc(v)}" ${v === value ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
  }
  const limits = field.key === "age" ? `min="0" max="130" step="1"` : field.key === "total" ? `min="0.01" step="0.01"` : "";
  return `<input ${attrs} type="${field.type}" ${limits} value="${esc(value)}">`;
}

function edit(c, id) {
  const old = id ? find(c, id) : {};
  const defaults = { date: today(), status: "Scheduled", blood: "Unknown" };
  const body = SCHEMA[c].fields.map(f => `<label>${f.label}${input(f, old[f.key] ?? defaults[f.key] ?? "")}</label>`).join("");
  open(`${id ? "Edit" : "Add"} ${SCHEMA[c].one}`, body, async values => {
    for (const f of SCHEMA[c].fields) {
      values[f.key] = values[f.key].trim();
      if (!values[f.key]) throw new Error(`Enter ${f.label.toLowerCase()}.`);
      if (f.type === "number") values[f.key] = Number(values[f.key]);
    }
    if (c === "appointments" && values.status !== "Cancelled" && data.appointments.some(a => a.id !== id &&
      a.status !== "Cancelled" && a.doctorId === values.doctorId && a.date === values.date && a.time === values.time))
      throw new Error("This doctor already has an appointment at that time.");
    if (c === "bills") {
      if (values.total < (old.paid || 0)) throw new Error("Total cannot be less than the amount already paid.");
      if (!id) Object.assign(values, { paid: 0, payments: [] });
    }
    await (id ? updateDoc(doc(db, c, id), values) : addDoc(collection(db, c), values));
  });
}

function pay(id) {
  const bill = find("bills", id);
  const balance = (bill.total - bill.paid).toFixed(2);
  open("Record payment", `<p>Balance: <b>${money(balance)}</b></p>
    <label>Amount<input name="amount" type="number" min="0.01" max="${balance}" step="0.01" required></label>
    <label>Method<select name="method">${METHODS.map(m => `<option>${m}</option>`).join("")}</select></label>`,
    ({ amount, method }) => runTransaction(db, async tx => {
      // Re-read inside a transaction so two computers cannot overpay the same bill.
      const target = doc(db, "bills", id);
      const b = (await tx.get(target)).data();
      const paid = Math.round((b.paid + Number(amount)) * 100) / 100;
      if (paid > b.total) throw new Error("Payment is more than the balance.");
      tx.update(target, { paid, payments: [...(b.payments || []), { amount: Number(amount), method, date: today() }] });
    }));
}

// Creates the login and its role profile together, keeping the admin signed in.
async function addAccount(email, password, profile) {
  await setPersistence(signupAuth, inMemoryPersistence);
  const { user } = await createUserWithEmailAndPassword(signupAuth, email.trim(), password);
  try {
    await setDoc(doc(db, "users", user.uid), { ...profile, email: email.trim() });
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
  if (!confirm("Remove this person's access?")) return;
  await deleteDoc(doc(db, "users", id));
  toast("Access removed");
}

function viewPatient(id) {
  const p = find("patients", id);
  const history = (c, head, map) => canRead(c) ? `<h3>${SCHEMA[c].title}</h3>${table(head,
    data[c].filter(x => x.patientId === id).sort((a, b) => b.date.localeCompare(a.date)).map(map), "None yet.")}` : "";
  open(esc(p.name), `<dl>${SCHEMA.patients.fields.slice(1).map(f => `<dt>${f.label}</dt><dd>${esc(p[f.key])}</dd>`).join("")}</dl>
    ${history("records", ["Date", "Doctor", "Diagnosis", "Treatment"], r =>
      [esc(r.date), esc(nameOf("doctors", r.doctorId)), esc(r.diagnosis), esc(r.treatment)])}
    ${history("appointments", ["Date", "Doctor", "Status"], a =>
      [esc(a.date), esc(nameOf("doctors", a.doctorId)), esc(a.status)])}`);
}

function receipt(id) {
  const b = find("bills", id);
  open("Payment receipt", `<p><b>E5 Hospital</b><br>Receipt ${esc(id.slice(0, 8).toUpperCase())}<br>Date: ${esc(b.date)}<br>
    Patient: ${esc(nameOf("patients", b.patientId))}<br>Service: ${esc(b.description)}</p>
    ${table(["Payment date", "Method", "Amount"], (b.payments || []).map(p => [esc(p.date), esc(p.method), money(p.amount)]), "No payments yet.")}
    <p>Total: ${money(b.total)}<br>Paid: ${money(b.paid)}<br><b>Balance: ${money(b.total - b.paid)}</b></p>
    <button type="button" class="primary noprint" data-act="print"><i data-lucide="printer"></i>Print receipt</button>`);
}

async function remove(c, id) {
  const [key, others] = LINKS[c] || ["", []];
  const used = others.find(o => data[o].some(x => x[key] === id));
  if (used) return toast(`Cannot delete: it is still used in ${SCHEMA[used].title.toLowerCase()}.`, true);
  if (!confirm(`Delete this ${SCHEMA[c].one}? This cannot be undone.`)) return;
  await deleteDoc(doc(db, c, id));
  toast("Deleted");
}

// ---------- Backup and restore ----------
function download() {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  link.download = `hospital-backup-${today()}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

async function restore(source) {
  const all = Object.keys(SCHEMA).flatMap(c => {
    const list = source?.[c] ?? [];
    if (!Array.isArray(list) || list.some(x => typeof x?.id !== "string" || !x.id || x.id.includes("/")))
      throw new Error(`The file has invalid ${c} data.`);
    return list.map(x => [c, x]);
  });
  if (!all.length) throw new Error("The file has no hospital records.");
  for (let i = 0; i < all.length; i += 400) {
    const batch = writeBatch(db);
    all.slice(i, i + 400).forEach(([c, { id, ...fields }]) => batch.set(doc(db, c, id), fields));
    await batch.commit();
  }
  toast(`${all.length} entries saved`);
}

// ---------- Events ----------
const actions = {
  add: () => edit(view), edit: id => edit(view, id), delete: id => remove(view, id),
  view: viewPatient, account: createLogin, staff: createStaff, revoke, pay, receipt, export: download, close: () => dialog.close(),
  print: () => window.print(),
  sample: () => confirm("Load the fictional sample data?") && restore(sampleData()),
  logout: () => signOut(auth), menu: () => document.body.classList.toggle("menu")
};

document.addEventListener("click", async e => {
  if (e.target.closest("#nav a")) document.body.classList.remove("menu");
  const el = e.target.closest("[data-act]");
  if (!el) return;
  try { await actions[el.dataset.act](el.dataset.id); } catch (err) { fail(err); }
});
document.addEventListener("input", e => {
  if (e.target.id !== "search") return;
  query = e.target.value.trim().toLowerCase();
  render();
});
document.addEventListener("change", async e => {
  const el = e.target;
  try {
    if (el.dataset.status) await updateDoc(doc(db, "appointments", el.dataset.status), { status: el.value });
    if (el.id === "restore" && el.files[0] && confirm("Restore this backup?")) {
      await restore(JSON.parse(await el.files[0].text()));
      el.value = "";
    }
  } catch (err) { fail(err); }
});
