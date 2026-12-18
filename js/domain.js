import { today, shiftDay, zone, localDate } from "./ui.js";

export const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const activeStages = ["Waiting", "Called", "In consultation"];
export const queueStages = [...activeStages, "Completed", "Cancelled"];
export const isLive = a => a.status === "Scheduled" && activeStages.includes(a.stage);
export const slotKey = a => a && a.status !== "Cancelled" ? `${a.doctorId}_${a.date}_${a.time}` : "";
export const defaults = { days: [6,0,1,2,3,4], start: "08:00", end: "17:00", interval: 30 };
export const schedule = doctor => ({ ...defaults, ...doctor?.schedule });
export const worksOn = (doctor, day) => Boolean(doctor && !doctor.onLeave && !doctor.closedDays?.includes(day) &&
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

export function doctorState(doctor,appointments,now=new Date()){
  const day=localDate(now),time=localTime(now),s=schedule(doctor);
  const visits=appointments.filter(a=>a.doctorId===doctor.id && a.status!=="Cancelled" && a.date===day);
  if(visits.some(a=>a.inConsultation || a.stage==="In consultation" || a.stage==="Called"))return "Busy";
  if(!worksOn(doctor,day)||time<s.start||time>=s.end)return "Away";
  const minute=minutes(time);
  let pause=false;
  for(const v of visits){
    const finished=v.finishedAt?.toDate?.();
    if(finished){
      if(now>=finished && now-finished<BREAK_MINUTES*60000)pause=true;
      continue;
    }
    if(v.status==="Completed")continue;
    const start=minutes(v.time),end=start+(v.durationMinutes||s.interval);
    if(start<=minute && minute<end)return "Busy";
    if(end<=minute && minute<end+BREAK_MINUTES)pause=true;
  }
  return pause?"On break":"Available";
}
export function availableNow(doctor,appointments){
  return doctorState(doctor,appointments)==="Available";
}

export const BREAK_MINUTES=5;
export function minutes(time) {
  const [h,m]=time.split(":").map(Number);
  return h*60+m;
}
const clock=i=>String(Math.floor(i/60)).padStart(2,"0")+":"+String(i%60).padStart(2,"0");
export const validDuration=n=>Number.isInteger(n)&&n>=5&&n<=120;

// All minute starts in Mogadishu time. Keep each existing visit's booked length.
export function freeTimes(doctor,day,appointments,except,now=new Date()){
  const currentDay=localDate(now);
  if(!day || day<currentDay || !worksOn(doctor,day))return [];
  const {start,end,interval}=schedule(doctor);
  if(!validDuration(interval))return [];
  const current=minutes(localTime(now));
  const busy=appointments.filter(a=>(!except || a.id!==except) &&
    a.status!=="Cancelled" && a.doctorId===doctor.id && a.date===day);
  const spans=busy.map(a=>{
    const from=minutes(a.time);
    return [from,from+(a.durationMinutes||interval)+BREAK_MINUTES];
  });
  if(day===currentDay)for(const a of busy){
    if(a.stage==="In consultation" || a.inConsultation)spans.push([current,current+BREAK_MINUTES]);
    const ended=a.finishedAt?.toDate?.();
    if(ended && localDate(ended)===day)spans.push([current,Math.ceil((ended-now)/60000)+current+BREAK_MINUTES]);
  }
  const times=[];
  for(let i=Math.max(minutes(start),day===currentDay?current:0);i+interval<=minutes(end);i++){
    if(!spans.some(([a,b])=>i<b && a<i+interval+BREAK_MINUTES))times.push(clock(i));
  }
  return times;
}
export function timeChoice(doctor,day,time,appointments,except,now=new Date()){
  const options=freeTimes(doctor,day,appointments,except,now);
  const next=options.find(x=>x>=time);
  const live=day===localDate(now) && time===localTime(now) && appointments.some(a=>
    a.doctorId===doctor?.id && a.date===day && a.status!=="Cancelled" && (a.stage==="In consultation"||a.inConsultation));
  const s=schedule(doctor);
  const past=day<localDate(now) || (day===localDate(now) && time<localTime(now));
  const closed=!worksOn(doctor,day) || time<s.start || minutes(time)+s.interval>minutes(s.end);
  const pause=appointments.some(a=>{
    if(a.doctorId!==doctor?.id || a.status==="Cancelled" || a.date!==day || (except && a.id===except))return false;
    const end=minutes(a.time)+(a.durationMinutes||s.interval);
    return minutes(time)>=end && minutes(time)<end+BREAK_MINUTES;
  });
  return {ok:!!time && next===time,next,live,past,closed,pause,delay:next && time?minutes(next)-minutes(time):0};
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
    return { stage:"Waiting", queuedAt:new Date().toISOString(), checkedIn:today(), urgent:false };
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
