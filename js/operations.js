import { auth, db } from "./firebase.js";
import { doc, collection, writeBatch, runTransaction, serverTimestamp, getDocFromServer } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { slotKey, freeTimes, queueChange, isLive, schedule, minutes, BREAK_MINUTES } from "./domain.js";
import { today } from "./ui.js";

export function audit(writer, action, target, result = "success") {
  const log = doc(collection(db, "activity"));
  writer.set(log, { actor:auth.currentUser.uid, action, result, record:target.id,
    area:target.parent.id, at:serverTimestamp() });
  return log.id;
}

// Patient-facing views contain no clinical notes or booking keys.
export function publishSummary(writer,area,id,row){
  const visit=area==="appointments";
  const ref=doc(db,visit?"visitIndex":"rxIndex",id);
  if(!row)return writer.delete(ref);
  const {patientId,doctorId,date}=row;
  if(!patientId || !doctorId || !date)throw Error("Incomplete patient reference.");
  writer.set(ref,{patientId,doctorId,date,...(visit?
    {time:row.time,status:row.status,stage:row.stage||"",dayNumber:row.dayNumber||0}:
    {prescription:row.prescription||""})});
}
export async function logEvent(action, target, result) {
  const writer = writeBatch(db.firestore||db);
  audit(writer, action, target, result);
  await writer.commit();
}

// Keep diagnostic entries free of names, medical notes, passwords and error details.
async function tracked(target, action, work) {
  if (globalThis.navigator?.onLine===false) throw Error("Offline. Reconnect to continue.");
  try { return await work(); }
  catch (error) {
    if (auth.currentUser && globalThis.navigator?.onLine) logEvent(action,target,"failed").catch(() => {});
    throw error;
  }
}

// The record and its counter advance in one transaction. Rules check both sides.
const proposals=new WeakMap();
async function registerTransaction(work) {
  // Two initial writes can both observe a missing counter. Rules may reject
  // the stale proposal before the SDK detects a transaction conflict.
  for(let attempt=0;;attempt++) {
    let current;
    try {
      return await runTransaction(db.firestore||db,tx=>{current=tx;return work(tx);});
    } catch(error) {
      const counters=proposals.get(current);
      if(error.code!=="permission-denied" || !counters || attempt>=5) throw error;
      const advanced=await Promise.all(counters.map(async ({ref,value})=>
        (await getDocFromServer(ref)).data()?.value>=value));
      if(!advanced.some(Boolean))throw error;
    }
  }
}
async function reserveNumber(tx,target,row,old) {
  const patient=target.parent.id==="patients";
  const key=patient?"hospitalId":"dayNumber";
  if (old?.[key] != null && (patient || row.date===old.date)) return {fields:{[key]:old[key]}};
  const ref=patient?doc(db,"counters","patients"):doc(db,"appointmentDays",row.date);
  const last=(await tx.get(ref)).data()?.value ?? (patient?99:0);
  if(!Number.isSafeInteger(last) || last<(patient?99:0)) throw Error("Invalid numbering counter. Contact an administrator.");
  const value=last+1;
  proposals.set(tx,[...(proposals.get(tx)||[]),{ref,value}]);
  return {ref,entry:{value,record:target.id},fields:{[key]:patient?"A"+value:value}};
}
function issue(tx,number) {
  if(number.ref) tx.set(number.ref,number.entry);
  return number.fields;
}

export function numberExisting(area,id) {
  if(!["patients","appointments"].includes(area)) throw Error("Unknown register.");
  const target=doc(db,area,id);
  return tracked(target,"Number assigned",()=>registerTransaction(async tx=>{
    const row=(await tx.get(target)).data();
    if (!row) return;
    const number=await reserveNumber(tx,target,row,row);
    if(!number.ref) return;
    tx.update(target,{...issue(tx,number),eventId:audit(tx,"Number assigned",target)});
  }));
}

