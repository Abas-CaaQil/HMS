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
  if (login && !window.loginReady && !window.facilityLoading) {
    document.querySelector("#msg").textContent = "Sign-in could not load. Check your connection and reload this page.";
  } else if (!login && !window.appReady && !window.facilityLoading && document.querySelector(".boot p")) {
    document.querySelector(".boot p").innerHTML = 'Unable to load the workspace. <a href="app.html">Try again</a>';
  }
});
if ("serviceWorker" in navigator && isSecureContext) {
  navigator.serviceWorker.register("./sw.js").catch(() => console.warn("Offline page unavailable."));
}

// Offer installation only on a user gesture. Browser menus remain available
// on platforms without a programmatic prompt.
let deferredInstall,installed=!!navigator.standalone;
window.addEventListener("beforeinstallprompt",event=>{
  event.preventDefault();
  deferredInstall=event;
});
window.addEventListener("appinstalled",()=>{
  installed=true;deferredInstall=null;
  document.documentElement.classList.add("mhc-installed");
});
if(installed)document.documentElement.classList.add("mhc-installed");
document.addEventListener("click",async event=>{
  const button=event.target.closest("[data-install]");
  if(!button||installed)return;
  if(deferredInstall){
    const prompt=deferredInstall;deferredInstall=null;
    try{await prompt.prompt();await prompt.userChoice;return;}catch{ /* Show manual steps. */ }
  }
  const guide=document.createElement("dialog");
  guide.className="install-guide";guide.setAttribute("aria-labelledby","install-title");
  const so=document.documentElement.lang==="so";
  guide.innerHTML=so?
    '<h2 id="install-title">Rakib DaryeelHub</h2><p>iPhone ama iPad · Ka fur Safari, taabo Share ka dibna Add to Home Screen.</p><p>Android ama kombiyuutar · Ka eeg liiska biraawsarka Install app ama Add to Home screen.</p><p>Internet iyo gelitaan ayaa loo baahan yahay si loo arko xogta bukaanka.</p><button class="primary">Xir</button>':
    '<h2 id="install-title">Install DaryeelHub</h2><p><b>iPhone or iPad</b> · Open in Safari, tap Share, then Add to Home Screen.</p><p><b>Android or desktop</b> · Look for Install app or Add to Home screen in the browser menu. If neither is available, use a bookmark.</p><p>Patient records require a connection and staff sign-in.</p><button class="primary">Close</button>';
  document.body.append(guide);
  guide.onclose=()=>guide.remove();
  guide.querySelector("button").onclick=()=>guide.close();
  guide.showModal();
});
