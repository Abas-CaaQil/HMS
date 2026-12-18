import {hospitals,emblem} from "./hospitals.js";
import {esc,icons,icon} from "./ui.js";
const $=id=>document.getElementById(id),so=document.documentElement.lang==="so",t=(en,sm)=>so?sm:en;
const modal=$("detail"),cards=$("cards");
let hidden=new Set(),sites=hospitals.filter(h=>h.id==="mhc"),selected;
if(so){
  $("lead").textContent="Halkee ayaad rabtaa inaad daryeel ka hesho?";
  $("intro").textContent="Dooro isbitaal si aad u aragto adeegyada iyo ballamaha.";
  $("region").textContent="ISBITAALLADA MUQDISHO";
  $("title").textContent="Dooro isbitaal";
  $("query").placeholder="Raadi isbitaal ama adeeg";
  $("explain").textContent="Codso booqasho. Soo dhaweynta ayaa xaqiijin doonta ballantaada.";
  $("staff").textContent="Shaqaalaha";
  $("portal").textContent="Bogga bukaanka MHC";
  $("owner").textContent="Maamulka guud";
}
const src=h=>h.imageSource?`<a href="${esc(h.imageSource)}" rel="noopener noreferrer" target="_blank">${esc(h.credit)} ↗</a>`:esc(h.credit);
const chip=()=>`<span class="chip live">${t("Appointment requests","Codsiyada ballanta")}</span>`;
const artwork=h=>h.id==="mhc"||h.id==="shaafi"||!h.imageSource;
function render(){
  const tokens=$("query").value.toLowerCase().trim().split(/\s+/);
  const list=sites.filter(h=>!hidden.has(h.id)&&tokens.every(s=>
    [h.name,h.tag,h.focus,h.location,h.id,h.id==="erdogan"?"digfeer digfer turkey":"",h.id==="mhc"?"mhc":""].join(" ").toLowerCase().includes(s)));
  cards.innerHTML=list.map(h=>`<article class="facility"><div class="cover">
    <img src="${h.photo}" alt="${esc(h.name)}" loading="lazy">${chip(h)}
    ${artwork(h)?'<small class="art">'+t("Illustration","Sawir farshaxan")+'</small>':""}</div>
    <div class="copy"><div class="identity"><div class="logo">${emblem(h)}</div><div><small>${esc(h.location)}</small><h3>${esc(h.name)}</h3></div></div>
    <p>${esc(h.tag)}</p>
    <button class="primary" data-site="${h.id}">${t("Choose hospital","Dooro isbitaalka")} ${icon("arrow-up-right")}</button></div></article>`).join("")||'<p>'+t("No hospitals match. Try a different search.","Isbitaal lama helin.")+'</p>';
  icons();
}
function detail(h){
  selected=h.id;
  const base=esc(h.url||"");
  modal.innerHTML=`<div class="detail-image"><img src="${h.art||h.photo}" alt=""><small class="art">${t("Architectural illustration","Sawir farshaxan")}</small>
    <button type="button" id="close" aria-label="Close">${icon("x")}</button></div><div class="pad">
    <div class="row">${chip(h)}<small>${esc(h.location)} · ${esc(h.code)}</small></div>
    <h2 id="detail-title">${esc(h.name)}</h2>
    <p>${esc(h.id==="mhc"?t("Contact reception","La xiriir soo dhaweynta"):h.focus)}</p>${h.url?`<a href="${base}staff.html">Hospital staff sign in ↗</a>`:`<a href="tel:+252615820767">+252 61 582 0767</a>`}<div class="links"><a class="primary" href="${base}book.html">${t("Request appointment","Codso ballan")} ${icon("calendar-plus")}</a><a class="outline" href="${base}book.html#track">${t("Track request","Raac codsiga")}</a><a class="outline" href="${base}portal.html">${t("Patient portal","Bogga bukaanka")}</a></div>
      <div class="credits">${h.source?`<a href="${h.source}" target="_blank" rel="noopener noreferrer">${t("Hospital information","Macluumaad")} ↗</a> · `:""}${src(h)}${h.id==="erdogan"?' · <a href="https://lifesom.so/" target="_blank" rel="noopener noreferrer">Logo source ↗</a>':""}</div>
    </div>`;
  $("close").onclick=()=>modal.close();
  icons();modal.showModal();modal.scrollTop=0;
}
cards.onclick=ev=>{const btn=ev.target.closest("[data-site]");if(btn)detail(sites.find(x=>x.id===btn.dataset.site));};
$("query").oninput=render;
render();
const id=new URLSearchParams(location.search).get("hospital");
if(id==="mhc")detail(sites[0]);

// Public directory contains only approved public fields. No patient or staff
// collections are opened here, and directory links carry no credentials.
async function updates(){
  const {db}=await import("./firebase.js");
  const {collection,onSnapshot}=await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");
  onSnapshot(collection(db,"platformListings"),snap=>{
    if(snap.metadata.fromCache)return;
    hidden=new Set();sites=hospitals.filter(h=>h.id==="mhc");
    for(const d of snap.docs){
      if(d.id==="mhc"||!/^[a-z0-9-]{2,48}$/.test(d.id))continue;
      const row=d.data(),idx=sites.findIndex(x=>x.id===d.id);
      if(!row.visible){hidden.add(d.id);continue;}
      const url=/^https:\/\/[a-z0-9-]+\.web\.app\/$/.test(row.url)?row.url:"";
      if(!url || url==="https://hospital-e5.web.app/")continue;
      const origin=hospitals.find(h=>h.id===d.id)||{id:d.id,code:"Hospital",photo:"images/mhc-garden.webp",art:"images/mhc-garden.webp",credit:"Illustration"};
      const listing={...origin,name:row.name,location:row.location,focus:row.focus,tag:row.focus,url};
      if(idx<0)sites.push(listing);else sites[idx]=listing;
    }
    render();
    if(modal.open && (hidden.has(selected)||snap.docChanges().some(c=>c.doc.id===selected)))modal.close();
  },()=>{});
}
updates().catch(()=>{ /* Bundled hospitals stay available during directory outages. */ });
