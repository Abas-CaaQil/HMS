import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {hospitals,demoFor,hospitalById,previewURL} from "../js/hospitals.js";
import {previewData} from "../js/sample.js";
assert.equal(hospitals.length,5);
assert.equal(new Set(hospitals.flatMap(h=>[h.photo,h.art])).size,10);
const contacts=hospitals.filter(h=>h.id!=="mhc").map(h=>h.phone);
assert.equal(new Set(contacts).size,4);
for(const phone of contacts)assert.match(phone,/^[+]252[0-9]{9}$/);
for(const asset of ["images/daryeel-coast.webp","images/daryeel.svg","images/dh-192.png","images/dh-512.png"])assert(existsSync(asset));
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
