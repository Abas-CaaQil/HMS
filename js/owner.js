import {auth,db} from "./firebase.js";
import {onAuthStateChanged,signOut,signInWithEmailAndPassword,setPersistence,browserSessionPersistence,sendPasswordResetEmail} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {doc,collection,getDocFromServer,onSnapshot,runTransaction,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {audit,saveEntity} from "./operations.js";
import {hospitals} from "./hospitals.js";
import {esc,money} from "./ui.js";

const $=id=>document.getElementById(id),modal=$("edit"),form=modal.querySelector("form");
let stop,stopBills,editing,rows=[],invoices=[];
const route=r=>r.id==="mhc"?"":"?tenant="+encodeURIComponent(r.id);
const reset=message=>{
  stop?.();stopBills?.();invoices=[];$("billing").hidden=true;$("ledger").replaceChildren();$("metrics").replaceChildren();$("issue").elements.site.replaceChildren();rows=[];modal.close();form.reset();$("panel").hidden=true;$("rows").replaceChildren();
  $("owner-login").reset();$("exit").hidden=!auth.currentUser;$("signin").hidden=!!auth.currentUser;$("message").textContent=message;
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
    stopBills=onSnapshot(collection(db,"invoices"),snap=>{invoices=snap.docs.map(d=>({...d.data(),id:d.id}));renderBilling()},()=>{$("bill-error").textContent="Unable to load invoices."});
    stop=onSnapshot(collection(db,"platformProfiles"),{includeMetadataChanges:true},snapshot=>{
      if(snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)return;
      const map=new Map(hospitals.map(h=>[h.id,{...h,status:h.id==="mhc"?"Active":"Private",monthly:0}]));
      for(const d of snapshot.docs)map.set(d.id,{...map.get(d.id),...d.data(),id:d.id});
      rows=[...map.values()];
      const active=rows.filter(r=>r.status==="Active");
      $("message").textContent=profile.name+" · Directory administration";
      $("totals").textContent=active.length+" connected · "+rows.filter(r=>r.status==="Private").length+" private · "+rows.filter(r=>r.status==="Pending").length+" pending · "+money(active.reduce((n,r)=>n+r.monthly/(r.cycle==="Annual"?12:1),0)/100)+" monthly contracted fees";
      $("rows").innerHTML=rows.map(r=>`<article class="site-card" data-brand="${esc(r.id)}">
        <div class="campus">${r.cover||r.photo?`<img src="${esc(r.cover||r.photo)}" alt="">`:""}
          <strong translate="no">${esc(r.name)}</strong></div>
        <div class="site-info"><small>${esc(r.code||"Hospital")} · ${esc(r.status)} · ${esc(r.plan||"No plan")}</small><p>${esc(r.location)} · ${r.monthly?money(r.monthly/100)+(r.cycle==="Annual"?"/year":"/month"):"Free"}</p>${r.imageSource?`<a class="source" href="${esc(r.imageSource)}" rel="noopener noreferrer" target="_blank">Photo · ${esc(r.credit)} ↗</a>`:r.photo?'<span class="source">Campus illustration</span>':""}</div>
        <div class="links"><button class="primary" data-edit="${esc(r.id)}">Manage hospital</button>${r.status==="Active"?`<button data-copy="${esc(r.id)}">Copy staff link</button>`:""}</div></article>`).join("");
      $("metrics").textContent=rows.filter(r=>r.renewal&&new Date(r.renewal+"T23:59:59+03:00").getTime()<=Date.now()+30*86400000).map(r=>r.name+" · Renewal "+r.renewal).join("  /  ");
      renderBilling();
      $("panel").hidden=false;
    },()=>reset("Owner access unavailable."));
  }catch{reset("Unable to verify access. Check your connection.");}
});
function edit(row){
  editing=row.status==="Private"?{...row,status:"Pending"}:row;row=editing;form.reset();$("error").textContent="";
  $("invite").hidden=!row.fresh;
  form.elements.invite.required=!!row.fresh;
  for(const key of Object.keys(groups))form.elements[key].value=row.images?.[key]??"";
  form.elements.approved.checked=!!row.approved||row.id==="mhc";
  form.elements.accent.value=row.accent||({erdogan:"#bc2133",banadir:"#006d82",madina:"#80522c",shaafi:"#303090"}[row.id]||"#1956be");
  for(const key of ["name","location","focus","notice","renewal","contract","cycle","status","plan"])if(row[key])form.elements[key].value=row[key];
  form.elements.fee.value=(row.monthly||0)/100;
  modal.showModal();
}
$("new").onclick=()=>edit({id:crypto.randomUUID(),fresh:true,status:"Pending"});
$("rows").onclick=e=>{const {edit:id,copy}=e.target.dataset;
if(copy){const r=rows.find(r=>r.id===copy);navigator.clipboard.writeText(new URL("staff.html"+route(r),location.href).href).then(()=>$("message").textContent="Staff sign-in link copied.");return;}if(id)edit(rows.find(r=>r.id===id));};
$("cancel").onclick=()=>modal.close();
form.onsubmit=async ev=>{
  ev.preventDefault();
  const {id,eventId}=editing,{fee,invite,...v}=Object.fromEntries(new FormData(form));
  const previous=editing;
  const save=form.querySelector(".primary");save.disabled=true;
  try{
    for(const k of Object.keys(v))v[k]=v[k].trim();
    if(!v.name||!v.focus||!v.location)throw Error("Complete the hospital profile.");
    v.images={};
    for(const key of Object.keys(groups)){if(v[key]!=="")v.images[key]=Number(v[key]);delete v[key];}
    v.managed=true;v.url="";v.approved=!!v.approved;
    if(v.status==="Active"&&!v.approved)throw Error("Confirm authorization before activation.");
    if(v.status==="Suspended"&&!confirm("Suspend access for "+v.name+" without deleting records?"))return;
    v.logo=await photo("logo",360,previous.logo);v.cover=await photo("cover",1000,previous.cover);
    const profile=doc(db,"platformProfiles",id),listing=doc(db,"platformListings",id);
    await runTransaction(db,async tx=>{
      if((await tx.get(profile)).data()?.eventId!==eventId)throw Error("This listing changed. Reopen the form.");
      if(previous.fresh)tx.set(doc(db,"hospitalSeats",id),{email:invite.trim().toLowerCase(),created:serverTimestamp()});
      tx.set(profile,{...v,monthly:Math.round(Number(fee)*100),updated:serverTimestamp(),eventId:audit(tx,"Hospital profile updated",profile)});
      const visible=v.status==="Active";
      tx.set(listing,{images:v.images,managed:true,accent:v.accent,logo:visible?v.logo:"",cover:visible?v.cover:"",notice:visible?v.notice:"",name:visible?v.name:"",location:visible?v.location:"",focus:visible?v.focus:"",visible,url:v.status==="Active"?v.url:"",eventId:audit(tx,"Directory updated",listing)});
    });
    modal.close();
  }catch(e){$("error").textContent=e.message;}finally{save.disabled=false;}
};

