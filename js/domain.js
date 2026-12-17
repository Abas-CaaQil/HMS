import { today, shiftDay, zone } from "./ui.js";

export const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const activeStages = ["Waiting", "Called", "In consultation"];
export const queueStages = [...activeStages, "Completed", "Cancelled"];
export const isLive = a => a.status === "Scheduled" && activeStages.includes(a.stage);
export const slotKey = a => a && a.status !== "Cancelled" ? `${a.doctorId}_${a.date}_${a.time}` : "";
export const defaults = { days: [6,0,1,2,3,4], start: "08:00", end: "17:00", interval: 30 };
export const schedule = doctor => ({ ...defaults, ...doctor?.schedule });
export const worksOn = (doctor, day) => Boolean(doctor && !doctor.onLeave &&
  schedule(doctor).days.includes(new Date(day + "T12:00:00Z").getUTCDay()));
export const shortId = id => String(id).slice(-8).toUpperCase();

export function dialNumber(raw) {
  let n=String(raw||"").trim().replace(/[\s().-]/g,"").replace(/^00/,"+");
  if(/^0?[1-9]\d{8}$/.test(n)) n="+252"+n.replace(/^0/,"");
  if(/^252[1-9]\d{8}$/.test(n)) n="+"+n;
  if(n.startsWith("+252")) return /^\+252[1-9]\d{8}$/.test(n)?n:"";
  return /^\+[1-9]\d{7,14}$/.test(n)?n:"";
}

export const localTime = (now = new Date()) => now.toLocaleTimeString("en-GB",
  {timeZone:zone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});

export function availableNow(doctor, appointments) {
  const time = localTime();
  const {start,end} = schedule(doctor);
  // Staff see a schedule estimate only. A live consultation takes precedence.
  return worksOn(doctor,today()) && start <= time && time < end &&
    !appointments.some(a=>a.doctorId===doctor.id && isLive(a) && a.stage!=="Waiting");
}

function minutes(time) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}
export function freeTimes(doctor, day, appointments, except) {
  if (!day || day < today() || !worksOn(doctor, day)) return [];
  const { start, end, interval } = schedule(doctor);
  const taken = appointments.filter(a => (!except || a.id !== except) && a.status !== "Cancelled"
    && a.doctorId === doctor.id && a.date === day).map(a => [minutes(a.time),a.durationMinutes || interval]);
  const times = [];
  const now = localTime();
  const currentDay = today();
  if (![15,30,60].includes(interval)) return times;
  for (let i = minutes(start); i + interval <= minutes(end); i += interval) {
    const time = [Math.floor(i / 60), i % 60].map(n => String(n).padStart(2, "0")).join(":");
    if (day === currentDay && time <= now) continue;
    if (!taken.some(([start,length])=>i<start+length && start<i+interval)) times.push(time);
  }
  return times;
}
export function nextOpening(doctor, appointments) {
  if (!doctor || doctor.onLeave) return null;
  for (let i = 0; i < 60; i++) {
    const day = shiftDay(today(), i);
    const times = freeTimes(doctor, day, appointments);
    if (times.length) return {day,time:times[0]};
  }
  return null;
}

export function dailyRevenue(bills, end = today()) {
  const totals = new Map(Array.from({length:7},(_,i)=>[shiftDay(end,i-6),0]));
  for (const bill of bills) for (const payment of bill.payments || []) {
    const cents = Math.round(Number(payment.amount) * 100);
    if (totals.has(payment.date) && Number.isSafeInteger(cents) && cents > 0)
      totals.set(payment.date, totals.get(payment.date) + cents);
  }
  return Array.from(totals, ([date,cents])=>({date,amount:cents/100}));
}
export function queueOrder(appointments, policy = "first") {
  // A fixed boost still lets a routine check-in ahead after a long wait.
  const score = a => Date.parse(a.queuedAt) - (a.urgent ? 30 * 60000 : 0);
  return appointments.filter(isLive).sort((a,b) =>
    (policy === "first" && Number(!!b.urgent) - Number(!!a.urgent)) ||
    score(a) - score(b) || a.id.localeCompare(b.id));
}
export function queueChange(row, command) {
  const stale = "This visit changed. Refresh the queue and try again.";
  if (!row || row.status !== "Scheduled") throw Error(stale);
  if (command === "checkin" && !row.stage && row.date === today()) {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const queueCode = Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>alphabet[n%32]).join("");
    return { stage:"Waiting", queuedAt:new Date().toISOString(), checkedIn:today(), urgent:false,queueCode };
  }
  if (command === "urgent" && row.stage === "Waiting") return { urgent:!row.urgent };
  if (command === "call" && row.stage === "Waiting") return { stage:"Called" };
  if (command === "consult" && row.stage === "Called") return { stage:"In consultation" };
  if (command === "finish" && row.stage === "In consultation") return { stage:"Completed", status:"Completed" };
  if (command === "cancelVisit" && isLive(row)) return { stage:"Cancelled", status:"Cancelled" };
  throw Error(stale);
}
export function stockFlags(row) {
  const alerts = [];
  if (row.expiry < today()) alerts.push("Expired");
  else if (row.expiry <= shiftDay(today(),30)) alerts.push("Expires soon");
  if (row.quantity <= row.threshold) alerts.push("Low stock");
  return alerts;
}
export function validateStock(row) {
  if (![row.threshold,row.quantity].every(n => Number.isSafeInteger(n) && n >= 0))
    throw Error("Stock and threshold must be whole numbers of zero or more.");
}
