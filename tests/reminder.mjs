import assert from "node:assert/strict";
import worker from "../functions/reminder.js";
const {target,due,deliver,verifiedNumber,sendTemplate}=worker;
const now=Date.parse("2030-03-01T23:59:00+03:00");
const slot=target(now);
assert.deepEqual(slot,{date:"2030-03-02",time:"00:01"});
const visit={...slot,patientId:"p",doctorId:"d",status:"Scheduled"};
const patient={phone:"0610000000",approvedPhone:"+252610000000",reminderPhone:"+252610000000",
  reminderPermissionAt:new Date(now-120000),reminderPermissionBy:"staff"};
assert.equal(verifiedNumber(patient,{}),patient.approvedPhone);
for(const change of [{archived:true},{demo:true},{phone:"0611111111"},{approvedPhone:""},{reminderPhone:""},{reminderPermissionAt:null}]){
  assert.equal(verifiedNumber({...patient,...change},{}),null);
}
assert.equal(verifiedNumber(patient,{demo:true}),null);
assert.equal(verifiedNumber(patient,{}, {demo:true}),null);
assert.equal(verifiedNumber(patient,{directorySetup:"mhc-eight-v1"}),null);
for(const change of [{status:"Cancelled"},{status:"Completed"},{stage:"Waiting"},{demo:true},{time:"00:02"}])assert(!due({...visit,...change},now));
assert(!due(visit,now+120000));
assert(!due(visit,now-1));
assert(due(visit,now));
const docs=new Map([["appointments/a",visit],["patients/p",patient],["doctors/d",{}]]);
const ref=(key)=>({id:key.split("/")[1],key,update:async fields=>Object.assign(docs.get(key),fields)});
const db={collection:name=>({doc:id=>ref(name+"/"+id)}),runTransaction:fn=>fn({
  get:async ref=>({exists:docs.has(ref.key),data:()=>docs.get(ref.key)}),
  getAll:async(...refs)=>refs.map(ref=>({data:()=>docs.get(ref.key)})),
  create:(ref,data)=>{assert(!docs.has(ref.key));docs.set(ref.key,data);}
})};
let sent=0;
const config={account:"AC"+"0".repeat(32),key:"SK"+"0".repeat(32),secret:"placeholder",template:"HX"+"0".repeat(32)};
const transport=async (url,options)=>{
  sent++;
  const data=Object.fromEntries(options.body);
  assert.deepEqual(data,{From:"whatsapp:+252615820767",To:"whatsapp:"+patient.approvedPhone,ContentSid:config.template,ContentVariables:'{"1":"00:01"}'});
  return {ok:true};
};
const fire=()=>deliver(db,ref("appointments/a"),slot,(to,time)=>sendTemplate(config,to,time,transport),()=>now);
docs.set("appointments/a",{...visit,time:"00:03"});
assert.equal(await fire(),"skipped");
docs.set("appointments/a",visit);
assert.equal(await fire(),"accepted");
assert.equal(await fire(),"skipped");
assert.equal(sent,1);
console.log("OK two-minute reminders, midnight, verification, consent, training exclusions, rescheduling, duplicates and mocked WhatsApp payload");
