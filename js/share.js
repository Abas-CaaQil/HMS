import {site} from "./site.js";
import { qrcode } from "../assets/qrcode.js";

const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const unpack=s=>Uint8Array.from(s.match(/../g),pair=>parseInt(pair,16));

// Copy only patient-facing fields. Never serialize the staff workspace or internal IDs.
export function summary(id,data) {
  const p=data.patients.find(row=>row.id===id);
  if(!p?.hospitalId) throw Error("Patient ID unavailable.");
  const rows=(collection,format)=>data[collection].filter(r=>r.patientId===id)
    .sort((a,b)=>String(b.date).localeCompare(String(a.date)))
    .map(r=>format(r,data.doctors.find(d=>d.id===r.doctorId)?.name));
  return {
    "Patient details":[{"Full name":p.name,"Patient ID":p.hospitalId,Phone:p.phone||"Not recorded",
      Age:p.age,Gender:p.gender,"Blood group":p.blood,Address:p.address,Status:p.archived?"Inactive":"Active",Registered:p.registered}],
    "Medical history":rows("records",(r,doctor)=>({Date:r.date,Doctor:doctor,Diagnosis:r.diagnosis,
      Treatment:r.treatment,Prescription:r.prescription,"Lab results":r.lab})),
    Appointments:rows("appointments",(r,doctor)=>({Date:r.date,Time:r.time,Doctor:doctor,Reason:r.reason,Status:r.stage||r.status})),
    Billing:rows("bills",r=>({Date:r.date,Service:r.description,"Total (USD)":r.total,"Paid (USD)":r.paid}))
  };
}

export async function seal(copy) {
  const key=random(32),iv=random(12);
  const aes=await crypto.subtle.importKey("raw",key,"AES-GCM",false,["encrypt"]);
  const bytes=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},aes,new TextEncoder().encode(JSON.stringify(copy))));
  let text="";
  for(let i=0;i<bytes.length;i+=8192) text+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return {secret:hex(key),sealed:hex(iv)+btoa(text)};
}

export async function unseal(secret,sealed) {
  const aes=await crypto.subtle.importKey("raw",unpack(secret),"AES-GCM",false,["decrypt"]);
  const bytes=Uint8Array.from(atob(sealed.slice(24)),c=>c.charCodeAt(0));
  const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:unpack(sealed.slice(0,24))},aes,bytes);
  return JSON.parse(new TextDecoder().decode(plain));
}

export async function showPatientQR(id,model,open) {
  // A phone cannot reach localhost or the desktop's private development server.
  const link=new URL("patient.html",site.publicRoot);
  const copy=summary(id,model.data);
  let revoke;
  if(model.preview) link.hash="demo-"+id;
  else {
    const {db,auth}=await import("./firebase.js");
    const {doc,writeBatch,serverTimestamp,deleteDoc}=await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");
    const {audit}=await import("./operations.js");
    if(!navigator.onLine || !auth.currentUser || model.me.role!=="admin")
      throw Error("Reconnect as administrator to issue a patient QR.");
    const requestKey=hex(random(24));
    const {secret,sealed}=await seal({copy,requestKey});
    if(sealed.length>900000) throw Error("This record is too large for a temporary QR.");
    const token=hex(random(24)),ref=doc(db,"patientShares",token);
    const batch=writeBatch(db);
    batch.set(ref,{sealed,created:serverTimestamp()});
    batch.set(doc(db,"bookingRequests",requestKey),{patientId:id,share:token,created:serverTimestamp(),status:"Ready"});
    audit(batch,"Temporary patient QR issued",doc(db,"patients",id));
    try { await batch.commit(); }
    catch(e) {
      if(e.code==="permission-denied") throw Error("Patient QR unavailable. Ask an administrator to publish the updated Firestore rules.");
      throw e;
    }
    link.hash=token+"."+secret;
    revoke=()=>deleteDoc(ref);
  }
  const qr=qrcode(0,"M");
  qr.addData(link.href);
  qr.make();
  open("Scan with your phone",`<p>Open your phone camera and tap the link. No login is needed.</p><p>${model.preview?"Fictional preview only":"Show only to this patient. Anyone with the code can open this copy for 10 minutes."}</p>
    <div class="qr" style="width:min(100%,360px);margin:auto;background:white">${qr.createSvgTag({cellSize:5,margin:20,scalable:true})}</div>
    <p id="share-note" role="status"></p>${revoke?'<button type="button" id="revoke-share">End access now</button>':""}`);
  const note=document.querySelector("#share-note");
  note.textContent=copy["Patient details"][0]["Full name"]+" · "+copy["Patient details"][0]["Patient ID"];
  if(!revoke) return;
  const button=document.querySelector("#revoke-share"),image=note.previousElementSibling;
  const timer=setTimeout(()=>{
    image.remove();button.remove();note.textContent="QR expired.";
    revoke().catch(()=>{});
  },600000);
  button.onclick=async()=>{
    button.disabled=true;
    try {await revoke();clearTimeout(timer);image.remove();button.remove();note.textContent="QR access ended.";}
    catch {button.disabled=false;note.textContent="Could not end access. Reconnect and retry.";}
  };
}
