import { isLive, queueOrder } from "./domain.js";

// The display is a separate, opener-free tab. Only this allowlist crosses tabs.
export function queueRows(model, department = "") {
  const {data,me} = model;
  const desks = new Map([...data.doctors].sort((a,b)=>a.id.localeCompare(b.id)).map((d,i)=>[d.id,i+1]));
  const doctors = data.doctors.filter(d=>(me.role!=="doctor" || d.id===me.doctorId) &&
    (!department || d.departmentId===department));
  const allowed = new Set(doctors.map(d=>d.id));
  const visits = data.appointments.filter(a=>allowed.has(a.doctorId) && (!model.queueDay || (a.checkedIn || a.date)===model.queueDay));
  // A failed policy read is different from an authorized, empty settings document.
  const live = model.policy===null ? visits.filter(isLive).sort((a,b)=>String(a.queuedAt).localeCompare(String(b.queuedAt)))
    : queueOrder(visits,model.policy);
  return {desks,doctors,visits,live};
}

export function projection({live,desks}, patients=[]) {
  const names=new Map(patients.map(p=>[p.id,p.name]));
  const numbers = new Set();
  const rows = [];
  for (const a of live) {
    if (a.stage==="In consultation") continue;
    const number=a.dayNumber;
    if(!Number.isSafeInteger(number) || number<1 || numbers.has(number))return null;
    numbers.add(number);
    const parts=String(names.get(a.patientId)||"").trim().split(/\s+/);
    const name=parts[0].slice(0,32)+(parts.length>1?" "+Array.from(parts.at(-1))[0]+".":"");
    rows.push({number,name,desk:desks.get(a.doctorId),called:a.stage==="Called"});
  }
  return rows;
}

export function presenter(snapshot,preview=false) {
  let channel;
  const send = () => channel?.postMessage(navigator.onLine ? {rows:snapshot(),hospital:globalThis.facilityName||""} : null);
  const close = () => {
    channel?.postMessage(null);
    channel?.close();
    channel = null;
  };
  window.addEventListener("pagehide",close);
  window.addEventListener("offline",send);
  window.addEventListener("online",send);
  return {send, close, launch() {
    if (!window.BroadcastChannel) throw Error("This browser cannot open the queue board.");
    if (!snapshot()) throw Error("Missing or duplicate appointment numbers. Ask Admin to check numbering in Settings.");
    close();
    const key = crypto.randomUUID();
    channel = new BroadcastChannel("mhc-"+key);
    channel.onmessage = e=>{if(e.data==="refresh") send();};
    window.open((preview?"board.html?demo=1#":"board.html"+(globalThis.facilityQuery||"")+"#")+key,"_blank","noopener,noreferrer");
  }};
}