async function photo(key,width,prior){
  const file=$(key).files[0];
  if(!file)return prior||"";
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>6e6)throw Error("Choose a PNG, JPEG or WebP smaller than 6 MB.");
  const img=await createImageBitmap(file);
  const canvas=document.createElement("canvas"),scale=Math.min(1,width/Math.max(img.width,img.height));
  canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
  canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);img.close();
  const data=canvas.toDataURL("image/webp",.78);
  if(data.length>(key==="logo"?130000:350000))throw Error("Select a smaller "+key+" image.");
  return data;
}
const issue=$("issue");
issue.elements.period.value=new Date(Date.now()+10800000).toISOString().slice(0,7);
function renderBilling(){
  if(!rows.length)return;
  $("billing").hidden=false;
  const select=issue.elements.site,old=select.value;
  const billable=rows.filter(r=>r.monthly>0&&r.cycle);
  select.replaceChildren(...billable.map(r=>new Option(r.name+" · "+money(r.monthly/100)+" / "+r.cycle,r.id)));
  if(billable.some(r=>r.id===old))select.value=old;
  issue.querySelector("button").disabled=!billable.length;
  const sum=status=>money(invoices.filter(x=>x.status===status).reduce((n,x)=>n+x.amount,0)/100);
  $("revenue").textContent="Collected "+sum("Paid")+" · Outstanding "+sum("Open")+(billable.length?"":" · Set a fee under Manage to issue invoices.");
  $("ledger").innerHTML=invoices.sort((a,b)=>b.period.localeCompare(a.period)).map(x=>`<article class="row">
    <div><b>${esc(rows.find(r=>r.id===x.site)?.name||x.site)}</b><p>${esc(x.period)} · ${esc(x.cycle)} · ${money(x.amount/100)} · ${esc(x.status)}</p>
    <small>${esc(x.id)} ${esc(x.reference||"")}</small></div><div class="links">
    ${x.status==="Open"?`<button data-action="Paid" data-id="${esc(x.id)}">Record payment</button><button data-action="Void" data-id="${esc(x.id)}">Void</button>`:""}
    <button data-id="${esc(x.id)}" data-action="Print">Print</button></div></article>`).join("");
}
issue.onsubmit=async e=>{
  e.preventDefault();const site=issue.elements.site.value,period=issue.elements.period.value;
  const row=rows.find(r=>r.id===site);$("bill-error").textContent="";
  if(!row?.monthly)return;
  try{
    const start=s=>Number(s.slice(0,4))*12+Number(s.slice(5));
    const end=(p,c)=>start(p)+(c==="Annual"?12:1);
    if(invoices.some(x=>x.site===site&&x.status!=="Void"&&start(period)<end(x.period,x.cycle)&&start(x.period)<end(period,row.cycle)))throw Error("This period is already billed.");
    await saveEntity("invoices",site+"_"+period,{site,period,status:"Open",cycle:row.cycle,amount:row.monthly,created:serverTimestamp()},"Invoice issued",true);
  }catch(error){$("bill-error").textContent=error.message;}
};
$("ledger").onclick=async e=>{
  const {action,id}=e.target.dataset,x=invoices.find(i=>i.id===id);
  if(!x)return;
  if(action==="Print"){
    const receipt=document.createElement("article");receipt.id="invoice-copy";
    receipt.innerHTML=`<h1>DaryeelHub · ${x.status==="Paid"?"Receipt":"Invoice"}</h1><h2>${esc(rows.find(r=>r.id===x.site)?.name||x.site)}</h2><p>${esc(id)}</p><p>${esc(x.cycle)} · ${esc(x.period)}</p><h2>${money(x.amount/100)} · ${esc(x.status)}</h2><p>${esc(x.reference||"")} ${esc(x.settled?.toDate().toLocaleDateString()||"")}</p><p>+252 61 582 0767</p>`;
    document.body.append(receipt);window.print();receipt.remove();return;
  }
  const reference=prompt(action==="Paid"?"Enter the reference for the payment received. Do not enter bank or card details.":"Reason for voiding this invoice")?.trim();
  if(!reference)return;
  try{await saveEntity("invoices",id,{status:action,reference,settled:serverTimestamp()},"Invoice "+action);}
  catch(err){$("bill-error").textContent=err.message;}
};


