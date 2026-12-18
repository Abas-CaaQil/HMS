import { roleGroup } from "./schema.js";
import { auth, db, root, tenant, facility, configured, membership, suffix } from "./firebase.js";
import { createUserWithEmailAndPassword, sendEmailVerification, signInWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail, signOut, setPersistence, browserSessionPersistence }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import { doc, getDoc, writeBatch } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const destination = "app.html" + suffix + ((location.hash.startsWith("#patient/") || location.hash.startsWith("#verify/")) ? location.hash : "");
let signingIn = false;
const form = document.querySelector("#login");

const somali=document.documentElement.lang==="so";
const slogans=new Map([
  ["mhc",["One team for every step of your care.","Hal koox oo kula socota tallaabo kasta oo daryeelkaaga ah."]],
  ["erdogan",["Sharing knowledge. Caring together.","Aqoon wadaag iyo daryeel wadajir ah."]],
  ["banadir",["Caring for mothers, children and families.","Daryeelka hooyooyinka, carruurta iyo qoysaska."]],
  ["madina",["Ready when every moment matters.","Diyaar marka ilbiriqsi kastaa muhiim yahay."]],
  ["shaafi",["Listening first. Caring for you.","Marka hore waan ku dhageysannaa, dabadeedna waan ku daryeelnaa."]]
]);
const slogan=(slogans.get(facility?.id)||["Care starts with people.","Daryeelku wuxuu ka bilaabmaa dadka."])[somali?1:0];
const welcome=document.createElement("div");
welcome.className="welcome-line";
welcome.textContent=somali?"Ku soo dhawoow":"Welcome to";
const title=form.querySelector("h1");
title.before(welcome);
title.translate=false;
title.textContent=facility?.name||"Mogadishu Health Cluster";
const motto=document.createElement("p");
motto.className="motto";
motto.textContent=slogan;
title.after(motto);
form.querySelector("p:not(.motto)").textContent=somali?"Galitaanka shaqaalaha":"Staff sign in";
document.querySelector(".intro p").textContent=slogan;
const requestedRole=new URLSearchParams(location.search).get("role");
if(["doctor","staff","cashier","admin"].includes(requestedRole))form.elements.role.value=requestedRole;
const msg = document.querySelector("#msg");
const button = form.querySelector('[type="submit"]');
const forgot = document.querySelector("#forgot");
button.disabled = false;
msg.textContent = sessionStorage.getItem("loginError") || "";
sessionStorage.removeItem("loginError");

if (!configured) {
  msg.textContent = "Firebase is not set up yet. Add your config to js/firebase.js.";
  button.disabled = true;
}

onAuthStateChanged(auth, user => { if (user && !signingIn) location.replace(destination); });

form.addEventListener("submit", async e => {
  e.preventDefault();
  button.disabled = true;
  if (signingIn || !configured) return;
  forgot.disabled = true;
  button.querySelector("span").textContent = "Signing in…";
  button.classList.add("busy");
  msg.textContent = "";
  signingIn = true;
  const role = new FormData(form).get("role");
  try {
    await setPersistence(auth, browserSessionPersistence); // closing the tab signs out
    const { user } = await signInWithEmailAndPassword(auth, form.email.value.trim(), form.password.value).catch(async e=>(await import("./second-factor.js")).challenge(auth,e));
    const ref=await membership(user);
    const profile=(await getDoc(ref)).data();
    if(profile?.superAdmin)throw {code:"owner"};
    let actual=profile?.role;
    if(!profile && role==="admin" && user.emailVerified){
      const seat=doc(root,"hospitalSeats",tenant||"mhc");
      const batch=writeBatch(root);
      batch.update(seat,{uid:user.uid});
      batch.set(ref,{name:"Hospital Super Admin",email:user.email,role:"admin",doctorId:"",hospitalSuper:true});
      await batch.commit();
      actual="admin";
    }
    if (!role || roleGroup(actual) !== role) throw { code: "wrong-role" };
    location.replace(destination);
  } catch (err) {
    if (auth.currentUser) await signOut(auth);
    signingIn = false;
    const messages = {owner:"Use the separate DaryeelHub owner sign-in.",
      "auth/too-many-requests": "Too many attempts. Wait a few minutes.",
      "auth/network-request-failed": "No connection. Check your internet and try again.",
      "permission-denied": "Database blocked access. Contact the administrator."
    };
    // One message for a wrong email, password or role, so nothing is revealed.
    msg.className = "error";
    msg.textContent = messages[err.code] || "Incorrect email, password or role.";
    form.password.value = "";
    forgot.disabled = button.disabled = false;
    button.querySelector("span").textContent = "Sign in";
    button.classList.remove("busy");
    form.password.focus();
  }
});

forgot.addEventListener("click", async () => {
  msg.className = "error";
  const email = form.email.value.trim();
  if (!email || !form.email.checkValidity()) {
    msg.textContent = "Type your email above, then click Forgot password.";
    return;
  }
  try {
    forgot.disabled = true;
    await sendPasswordResetEmail(auth, email);
    msg.className = "success";
    msg.textContent = "If this email has an account, a reset link was sent. Check spam too.";
  } catch {
    msg.textContent = "Could not send the reset email. Try again later.";
  } finally {
    forgot.disabled = signingIn;
  }
});

window.loginReady = true;

document.querySelector("#activate").onclick=async()=>{
  if(signingIn)return;
  const email=form.email.value.trim(),password=form.password.value;
  msg.className="error";
  if(!email||!form.email.checkValidity()||password.length<12){msg.textContent="Enter your invited email and a new unique password of at least 12 characters.";return;}
  if(!confirm("Create your login and send an email to verify "+email+"?"))return;
  signingIn=true;button.disabled=true;
  try{
    await setPersistence(auth,browserSessionPersistence);
    const {user}=await createUserWithEmailAndPassword(auth,email,password);
    await sendEmailVerification(user);
    msg.className="success";
    msg.textContent="Verify the email, then return here and sign in as Admin.";
  }catch{msg.textContent="Unable to activate. Existing users can sign in or use Forgot password.";}
  finally{await signOut(auth);form.password.value="";signingIn=false;button.disabled=false;}
};
