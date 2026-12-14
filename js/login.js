import { auth, configured } from "./firebase.js";
import { signInWithEmailAndPassword, onAuthStateChanged }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const form = document.querySelector("#login");
const msg = document.querySelector("#msg");
const button = form.querySelector("button");
msg.textContent = sessionStorage.getItem("loginError") || "";
sessionStorage.removeItem("loginError");

if (!configured) {
  msg.textContent = "Firebase is not set up yet. Add your config to js/firebase.js.";
  button.disabled = true;
}

onAuthStateChanged(auth, user => { if (user) location.replace("app.html"); });

form.addEventListener("submit", async e => {
  e.preventDefault();
  button.disabled = true;
  button.textContent = "Signing in…";
  msg.textContent = "";
  try {
    await signInWithEmailAndPassword(auth, form.email.value.trim(), form.password.value);
  } catch (err) {
    msg.textContent = err.code === "auth/network-request-failed"
      ? "No connection. Check your internet and try again."
      : "Sign in failed. Check your email and password.";
    button.disabled = false;
    button.textContent = "Sign in";
  }
});
