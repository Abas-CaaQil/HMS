import {auth,db} from "./firebase.js";
import {onAuthStateChanged,signOut} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {doc,collection,getDocFromServer,onSnapshot,runTransaction,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {audit} from "./operations.js";
import {hospitals} from "./hospitals.js";
import {esc,money} from "./ui.js";

const $=id=>document.getElementById(id),modal=$("edit"),form=modal.querySelector("form");
let stop,editing,rows=[];
const reset=message=>{
  stop?.();rows=[];modal.close();form.reset();$("panel").hidden=true;$("rows").replaceChildren();
  $("exit").hidden=!auth.currentUser;$("signin").hidden=!!auth.currentUser;$("message").textContent=message;
};
$("exit").onclick=()=>signOut(auth);
let timeout;
function idle(){clearTimeout(timeout);if(auth.currentUser)timeout=setTimeout(()=>signOut(auth),600000);}
for(const type of ["click","keydown","touchstart"])addEventListener(type,idle);
onAuthStateChanged(auth,async user=>{
  if(!user)return reset("Sign in with the protected owner account.");
  idle();
  try{
    const profile=(await getDocFromServer(doc(db,"users",user.uid))).data();
    if(auth.currentUser?.uid!==user.uid)return;
    if(!profile?.superAdmin||profile.role!=="admin"||profile.email!==user.email)return reset("This account does not have platform access.");
    $("exit").hidden=false;$("signin").hidden=true;
    stop=onSnapshot(collection(db,"platformProfiles"),{includeMetadataChanges:true},snapshot=>{
      if(snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)return;
      const map=new Map(hospitals.map(h=>[h.id,{...h,status:h.id==="mhc"?"Active":"Direct contact",monthly:0}]));
      for(const d of snapshot.docs)map.set(d.id,{...map.get(d.id),...d.data(),id:d.id});
      rows=[...map.values()];
      const active=rows.filter(r=>r.status==="Active");
      $("message").textContent=profile.name+" · Directory administration";
      $("totals").textContent=active.length+" connected · "+rows.filter(r=>r.status==="Direct contact").length+" direct contact · "+rows.filter(r=>r.status==="Pending").length+" pending · "+money(active.reduce((n,r)=>n+r.monthly,0)/100)+" monthly contracted fees";
      $("rows").innerHTML=rows.map(r=>`<article class="site-card" data-brand="${esc(r.id)}">
        <div class="campus">${r.photo?`<img src="${esc(r.photo)}" alt="">`:""}
          <strong translate="no">${esc(r.name)}</strong></div>
        <div class="site-info"><small>${esc(r.code||"Hospital")} · ${esc(r.status)} · ${esc(r.plan||"No plan")}</small><p>${esc(r.location)} · ${money(r.monthly/100)}/month</p>${r.imageSource?`<a class="source" href="${esc(r.imageSource)}" rel="noopener noreferrer" target="_blank">Photo · ${esc(r.credit)} ↗</a>`:r.photo?'<span class="source">Campus illustration</span>':""}</div>
        <div class="links">${r.id==="mhc"?'<a href="app.html">Open hospital ↗</a>':`${r.url?`<a target="_blank" rel="noopener noreferrer" href="${esc(r.url)}staff.html">Hospital login ↗</a>`:""}<button data-edit="${esc(r.id)}">Manage</button>`}</div></article>`).join("");
      $("panel").hidden=false;
    },()=>reset("Owner access unavailable."));
  }catch{reset("Unable to verify access. Check your connection.");}
});
function edit(row){
  editing=row.status==="Direct contact"?{...row,status:"Pending"}:row;row=editing;form.reset();$("error").textContent="";
  for(const key of ["name","location","focus","url","status","plan"])if(row[key])form.elements[key].value=row[key];
  form.elements.fee.value=(row.monthly||0)/100;
  modal.showModal();
}
$("new").onclick=()=>edit({id:crypto.randomUUID(),status:"Pending"});
$("rows").onclick=e=>{const id=e.target.dataset.edit;if(id)edit(rows.find(r=>r.id===id));};
$("cancel").onclick=()=>modal.close();
form.onsubmit=async ev=>{
  ev.preventDefault();
  const {id,eventId}=editing,{fee,...v}=Object.fromEntries(new FormData(form));
  const save=form.querySelector(".primary");save.disabled=true;
  try{
    for(const k of Object.keys(v))v[k]=v[k].trim();
    if(!v.name||!v.focus||!v.location)throw Error("Complete the hospital profile.");
    if(v.url && (!/^https:\/\/[a-z0-9-]+\.web\.app\/$/.test(v.url)||v.url==="https://hospital-e5.web.app/"))throw Error("Enter a dedicated Firebase Hosting address ending in /.");
    if(v.status==="Active"&&(!v.url||rows.some(r=>r.id!==id&&r.url===v.url)))throw Error("A unique hospital deployment is required.");
    if(v.status==="Active"&&!confirm("Publish this verified hospital and direct patients to "+v.url+"?"))return;
    const profile=doc(db,"platformProfiles",id),listing=doc(db,"platformListings",id);
    await runTransaction(db,async tx=>{
      if((await tx.get(profile)).data()?.eventId!==eventId)throw Error("This listing changed. Reopen the form.");
      tx.set(profile,{...v,monthly:Math.round(Number(fee)*100),updated:serverTimestamp(),eventId:audit(tx,"Hospital profile updated",profile)});
      const visible=v.status==="Active";
      tx.set(listing,{name:visible?v.name:"",location:visible?v.location:"",focus:visible?v.focus:"",visible,url:v.status==="Active"?v.url:"",eventId:audit(tx,"Directory updated",listing)});
    });
    modal.close();
  }catch(e){$("error").textContent=e.message;}finally{save.disabled=false;}
};