const gate=$("owner-login");
gate.onsubmit=async event=>{
  event.preventDefault();
  const button=gate.querySelector("[type=submit]");
  button.disabled=true;
  try{
    await setPersistence(auth,browserSessionPersistence);
    await signInWithEmailAndPassword(auth,gate.email.value.trim(),gate.password.value).catch(async error=>(await import("./second-factor.js")).challenge(auth,error));
  }catch{$("message").textContent="Sign-in failed. Check your email, password and connection.";}
  finally{gate.password.value="";button.disabled=false;}
};
$("reset-password").onclick=async()=>{
  if(!gate.email.reportValidity())return;
  try{await sendPasswordResetEmail(auth,gate.email.value.trim());$("message").textContent="Check your inbox for a recovery link if this email is registered.";}
  catch{$("message").textContent="Recovery unavailable. Try again later.";}
};
const groups={entrance:"Directory",login:"Staff sign-in",dashboard:"Dashboard",booking:"Appointments",care:"Care and records",office:"Administration",portal:"Patient portal"};
const library=["Exterior","Reception","Consultation","Laboratory","Team","Corridor","Office","Waiting area"];
$("photos").innerHTML=library.map((name,i)=>`<figure><img src="images/library-${i}.webp" alt="" loading="lazy"><figcaption>${name}</figcaption></figure>`).join("");
$("choices").innerHTML=Object.entries(groups).map(([key,name])=>`<label>${name}<select name="${key}"><option value="">Hospital default</option>${library.map((label,i)=>`<option value="${i}">${label}</option>`).join("")}</select></label>`).join("");
$("report").onclick=()=>{
  const table=[["Hospital","Access","Plan","Cycle","Fee USD","Renewal","Contract","Paid USD","Open USD"],...rows.map(r=>{
    const total=status=>invoices.filter(i=>i.site===r.id&&i.status===status).reduce((n,i)=>n+i.amount,0)/100;
    return [r.name,r.status,r.plan,r.cycle,r.monthly/100,r.renewal,r.contract,total("Paid"),total("Open")];
  })];
  const csv=table.map(row=>row.map(v=>'"'+String(v??"").replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(",")).join("\r\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="DaryeelHub-contracts.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
