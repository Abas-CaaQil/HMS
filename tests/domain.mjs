// No Firebase, network or test dependencies required. Run with Node 22+.
import assert from "node:assert/strict";
import { today, shiftDay } from "../js/ui.js";
import { timeChoice, dialNumber, stockFlags, dailyRevenue, nextOpening, freeTimes, queueOrder, queueChange } from "../js/domain.js";
import { contact, patientDetail } from "../js/care.js";
import { summary, seal, unseal } from "../js/share.js";
import { patientIdFromCode } from "../js/scanner.js";
import { projection, queueRows } from "../js/display.js";

const patient={id:"one",hospitalId:"A100",name:"Example Patient",phone:"555-0100"};
const historyModel={data:{records:[
  {patientId:"one",date:today(),diagnosis:"Example note",lab:"Example result"},
  {patientId:"two",date:today(),diagnosis:"Unrelated note"}
]},canRead:c=>c==="records",canWrite:()=>false,nameOf:()=>"Example doctor"};
globalThis.document={documentElement:{lang:"en"}};
const profile=patientDetail(patient,historyModel);
for(const field of ["A100","Example Patient","555-0100","Example note","Example result"]) assert.ok(profile.includes(field));
assert.ok(!profile.includes("Unrelated note"));
assert.ok(!patientDetail(patient,{...historyModel,canRead:()=>false}).includes("Example note"));
delete globalThis.document;
const copy=summary(patient.id,{...historyModel.data,patients:[{...patient,internal:"private"}],doctors:[],appointments:[],bills:[]});
assert.ok(!JSON.stringify(copy).includes("Unrelated note"));
assert.ok(!JSON.stringify(copy).includes("private"));
const protectedCopy=await seal(copy);
assert.deepEqual(await unseal(protectedCopy.secret,protectedCopy.sealed),JSON.parse(JSON.stringify(copy)));
await assert.rejects(unseal("0".repeat(64),protectedCopy.sealed));
console.log("OK patient QR field selection, encryption and decryption");

const date = shiftDay(today(),1);
const doctor = {id:"d1",departmentId:"dept",schedule:{days:[0,1,2,3,4,5,6],start:"09:00",end:"10:00",interval:30}};
const visit = {id:"visit",doctorId:"d1",status:"Scheduled",date,time:"09:00"};
assert.deepEqual(freeTimes(doctor,date,[visit]),[]);
const openTimes=freeTimes(doctor,date,[{...visit,status:"Cancelled"}]);
assert.equal(openTimes.length,31);
assert(openTimes.includes("09:07"));
const twenty={...doctor,schedule:{...doctor.schedule,interval:20}};
const timed={...visit,time:"09:07",durationMinutes:20};
assert.equal(timeChoice(twenty,date,"09:27",[timed]).next,"09:32");
assert.equal(timeChoice(twenty,date,"09:27",[timed]).delay,5);
assert(timeChoice(twenty,date,"09:27",[timed]).pause);
assert(timeChoice(twenty,date,"09:58",[]).closed);
assert.equal(timeChoice(twenty,date,"09:32",[timed]).ok,true);
const now=new Date("2030-03-11T09:02:30+03:00");
assert(timeChoice(twenty,"2030-03-11","09:02",[],null,now).ok);
assert(!timeChoice(twenty,"2030-03-11","09:01",[],null,now).ok);
assert(timeChoice(twenty,"2030-03-11","09:02",[{...timed,date:"2030-03-11",stage:"In consultation"}],null,now).live);
assert.deepEqual(freeTimes(doctor,shiftDay(today(),-1),[]),[]);
assert.equal(nextOpening({...doctor,onLeave:true},[]),null);
assert.deepEqual(nextOpening(doctor,[visit,...["09:00","09:30"].map(time=>({...visit,time,date:today()}))]),{day:shiftDay(date,1),time:"09:00"});

const row = {...visit,dayNumber:1,date:today(),patientId:"private",reason:"private"};
const checkin = {...row,...queueChange(row,"checkin")};
assert.equal(checkin.queueCode,undefined);
const urgent = {...checkin,id:"second",dayNumber:2,queueCode:"BC2345",urgent:true,queuedAt:new Date(Date.parse(checkin.queuedAt)+40*60000).toISOString()};
assert.equal(queueOrder([checkin,urgent],"first")[0],urgent);
assert.equal(queueOrder([checkin,urgent],"boost")[0],checkin);
assert.throws(()=>queueChange(checkin,"finish"));
const model={me:{role:"staff"},data:{doctors:[doctor,{id:"d2",departmentId:"dept2"}],
  appointments:[checkin,urgent,{...checkin,id:"third",doctorId:"d2"}]}};
const subset=queueRows(model,"dept");
assert.equal(subset.live.length,2);
assert.deepEqual(projection(subset),[{number:2,name:"",desk:1,called:false},{number:1,name:"",desk:1,called:false}]);
assert.equal(projection(queueRows(model)),null);
assert.equal(projection(subset,[{id:"private",name:"Sahra Ali Nur",phone:"123"}])[0].name,"Sahra N.");
assert.equal(projection({...subset,live:[{...checkin,dayNumber:0}]}),null);
assert.deepEqual(projection({live:[{...urgent,stage:"In consultation"}],desks:subset.desks}),[]);
console.log("OK availability, cancellations, department, urgency, queue transitions and public fields");

const bills=[{date,payments:[{date:today(),amount:0.1},{date:today(),amount:0.2},{date,amount:20},{amount:40}]}];
assert.equal(dailyRevenue(bills).length,7);
assert.equal(dailyRevenue(bills).at(-1).amount,0.3);
assert.deepEqual(stockFlags({quantity:2,threshold:2,expiry:shiftDay(today(),-1)}),["Expired","Low stock"]);
assert.deepEqual(stockFlags({quantity:20,threshold:2,expiry:shiftDay(today(),31)}),[]);
assert.equal(dialNumber("061 000 0000"),"+252610000000");
assert.equal(dialNumber("00252 61 000 0000"),"+252610000000");
assert.equal(dialNumber("+1 (202) 555-0100"),"+12025550100");
assert.equal(dialNumber("000-000-000"),"");
assert.equal(dialNumber("javascript:void(0)"),"");
assert.equal(dialNumber("+252000000000"),"");
const approved={phone:"+1 (202) 555-0100",approvedPhone:"+12025550100"};
assert.match(contact(approved),/href="tel:\+12025550100"/);
assert.match(contact(approved),/href="https:\/\/wa.me\/12025550100"/);
assert.doesNotMatch(contact({...approved,phone:"+1 (202) 555-0101"}),/href=/);
assert.doesNotMatch(contact({phone:approved.phone}),/href=/);
console.log("OK contact approval, revocation on change, phone and WhatsApp targets");
assert.ok(!freeTimes(doctor,date,[{...visit,time:"09:00",durationMinutes:60}]).includes("09:30"));
const base="https://example.invalid/hospital/app.html";
assert.equal(patientIdFromCode(base+"#patient/A100~doc",base),"A100~doc");
assert.equal(patientIdFromCode(base+"?demo=1#patient/A100~doc",base),"");
assert.equal(patientIdFromCode(base+"#patient/private",base),"private");
assert.equal(patientIdFromCode(base+"#patient/a%2Fb",base),"");
assert.equal(patientIdFromCode("https://example.invalid/app.html#patient/test",base),"");
assert.equal(patientIdFromCode("https://invalid.example/hospital/app.html#patient/private",base),"");
assert.equal(patientIdFromCode("not a link",base),"");
console.log("OK payment dates, integer cents, stock thresholds and QR link checks");
