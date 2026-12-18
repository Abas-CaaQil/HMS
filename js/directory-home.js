import {hospitals,emblem,previewURL,demoFor} from "./hospitals.js";
import {previewData} from "./sample.js";
import {esc,icons,icon,today,shiftDay} from "./ui.js";
import {timeChoice} from "./domain.js";
const $=id=>document.getElementById(id),so=document.documentElement.lang==="so",t=(en,sm)=>so?sm:en;
const modal=$("detail"),cards=$("cards");
let hidden=new Set(),sites=hospitals.slice(),selected;
if(so){
  $("lead").textContent="Halkee ayaad rabtaa inaad daryeel ka hesho?";
  $("intro").textContent="Dooro isbitaal si aad u aragto adeegyada iyo ballamaha.";
  $("region").textContent="ISBITAALLADA MUQDISHO";
  $("title").textContent="Dooro isbitaal";
  $("query").placeholder="Raadi isbitaal ama adeeg";
  $("explain").textContent="Goobaha tijaabada ahi ma aqbalaan ballamo dhab ah, mana muujinayaan iskaashi rasmi ah.";
  $("staff").textContent="Shaqaalaha";
  $("portal").textContent="Bogga bukaanka MHC";
  $("owner").textContent="Maamulka guud";
  ["Dhammaan","Ballan internetka","Tijaabo"].forEach((s,i)=>$("filter").options[i].textContent=s);
}
const src=h=>h.imageSource?`<a href="${esc(h.imageSource)}" rel="noopener noreferrer" target="_blank">${esc(h.credit)} ↗</a>`:esc(h.credit);
const available=h=>h.id==="mhc"||!!h.url;
const state=h=>available(h)?t("Online booking","Ballan internetka"):t("Preview only","Tijaabo");
const chip=h=>`<span class="chip ${available(h)?"live":""}">${state(h)}</span>`;
const artwork=h=>h.id==="mhc"||h.id==="shaafi"||!h.imageSource;
function render(){
  const tokens=$("query").value.toLowerCase().trim().split(/\s+/);
  const filter=$("filter").value;
  const list=sites.filter(h=>!hidden.has(h.id)&&(filter==="all"||available(h)===(filter==="booking"))&&tokens.every(s=>
    [h.name,h.tag,h.focus,h.location,h.id,h.id==="erdogan"?"digfeer digfer turkey":"",h.id==="mhc"?"mhc":""].join(" ").toLowerCase().includes(s)));
  cards.innerHTML=list.map(h=>`<article class="facility"><div class="cover">
    <img src="${h.photo}" alt="${esc(h.name)}" loading="lazy">${chip(h)}
    ${artwork(h)?'<small class="art">'+t("Illustration","Sawir farshaxan")+'</small>':""}</div>
    <div class="copy"><div class="identity"><div class="logo">${emblem(h)}</div><div><small>${esc(h.location)}</small><h3>${esc(h.name)}</h3></div></div>
    <p>${esc(h.tag)}</p>
    <button class="primary" data-site="${h.id}">${available(h)?t("Choose hospital","Dooro isbitaalka"):t("Explore preview","Eeg tijaabada")} ${icon("arrow-up-right")}</button></div></article>`).join("")||'<p>'+t("No hospitals match. Try a different search.","Isbitaal lama helin.")+'</p>';
  icons();
}
function detail(h){
  selected=h.id;
  const sample=!available(h)?demoFor(previewData(),hospitals.find(x=>x.id===h.id)):null;
  modal.innerHTML=`<div class="detail-image"><img src="${h.art||h.photo}" alt=""><small class="art">${t("Architectural illustration","Sawir farshaxan")}</small>
    <button type="button" id="close" aria-label="Close">${icon("x")}</button></div><div class="pad">
    <div class="row">${chip(h)}<small>${esc(h.location)} · ${esc(h.code)}</small></div>
    <h2 id="detail-title">${esc(h.name)}</h2>
    ${sample?`<p class="notice">${t("Independent preview with fictional staff and patients. No appointment will be sent.","Tijaabo keliya. Shaqaalaha iyo bukaannadu waa tusaale. Ballan lama dirayo.")}</p>
      <h3>${t("Try a sample visit","Tijaabi ballan")}</h3>
      <label>${t("Sample doctor","Dhakhtar tijaabo")}<select id="practitioner">${sample.data.doctors.map(d=>`<option value="${d.id}">${esc(d.name)} · ${esc(d.specialty)}</option>`).join("")}</select></label>
      <div class="slots"><label>${t("Date","Taariikh")}<input id="day" type="date" min="${today()}" value="${shiftDay(today(),1)}"></label><label>${t("Time","Waqti")} · EAT<input type="time" id="time" value="10:00"></label></div><p id="hint" role="status"></p>`:
      `<p>${esc(h.focus)}</p>${h.url?`<p>${esc(h.url)}</p><a href="${esc(h.url)}staff.html">Hospital staff sign in ↗</a>`:""}<div class="links"><a class="primary" href="${esc(h.url?h.url+"book.html":"book.html?hospital=mhc")}">${t("Book an appointment","Qabso ballan")} ${icon("calendar-plus")}</a>${h.id==="mhc"?'<a class="outline" href="portal.html">'+t("Patient portal","Bogga bukaanka")+'</a>':`<a class="outline" href="${esc(h.url)}portal.html">${t("Patient portal","Bogga bukaanka")}</a>`}</div>`}
      ${!h.url?`<div class="links"><a class="outline" href="${previewURL(h)}">${t("Demo dashboard","Guudmarka tijaabada")}</a><a href="${previewURL(h,"doctors")}">${t("Sample doctors","Dhakhaatiir")}</a><a href="${previewURL(h,"patients")}">${t("Sample patients","Bukaanno")}</a></div>`:""}
      <div class="credits">${h.source?`<a href="${h.source}" target="_blank" rel="noopener noreferrer">${t("Hospital information","Macluumaad")} ↗</a> · `:""}${src(h)}${h.id==="erdogan"?' · <a href="https://lifesom.so/" target="_blank" rel="noopener noreferrer">Logo source ↗</a>':""}</div>
    </div>`;
  $("close").onclick=()=>modal.close();
  if(sample){
    const update=()=>{
      const d=sample.data.doctors.find(x=>x.id===$("practitioner").value),day=$("day").value,time=$("time").value;
      const choice=timeChoice(d,day,time,sample.data.appointments);
      $("hint").textContent=choice.ok?t("Sample time available · No reservation made","Waqti tijaabo ah · Ballan lama samayn"):t("Unavailable","Ma bannaana")+(choice.next?" · "+choice.next:"");
    };
    for(const key of ["day","time","practitioner"])$(key).oninput=update;
    update();
  }
  icons();modal.showModal();modal.scrollTop=0;
}
cards.onclick=ev=>{const btn=ev.target.closest("[data-site]");if(btn)detail(sites.find(x=>x.id===btn.dataset.site));};
$("query").oninput=render;$("filter").onchange=render;
render();
const id=new URLSearchParams(location.search).get("hospital");
if(id&&hospitals.some(h=>h.id===id))detail(hospitals.find(h=>h.id===id));

