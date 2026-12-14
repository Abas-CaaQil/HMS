import { auth, db, configured } from "./firebase.js";
import { signInWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail, signOut }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

let signingIn = false;
const form = document.querySelector("#login");
const msg = document.querySelector("#msg");
const button = form.querySelector("button");
msg.textContent = sessionStorage.getItem("loginError") || "";
sessionStorage.removeItem("loginError");

if (!configured) {
  msg.textContent = "Firebase is not set up yet. Add your config to js/firebase.js.";
  button.disabled = true;
}

onAuthStateChanged(auth, user => { if (user && !signingIn) location.replace("app.html"); });

form.addEventListener("submit", async e => {
  e.preventDefault();
  button.disabled = true;
  button.textContent = "Signing in…";
  msg.textContent = "";
  signingIn = true;
  const role = new FormData(form).get("role");
  try {
    const { user } = await signInWithEmailAndPassword(auth, form.email.value.trim(), form.password.value);
    const actual = (await getDoc(doc(db, "users", user.uid))).data()?.role;
    if (actual !== role) throw { code: "wrong-role", actual };
    location.replace("app.html");
  } catch (err) {
    console.error(err);
    if (auth.currentUser) await signOut(auth);
    signingIn = false;
    const messages = {
      "auth/too-many-requests": "Too many attempts. Wait a few minutes.",
      "auth/network-request-failed": "No connection. Check your internet and try again.",
      "permission-denied": "Database blocked access. Contact the administrator."
    };
    // One message for a wrong email, password or role, so nothing is revealed.
    sessionStorage.setItem("loginError", messages[err.code] || "Incorrect email, password or role.");
    location.reload();
  }
});

document.querySelector("#forgot").addEventListener("click", async () => {
  const email = form.email.value.trim();
  if (!email || !form.email.checkValidity()) {
    msg.textContent = "Type your email above, then click Forgot password.";
    return;
  }
  try {
    await sendPasswordResetEmail(auth, email);
    msg.textContent = "If this email has an account, a reset link was sent. Check spam too.";
  } catch {
    msg.textContent = "Could not send the reset email. Try again later.";
  }
});

window.loginReady = true;
