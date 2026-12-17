import { serverTimestamp,writeBatch,Timestamp } from "firebase/firestore";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, getDocs, collection, query, where, orderBy, limit, updateDoc, deleteDoc, setLogLevel } from "firebase/firestore";
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const root = process.env.MHC_ROOT || process.cwd();
const read = file=>readFile(join(root,file),"utf8");
const moduleText = src=>"data:text/javascript;base64,"+Buffer.from(src).toString("base64");
const ui = moduleText(await read("js/ui.js"));
const domain = moduleText((await read("js/domain.js")).replace("./ui.js",ui));
const {today,shiftDay} = await import(ui);
const {slotKey,queueOrder,queueChange,freeTimes} = await import(domain);
const date = shiftDay(today(),1);
const doctor = {id:"d1",schedule:{interval:30,start:"08:00",end:"10:00",days:[0,1,2,3,4,5,6]}};
const visit = {date,time:"09:00",patientId:"p1",doctorId:"d1",status:"Scheduled",reason:"Demo"};
assert.deepEqual(freeTimes(doctor,date,[visit]),["08:00","08:30","09:30"]);
const a = {...visit,stage:"Waiting",id:"a",queuedAt:"2026-01-01T09:00:00Z"};
const b = {...a,id:"b",urgent:true,queuedAt:"2026-01-01T09:45:00Z"};
assert.equal(queueOrder([a,b])[0].id,"b");
assert.equal(queueOrder([a,b],"boost")[0].id,"a");
assert.throws(()=>queueChange(a,"finish"));
console.log("OK hours, queue priority, invalid transitions");
setLogLevel("silent");
const env = await initializeTestEnvironment({projectId:"demo-mhc",firestore:{host:"127.0.0.1",port:8971,rules:await read("firestore.rules")}});
const roles = ["admin","staff","doctor","cashier","receptionist"];
try {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context=>{
    const db = context.firestore();
    await setDoc(doc(db,"users","owner"),{role:"admin",superAdmin:true,email:"owner@example.invalid",name:"Owner"});
    for(const role of roles) await setDoc(doc(db,"users",role),{name:role,role,doctorId:"d1"});
    await setDoc(doc(db,"doctors","d1"),doctor);
    await setDoc(doc(db,"patients","p1"),{name:"Demo",age:25});
    await setDoc(doc(db,"records","r1"),{patientId:"p1",doctorId:"d1",date,diagnosis:"Demo",treatment:"Demo"});
    await setDoc(doc(db,"records","r2"),{patientId:"p2",doctorId:"d2"});
    await setDoc(doc(db,"appointments","other"),{...visit,doctorId:"d2"});
  });
  const connections=Object.fromEntries(roles.map(role=>[role,env.authenticatedContext(role,{email:role+"@example.invalid",email_verified:true}).firestore()]));
  const {admin,staff,doctor:clinician,cashier,receptionist} = connections;
  const anon=env.unauthenticatedContext().firestore();
  const token="c".repeat(48), share=db=>doc(db,"patientShares",token);
  const payload={sealed:"fictional encrypted copy",created:serverTimestamp()};
  await assertFails(setDoc(share(anon),payload));
  await assertFails(setDoc(share(staff),payload));
  await assertFails(setDoc(share(admin),{...payload,name:"Extra"}));
  await assertSucceeds(setDoc(share(admin),payload));
  await assertSucceeds(getDoc(share(anon)));
  const request=db=>doc(db,"bookingRequests","e".repeat(48));
  await assertSucceeds(setDoc(request(admin),{status:"Ready",patientId:"p1",created:serverTimestamp(),share:token}));
  await assertFails(getDoc(request(anon)));
  const requested={status:"Requested",date,period:"Morning"};
  await assertFails(updateDoc(request(anon),{...requested,patientId:"other"}));
  await assertSucceeds(updateDoc(request(anon),requested));
  await assertFails(updateDoc(request(anon),{...requested,period:"Afternoon"}));
  await assertFails(getDocs(collection(staff,"careOps")));
  await assertFails(getDocs(collection(anon,"careOps")));
  await assertFails(getDocs(collection(anon,"patientShares")));
  await assertFails(setDoc(share(admin),payload));
  await assertFails(deleteDoc(share(anon)));
  await assertSucceeds(deleteDoc(share(admin)));
  await env.withSecurityRulesDisabled(ctx=>setDoc(share(ctx.firestore()),{sealed:"old",created:new Date(0)}));
  await assertFails(getDoc(share(anon)));
  console.log("OK patient QR expiry, revocation and individual reads");
  // These are the three optional reads that can trigger a setup warning.
  for (const [role,db] of Object.entries(connections)) {
    const feed=getDocs(query(collection(db,"activity"),orderBy("at","desc"),limit(100)));
    await (role==="admin" ? assertSucceeds(feed) : assertFails(feed));
    const stock=getDocs(collection(db,"medicines"));
    await (["admin","staff","doctor"].includes(role) ? assertSucceeds(stock) : assertFails(stock));
    if(role!=="cashier") {
      const settings=await assertSucceeds(getDoc(doc(db,"settings","queue")));
      assert.equal(settings.exists(),false);
    }
  }
  console.log("OK optional workspace reads for all roles and missing queue settings");
  await assertFails(getDoc(doc(anon,"patients","p1")));
  await assertFails(getDoc(doc(cashier,"appointments","other")));
  await assertFails(getDoc(doc(clinician,"appointments","other")));
  await assertFails(getDoc(doc(staff,"records","r1")));
  await assertSucceeds(getDoc(doc(clinician,"records","r1")));
  await assertFails(getDoc(doc(clinician,"records","r2")));
  await assertFails(getDocs(collection(clinician,"records")));
  await assertFails(getDocs(collection(clinician,"patients")));
  await assertFails(getDoc(doc(clinician,"patients","p1")));
  await assertSucceeds(getDocs(query(collection(clinician,"records"),where("doctorId","==","d1"))));
  await assertFails(deleteDoc(doc(receptionist,"patients","p1")));
  await assertFails(updateDoc(doc(staff,"users","staff"),{role:"admin"}));
  await assertFails(setDoc(doc(staff,"appointments","bare"),visit));
  console.log("OK role permissions, unauthenticated access, unreserved write rejected");
  const source = await read("js/operations.js");
  // Exercise the browser module's actual transactions against separate emulator contexts.
  const subject = async role => {
    globalThis.mhcConnections = connections;
    const text = source.replace('import { auth, db } from "./firebase.js";',
      `const db=globalThis.mhcConnections.${role},auth={currentUser:{uid:"${role}"}};`)
      .replace(/https:.*firebase-firestore.js/,import.meta.resolve("firebase/firestore"))
      .replace("./domain.js",domain).replace("./ui.js",ui);
    return import(moduleText(text));
  };
  const ops=await subject("staff"), other=await subject("receptionist"), docOps=await subject("doctor");
  const adminOps=await subject("admin");
  connections.owner=env.authenticatedContext("owner",{email:"owner@example.invalid",email_verified:true}).firestore();
  const ownerOps=await subject("owner");
  await ownerOps.saveEntity("users","owner",{title:"Manager"});
  await assert.rejects(ownerOps.saveEntity("users","owner",{email:"other@example.invalid"}));
  await assert.rejects(ownerOps.saveEntity("users","owner",{superAdmin:false}));
  await assert.rejects(adminOps.saveEntity("users","owner",{role:"staff"}));
  await assert.rejects(adminOps.saveEntity("users","staff",{superAdmin:true}));
  await assertFails(deleteDoc(doc(admin,"users","owner")));
  const changed=env.authenticatedContext("owner",{email:"other@example.invalid",email_verified:true}).firestore();
  await assertFails(getDocs(collection(changed,"users")));
  console.log("OK protected administrator profile, email binding and role restrictions");
  for(const role of ["receptionist","unknown"]) {
    await assert.rejects(adminOps.saveEntity("users","newAccount",{role},"Login created",true));
  }
  await adminOps.saveEntity("users","newAccount",{role:"staff"},"Login created",true);
  await assert.rejects(adminOps.saveEntity("users","newAccount",{role:"doctor",doctorId:"missing"}));
  await adminOps.saveEntity("users","newAccount",{role:"cashier"});
  await adminOps.saveEntity("users","newAccount",{role:"doctor",doctorId:"d1"});
  await adminOps.saveEntity("users","newAccount",{role:"admin",doctorId:""});
  for(const db of [staff,clinician]) {
    await assertFails(getDocs(collection(db,"users")));
    await assertFails(getDocs(collection(db,"activity")));
    await assertFails(deleteDoc(doc(db,"patients","p1")));
    await assertFails(deleteDoc(doc(db,"appointments","other")));
  }
  await assertFails(getDocs(collection(clinician,"bills")));
  await assertFails(getDocs(collection(staff,"bills")));
  await assertSucceeds(getDocs(collection(cashier,"bills")));
  console.log("OK four assignable roles and distinct operational permissions");
  globalThis.testOps=adminOps;
  const flow=(await read("js/workflow.js")).replace("./ui.js",ui)
    .replace('await import("./firebase.js")','({db:globalThis.mhcConnections.admin,auth:{currentUser:{uid:"admin"}}})')
    .replace('await import("./operations.js")','globalThis.testOps')
    .replace(/https:.*firebase-firestore.js/,import.meta.resolve("firebase/firestore"))
    .replace('!navigator.onLine','false');
  const {commitTask}=await import(moduleText(flow));
  const task=async id=>({id,...(await getDoc(doc(admin,"careOps",id))).data()});
  for(const id of ["left","right"])await commitTask({id,kind:"bed",status:"Available",label:id,ward:"One"});
  const beds=await Promise.all(["left","right"].map(task));
  const race=await Promise.allSettled(beds.map(b=>commitTask({patientId:"p1"},b,"Occupied")));
  const win=race.findIndex(x=>x.status==="fulfilled");
  if(win===-1)throw race[0].reason;
  assert.equal(race.filter(r=>r.status==="fulfilled").length,1);
  const bed=beds[win].id;
  await commitTask({note:"Sample note"},await task(bed),"Nursing note");
  await commitTask({note:"Sample discharge"},await task(bed),"Cleaning");
  await commitTask({},await task(bed),"Available");
  await commitTask({id:"test-order",kind:"lab",status:"Requested",recordId:"r1",label:"Sample test",patientId:"p1"});
  for(const step of ["Collected","Result entered","Reviewed"])await commitTask({note:"Sample result"},await task("test-order"),step);
  assert.match((await getDoc(doc(admin,"records","r1"))).data().lab,/Sample result/);
  await env.withSecurityRulesDisabled(async ctx=>{
    const db=ctx.firestore();
    await updateDoc(doc(db,"records","r1"),{prescription:"Example"});
    await setDoc(doc(db,"medicines","test-batch"),{batch:"B",name:"Example",threshold:1,quantity:4,expiry:date});
  });
  await commitTask({id:"dispense",kind:"rx",label:"Example",patientId:"p1",recordId:"r1",status:"Pending"});
  const order=await task("dispense"),units={batchId:"test-batch",qty:2,batch:"B",medicine:"Example"};
  await env.withSecurityRulesDisabled(ctx=>updateDoc(doc(ctx.firestore(),"medicines","test-batch"),{demo:true}));
  await assert.rejects(commitTask(units,order,"Dispensed"),/batch changed/);
  await env.withSecurityRulesDisabled(ctx=>updateDoc(doc(ctx.firestore(),"medicines","test-batch"),{demo:false}));
  await commitTask(units,order,"Dispensed");
  await assert.rejects(commitTask(units,order,"Dispensed"));
  assert.equal((await getDoc(doc(admin,"medicines","test-batch"))).data().quantity,2);
  console.log("OK admission race, notes, discharge, reviewed results and single dispensing");
  const person={name:"Sample person",age:25};
  const issued=await Promise.all([ops.saveEntity("patients",null,person),other.saveEntity("patients",null,person)]);
  assert.deepEqual(issued.sort(),["A100","A101"]);
  const registered=await getDocs(query(collection(admin,"patients"),where("hospitalId","==","A100")));
  assert.equal(registered.size,1);
  await assert.rejects(ops.saveEntity("patients",registered.docs[0].id,{hospitalId:"A999"}));
  await assert.rejects(ops.saveEntity("patients",registered.docs[0].id,null));
  await adminOps.saveEntity("patients",registered.docs[0].id,null);
  assert.equal(await ops.saveEntity("patients",null,person),"A102");
  await adminOps.numberExisting("patients","p1");
  await adminOps.numberExisting("patients","p1");
  assert.equal((await getDoc(doc(admin,"patients","p1"))).data().hospitalId,"A103");
  await assertFails(updateDoc(doc(admin,"counters","patients"),{value:104,record:"p1"}));
  await assertFails(deleteDoc(doc(admin,"counters","patients")));
  await assertFails(getDoc(doc(clinician,"counters","patients")));
  await assert.rejects(ops.saveEntity("users","staff",{role:"admin"}));
  await assert.rejects(ops.saveEntity("users","staff",{email:"staff@example.invalid"}));
  await assert.rejects(adminOps.saveEntity("users","admin",{email:"other@example.invalid"}));
  await adminOps.saveEntity("users","admin",{title:"Manager",phone:"",department:"Office",address:"",bio:"",email:"admin@example.invalid"});
  console.log("OK sequential IDs, non-reuse, protected counters, idempotent migration and verified email only");
  const model={me:{role:"staff"},data:{appointments:[]}};
  const results=await Promise.allSettled([ops.saveVisit(model,null,visit),other.saveVisit(model,null,visit)]);
  assert.match(String(results.find(r=>r.status==="rejected")?.reason), /already has an appointment/);
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
  const lock=doc(admin,"appointmentSlots",slotKey(visit));
  const id=(await getDoc(lock)).data().visit;
  const ref=doc(admin,"appointments",id);
  const current=async()=>({id,...(await getDoc(ref)).data()});
  assert.equal((await current()).dayNumber,1);
  const assigned=query(collection(clinician,"patients"),where("assignedDoctors","array-contains","d1"));
  assert.equal((await getDocs(assigned)).size,1);
  const note={patientId:"p1",doctorId:"d1",date,diagnosis:"Demo",treatment:"Demo",appointmentId:id};
  await docOps.saveEntity("records",null,note);
  await assert.rejects(docOps.saveEntity("records",null,{...note,patientId:"p2"}));
  await assert.rejects(docOps.saveEntity("records","r1",{doctorId:"d2"}));
  await assert.rejects(docOps.saveEntity("records","r2",{lab:"Demo"}));
  console.log("OK concurrent bookings, one reservation");
  await ops.saveVisit(model,id,{time:"09:30"},"save",await current());
  assert(!(await getDoc(lock)).exists());
  const moved = doc(admin,"appointmentSlots",slotKey(await current()));
  assert.equal((await getDoc(moved)).data().visit,id);
  await ops.saveVisit(model,id,{status:"Cancelled"},"save",await current());
  assert.equal((await getDocs(assigned)).size,0);
  assert(!(await getDoc(moved)).exists());
  console.log("OK reschedule and cancellation release");
  assert.equal((await current()).dayNumber,1);
  const next=shiftDay(date,2);
  const simultaneous=await Promise.all([ops.saveVisit(model,null,{...visit,date:next}),other.saveVisit(model,null,{...visit,date:next,time:"09:30"})]);
  assert.deepEqual(simultaneous.sort(),[1,2]);
  await assertFails(updateDoc(doc(admin,"appointmentDays",next),{value:3,record:id}));
  await assert.rejects(ops.saveVisit(model,null,{...visit,date:shiftDay(date,3),time:"08:55"}));
  await assert.rejects(ops.saveVisit(model,null,{...visit,date:shiftDay(today(),-1)}));
  console.log("OK daily reset, concurrent distinct slots, cancellations and invalid times");
  await adminOps.saveVisit({...model,me:{role:"admin"}},id,{...visit,date:today()},"restore");
  assert.equal((await current()).dayNumber,1);
  await adminOps.saveEntity("settings","queue",{policy:"boost"},"Queue priority updated",true);
  await ops.saveEntity("users","staff",{name:"Fictional staff"},"Profile updated");
  await ops.saveEntity("patients","p1",{archived:true},"Archived");
  await assert.rejects(ops.saveVisit(model,id,{},"checkin",await current()));
  await ops.saveEntity("patients","p1",{archived:false},"Restored");
  console.log("OK restore, shared priority, self profile, archive and restore");
  for (const cmd of ["checkin","urgent"]) await ops.saveVisit(model,id,{},cmd,await current());
  await adminOps.saveVisit({...model,me:{role:"admin"}},"extra",{...visit,date:today(),time:"08:30"},"restore");
  const second=doc(admin,"appointments","extra");
  await other.saveVisit(model,"extra",{},"checkin",(await getDoc(second)).data());
  const calls=await Promise.allSettled([ops.saveVisit(model,id,{},"call",await current()),
    other.saveVisit(model,"extra",{},"call",(await getDoc(second)).data())]);
  assert.equal(calls.filter(r=>r.status==="fulfilled").length,1);
  const desk=doc(admin,"serving","d1");
  if ((await getDoc(desk)).data().visit==="extra") {
    await other.saveVisit(model,"extra",{},"cancelVisit",(await getDoc(second)).data());
    await ops.saveVisit(model,id,{},"call",await current());
  }
  assert.equal((await getDoc(desk)).data().visit,id);
  assert.match((await current()).queueCode,/^[A-Z2-9]{6}$/);
  for (const cmd of ["consult","finish"]) await docOps.saveVisit({...model,me:{role:"doctor"}},id,{},cmd,await current());
  assert.equal((await current()).status,"Completed");
  assert(!(await getDoc(desk)).exists());
  assert.equal((await getDocs(assigned)).size,1);
  console.log("OK concurrent calls, one serving desk and release");
  console.log("OK audited queue and assigned doctor completion");
  await ops.saveEntity("medicines","med1",{name:"Demo",quantity:4,threshold:1,expiry:date},"Created",true);
  await ops.adjustStock("med1",-2);
  await assert.rejects(ops.adjustStock("med1",-4));
  assert.equal((await getDoc(doc(admin,"medicines","med1"))).data().quantity,2);
  const till=await subject("cashier");
  await till.saveEntity("bills","bill1",{total:50,paid:0},"Created",true);
  await till.recordPayment("bill1",30,"Cash");
  await assert.rejects(till.recordPayment("bill1",0.005,"Cash"));
  await assert.rejects(till.recordPayment("bill1",30,"Cash"));
  await docOps.saveEntity("records","r1",{lab:"Demo",prescription:"Demo"},"Edited");
  assert.equal((await getDoc(doc(admin,"records","r1"))).data().lab,"Demo");
  const onlineDay=shiftDay(today(),21), refKey="f".repeat(40);
  const online={...visit,date:onlineDay,time:"08:30"};
  await setDoc(doc(admin,"onlineDoctors","d1"),{name:"Example",schedule:doctor.schedule,onLeave:false});
  await adminOps.saveEntity("doctors","d1",{onLeave:true,phone:"private",schedule:doctor.schedule});
  const publicDoc=doc(anon,"onlineDoctors","d1");
  assert.equal((await getDoc(publicDoc)).data().onLeave,true);
  assert.equal((await getDoc(publicDoc)).data().phone,undefined);
  await adminOps.saveEntity("doctors","d1",{onLeave:false});
  function send(key,overrides={}){
    const b=writeBatch(anon);
    b.set(doc(anon,"onlineRequests",key),{doctorId:"d1",name:"Example",phone:"+252611111111",reason:"Consultation",
      date:onlineDay,time:online.time,created:serverTimestamp(),start:Timestamp.fromDate(new Date(onlineDay+"T08:30:00+03:00")),status:"Pending",...overrides});
    b.set(doc(anon,"onlineTickets",key),{status:"Pending",created:serverTimestamp()});
    b.set(doc(anon,"onlineThrottle","d1"),{key,at:serverTimestamp()});
    return b.commit();
  }
  await assertFails(send(refKey,{extra:"invalid"}));
  await assertSucceeds(send(refKey));
  await assertFails(send("a".repeat(40)));
  await assertFails(getDocs(collection(anon,"onlineTickets")));
  for(const db of [anon,cashier,clinician])await assertFails(getDoc(doc(db,"onlineRequests",refKey)));
  await assertSucceeds(getDoc(doc(staff,"onlineRequests",refKey)));
  await ops.saveVisit(model,null,online,"save",{},refKey);
  await assert.rejects(ops.declineBooking(refKey));
  const ticket=doc(anon,"onlineTickets",refKey);
  assert.equal((await getDoc(ticket)).data().status,"Confirmed");
  const busy=doc(anon,"onlineBusy",slotKey(online));
  assert.equal((await getDoc(busy)).data().time,online.time);
  const appt=(await getDoc(doc(admin,"appointmentSlots",slotKey(online)))).data().visit;
  await ops.saveVisit(model,appt,{status:"Cancelled"},"save",(await getDoc(doc(staff,"appointments",appt))).data());
  assert.equal((await getDoc(ticket)).data().status,"Cancelled");
  assert.equal((await getDoc(busy)).exists(),false);
  console.log("OK private requests, public tickets, burst limits, approval and cancellation");
  const logs=await getDocs(collection(admin,"activity"));
  assert(logs.size>=11);
  await assertFails(updateDoc(logs.docs[0].ref,{action:"Changed"}));
  await assertFails(deleteDoc(logs.docs[0].ref));
  console.log("OK stock floor, payment ceiling, immutable activity entries",logs.size);
} finally { await env.cleanup(); }
