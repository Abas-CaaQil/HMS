import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,inMemoryPersistence,setPersistence,signOut,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendEmailVerification} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,getDocFromServer,getDocsFromServer,query,where,collection,doc,setDoc,serverTimestamp,onSnapshot} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {root as hospital,scope} from "./firebase.js";
import {$,esc as e,money,visitLabel} from "./ui.js";
const app=initializeApp(hospital.app.options,"patient"),auth=getAuth(app),db=scope(getFirestore(app));
await setPersistence(auth,inMemoryPersistence);
const status=$("#status"),entry=$("#entry"),results=$("#results"),exit=$("#exit");
let timer,stop,uid;
function resetTimer(){
  clearTimeout(timer);
  if(uid)timer=setTimeout(()=>logout("Session ended for privacy."),300000);
}
for(const key of ["click","keydown","scroll"])addEventListener(key,resetTimer);
async function logout(message){
  uid=null;stop?.();results.replaceChildren();entry.hidden=false;exit.hidden=true;
  entry.reset();status.textContent=message;await signOut(auth);
}
exit.onclick=()=>logout("Signed out.");
addEventListener("pagehide",()=>logout(""));
function enable(ready){for(const b of entry.querySelectorAll("button"))b.disabled=!ready;}
entry.onsubmit=async ev=>{
  ev.preventDefault();
  const email=$("#email").value.trim(),password=$("#pass").value,join=ev.submitter?.id==="join";
  if(join && password.length<10){status.textContent="Use at least 10 characters.";return;}
  enable(false);
  try{
    const {user}=await (join?createUserWithEmailAndPassword:signInWithEmailAndPassword)(auth,email,password).catch(async e=>(await import("./second-factor.js")).challenge(auth,e));
    entry.reset();
    if(!user.emailVerified){
      await sendEmailVerification(user);
      return await logout("Check your email to verify your account, then sign in again.");
    }
    entry.hidden=true;exit.hidden=false;uid=user.uid;resetTimer();
    status.textContent="Checking hospital access…";
    stop=onSnapshot(doc(db,"access",uid),async snap=>{
      if(uid!==user.uid || snap.metadata.fromCache)return;
      results.replaceChildren();
      if(!snap.exists() || snap.data().email!==user.email){
        status.textContent="Show these details to the hospital administrator in person to link your patient ID.";
        results.innerHTML='<article class="panel station"><b>'+e(user.email)+'</b><p>Portal account ID</p><code>'+e(user.uid)+'</code></article>';
        return;
      }
      try{await show(user,snap.data().patientId);}
      catch{if(uid===user.uid)await logout("Records unavailable. Check your connection or contact the hospital.");}
    },()=>logout("Access unavailable."));
  }catch{await logout("Could not continue. Check your email, password and connection.");}
  finally{enable(true);}
};
status.textContent="";enable(true);
async function show(user,patientId){
  const read=async key=>(await getDocsFromServer(query(collection(db,key),where("patientId","==",patientId)))).docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const [visits,rx,bills,ratings]=await Promise.all(["visitIndex","rxIndex","bills","ratings"].map(read));
  const grant=await getDocFromServer(doc(db,"access",user.uid));
  if(uid!==user.uid || grant.data()?.patientId!==patientId)return;
  const section=(title,rows)=>'<section class="panel station"><h2>'+title+'</h2>'+ (rows.map(r=>'<article>'+r+'</article>').join("")||"<p>No entries yet.</p>")+"</section>";
  status.textContent="Private records · Sign out when you finish.";
  results.innerHTML=section("Appointments",visits.map(a=>{
    const rated=ratings.find(x=>x.id===a.id);
    const feedback=a.status!=="Completed"?"":rated?" · Your rating "+e(rated.stars)+"/5":`<form data-visit="${e(a.id)}"><label>Rate this visit<select required><option value="">Choose</option>${[1,2,3,4,5].map(n=>"<option>"+n+"</option>").join("")}</select></label><button>Submit once</button></form>`;
    return visitLabel(a)+" · "+e(a.date+" "+a.time+" EAT · "+(a.stage||a.status))+feedback;
  }))+section("Prescriptions",rx.filter(r=>r.prescription).map(r=>"<strong>"+e(r.date)+"</strong><p>"+e(r.prescription)+"</p>"))+
    section("Receipts",bills.flatMap(b=>(b.payments||[]).map(p=>e(p.date+" · "+b.description+" · "+p.method)+" · <b>"+money(p.amount)+"</b>")));
  for(const form of results.querySelectorAll("form"))form.onsubmit=async ev=>{
    ev.preventDefault();
    const a=visits.find(x=>x.id===form.dataset.visit);
    form.querySelector("button").disabled=true;
    try{
      await setDoc(doc(db,"ratings",a.id),{patientId,doctorId:a.doctorId,stars:Number(form.querySelector("select").value),at:serverTimestamp()});
      form.textContent="Thank you for your feedback.";
    }catch{form.textContent="Unable to submit. Only one rating is allowed per completed visit.";}
  };
}
