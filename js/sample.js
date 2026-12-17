// Fictional demo data. Fixed IDs mean loading twice never creates duplicates.
import { today, shiftDay } from "./ui.js";
export function sampleData() {
  const day = today();
  const rows = (prefix, keys, list) => list.map((v, i) =>
    ({ id: prefix + (i + 1), ...Object.fromEntries(keys.map((k, j) => [k, v[j]])) }));
  const demo = {
    departments: rows("dep", ["name", "location"],
      [["General Medicine", "Block A"], ["Pediatrics", "Block B"], ["Cardiology", "Block C"],["Outpatient Care","Block D"]]),
    doctors: rows("doc", ["name","departmentId","specialty","portrait","experience","age","degree","bio"], [
      ["Dr. Ikram Omar","dep1","General practice",1,9,36,"MBBS","Coordinates routine visits and follow-up care."],
      ["Dr. Abas CaaQil","dep2","Child health",2,6,34,"MBBS","Works with children and families in the pediatric clinic."],
      ["Dr. Yasmin Mohamud","dep3","Heart care",3,12,41,"MD","Leads outpatient heart reviews and follow-up visits."],
      ["Dr. Mohamed Jaliil","dep1","Internal medicine",5,15,46,"MD","Coordinates adult care and referrals between departments."],
      ["Dr. Mohamed Ahmed","dep3","Cardiology",7,7,35,"MBBS","Reviews referrals and follows up with heart clinic patients."],
      ["Dr. Huria Abdifitah","dep4","Family medicine",8,8,35,"MBBS","Supports families through preventive and routine visits."],
      ["Dr. Kawther Dayib","dep2","Pediatrics",4,5,33,"MBBS","Works with parents at the child wellness clinic."],
      ["Dr. Maryama Abdiaziz","dep4","Dermatology",6,10,39,"MD","Runs skin health consultations and follow-up appointments."]]),
    patients: rows("pat", ["name", "age", "gender", "phone", "blood", "address"], [
      ["Sahra Nur", 29, "Female", "", "O+", "Sample Street 1"],
      ["Mohamed Abdi", 54, "Male", "", "A+", "Sample Street 2"],
      ["Ilhan Osman", 7, "Female", "", "B+", "Sample Street 3"],
      ["Bashir Hassan", 41, "Male", "", "Unknown", "Sample Street 4"],
      ["Ifrah Yusuf",34,"Female","","A+","Sample Street 5"],
      ["Ali Jama",22,"Male","","B+","Sample Street 6"],
      ["Nura Ali",45,"Female","","O+","Sample Street 7"],
      ["Ahmed Ismail",36,"Male","","Unknown","Sample Street 8"]]),
    appointments: rows("apt", ["patientId", "doctorId", "date", "time", "reason", "status"], [
      ["pat1", "doc1", day, "09:00", "Fever", "Scheduled"],
      ["pat2", "doc3", day, "10:30", "Blood pressure review", "Completed"],
      ["pat3", "doc2", day, "11:15", "Child wellness", "Scheduled"],
      ["pat4","doc6",day,"12:00","Family appointment","Scheduled"],
      ["pat5","doc5",day,"13:30","Clinic referral","Scheduled"],
      ["pat6","doc8",day,"14:00","Review","Cancelled"],
      ["pat1","doc1",shiftDay(day,1),"10:00","Follow-up","Scheduled"],
      ["pat4","doc8",shiftDay(day,2),"11:00","Skin review","Scheduled"],
      ["pat3","doc7",shiftDay(day,4),"09:30","Routine review","Scheduled"],
      ["pat1","doc4",shiftDay(day,-3),"09:00","Routine visit","Completed"],
      ["pat4","doc6",shiftDay(day,-1),"14:15","Follow-up","Completed"]]),
    records: rows("rec", ["patientId","doctorId","date","diagnosis","treatment","prescription","lab"], [
      ["pat2","doc3",day,"Routine heart review","Follow-up recorded","Sample order A · demonstration only","Sample report A"],
      ["pat1","doc4",shiftDay(day,-3),"Routine examination","Clinic review recorded","Sample order B · demonstration only","Sample report B"],
      ["pat4","doc6",shiftDay(day,-1),"Follow-up visit","Review completed","","Sample report C"]]),
    bills: rows("bil", ["patientId", "date", "description", "total", "paid", "payments"], [
      ["pat1", day, "Consultation", 20, 20, [{ amount: 20, method: "Cash", date: day }]],
      ["pat2", day, "Consultation and ECG", 60, 40, [{ amount: 40, method: "Mobile money", date: day }]],
      ["pat3", day, "Pediatric visit", 25, 0, []],
      ["pat1",shiftDay(day,-3),"Routine visit",15,15,[{amount:15,method:"Card",date:shiftDay(day,-3)}]],
      ["pat4",shiftDay(day,-1),"Clinic follow-up",35,35,[{amount:35,method:"Insurance",date:shiftDay(day,-1)}]]])
  };
  demo.doctors.forEach((d, i) => Object.assign(d, {
    phone:"",nationality:"Somali",languages:"Somali, English",
    schedule: {days:[6,0,1,2,3,4,5],start:"08:00",end:"17:00",interval:15}
  }));
  demo.patients.forEach((p,i) => Object.assign(p,{registered:shiftDay(day,-[6,3,3,2,1,0,9,8][i]),archived:i>=6}));
  for(const [i,stage,code] of [[1,"Completed","DMQ23A"],[2,"Waiting","DMQ24B"],[3,"Waiting","DMQ25C"],[4,"Called","DMQ26D"],[5,"Cancelled","DMQ27E"]]){
    const a=demo.appointments[i];
    Object.assign(a,{stage,checkedIn:day,queuedAt:day+"T"+a.time+":00+03:00",queueCode:code});
  }
  for(const a of demo.appointments) a.departmentId=demo.doctors.find(d=>d.id===a.doctorId).departmentId;
  demo.medicines = [
    {id:"stock1",name:"Sterile gauze",batch:"DEMO-A",quantity:8,threshold:10,expiry:shiftDay(day,120)},
    {id:"stock2",name:"Saline solution",batch:"DEMO-B",quantity:45,threshold:5,expiry:shiftDay(day,14)},
    {id:"stock3",name:"Adhesive dressings",batch:"DEMO-C",quantity:65,threshold:20,expiry:shiftDay(day,180)}
  ];
  for (const rows of Object.values(demo)) for (const row of rows) row.demo=true;
  return demo;
}

// Only this in-memory preview assigns example numbers. Imports use the live counters.
export function previewData() {
  const data=sampleData();
  data.patients.forEach((p,i)=>p.hospitalId="A"+(100+i));
  const dates=new Map();
  for(const a of data.appointments) {
    a.dayNumber=(dates.get(a.date)||0)+1;
    dates.set(a.date,a.dayNumber);
  }
  const accounts=[
    {id:"preview",name:"Sara Ali",email:"admin@example.invalid",role:"admin",department:"Administration",title:"Office manager",address:"Mogadishu, Somalia",bio:"Coordinates the sample clinic."},
    {id:"front",name:"Omar Nur",email:"staff@example.invalid",role:"receptionist"},
    {id:"doctor",name:data.doctors[1].name,email:"doctor@example.invalid",role:"doctor",doctorId:"doc2"}
  ];
  const activity=[["front","appointments","apt5","Patient called"],["doctor","records","rec1","Created"],["front","patients","pat6","Created"]]
    .map(([actor,area,record,action],i)=>({actor,area,record,action,result:"success",at:{toDate:()=>new Date(today()+"T0"+(9-i)+":00:00+03:00")}}));
  return {data,accounts,activity};
}