// Commit the chart, private attachment and patient-facing prescription together.
export async function saveConsultation(visit,prior,fields,file){
  const target=doc(db,"records",prior?.id||"visit-"+visit.id);
  const attachment=file && doc(collection(target,"files"));
  return tracked(target,"Consultation saved",()=>runTransaction(db.firestore||db,async tx=>{
    const current=(await tx.get(doc(db,"appointments",visit.id))).data();
    if(current?.status!=="Scheduled" || current.stage!=="In consultation" ||
      current.doctorId!==visit.doctorId || current.patientId!==visit.patientId || current.eventId!==visit.eventId)
      throw Error("The visit changed. Reopen the consultation.");
    const patient=(await tx.get(doc(db,"patients",visit.patientId))).data();
    if(!patient || patient.archived)throw Error("Patient is unavailable.");
    const previous=(await tx.get(target)).data();
    if(!prior && previous)throw Error("A note was already saved for this visit. Reopen the consultation.");
    if(prior && (!previous || previous.eventId!==prior.eventId || previous.appointmentId!==visit.id ||
      previous.doctorId!==visit.doctorId || previous.patientId!==visit.patientId))
      throw Error("Another person changed the note. Reopen the consultation before saving.");
    const {diagnosis,treatment,lab,prescription,allergies,medications}=fields;
    if(!diagnosis?.trim() || !treatment?.trim())throw Error("Enter the diagnosis and treatment.");
    const eventId=audit(tx,"Consultation saved",target);
    const row={...previous,diagnosis,treatment,lab,prescription,allergies,medications,
      patientId:visit.patientId,doctorId:visit.doctorId,date:visit.date,appointmentId:visit.id,eventId,reviewedAt:serverTimestamp()};
    if(file){
      if(!["image/png","image/jpeg","application/pdf"].includes(file.type) || file.bytes.toUint8Array().length>768000)throw Error("Invalid attachment.");
      row.attachments=[...(previous?.attachments||[]),{id:attachment.id,name:file.name,type:file.type}];
      tx.set(attachment,{...file,eventId,patientId:visit.patientId,actor:auth.currentUser.uid});
    }
    // Deterministic IDs prevent two open tabs from independently creating a first note.
    if(!prior)tx.set(target,row);
    else tx.update(target,row);
    publishSummary(tx,"records",target.id,row);
    return {...row,id:target.id};
  }));
}

export function saveEntity(area, id, values, action = id ? "Edited" : "Created", replace = false) {
  const target = id ? doc(db,area,id) : doc(collection(db,area));
  if(area==="bills"){
    return tracked(target,action,()=>runTransaction(db.firestore||db,async tx=>{
      const old=id?(await tx.get(target)).data():null;
      const eventId=audit(tx,action,target);
      const row=values && {...(replace?{}:old),...values,eventId};
      if(row)tx.set(target,row);
      else tx.delete(target);
      if(row?.appointmentId || old?.appointmentId)paymentState(tx,target.id,row);
    }));
  }
  if(area==="records"){
    return tracked(target,action,()=>runTransaction(db.firestore||db,async tx=>{
      const old=id && !replace && values ? (await tx.get(target)).data() : null;
      const row=values && {...old,...values,eventId:audit(tx,action,target)};
      if(row)tx.set(target,row);
      else {audit(tx,action,target);tx.delete(target);}
      publishSummary(tx,area,target.id,row);
    }));
  }
  // Keep public availability current without copying any private profile fields.
  if(area==="doctors" && id) {
    return tracked(target,action,()=>runTransaction(db.firestore||db,async tx=>{
      const listing=doc(db,"onlineDoctors",id);
      const published=(await tx.get(listing)).exists();
      const eventId=audit(tx,action,target);
      if(values===null){
        if(published)tx.delete(listing);
        tx.delete(target);
        return;
      }
      if(replace)tx.set(target,{...values,eventId});
      else tx.update(target,{...values,eventId});
      if(published && (values.schedule || replace || "onLeave" in values)){
        const fields={};
        if(values.schedule || replace){
          const {start,end,days,interval}=schedule(values);
          fields.schedule={start,end,days,interval};
        }
        if(replace || "onLeave" in values)fields.onLeave=!!values.onLeave;
        tx.update(listing,fields);
      }
    }));
  }
  if(area==="patients" && values && (!id || replace)) {
    return tracked(target,action,()=>registerTransaction(async tx=>{
      const old=id?(await tx.get(target)).data():null;
      const {careVisits,assignedDoctors,hospitalId,...profile}=values;
      if(hospitalId && old?.hospitalId!==hospitalId) throw Error("A numbered backup needs a matching patient register.");
      const number=await reserveNumber(tx,target,profile,old);
      const fields=issue(tx,number);
      tx.set(target,{...profile,...fields,eventId:audit(tx,action,target)},{merge:true});
      return fields.hospitalId;
    }));
  }
  return tracked(target,action,async () => {
    const batch = writeBatch(db.firestore||db);
    const eventId = audit(batch,action,target);
    if (values === null) batch.delete(target);
    else if (!id || replace) batch.set(target,{...values,eventId});
    else batch.update(target,{...values,eventId});
    await batch.commit();
  });
}

