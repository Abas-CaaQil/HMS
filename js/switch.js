import {auth,root} from "./firebase.js";
import {hospitals} from "./hospitals.js";
import {esc} from "./ui.js";
import {signInWithEmailAndPassword,createUserWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,onAuthStateChanged,signOut,setPersistence,browserSessionPersistence} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {collection,doc,getDocsFromServer,getDocFromServer,writeBatch} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
const el=id=>document.getElementById(id),form=el("access"),status=el("status"),choices=el("choices");
let creating=false,busy=false,timer,epoch=0;
function mode(create){
  creating=create;
  form.password.minLength=create?12:1;
  form.password.autocomplete=create?"new-password":"current-password";
  form.password.placeholder=create?"Choose at least 12 characters":"";
  el("heading").textContent=create?"Activate invitation":"Sign in";
  el("enter").textContent=create?"Create login and send verification":"Sign in";
  el("join").textContent=create?"Back to sign in":"Activate invitation";
  el("forgot").hidden=create;
}
function idle(){
  clearTimeout(timer);
  if(auth.currentUser)timer=setTimeout(()=>signOut(auth),600000);
}
for(const event of ["pointerdown","keydown"])addEventListener(event,idle);
el("exit").onclick=()=>signOut(auth);
el("join").onclick=()=>{mode(!creating);status.textContent="";};
el("forgot").onclick=async()=>{
  if(!form.email.reportValidity())return;
  try{await sendPasswordResetEmail(auth,form.email.value.trim());status.textContent="If registered, check your email for a reset link.";}
  catch{status.textContent="Recovery unavailable. Please retry later.";}
};
const profile=(id,uid)=>id==="mhc"?doc(root,"users",uid):doc(root,"hospitals",id,"users",uid);
async function select(site,user){
  if(busy||auth.currentUser?.uid!==user.uid)return;
  busy=true;status.textContent="Opening "+site.name+"…";
  try{
    const ref=profile(site.id,user.uid),seat=doc(root,"hospitalSeats",site.id);
    const grant=(await getDocFromServer(seat)).data();
    if(!grant||grant.email!==user.email||grant.uid&&grant.uid!==user.uid)throw Error();
    const current=(await getDocFromServer(ref)).data();
    if(current&&!grant.uid){
      status.textContent="This email already has a staff profile at "+site.name+". Ask the platform administrator to link your invitation without replacing the profile.";
      busy=false;return;
    }
    if(!current&&!grant.uid){
      const batch=writeBatch(root);
      batch.update(seat,{uid:user.uid});
      batch.set(ref,{role:"admin",name:"Hospital Super Admin",email:user.email,doctorId:"",hospitalSuper:true});
      await batch.commit();
    }else if(!current?.hospitalSuper||current.superAdmin||current.role!=="admin"||grant.uid!==user.uid)throw Error();
    if(auth.currentUser?.uid===user.uid)location.replace("app.html"+(site.id==="mhc"?"":"?tenant="+encodeURIComponent(site.id)));
  }catch(e){
    status.textContent=["unavailable","deadline-exceeded"].includes(e.code)
      ?"Could not reach the hospital. Reconnect and try again."
      :"Your hospital assignment could not be verified at "+site.name+". Sign in again or ask the platform administrator to review it.";
    busy=false;
  }
}
async function show(user){
  const version=++epoch;
  choices.replaceChildren();el("identity").textContent="";el("workspaces").hidden=true;
  el("account").hidden=!!user;el("exit").hidden=!user;
  idle();status.textContent="";
  if(!user)return;
  if(!user.emailVerified){status.textContent="Verify your email, then sign out and sign in again.";return;}
  status.textContent="Checking hospital assignments…";
  try{
    const sites=new Map(hospitals.map(h=>[h.id,h]));
    const listing=await getDocsFromServer(collection(root,"platformListings"));
    for(const d of listing.docs){
      const r=d.data();
      if(!/^[a-z0-9-]{2,48}$/.test(d.id))continue;
      if(!r.visible||!r.managed){sites.delete(d.id);continue;}
      const preset=sites.get(d.id);
      sites.set(d.id,{id:d.id,name:r.name,location:r.location,photo:/^data:image\/(webp|png|jpeg);base64,/.test(r.cover)?r.cover:preset?.photo||"images/library-0.webp"});
    }
    const assigned=await Promise.all([...sites.values()].map(async site=>{
      try{
        const seat=(await getDocFromServer(doc(root,"hospitalSeats",site.id))).data();
        return seat?.email===user.email&&(!seat.uid||seat.uid===user.uid)?site:null;
      }catch(e){if(e.code==="permission-denied")return null;throw e;}
    }));
    if(version!==epoch||auth.currentUser?.uid!==user.uid)return;
    for(const site of assigned.filter(Boolean)){
      const button=document.createElement("button");
      button.innerHTML=`<img src="${esc(site.photo)}" alt=""><span><strong>${esc(site.name)}</strong><small>${esc(site.location)}</small></span><b aria-hidden="true">↗</b>`;
      button.onclick=()=>select(site,user);choices.append(button);
    }
    el("identity").textContent=user.email;
    el("workspaces").hidden=false;
    status.textContent=choices.children.length?"":"No hospital invitations are available for this email.";
  }catch{if(version===epoch)status.textContent="Could not check access. Reconnect and reload.";}
}
onAuthStateChanged(auth,user=>{if(!busy||!user)show(user);});
form.onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  busy=true;el("enter").disabled=true;el("join").disabled=true;
  try{
    await setPersistence(auth,browserSessionPersistence);
    const email=form.email.value.trim(),password=form.password.value;
    if(creating){
      const {user}=await createUserWithEmailAndPassword(auth,email,password);
      await sendEmailVerification(user);
      await signOut(auth);mode(false);
      status.textContent="Check your email, verify the address, then sign in here.";
    }else{
      const {user}=await signInWithEmailAndPassword(auth,email,password).catch(async e=>(await import("./second-factor.js")).challenge(auth,e));
      if(!user.emailVerified){
        if(confirm("Send a verification link to your sign-in email?"))await sendEmailVerification(user);
        await signOut(auth);status.textContent="Verify your email and sign in again.";
      }else await show(user);
    }
  }catch{if(auth.currentUser)await signOut(auth);status.textContent=creating?"Could not create the login. If registered, sign in or reset your password.":"Check your sign-in details and connection.";}
  finally{form.password.value="";busy=false;el("enter").disabled=false;el("join").disabled=false;}
};
addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
