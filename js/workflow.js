import {today} from "./ui.js";

// State transitions are shared by the transaction writer and tests.
export const paths={
  lab:{"Requested":["Collected","Cancelled"],Collected:["Result entered","Cancelled"],"Result entered":["Reviewed","Collected"]},
  rx:{Pending:["Dispensed","Cancelled"]},
  claim:{Submitted:["Approved","Denied"],Denied:["Submitted"],Approved:["Settled"]},
  bed:{Available:["Occupied"],Occupied:["Cleaning"],Cleaning:["Available"]},
  credential:{Reviewed:["Revoked"]}
};
export function advance(row,to,fields,actor,stamp) {
  if(!paths[row.kind]?.[row.status]?.includes(to)) throw Error("This step is no longer available.");
  const log={status:to,actor,stamp,note:fields.note||""};
  if(row.kind==="bed" && to==="Occupied") {
    if(!fields.patientId) throw Error("Choose a patient.");
    log.patientId=fields.patientId;
  }
  if(["Result entered","Reviewed","Cleaning","Denied","Revoked","Settled"].includes(to) && !log.note.trim())
    throw Error("Enter the required details.");
  return {...row,status:to,history:[...row.history,log],
    ...(row.kind==="bed"?{patientId:log.patientId||""}:{}),
    ...(to==="Result entered"?{result:log.note}:{})};
}
export function remaining(batch,qty,day=today()){
  if(!batch || !Number.isSafeInteger(qty) || qty<1 || !Number.isSafeInteger(batch.quantity) || qty>batch.quantity || !batch.expiry || batch.expiry<day)
    throw Error("Check the quantity, available stock and expiry date.");
  return batch.quantity-qty;
}
export function uniqueKey(kind,value){
  return kind+"-"+encodeURIComponent(value.trim().replace(/\s+/g," ").toLowerCase());
}
export async function commitTask(input,prior,step) {
  const {db,auth}=await import("./firebase.js");
  const {doc,collection,runTransaction,serverTimestamp}=await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");
  const {audit}=await import("./operations.js");
  if(!navigator.onLine || !auth.currentUser) throw Error("Reconnect to save.");
  const {id,...initial}=input;
  const ref=prior?doc(db,"careOps",prior.id):id?doc(db,"careOps",id):doc(collection(db,"careOps"));
  const actor=auth.currentUser.uid,stamp=new Date().toISOString();
  await runTransaction(db.firestore||db,async tx=>{
    const latest=(await tx.get(ref)).data();
    if(prior ? !latest || latest.version!==prior.version : latest)
      throw Error("This entry already exists or has changed. Reopen it to continue.");
    let next;
    if(!prior) {
      next={...initial,history:[{actor,stamp,status:initial.status,note:""}]};
    } else if(step==="Nursing note") {
      if(latest.kind!=="bed" || latest.status!=="Occupied" || !input.note?.trim()) throw Error("An occupied bed and a note are required.");
      next={...latest,history:[...latest.history,{actor,stamp,status:step,note:input.note}]};
    } else next=advance(latest,step,input,actor,stamp);
    const {kind,patientId}=next;
    if(kind==="rx" && (!prior || step==="Dispensed")){
      const patient=(await tx.get(doc(db,"patients",patientId))).data();
      if(!patient || patient.archived || patient.demo) throw Error("An active hospital patient is required.");
    }
    if(!prior && ["lab","rx"].includes(kind)){
      const record=(await tx.get(doc(db,"records",next.recordId))).data();
      if(!record || record.patientId!==patientId || (kind==="rx" && (record.demo || record.prescription!==next.label)))
        throw Error("The medical record changed. Reopen it.");
    }
    if(!prior && kind==="claim"){
      const bill=(await tx.get(doc(db,"bills",next.billId))).data();
      if(!bill || bill.patientId!==patientId || next.amount>Math.round((bill.total-bill.paid)*100) || next.amount<=0)
        throw Error("The claim exceeds the outstanding balance.");
    }
    if(!prior && kind==="credential"){
      const doctor=(await tx.get(doc(db,"doctors",next.doctorId))).data();
      if(!doctor || doctor.demo || doctor.name!==next.doctorName || doctor.degree!==next.degree) throw Error("Check the clinician’s current details.");
    }
    if(kind==="bed" && ["Occupied","Cleaning"].includes(step)){
      const pid=patientId||latest.patientId;
      const lock=doc(db,"admissions",pid);
      const occupied=(await tx.get(lock)).data();
      if(step==="Occupied"){
        const patient=(await tx.get(doc(db,"patients",pid))).data();
        if(!patient || patient.archived || occupied) throw Error("Patient is inactive or already admitted.");
        tx.set(lock,{bed:ref.id});
      } else {
        if(occupied?.bed!==ref.id) throw Error("Bed assignment has changed.");
        tx.delete(lock);
      }
    }
    if(kind==="rx" && step==="Dispensed"){
      const stock=doc(db,"medicines",input.batchId);
      const batch=(await tx.get(stock)).data();
      const record=(await tx.get(doc(db,"records",next.recordId))).data();
      if(!record || record.demo || record.patientId!==patientId || record.prescription!==next.label || !batch || batch.demo || batch.batch!==input.batch || batch.name!==input.medicine)
        throw Error("Prescription or batch changed. Review it again.");
      const quantity=remaining(batch,input.qty);
      tx.update(stock,{quantity,eventId:audit(tx,"Dispensed",stock)});
      Object.assign(next,{batchId:stock.id,quantity:input.qty,batch:batch.batch,medicine:batch.name});
    }
    if(kind==="lab" && step==="Reviewed"){
      const target=doc(db,"records",next.recordId);
      const record=(await tx.get(target)).data();
      if(!record || record.patientId!==patientId) throw Error("Medical record no longer matches.");
      tx.update(target,{lab:[record.lab,next.label+" · "+next.result].filter(Boolean).join("\n"),eventId:audit(tx,"Reviewed result added",target)});
    }
    tx.set(ref,{...next,version:(latest?.version||0)+1,updated:serverTimestamp(),eventId:audit(tx,kind+" · "+(step||next.status),ref)});
  });
}
