// The live cluster retains its original Firebase project. Other sites are
// directory contacts until separately provisioned and verified.
export const hospitals=[
  {id:"mhc",name:"Mogadishu Health Cluster",code:"001",tag:"Outpatient care",location:"Mogadishu",logo:"images/mogadishu-health-cluster-logo.webp",photo:"images/mhc-entrance.webp",art:"images/mhc-garden.webp",focus:"General medicine · Pediatrics · Cardiology",source:"",credit:"MHC campus illustration"},
  {id:"erdogan",phone:"+252771330033",name:"Erdoğan Hospital",code:"002",tag:"Teaching hospital",location:"Digfer Road",logo:"images/erdogan.png",photo:"images/erdogan.jpg",art:"images/erdogan-art.webp",focus:"Internal medicine · Surgery · Cardiology",source:"https://somaliturkishhospital.saglik.gov.tr/",credit:"Anadolu Agency",imageSource:"https://www.aa.com.tr/tr/saglik/turkiyeden-afrikaya-uzanan-saglik-eli-recep-tayyip-erdogan-egitim-ve-arastirma-hastanesi/3894459"},
  {id:"banadir",phone:"+252618035555",name:"Banadir Hospital",code:"003",logo:"images/banadir-mark.svg",tag:"Mother & child",location:"Mogadishu",photo:"images/banadir.jpg",art:"images/banadir-art.webp",focus:"Maternity · Pediatrics · Surgery",source:"https://banadirhospital.com/",credit:"Banadir Hospital · Directory monogram by DaryeelHub",imageSource:"https://banadirhospital.com/"},
  {id:"madina",phone:"+252616977388",name:"Madina Hospital",code:"004",tag:"Trauma care",location:"Wadajir",photo:"images/madina.jpg",art:"images/madina-art.webp",focus:"Trauma · Emergency care · Surgery",source:"https://www.visitsomalia.travel/services/health-service-providers/madina-hospital",credit:"ICRC",imageSource:"https://x.com/ICRC/status/1446029332917493763"},
  {id:"shaafi",phone:"+252612877778",name:"Shaafi Hospital",code:"005",tag:"Hospital care",location:"Hodan",logo:"images/shaafi.png",photo:"images/shaafi-art.webp",art:"images/shaafi-lobby.webp",focus:"General medicine · Diagnostics · Pediatrics",source:"https://shaafihospital.so/",credit:"Concept illustration · Logo from Shaafi Hospital"}
];
export const hospitalById=id=>hospitals.find(h=>h.id===id);
export const previewURL=(h,page="dashboard")=>"app.html?demo=1&hospital="+h.id+"#"+page;
export function emblem(h){
  return h.logo?`<img src="${h.logo}" alt="Hospital logo">`:`<span class="initial-logo" aria-label="Directory monogram">${h.id==="banadir"?"BH":h.id==="madina"?"MH":"DH"}</span>`;
}
export function demoFor(sample,h){
  const i=hospitals.indexOf(h);
  if(i<1)return sample;
  const {data,accounts}=sample;
  const doctorNames=[
    ["Abdi Noor","Safiya Ali","Omar Hussein","Faiza Omar","Jamal Abdi","Nasra Ahmed","Ahmed Muse","Ayaan Osman"],
    ["Maryan Ali","Hodan Said","Khalid Ismail","Deeqa Ahmed","Nimco Jama","Samira Osman","Bashir Hassan","Leyla Adan"],
    ["Hassan Nur","Batula Ali","Abdirahman Farah","Ismail Omar","Asha Hassan","Zahra Ali","Fadumo Yusuf","Said Abdi"],
    ["Nasra Abdi","Amina Yusuf","Muse Jama","Abdirizak Omar","Farhiya Nur","Hawa Said","Sagal Ali","Ahmed Ali"]
  ][i-1];
  const areas=[...h.focus.split(" · "),"Follow-up care"];
  data.departments.forEach((d,k)=>{d.name=areas[k];d.location="Building "+i+" · Floor "+(k+1);});
  data.doctors.forEach((d,k)=>{
    d.name="Dr. "+doctorNames[k];d.phone="";d.approvedPhone="";d.specialty=data.departments.find(x=>x.id===d.departmentId).name;
    d.bio="Training profile · "+d.specialty;delete d.photo;d.portrait=[1,3,4,5,6,7,8][(k+i)%7];
  });
  const surnames=["","Yusuf","Omar","Ali","Jama"];
  data.patients.forEach((p,k)=>{p.name=["Asli","Hassan","Hodan","Abdi","Zahra","Said","Maryan","Ahmed"][k]+" "+surnames[i];p.hospitalId=h.id.toUpperCase()+"-"+(101+k);p.address="Sample district "+i;p.phone="";});
  data.records.forEach((r,k)=>{r.diagnosis="Training review "+(k+1);r.treatment="Follow-up documented";});
  data.appointments.forEach(a=>{a.reason=data.doctors.find(d=>d.id===a.doctorId)?.specialty+" visit";});
  data.bills.forEach(b=>{b.total+=i*2;b.description="Training consultation";});
  accounts.forEach((x,k)=>{x.name=k===2?data.doctors[1].name:["Sahra","Bile"][k]+" "+surnames[i];x.email="training-"+h.id+k+"@example.invalid";});
  return sample;
}
