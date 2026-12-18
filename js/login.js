import { roleGroup } from "./schema.js";
import { auth, db, configured, membership, suffix } from "./firebase.js";
import { signInWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail, signOut, setPersistence, browserSessionPersistence }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const destination = new URLSearchParams(location.search).get("owner")==="1"?"owner.html":"app.html" + suffix + ((location.hash.startsWith("#patient/") || location.hash.startsWith("#verify/")) ? location.hash : "");
let signingIn = false;
const form = document.querySelector("#login");
if(destination==="owner.html"){
  form.querySelector("h1").textContent="DaryeelHub owner";
  form.querySelector("h1 + p").textContent="Restricted to the platform owner.";
  form.elements.role.value="admin";
  form.elements.role.closest("label").hidden=true;
}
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
    const actual = (await getDoc(await membership(user))).data()?.role;
    if (!role || roleGroup(actual) !== role) throw { code: "wrong-role" };
    location.replace(destination);
  } catch (err) {
    if (auth.currentUser) await signOut(auth);
    signingIn = false;
    const messages = {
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
