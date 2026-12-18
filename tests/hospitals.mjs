import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {hospitals,demoFor,hospitalById,previewURL} from "../js/hospitals.js";
import {previewData} from "../js/sample.js";
assert.equal(hospitals.length,5);
assert.equal(hospitalById("invalid"),undefined);
const samples=hospitals.map(h=>{
  for(const asset of [h.logo,h.art,h.photo].filter(Boolean))assert(existsSync(asset),asset);
  const sample=demoFor(previewData(),h);
  assert(previewURL(h).includes("demo=1&hospital="+h.id));
  const {data}=sample;
  assert.equal(data.doctors.length,8);
  assert.equal(data.patients.length,8);
  for(const key of ["records","bills","appointments"]){
    assert(data[key].length>1);
    for(const row of data[key]){
      assert(data.patients.some(p=>p.id===row.patientId));
      if(key!=="bills")assert(data.doctors.some(d=>d.id===row.doctorId));
    }
  }
  return data;
});
assert.equal(new Set(samples.flatMap(s=>s.patients.map(p=>p.hospitalId))).size,40);
assert.equal(new Set(samples.flatMap(s=>s.doctors.map(p=>p.name))).size,40);
assert.equal(previewData().data.doctors[1].name,"Dr. Abas CaaQil");
console.log("OK five sets of sample patients, doctors, visits, records, billing, assets and unchanged MHC fixtures");
