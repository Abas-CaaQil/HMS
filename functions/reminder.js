"use strict";
const {createHash}=require("node:crypto");
const sender="+252615820767";
const lead=120000;
function target(now){
  // Appointment times are stored in Mogadishu local time (UTC+3).
  const stamp=new Date(now+lead+3*3600000).toISOString();
  return {date:stamp.slice(0,10),time:stamp.slice(11,16)};
}
function due(a,now){
  const remaining=Date.parse(a.date+"T"+a.time+":00+03:00")-now;
  return remaining>0 && remaining<=lead && a.status==="Scheduled" && !a.stage &&
    !a.checkedIn && !a.demo && !!a.doctorId && !!a.patientId;
}
function verifiedNumber(patient,doctor,listing){
  if(!patient || !doctor || patient.demo || doctor.demo || doctor.directorySetup ||
    listing?.demo || patient.archived || !patient.reminderPermissionAt || !patient.reminderPermissionBy)return null;
  let n=String(patient.phone||"").trim().replace(/[\s().-]/g,"").replace(/^00/,"+");
  if(/^0?[1-9]\d{8}$/.test(n))n="+252"+n.replace(/^0/,"");
  if(/^252[1-9]\d{8}$/.test(n))n="+"+n;
  return /^\+[1-9]\d{7,14}$/.test(n) && n!==sender &&
    n===patient.approvedPhone && n===patient.reminderPhone ? n : null;
}
function receiptId(id,a){
  return createHash("sha256").update(JSON.stringify([id,a.date,a.time])).digest("hex");
}
async function sendTemplate(config,to,time,request=fetch){
  const {account,key,secret,template}=config;
  if(!/^AC[a-f0-9]{32}$/i.test(account)||!/^SK[a-f0-9]{32}$/i.test(key)||
    !/^HX[a-f0-9]{32}$/i.test(template)||!secret)throw Error("Sender setup incomplete");
  const body=new URLSearchParams({
    From:"whatsapp:"+sender,To:"whatsapp:"+to,ContentSid:template,
    ContentVariables:JSON.stringify({"1":time})
  });
  const response=await request("https://api.twilio.com/2010-04-01/Accounts/"+account+"/Messages.json",{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
    headers:{Authorization:"Basic "+Buffer.from(key+":"+secret).toString("base64")},body
  });
  return response.ok?"accepted":"rejected";
}

async function deliver(db,ref,slot,send,now=Date.now){
  // Claim once, even if Cloud Scheduler invokes overlapping jobs.
  const claim=await db.runTransaction(async tx=>{
    const a=(await tx.get(ref)).data();
    if(!a || a.date!==slot.date || a.time!==slot.time || !due(a,now()))return;
    const receipt=db.collection("reminderReceipts").doc(receiptId(ref.id,a));
    if((await tx.get(receipt)).exists)return;
    const [patient,doctor,listing]=await tx.getAll(db.collection("patients").doc(a.patientId),
      db.collection("doctors").doc(a.doctorId),db.collection("onlineDoctors").doc(a.doctorId));
    const number=verifiedNumber(patient.data(),doctor.data(),listing.data());
    if(!number)return;
    tx.create(receipt,{state:"claimed",at:new Date(now())});
    return {receipt,number,a};
  });
  if(!claim)return "skipped";
  let state="expired";
  if(due(claim.a,now())){
    // A network timeout may follow provider acceptance. Never blindly resend.
    try{state=await send(claim.number,claim.a.time);}catch{state="unknown";}
  }
  await claim.receipt.update({state,updatedAt:new Date(now())});
  return state;
}
module.exports={target,due,verifiedNumber,receiptId,sendTemplate,deliver};
