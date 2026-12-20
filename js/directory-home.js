import {hospitals,emblem} from "./hospitals.js";
import {esc,icons,icon} from "./ui.js";
const $=id=>document.getElementById(id),so=document.documentElement.lang==="so",t=(en,sm)=>so?sm:en;
const modal=$("detail"),cards=$("cards");
let hidden=new Set(),sites=hospitals.slice(),selected;
if(so){
  $("lead").textContent="Dooro doorkaaga";
  $("intro").textContent="Marka hore dooro doorkaaga, kadibna dooro isbitaalka.";
  $("region").textContent="ISBITAALLADA MUQDISHO";
  $("title").textContent="Dooro isbitaal";
  $("query").placeholder="Raadi isbitaal ama adeeg";
  $("explain").textContent="MHC ka codso ballan ama si toos ah u wac isbitaallada kale.";
  $("staff").textContent="Maamulaha isbitaalka";

  $("owner").textContent="Maamulka guud";
}
const roles=[["patient","heart-pulse","Patient","Bukaan"],["admin","shield-check","Admin","Maamule"],["doctor","stethoscope","Doctor","Dhakhtar"],["staff","contact","Staff","Shaqaale"],["cashier","wallet","Cashier","Khasnaji"]];
let role="patient";
$("roles").innerHTML=roles.map(([key,symbol,en,sm])=>'<button type="button" data-role="'+key+'" aria-pressed="'+(key===role)+'">'+icon(symbol)+t(en,sm)+'</button>').join("");
$("roles").onclick=e=>{
  const button=e.target.closest("[data-role]");if(!button)return;
  role=button.dataset.role;
  for(const el of $("roles").children)el.setAttribute("aria-pressed",el===button);
  render();
};
function staffLink(h){
  const url=new URL("staff.html",h.url||location.href);
  if(!h.url&&h.id!=="mhc")url.searchParams.set("tenant",h.id);
  if(role!=="patient")url.searchParams.set("role",role);
  return url.href;
}
const src=h=>h.imageSource?`<a href="${esc(h.imageSource)}" rel="noopener noreferrer" target="_blank">${esc(h.credit)} ↗</a>`:esc(h.credit);
const connected=h=>h.id==="mhc"||!!h.url||h.managed===true;
const chip=h=>role!=="patient"?`<span class="chip direct">${t("Staff access","Shaqaalaha")}</span>`:connected(h)?`<span class="chip live">${t("Appointment requests","Codsiyada ballanta")}</span>`:`<span class="chip direct">${t("Call hospital","Wac isbitaalka")}</span>`;
const artwork=h=>h.id==="mhc"||h.id==="shaafi"||!h.imageSource;
function render(){
  $("explain").textContent=role==="patient"?t("Request a visit online where available or contact the hospital directly.","Codso ballan ama si toos ah u wac isbitaalka."):t("Use the role assigned to you by your hospital.","Isticmaal doorka isbitaalku kuu qoondeeyay.");
  const tokens=$("query").value.toLowerCase().trim().split(/\s+/);
  const list=sites.filter(h=>!hidden.has(h.id)&&tokens.every(s=>
    [h.name,h.tag,h.focus,h.location,h.id,h.id==="erdogan"?"digfeer digfer turkey":"",h.id==="mhc"?"mhc":""].join(" ").toLowerCase().includes(s)));
  cards.innerHTML=list.map(h=>`<article class="facility" data-brand="${h.id}" style="${h.accent?`--accent:${h.accent}`:""}"><div class="cover">
    ${h.photo?`<img src="${esc(h.photo)}" alt="" loading="lazy">`:""}${chip(h)}
    ${h.photo&&artwork(h)?'<small class="art">'+t("Illustration","Sawir farshaxan")+'</small>':""}</div>
    <div class="copy"><div class="identity"><div class="logo">${emblem(h)}</div><div><small>${esc(h.location)}</small><h3>${esc(h.name)}</h3></div></div>
    <p>${esc(h.tag)}</p>
    <button class="primary" data-site="${h.id}">${role!=="patient"?t("Sign in","Gal"):connected(h)?t("Choose hospital","Dooro isbitaalka"):t("Contact & directions","Xiriir iyo goobta")} ${icon("arrow-up-right")}</button></div></article>`).join("")||'<p>'+t("No hospitals match. Try a different search.","Isbitaal lama helin.")+'</p>';
  icons();
}
function detail(h){
  selected=h.id;
  const link=new URL(location.href);
  link.searchParams.set("hospital",h.id);
  history.replaceState(null,"",link);
  modal.dataset.brand=h.id;
  const place=encodeURIComponent(h.name+", "+h.location+", Mogadishu, Somalia");
  const map=`<a class="outline" href="https://www.google.com/maps/search/?api=1&query=${place}" target="_blank" rel="noopener noreferrer">${icon("map-pin")} ${t("Open map","Khariidadda")}</a>`;
  const portalLink=`<a class="outline" href="portal.html${h.id==="mhc"?"":"?tenant="+encodeURIComponent(h.id)}">${t("Patient portal","Bogga bukaanka")}</a>`;
  const base=esc(h.url||"");
  const scope=!h.url&&h.id!=="mhc"?"?tenant="+h.id:"";
  modal.style.setProperty("--accent",h.accent||"");
  modal.innerHTML=`<div class="detail-image campus">${h.art?`<img src="${esc(h.art)}" alt=""><small class="art">${t("Architectural illustration","Sawir farshaxan")}</small>`:""}
    <h2 id="detail-title" translate="no">${esc(h.name)}</h2>
    <button type="button" id="close" aria-label="Close">${icon("x")}</button></div><div class="pad">
    <div class="row">${chip(h)}<small>${esc(h.location)} · ${esc(h.code)}</small></div>

    <p>${esc(h.id==="mhc"?t("Contact reception","La xiriir soo dhaweynta"):h.focus)}</p>${connected(h)?`<div class="links"><a href="${base}staff.html${scope}">${t("Staff sign in","Shaqaalaha")} ↗</a><a href="tel:+252615820767">+252 61 582 0767</a><a href="https://wa.me/252615820767" rel="noopener noreferrer" target="_blank">WhatsApp</a></div><div class="links"><a class="primary" href="${base}book.html${scope}">${t("Request appointment","Codso ballan")} ${icon("calendar-plus")}</a><a class="outline" href="${base}book.html${scope}#track">${t("Track request","Raac codsiga")}</a>${portalLink}${map}</div>`:`
      <p>${t("Call the hospital directly for appointments. DaryeelHub does not collect patient details for this hospital.","Si toos ah u wac isbitaalka si aad ballan u qabsato. DaryeelHub xogta bukaanka uma ururiso isbitaalkan.")}</p>
      <div class="links"><a class="outline" href="staff.html${scope}">${t("Staff sign in","Shaqaalaha")}</a><a class="primary" href="tel:${h.phone}">${icon("phone")} ${h.phone}</a>${portalLink}${map}</div>
      <div class="credits"><a href="https://www.visitsomalia.travel/services/health-service-providers/${h.id==="erdogan"?"somalia-turkiye-erdogan":h.id}-hospital" target="_blank" rel="noopener noreferrer">${t("Contact source","Isha xiriirka")} · Visit Somalia ↗</a></div>`}
      <div class="credits">${h.source?`<a href="${h.source}" target="_blank" rel="noopener noreferrer">${t("Hospital information","Macluumaad")} ↗</a> · `:""}${src(h)}${h.id==="erdogan"?' · <a href="https://lifesom.so/" target="_blank" rel="noopener noreferrer">Logo source ↗</a>':""}</div>
    </div>`;
  $("close").onclick=()=>modal.close();
  icons();modal.showModal();modal.scrollTop=0;
}
modal.onclose=()=>{
  const link=new URL(location.href);
  link.searchParams.delete("hospital");
  history.replaceState(null,"",link);
};
cards.onclick=ev=>{const btn=ev.target.closest("[data-site]");if(!btn)return;const h=sites.find(x=>x.id===btn.dataset.site);if(role==="patient")detail(h);else location.assign(staffLink(h));};
$("query").oninput=render;
render();
const id=new URLSearchParams(location.search).get("hospital");
if(sites.some(h=>h.id===id))detail(sites.find(h=>h.id===id));

