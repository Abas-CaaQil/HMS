"use strict";
const {initializeApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {onSchedule}=require("firebase-functions/v2/scheduler");
const {defineSecret}=require("firebase-functions/params");
const {target,deliver,sendTemplate}=require("./reminder");
initializeApp();
const credentials=defineSecret("MHC_TWILIO");
exports.appointmentReminder=onSchedule({
  schedule:"* * * * *",timeZone:"Africa/Mogadishu",secrets:[credentials],
  maxInstances:1,timeoutSeconds:55,retryCount:0
},async event=>{
  const config=JSON.parse(credentials.value());
  const db=getFirestore();
  const slot=target(Date.parse(event.scheduleTime));
  const result=await db.collection("appointments").where("date","==",slot.date)
    .where("time","==",slot.time).select().get();
  let failures=0;
  for(let i=0;i<result.docs.length;i+=10){
    const group=result.docs.slice(i,i+10);
    const outcomes=await Promise.allSettled(group.map(d=>deliver(db,d.ref,slot,
      (number,time)=>sendTemplate(config,number,time))));
    failures+=outcomes.filter(r=>r.status==="rejected" || ["unknown","rejected"].includes(r.value)).length;
  }
  if(failures)throw Error("Reminder dispatch needs review. Unconfirmed submissions "+failures);
});