// Public directory contains only approved public fields. No patient or staff
// collections are opened here, and directory links carry no credentials.
async function updates(){
  const {db}=await import("./firebase.js");
  const {collection,onSnapshot}=await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");
  onSnapshot(collection(db,"platformListings"),snap=>{
    if(snap.metadata.fromCache)return;
    hidden=new Set();sites=hospitals.slice();
    for(const d of snap.docs){
      if(d.id==="mhc"||!/^[a-z0-9-]{2,48}$/.test(d.id))continue;
      const row=d.data(),idx=sites.findIndex(x=>x.id===d.id);
      if(!row.visible){hidden.add(d.id);continue;}
      const url=/^https:\/\/[a-z0-9-]+\.web\.app\/$/.test(row.url)?row.url:"";
      if(!url && idx<0)continue;
      const origin=sites[idx]||{id:d.id,code:"Hospital",photo:"images/mhc-garden.webp",art:"images/mhc-garden.webp",credit:"Illustration"};
      const listing={...origin,name:row.name,location:row.location,focus:row.focus,tag:row.focus,url};
      if(idx<0)sites.push(listing);else sites[idx]=listing;
    }
    render();
    if(modal.open && (hidden.has(selected)||snap.docChanges().some(c=>c.doc.id===selected)))modal.close();
  },()=>{});
}
updates().catch(()=>{ /* Bundled hospitals stay available during directory outages. */ });
