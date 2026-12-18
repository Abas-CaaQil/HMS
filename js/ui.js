export const $ = s => document.querySelector(s);
export const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const money = n => currency.format(Number(n || 0));
export const sum = (list, fn) => list.reduce((t, x) => t + Number(fn(x) || 0), 0);
export const zone = "Africa/Mogadishu";
const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
export const localDate = (date = new Date()) => calendar.format(date);
export const shiftDay = (day, offset) => localDate(new Date(Date.parse(day + "T12:00:00Z") + offset * 86400000));
export const locale = () => document.documentElement.lang === "so" ? "so-SO" : "en-GB";
export const today = () => localDate();
const shortDate = () => new Intl.DateTimeFormat(locale(), { month: "short", day: "numeric", year: "numeric" });
export function dateLabel(value) {
  const d = new Date(value + "T12:00:00");
  return isNaN(d) ? esc(value) : `<time datetime="${esc(value)}">${shortDate().format(d)}</time>`;
}
export function icons() {
  // Leave previously rendered icons intact on searches and live updates.
  if (!window.lucide || !$("i[data-lucide]")) return;
  window.lucide.createIcons({ attrs: { "aria-hidden": "true", "stroke-width": "1.8" } });
  for (const svg of document.querySelectorAll("svg[data-lucide]")) svg.removeAttribute("data-lucide");
}
export const icon = name => `<i aria-hidden="true" data-lucide="${name}"></i>`;
export const button = (act, id, symbol, label) =>
  `<button type="button" class="icon" data-act="${act}" data-id="${esc(id)}" title="${label}" aria-label="${label}">${icon(symbol)}</button>`;
export const action = (act, symbol, label, style = "primary", id = "") =>
  `<button type="button" class="${style}" data-act="${act}" data-id="${esc(id)}">${icon(symbol)}${label}</button>`;
export const visitLabel = a=>a?.dayNumber ? "No. "+esc(a.dayNumber) : "Pending number";
export const brand = `<div class="print-brand" translate="no"><img class="wordmark" src="images/mogadishu-health-cluster-logo.webp" width="575" height="188" alt="Mogadishu Health Cluster"><small>Mogadishu, Somalia</small></div>`;
export const roleName = (r,superAdmin=false) => r === "admin" ? (superAdmin ? "Hospital Super Admin" : "Admin") : r === "doctor" ? "Doctor" : r === "cashier" ? "Cashier" : "Staff";
export function avatar(name) {
  const words = String(name || "?").trim().split(/\s+/).filter(w => !/^dr\.?$/i.test(w));
  const initials = words.slice(0, 2).map(w => w[0]).join("").toUpperCase();
  return `<span class="avatar tone-${initials.charCodeAt(0) % 4}" aria-hidden="true">${esc(initials)}</span>`;
}
export const person = name => `<span class="person" translate="no">${avatar(name)}<strong>${esc(name)}</strong></span>`;
export const empty = (label, symbol = "inbox", extra = "") =>
  `<div class="empty"><span class="tile">${icon(symbol)}</span><strong>${label}</strong>${extra}</div>`;
export const heading = (title, subtitle, buttons = "") =>
  `<div class="page-heading"><div><h2>${title}</h2><p>${subtitle}</p></div><div class="actions noprint">${buttons}</div></div>`;
export const stat = (label, value, symbol, tone, link = "") => {
  const body = `<span class="tile ${tone}">${icon(symbol)}</span><div><span>${label}</span><strong>${value}</strong></div>`;
  return link ? `<a class="stat panel" href="#${link}">${body}</a>` : `<div class="stat panel">${body}</div>`;
};
export function table(head, rows, fallback) {
  if (!rows.length) return fallback;
  return `<div class="scroll"><table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(row => `<tr>${row.map((value, i) => `<td data-label="${esc(head[i])}">${value}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
export const patientStatus = patient => patient.archived ? '<span class="badge amber">Inactive</span>' : badge("Active");
export function badge(label) {
  const tone = { Waiting: "amber", Called: "purple", "In consultation": "blue", Urgent: "red", Active: "green", Archived: "amber", Expired: "red", "Low stock": "amber", "Expires soon":"amber", "In stock":"green", Completed: "green", Scheduled: "blue", Cancelled: "red", Paid: "green", Partial: "amber", Unpaid: "red" }[label] || "blue";
  return `<span class="badge ${tone}">${esc(label)}</span>`;
}
