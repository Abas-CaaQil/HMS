import {db} from "./firebase.js";
import {collection,doc,query,where,onSnapshot,writeBatch,serverTimestamp,Timestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {today,shiftDay,esc,$} from "./ui.js";
import {dialNumber,localTime,schedule,timeChoice} from "./domain.js";
import {timingHint} from "./care.js";
import {qrcode} from "../assets/qrcode.js";

let so=document.documentElement.lang==="so";
const t=(en,som)=>so?som:en;
const portal=$("#portal");
const label=(id,en,som)=>$(id).textContent=t(en,som);
let closures=[],availabilityError=false;
let doctors=[],busy=[],selected="",day=today(),time="",department="",ready=false;
let stop=[],sending=false,followClock=false;
const close=()=>{stop.forEach(unsubscribe=>unsubscribe());stop=[];};
const failure=()=>t("Could not connect. Reload to try again.","Xiriirku wuu go'ay. Dib u cusboonaysii.");
const trackMode=()=>location.hash.startsWith("#track");
function render(){
  close();
  document.documentElement.lang=so?"so":"en";
  label("#language","Soomaali","English");
  label("#sign","Staff login","Gelitaanka shaqaalaha");
  label("#eyebrow","PATIENT SERVICES","ADEEGYADA BUKAANKA");
  label("#title","Plan your visit","Qorshee booqashadaada");
  label("#book","Book an appointment","Qabso ballan");
  label("#track","Track a request","Raac codsiga");
  $("#track").classList.toggle("active",trackMode());
  $("#book").classList.toggle("active",!trackMode());
  if(trackMode())return track(location.hash.split("/")[1]);
  ready=false;availabilityError=false;
  doctors=[];closures=[];
  portal.innerHTML=`<form id="request" class="split" method="post">
    <section class="panel"><h2><b>1</b>${t("Request a visit","Codso booqasho")}</h2>
      <label>${t("Department","Waaxda")}<select id="dep"></select></label>
      <div id="list" class="grid" aria-live="polite">${t("Loading doctors…","Dhakhaatiirta ayaa la soo gelinayaa…")}</div>
      <h2><b>2</b>${t("Select a time","Dooro waqti")}</h2>
      <label>${t("Visit date","Taariikhda booqashada")}<input type="date" id="day" value="${day}" required min="${today()}" max="${shiftDay(today(),31)}"></label>
      <label>${t("Start time · EAT","Waqtiga bilowga · EAT")}<input id="pick" type="time" step="60" required value="${time}" aria-describedby="hint"></label>
      <button type="button" id="now">${t("Use current time","Isticmaal waqtiga hadda")}</button>
      <div id="hint" aria-live="polite"></div>
    </section>
    <section class="panel"><h2><b>3</b>${t("Your request","Codsigaaga")}</h2>
      <div class="summary" id="summary" aria-live="polite"></div>
      <label>${t("Full name","Magaca oo buuxa")}<input name="patient" autocomplete="name" minlength="2" maxlength="80" required></label>
      <label>${t("Phone number","Telefoonka")}<input type="tel" name="phone" autocomplete="tel" placeholder="+252 61 000 0000" maxlength="22" required></label>
      <div class="demographics">
        <label>${t("Age in years","Da’da sannado ahaan")}<input name="age" type="number" inputmode="numeric" min="0" max="130" step="1" required placeholder="${t("0 if under 1","0 haddii uu ka yar yahay 1")}"></label>
        <label>${t("Gender","Jinsiga")}<select name="gender" required><option value="">${t("Choose…","Dooro…")}</option><option value="Female">${t("Female","Dheddig")}</option><option value="Male">${t("Male","Lab")}</option></select></label>
      </div>
      <label>${t("Address or district","Cinwaanka ama degmada")}<input name="address" autocomplete="address-level2" maxlength="160" required></label>
      <label>${t("Blood group (if known)","Nooca dhiigga (haddii aad taqaan)")}<select name="blood"><option value="Unknown">${t("Unknown","Ma aqaan")}</option>${["A+","A-","B+","B-","AB+","AB-","O+","O-"].map(v=>"<option>"+v+"</option>").join("")}</select></label>
      <label>${t("Visit type","Nooca booqashada")}<select name="reason">
        <option value="Consultation">${t("Consultation","La-talin")}</option>
        <option value="Follow-up">${t("Follow-up","Dabagal")}</option>
        <option value="Check-up">${t("Check-up","Baaritaan")}</option>
      </select></label>
      <p class="muted">${t("Staff will review your request and may call you. Your time is reserved only after confirmation. Only enter the patient's details. For children, use a parent’s or guardian’s phone number.","Shaqaalaha ayaa eegaya codsigaaga wayna ku soo wici karaan. Waqtigaaga waxaa la xafidayaa marka la xaqiijiyo. Geli xogta bukaanka. Carruurta u isticmaal telefoonka waalidka ama masuulka.")}</p>
      <button class="primary" id="submit" disabled>${t("Send request","Dir codsiga")} →</button>
      <output role="alert"></output>
    </section></form>`;
  $("#dep").onchange=e=>{department=e.target.value;selected="";list();};
  $("#day").onchange=e=>{followClock=false;day=e.target.value;watchDay();};
  $("#pick").oninput=()=>{followClock=false;time=$("#pick").value;slots();};
  $("#hint").onclick=e=>{
    if(e.target.dataset.time){followClock=false;time=$("#pick").value=e.target.dataset.time;slots();}
  };
  $("#now").onclick=()=>{
    followClock=true;
    day=$("#day").value=today();
    time=$("#pick").value=localTime();
    watchDay();
  };
  $("#request").onsubmit=submit;
  stop.push(onSnapshot(collection(db,"closures"),snap=>{
    closures=snap.docs.map(d=>d.data());slots();
  },()=>{availabilityError=true;slots();}));
  stop.push(onSnapshot(collection(db,"onlineDoctors"),snap=>{
    doctors=snap.docs.map(d=>({...d.data(),id:d.id})).filter(d=>d.schedule && !d.onLeave && !d.demo && d.id!=="reception").sort((a,b)=>a.name.localeCompare(b.name));
    $("#dep").closest("label").hidden=!doctors.length;
    if(!doctors.length)doctors.push({id:"reception",name:t("Hospital reception","Soo dhaweynta"),specialty:t("A doctor will be assigned after review","Dhakhtar ayaa laguu dooran doonaa marka codsiga la eego"),department:""});
    const groups=[...new Set(doctors.map(d=>d.department))];
    if(!groups.includes(department))department="";
    $("#dep").replaceChildren(new Option(t("All departments","Dhammaan waaxyaha"),""),...groups.map(g=>new Option(g,g)));
    $("#dep").value=department;
    list();
  },()=>{availabilityError=true;$("#list").textContent=failure();slots();}));
  watchDay();
}
function watchDay(){
  if(stop.length>2)stop.pop()();
  busy=[];ready=false;slots();
  if(!day)return;
  stop.push(onSnapshot(query(collection(db,"onlineBusy"),where("date","==",day)),{includeMetadataChanges:true},snap=>{
    ready=!snap.metadata.fromCache;
    busy=snap.docs.map(d=>d.data());slots();
  },()=>{availabilityError=true;slots();}));
}
function list(){
  const rows=doctors.filter(d=>!department||department===d.department);
  if(!rows.some(d=>d.id===selected)){selected=rows[0]?.id||"";}
  $("#list").innerHTML=rows.map(d=>`<button class="doc" type="button" data-id="${esc(d.id)}" aria-pressed="${selected===d.id}">
    <span>${esc(d.name)}<small>${esc([d.specialty,d.degree].filter(Boolean).join(" · "))}</small></span></button>`).join("")||t("No doctors available.","Ma jiro dhakhtar hadda diyaar ah.");
  $("#list").onclick=e=>{
    const b=e.target.closest("button");if(!b)return;
    selected=b.dataset.id;
    for(const el of $("#list").children)el.setAttribute("aria-pressed",el===b);
    slots();
  };
  slots();
}
function slots(){
  if(availabilityError){$("#hint").textContent=failure();$("#submit").disabled=true;return;}
  if(followClock && day===today())time=$("#pick").value=localTime();
  const d=doctors.find(d=>d.id===selected);
  const choice=timeChoice(d && {...d,closedDays:closures.filter(c=>c.doctorId===d.id).map(c=>c.date)},day,time,busy);
  const reception=d?.id==="reception";
  const available=ready && d && day>=today() && day<=shiftDay(today(),31);
  $("#hint").innerHTML=available && reception?t("Preferred time only. Wait for reception to confirm before travelling.","Sug xaqiijinta soo dhaweynta ka hor intaadan tegin."):available?timingHint(choice,time,schedule(d).interval,false,so):
    ready?t("Choose an available doctor and date.","Dooro dhakhtar iyo taariikh bannaan."):
    t("Checking availability…","Waqtiyada ayaa la hubinayaa…");
  $("#pick").setCustomValidity(available && (reception?!!time&&!choice.past:choice.ok)?"":t("Choose an available time.","Dooro waqti bannaan."));
  summary();
}
function summary(){
  const d=doctors.find(d=>d.id===selected);
  $("#summary").textContent=[d?.name,day,time?time+" EAT":t("Choose a time","Dooro waqti")].filter(Boolean).join(" · ");
  $("#submit").disabled=sending||availabilityError||!time||!ready||!d||!$("#pick").validity.valid;
}
async function submit(e){
  e.preventDefault();
  slots();
  if($("#submit").disabled)return;
  const data=new FormData(e.target),phone=dialNumber(data.get("phone")),name=data.get("patient").trim();
  const output=$("output");
  if(!phone||name.length<2){output.textContent=t("Enter your full name and valid phone number.","Geli magaca oo buuxa iyo telefoon sax ah.");return;}
  const age=Number(data.get("age")),address=data.get("address").trim(),gender=data.get("gender"),blood=data.get("blood");
  if(!address||!data.get("age")||!Number.isInteger(age)||age<0||age>130||!gender){
    output.textContent=t("Check the age, gender and address.","Hubi da’da, jinsiga iyo cinwaanka.");return;
  }
  if(!navigator.onLine){output.textContent=failure();return;}
  const key=Array.from(crypto.getRandomValues(new Uint8Array(20)),x=>x.toString(16).padStart(2,"0")).join("");
  const b=writeBatch(db.firestore||db);
  b.set(doc(db,"onlineRequests",key),{name,phone,age,address,gender,blood,doctorId:selected,date:day,time,reason:data.get("reason"),status:"Pending",created:serverTimestamp(),start:Timestamp.fromDate(new Date(day+"T"+time+":00+03:00"))});
  b.set(doc(db,"onlineTickets",key),{status:"Pending",created:serverTimestamp()});
  b.set(doc(db,"onlineThrottle",selected),{key,at:serverTimestamp()});
  sending=true;$("#language").disabled=true;summary();output.textContent=t("Sending…","Waa la dirayaa…");
  try{
    await b.commit();
    location.hash="track/"+key;
  }catch{
    output.textContent=t("Could not send your request. Check the time, wait 30 seconds and try again.","Codsigu ma suurtagelin. Sug 30 ilbiriqsi ama dooro waqti kale.");
  }finally{sending=false;$("#language").disabled=false;if($("#submit"))summary();}
}
function track(key){
  portal.innerHTML=`<section class="panel ticket"><h2>${t("Track your request","Raac codsigaaga")}</h2>
    <form id="lookup"><label>${t("Private reference","Lambarka gaarka ah")}<input required autocomplete="off" pattern="[a-fA-F0-9]{40}" maxlength="40" id="ref"></label>
    <button class="primary">${t("Check status","Hubi xaaladda")}</button><small>${t("Training bookings are for practice only.","Ballamaha tababarku waa tijaabo keliya.")}</small></form><div id="result" aria-live="polite"></div></section>`;
  $("#lookup").onsubmit=e=>{e.preventDefault();const hash="#track/"+$("#ref").value.trim().toLowerCase();if(location.hash===hash)render();else location.hash=hash;};
  if(!/^[0-9a-f]{40}$/.test(key||""))return;
  $("#ref").value=key;
  $("#result").textContent=t("Checking…","Hubin…");
  stop.push(onSnapshot(doc(db,"onlineTickets",key),snap=>{
    const r=snap.data();
    if(!r){$("#result").textContent=t("Reference unavailable.","Lambarka lama helin.");return;}
    const titles={Pending:t("Request received · Awaiting approval","Codsiga waa la helay · Sug xaqiijin"),Confirmed:t("Appointment confirmed","Ballanta waa la xaqiijiyay"),Declined:t("Request declined","Codsiga waa la diiday"),Cancelled:t("Appointment cancelled","Ballanta waa la joojiyay")};
    const qr=qrcode(0,"M");qr.addData(location.href);qr.make();
    $("#lookup").hidden=true;
    $("#result").innerHTML=`<div class="summary">${esc(titles[r.status])} ${r.date?esc(r.date+" · "+r.time+" EAT"):""}</div>
      <p>${t("Save this private reference. Anyone with the link or QR can see the status and confirmed time for 60 days.","Keydi lambarkan gaarka ah. Qof kasta oo haysta xiriirka ama QR wuxuu arki karaa xaaladda iyo waqtiga la xaqiijiyay 60 maalmood.")}</p>
      <code>${key}</code><div id="qr">${qr.createSvgTag({cellSize:5,margin:20,scalable:true})}</div>
      <div class="line"><button id="copy">${t("Copy link","Nuqul ka samee")}</button><button id="print">${t("Print ticket","Daabac")}</button></div>`;
    $("#print").onclick=()=>window.print();
    $("#copy").onclick=async()=>{try{await navigator.clipboard.writeText(location.href);label("#copy","Copied","La guuriyey");}catch{label("#copy","Copy the address above","Nuqul ka samee cinwaanka");}};
  },()=>{$("#result").textContent=t("Reference unavailable. Check the code or connection.","Lambarka lama helin. Hubi lambarka ama internetka.");}));
}
$("#language").onclick=()=>{
  const data=$("#request")&&new FormData($("#request"));
  so=!so;try{localStorage.setItem("mhc-lang",so?"so":"en")}catch{}render();
  if(data)for(const [k,v] of data)$("#request").elements.namedItem(k).value=v;
};
setInterval(()=>{if($("#pick") && !sending)slots();},15000);
addEventListener("hashchange",render);
render();
