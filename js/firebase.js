import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Web config for the hospital-e5 project. Safe to publish: the security rules protect the data.
const config = {
  apiKey: "AIzaSyAmZezIXISzO1cWPv5KLl8H8BOVxV_7p6Q",
  authDomain: "hospital-e5.firebaseapp.com",
  projectId: "hospital-e5",
  storageBucket: "hospital-e5.firebasestorage.app",
  messagingSenderId: "769373302908",
  appId: "1:769373302908:web:a4ff0251de6b92891599f9"
};

export const configured = !config.apiKey.startsWith("YOUR_");
const app = initializeApp(config);
export const auth = getAuth(app);
export const db = getFirestore(app);
// A second instance creates doctor logins without signing the admin out.
export const signupAuth = getAuth(initializeApp(config, "signup"));