// Public directory contains only approved public fields. No patient or staff
// collections are opened here, and directory links carry no credentials.
async function updates(){
  const {db}=await import("./firebase.js");
  const {collection,onSnapshot}=await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");
  onSnapshot(collection(db,"platformListings"),snap=>{
    if(snap.metadata.fromCache)return;
    hidden=new Set();sites=hospitals.slice();
    for(const d of snap.docs){
      if(!/^[a-z0-9-]{2,48}$/.test(d.id))continue;
      const row=d.data(),idx=sites.findIndex(x=>x.id===d.id);
      if(!row.visible){hidden.add(d.id);continue;}
      const url=/^https:\/\/[a-z0-9-]+\.web\.app\/$/.test(row.url)?row.url:"";
      if(!row.managed && (!url || url==="https://hospital-e5.web.app/"))continue;
      const origin=hospitals.find(h=>h.id===d.id)||{id:d.id,code:"Hospital",credit:""};
      const img=value=>/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)?value:"";
      const lib=row.images?.entrance;
      const entrance=Number.isInteger(lib)&&lib>=0&&lib<=7?"images/library-"+lib+".webp":img(row.cover)||origin.photo||"images/library-0.webp";
      const listing={...origin,managed:row.managed===true,accent:/^#[0-9a-f]{6}$/i.test(row.accent)?row.accent:"",logo:img(row.logo)||origin.logo,photo:entrance,art:img(row.cover)||origin.art||entrance,name:row.name,location:row.location,focus:row.focus,tag:row.focus,url};
      if(idx<0)sites.push(listing);else sites[idx]=listing;
    }
    render();
    if(modal.open && (hidden.has(selected)||snap.docChanges().some(c=>c.doc.id===selected && c.type!=="added")))modal.close();
    else if(modal.open && sites.some(h=>h.id===selected&&connected(h)))detail(sites.find(h=>h.id===selected));
    else if(!modal.open&&id&&new URLSearchParams(location.search).get("hospital")===id&&!hidden.has(id)&&sites.some(h=>h.id===id))detail(sites.find(h=>h.id===id));
    for(const link of document.querySelectorAll('a[href="staff.html"],a[href="portal.html"]'))if(!link.closest("#detail"))link.hidden=hidden.has("mhc");
  },()=>{});
}
updates().catch(()=>{ /* Bundled hospitals stay available during directory outages. */ });