export function declineBooking(key) {
  const batch=writeBatch(db.firestore||db);
  batch.update(doc(db,"onlineRequests",key),{status:"Declined",resolved:serverTimestamp()});
  batch.update(doc(db,"onlineTickets",key),{status:"Declined"});
  return batch.commit();
}

export async function adjustStock(id, delta) {
  const target = doc(db,"medicines",id);
  await tracked(target,"Stock adjusted",() => runTransaction(db.firestore||db,async tx => {
    const current = (await tx.get(target)).data();
    const quantity = current?.quantity + delta;
    if (!Number.isSafeInteger(delta) || !delta || !Number.isSafeInteger(quantity) || quantity < 0)
      throw Error("Enter a non-zero adjustment that leaves stock at zero or more.");
    tx.update(target,{quantity,eventId:audit(tx,"Stock adjusted",target)});
  }));
}

function paymentState(tx,id,b){
  const ref=doc(db,"paymentState",id);
  if(!b?.appointmentId)return tx.delete(ref);
  tx.set(ref,{appointmentId:b.appointmentId,patientId:b.patientId,settled:b.total===b.paid});
}

export async function recordPayment(id, amount, method) {
  const target = doc(db,"bills",id);
  await tracked(target,"Payment recorded",() => runTransaction(db.firestore||db,async tx => {
    const b = (await tx.get(target)).data();
    const shift=doc(db,"shifts",auth.currentUser.uid+"_"+today());
    if((await tx.get(shift)).data()?.closed)throw Error("Your cash drawer is closed for today.");
    const cents = Math.round(amount*100);
    if (!b || !Number.isSafeInteger(cents) || cents<=0 || cents/100!==amount ||
      !["Cash","Card","Mobile money","Insurance"].includes(method)) throw Error("Enter a valid payment.");
    const paid = (Math.round(b.paid*100)+cents)/100;
    if (paid > b.total) throw Error("Payment is more than the balance.");
    if(b.appointmentId)paymentState(tx,id,{...b,paid});
    tx.update(target, { paid, payments:[...(b.payments || []), {amount,method,date:today(),actor:auth.currentUser.uid}],
      eventId:audit(tx,"Payment recorded",target) });
  }));
}

const queueLabels = {checkin:"Checked in",call:"Patient called",consult:"Consultation started",
  finish:"Consultation completed",cancelVisit:"Visit cancelled"};
const conflict = "This doctor already has an appointment at that time.";
const serving = a=>isLive(a) && a.stage!=="Waiting" ? a.doctorId : "";

// Keep the reverse index on the patient in the same transaction as the visit.
// Removing one visit must not revoke a second assignment to the same doctor.
async function readCareChanges(tx,target,old,next,requireActive) {
  const updates = [];
  for (const id of new Set([old?.patientId,next?.patientId].filter(Boolean))) {
    const ref = doc(db,"patients",id);
    const patient = (await tx.get(ref)).data();
    const active = next?.patientId===id && next.status!=="Cancelled";
    if (active && (!patient || (requireActive && patient.archived))) throw Error("Select an active patient.");
    if (!patient) continue;
    const visits = {...patient.careVisits};
    if (active) visits[target.id] = next.doctorId;
    else delete visits[target.id];
    const assignedDoctors = [...new Set(Object.values(visits))].sort();
    if (visits[target.id]!==patient.careVisits?.[target.id] ||
        JSON.stringify(assignedDoctors)!==JSON.stringify(patient.assignedDoctors || []))
      updates.push({ref,visits,assignedDoctors});
  }
  return updates;
}

