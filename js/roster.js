import { doc,runTransaction } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./firebase.js";
import { audit } from "./operations.js";
import { sampleData } from "./sample.js";

const key=name=>String(name||"").toLowerCase().replace(/^\s*(dr\.?|doctor)\s+/,"").replace(/\s+/g," ").trim();
const version="mhc-eight-v1";

// The two directory listeners must have received authoritative snapshots.
// Only missing directory records are created. No logins or clinical data.
export async function installDoctors(data,manual=false) {
  const {doctors,departments}=sampleData();
  const existing=[...data.doctors,...data.departments];
  if(!manual && existing.some(d=>d.directorySetup===version)) return 0;
  const names=new Set(data.doctors.map(d=>key(d.name)));
  const missing=doctors.filter(d=>!names.has(key(d.name)));
  if(!missing.length) return 0;
  const required=departments.filter(dep=>missing.some(d=>d.departmentId===dep.id));
  const byName=new Map(data.departments.map(d=>[key(d.name),d.id]));
  return runTransaction(db.firestore||db,async tx=>{
    const inserts=[];
    // Stable candidate keys make concurrent admin sign-ins converge. Never
    // replace a record just because its key matches an old sample ID.
    async function reserve(area,row) {
      const {id,...fields}=row;
      for(const candidate of [id,"mhc-eight-"+id]) {
        const target=doc(db,area,candidate);
        const snapshot=await tx.get(target);
        if(!snapshot.exists()){
          inserts.push({target,fields});
          return candidate;
        }
        if(key(snapshot.data().name)===key(row.name)) return candidate;
      }
      throw Error("Doctor directory ID conflict. Review existing profiles.");
    }
    const linked=new Map();
    for(const dep of required){
      const match=byName.get(key(dep.name));
      if(match){
        const current=await tx.get(doc(db,"departments",match));
        if(current.exists() && key(current.data().name)===key(dep.name)){
          linked.set(dep.id,match);
          continue;
        }
      }
      linked.set(dep.id,await reserve("departments",dep));
    }
    for(const d of missing) await reserve("doctors",{...d,departmentId:linked.get(d.departmentId)});
    for(const {target,fields} of inserts) {
      tx.set(target,{...fields,directorySetup:version,eventId:audit(tx,"Directory profile added",target)});
    }
    return inserts.filter(i=>i.target.parent.id==="doctors").length;
  });
}
