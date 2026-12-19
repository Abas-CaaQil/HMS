import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,inMemoryPersistence,setPersistence,signOut,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendPasswordResetEmail,sendEmailVerification} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,getDocFromServer,getDocsFromServer,query,where,collection,doc,setDoc,serverTimestamp,onSnapshot} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {root as hospital,scope} from "./firebase.js";
import {$,esc as e,money,visitLabel} from "./ui.js";
const app=initializeApp(hospital.app.options,"patient"),auth=getAuth(app),db=scope(getFirestore(app));
await setPersistence(auth,inMemoryPersistence);
const status=$("#access-status"),entry=$("#entry"),results=$("#results"),exit=$("#exit");
let timer,stop,uid;
function resetTimer(){
  clearTimeout(timer);
  if(uid)timer=setTimeout(()=>logout("Session ended for privacy."),300000);
}
for(const key of ["click","keydown","scroll"])addEventListener(key,resetTimer);
async function logout(message){
  uid=null;stop?.();results.replaceChildren();entry.hidden=false;exit.hidden=true;
  entry.reset();status.textContent="";feedback.textContent=message;await signOut(auth);
}
exit.onclick=()=>logout("Signed out.");
addEventListener("pagehide",()=>logout(""));
const emailField=$("#email"),pass=$("#pass"),confirmPass=$("#confirm"),submit=$("#continue");
let creating=false,pending=false;
const feedback=$("#status");
const so=document.documentElement.lang==="so",t=(en,sm)=>so?sm:en;
function mode(create){
  creating=create;
  $("#signin").setAttribute("aria-pressed",String(!create));
  $("#join").setAttribute("aria-pressed",String(create));
  $("#password-help").hidden=$("#repeat").hidden=!create;
  $("#forgot").hidden=create;
  pass.autocomplete=create?"new-password":"current-password";
  pass.minLength=create?10:1;
  confirmPass.disabled=!create;
  confirmPass.required=create;
  confirmPass.value="";
  confirmPass.setCustomValidity("");
  $("#instructions").textContent=create
    ?t("Create a patient login. We’ll email you a verification link.","Samee akoon bukaan. Waxaan iimayl kuugu soo diri doonaa xiriir xaqiijin ah.")
    :t("Use your patient account email and password.","Isticmaal iimaylkaaga iyo eraygaaga sirta ah.");
  submit.textContent=create?t("Create patient account","Samee akoon bukaan"):t("Sign in","Gal");
  feedback.textContent="";
}
function enable(ready){
  pending=!ready;
  entry.setAttribute("aria-busy",String(!ready));
  for(const b of entry.querySelectorAll("button"))b.disabled=!ready;
  for(const field of [emailField,pass,confirmPass])field.readOnly=!ready;
}
$("#join").onclick=()=>{if(!creating)mode(true);};
$("#signin").onclick=()=>{if(creating)mode(false);};
for(const field of [pass,confirmPass])field.oninput=()=>confirmPass.setCustomValidity("");
function explain(err){
  const errors={
    "auth/email-already-in-use":"This email is already registered. Sign in or reset your password.",
    "auth/invalid-email":"Enter a valid email address.",
    "auth/weak-password":"Choose a stronger password with at least 10 characters.",
    "auth/password-does-not-meet-requirements":"Choose a longer password with uppercase and lowercase letters, a number and a symbol.",
    "auth/too-many-requests":"Too many attempts. Wait a few minutes and try again.",
    "auth/network-request-failed":"Connection lost. Reconnect and try again.",
    "auth/operation-not-allowed":"Email registration is disabled. Contact the hospital.",
    "auth/admin-restricted-operation":"New registrations are disabled. Contact the hospital.",
    "auth/invalid-credential":"Check your email and password, or select Forgot password?"
  };
  return errors[err.code]||(creating?"Could not create the account. Try again or contact the hospital.":"Could not sign in. Check your email and password.");
}
$("#forgot").onclick=async()=>{
  if(pending||!emailField.reportValidity())return;
  enable(false);
  try{
    await sendPasswordResetEmail(auth,emailField.value.trim());
    feedback.textContent="If registered, check your inbox and spam folder for a reset link.";
  }catch(err){feedback.textContent=explain(err);}
  finally{enable(true);}
};
entry.onsubmit=async ev=>{
  ev.preventDefault();
  if(pending)return;
  const email=emailField.value.trim(),password=pass.value;
  if(creating&&password!==confirmPass.value){
    confirmPass.setCustomValidity(t("Passwords do not match.","Erayada sirta ah isma waafaqaan."));
    confirmPass.reportValidity();return;
  }
  enable(false);
  feedback.textContent=creating?t("Creating account…","Akoonka waa la sameynayaa…"):t("Signing in…","Waa lagu gelinayaa…");
  try{
    const {user}=creating
      ?await createUserWithEmailAndPassword(auth,email,password)
      :await signInWithEmailAndPassword(auth,email,password).catch(async e=>(await import("./second-factor.js")).challenge(auth,e));
    entry.reset();
    if(!user.emailVerified){
      const created=creating;
      mode(false);
      emailField.value=email;
      feedback.textContent="Sending verification email…";
      try{
        await sendEmailVerification(user);
        feedback.textContent=(created?t("Account created. ","Akoonka waa la sameeyay. "):"")+t("Check your inbox or spam folder. Verify your email, then sign in. Sign in again to request another link.","Hubi iimaylkaaga, kadib xaqiiji oo gal. Mar kale gal si aad xiriir kale u hesho.");
      }catch(err){
        feedback.textContent=(created?"Account created. ":"")+"Verification email could not be sent. Wait a few minutes and sign in to retry.";
      }finally{await signOut(auth);}
      return;
    }
    feedback.textContent="";
    entry.hidden=true;exit.hidden=false;uid=user.uid;resetTimer();
    status.textContent="Checking hospital access…";
    stop=onSnapshot(doc(db,"access",uid),{includeMetadataChanges:true},async snap=>{
      if(uid!==user.uid || snap.metadata.fromCache)return;
      results.replaceChildren();
      if(!snap.exists() || snap.data().email!==user.email){
        status.textContent="Your email is verified. Your hospital record is not linked yet.";
        results.innerHTML='<article class="panel station"><b>'+e(user.email)+'</b><p>Portal account ID</p><code>'+e(user.uid)+'</code><h2>How to link your record</h2><ol><li>Show the email and Portal account ID above to this hospital’s administrator in person. Never share your password.</li><li>Ask the administrator to check your identity and link your patient record. If this is your first visit, register at reception first.</li><li>After the hospital confirms the link, sign out and sign back in here.</li></ol></article>';
        return;
      }
      try{await show(user,snap.data().patientId);}
      catch{if(uid===user.uid)await logout("Records unavailable. Check your connection or contact the hospital.");}
    },()=>logout("Access unavailable."));
  }catch(err){
    if(auth.currentUser)await signOut(auth);
    pass.value="";confirmPass.value="";
    if(err.code==="auth/email-already-in-use")mode(false);
    feedback.textContent=explain(err);
  }
  finally{enable(true);}
};
mode(false);enable(true);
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