// Serialize all starts for a doctor/day, including starts a minute apart.
// One bit per minute plus five trailing minutes for the last break.
async function reserveWindow(tx,id,old,next) {
  const day=a=>slotKey(a) && a.doctorId+"_"+a.date;
  const start=a=>minutes(a.time);
  const end=a=>start(a)+(a.durationMinutes||30)+BREAK_MINUTES;
  const writes=[];
  for(const key of new Set([day(old),day(next)].filter(Boolean))){
    const ref=doc(db,"doctorDays",key);
    const current=(await tx.get(ref)).data();
    let bits=current?.bits||"0".repeat(1445);
    if(day(old)===key && old.windowLocked){
      bits=bits.slice(0,start(old))+"0".repeat(end(old)-start(old))+bits.slice(end(old));
    }
    if(day(next)===key){
      if(bits.slice(start(next),end(next)).includes("1"))throw Error("This doctor already has an appointment or a five-minute break at that time.");
      bits=bits.slice(0,start(next))+"1".repeat(end(next)-start(next))+bits.slice(end(next));
      next.windowLocked=true;
    }else if(!old.windowLocked)continue;
    writes.push([ref,{visit:id,bits,at:serverTimestamp()}]);
  }
  return writes;
}

// Every writer (including restore, cancellation and inline status changes) uses the
// same deterministic slot document. Read both locks before making any writes.
export async function saveVisit(model, id, changes, command = "save", expected, requestKey, registerPatient=false) {
  const target = id ? doc(db,"appointments",id) : doc(collection(db,"appointments"));
  const snapshot = expected ?? model.data.appointments.find(a => a.id === id);
  const restoring = command === "restore";
  const operation = queueLabels[command] || (command === "urgent" ? (snapshot?.urgent ? "Priority cleared" : "Marked urgent")
    : command === "delete" ? "Appointment deleted" : restoring ? "Appointment restored" :
    changes?.status === "Cancelled" ? "Appointment cancelled" : id ? "Appointment updated" : "Appointment booked");
  return tracked(target,operation,() => registerTransaction(async tx => {
    let registration;
    if(registerPatient && !requestKey)throw Error("Select a booking request.");
    if(requestKey) {
      const pending=(await tx.get(doc(db,"onlineRequests",requestKey))).data();
      if(id || pending?.status!=="Pending" || (pending.doctorId!=="reception" && pending.doctorId!==changes.doctorId))
        throw Error("Request changed. Check the doctor and refresh the inbox.");
      if(registerPatient){
        const {name,phone,age,gender,address,blood}=pending;
        if(!Number.isInteger(age)||!address||!gender||!blood)throw Error("Register this patient before confirming the older request.");
        const ref=doc(collection(db,"patients"));
        const profile={name,phone,age,gender,address,reportedBlood:blood,blood:"Unknown",branchId:"main",registered:today(),createdAt:serverTimestamp(),approvedPhone:""};
        registration={ref,profile,number:await reserveNumber(tx,ref,profile,null)};
      }
    }
    const old = id ? (await tx.get(target)).data() : null;
    if (id && !restoring && (!old || !snapshot || old.eventId !== snapshot.eventId))
      throw Error("This visit changed. Refresh the queue and try again.");
    const removing = command === "delete";
    const flow = command in queueLabels || command === "urgent";
    const next = restoring ? {...changes} : {...old,...(flow ? queueChange(old,command) : changes)};
    if(registration)next.patientId=registration.ref.id;
    if (old && !flow && !restoring && !removing) {
      if (isLive(old) && (next.patientId !== old.patientId || slotKey(old) !== slotKey(next)) && next.status !== "Cancelled")
        throw Error("Finish or cancel the active visit before rescheduling.");
      if (next.status !== old.status) {
        if (next.status === "Scheduled") Object.assign(next,{stage:"",urgent:false,queuedAt:"",checkedIn:""});
        else if (old.stage) next.stage = next.status;
      }
    }
    if (!removing && model.me.role!=="doctor") delete next.queueCode;
    const before = slotKey(old);
    const after = removing ? "" : slotKey(next);
    if(!removing && old?.windowLocked && after===before)next.windowLocked=true;
    if(restoring && next.dayNumber!=null && (old?.date!==next.date || old?.dayNumber!==next.dayNumber))
      throw Error("A numbered backup needs a matching appointment register.");
    if (!removing && !restoring && (!old || old.date!==next.date || old.time!==next.time || old.doctorId!==next.doctorId)
        && next.status!=="Scheduled") throw Error("Book an available time before changing the visit status.");
    if (after && model.data.appointments.some(a => a.id !== id && slotKey(a) === after)) throw Error(conflict);
    if (after && !restoring && !flow && next.status === "Scheduled" && (before !== after || old?.status!=="Scheduled")) {
      const doctor = (await tx.get(doc(db,"doctors",next.doctorId))).data();
      if(requestKey && (doctor?.demo || doctor?.directorySetup || doctor?.archived || (!registration && (await tx.get(doc(db,"patients",next.patientId))).data()?.demo)))throw Error("Select a registered patient and doctor outside the training roster.");
      if (!doctor || next.date < today() || !freeTimes({...doctor,id:next.doctorId},next.date,model.data.appointments,id).includes(next.time))
        throw Error("This doctor is busy or outside working hours. Choose an available time.");
      next.durationMinutes=schedule(doctor).interval;
      next.departmentId=doctor.departmentId || "";
    }
    // Doctors can advance their assigned visit without access to other slot records.
    const clinical = model.me.role === "doctor";
    const requireActive = !restoring && (!old || old.patientId!==next.patientId ||
      command==="checkin" || (next.status==="Scheduled" && before!==after));
    const care = clinical || registration ? [] : await readCareChanges(tx,target,old,removing?null:next,requireActive);
    const slot = key => doc(db,"appointmentSlots",key);
    const prior = before && before !== after ? (await tx.get(slot(before))).data() : null;
    const occupied = after && !clinical ? (await tx.get(slot(after))).data() : null;
    if (occupied && occupied.visit !== target.id) throw Error(conflict);
    // Two receptionists may see different next patients after a priority change.
    // Serialize the call on the doctor as well as the individual appointment.
    const fromDesk = old && serving(old);
    const toDesk = !removing && serving(next);
    const desk = doctorId=>doc(db,"serving",doctorId);
    const previous = fromDesk && fromDesk!==toDesk ? (await tx.get(desk(fromDesk))).data() : null;
    const current = toDesk ? (await tx.get(desk(toDesk))).data() : null;
    if (current && current.visit!==target.id) throw Error("This doctor is already serving another patient.");
    const windows=!clinical && before!==after?await reserveWindow(tx,target.id,old,removing?null:next):[];
    const number=removing || clinical ? null : await reserveNumber(tx,target,next,old);
    if(registration){
      const {ref,profile,number:patientNumber}=registration;
      tx.set(ref,{...profile,...issue(tx,patientNumber),careVisits:{[target.id]:next.doctorId},assignedDoctors:[next.doctorId],
        eventId:audit(tx,"Registered from online booking",ref)});
    }
    if(number) Object.assign(next,issue(tx,number));
    for(const [ref,entry] of windows)tx.set(ref,entry);
    if(command==="consult" || command==="finish"){
      const marker={inConsultation:command==="consult"};
      if(command==="finish")next.finishedAt=marker.finishedAt=serverTimestamp();
      tx.set(doc(db,"onlineBusy",after),{doctorId:next.doctorId,date:next.date,time:next.time,durationMinutes:next.durationMinutes||30,...marker});
    }
    if (previous?.visit===target.id) tx.delete(desk(fromDesk));
    if (toDesk && !current) tx.set(desk(toDesk),{visit:target.id});
    for (const {ref,visits,assignedDoctors} of care) {
      tx.update(ref,{careVisits:visits,assignedDoctors,eventId:audit(tx,"Care team updated",ref)});
    }
    if (prior?.visit === target.id) tx.delete(slot(before));
    if (after && !occupied && !clinical) tx.set(slot(after),{visit:target.id});
    if(!clinical && before!==after){
      if(prior?.visit===target.id) tx.delete(doc(db,"onlineBusy",before));
      if(after) tx.set(doc(db,"onlineBusy",after),{
        doctorId:next.doctorId,date:next.date,time:next.time,durationMinutes:next.durationMinutes||30
      });
    }
    if(requestKey){
      next.bookingKey=requestKey;
      tx.update(doc(db,"onlineRequests",requestKey),{status:"Confirmed",resolved:serverTimestamp()});
    }
    if(!clinical && (requestKey || old?.bookingKey) && (before!==after || removing)){
      tx.update(doc(db,"onlineTickets",requestKey||old.bookingKey),after?
        {status:"Confirmed",date:next.date,time:next.time}:{status:"Cancelled",date:"",time:""});
    }
    publishSummary(tx,"appointments",target.id,removing?null:next);
    const eventId = audit(tx,operation,target);
    if (removing) tx.delete(target);
    else tx.set(target,{...next,eventId});
    return next.dayNumber;
  }));
}
