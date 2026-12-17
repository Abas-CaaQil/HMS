// Keep basic controls and recovery messages available if Firebase cannot load.
window.lucide?.createIcons({ attrs: { "aria-hidden": "true" } });
const login = document.querySelector("#login");
function networkStatus() {
  const status = document.querySelector(".network");
  if (status) status.hidden = navigator.onLine;
}
networkStatus();
addEventListener("online",networkStatus);
addEventListener("offline",networkStatus);
if (login) {
  login.addEventListener("submit", event => event.preventDefault());
  document.querySelector("#reveal").addEventListener("click", event => {
    const password = document.querySelector("#password");
    const show = password.type === "password";
    password.type = show ? "text" : "password";
    const button = event.currentTarget;
    button.setAttribute("aria-label", show ? "Hide password" : "Show password");
    button.innerHTML = show ? '<i data-lucide="eye-off"></i>' : '<i data-lucide="eye"></i>';
    window.lucide?.createIcons();
  });
}
window.addEventListener("load", () => {
  if (login && !window.loginReady) {
    document.querySelector("#msg").textContent = "Sign-in could not load. Check your connection and reload this page.";
  } else if (!login && !window.appReady) {
    document.querySelector(".boot p").innerHTML = 'Unable to load the workspace. <a href="app.html">Try again</a>';
  }
});
if ("serviceWorker" in navigator && isSecureContext) {
  navigator.serviceWorker.register("./sw.js").catch(() => console.warn("Offline page unavailable."));
}
