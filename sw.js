// Only public application files enter this cache. Firestore, Auth and QR links stay out.
const prefix = "mhc-shell-" + new URL(self.registration.scope).pathname + "-";
const version = prefix + "48";
const assets = [
  "css/footer.css?v=43","js/directory-home.js?v=47","css/home.css?v=47",
  "images/intro-hub.mp4?v=42","js/films.js?v=42","css/films.css?v=42",
  "css/access.css","images/hub-welcome.webp","images/banadir-mark.svg","js/switch.js",
  ...Array.from({length:8},(_,i)=>"images/library-"+i+".webp"),
  "images/daryeel-coast.webp","images/shaafi-lobby.webp",
  "css/signin.css","js/second-factor.js","js/facility.js","js/hospitals.js","js/directory-home.js","images/daryeel.svg","images/dh-192.png","images/dh-512.png","css/daryeel.css",
  "js/dashboard.js","css/dashboard.css","images/mhc-192.png","images/mhc-512.png",
  "js/consultation.js","css/consultation.css","js/hub.js","js/team-actions.js","css/hub.css","css/hub.css?v=44","js/messages.js","js/coming-soon.js","images/mhc-entrance.webp","images/mhc-reception.webp","images/mhc-garden.webp",
  "offline.html","images/pulse.svg","css/identity.css","css/suite.css","css/style.css","css/workspace.css","css/responsive.css","css/clinical.css",
  "images/cluster-icon.webp","images/install.svg","images/mogadishu-health-cluster-logo.webp",
  "images/dashboard-team.webp","images/team.jpg","images/demo-doctors.jpg","images/hospital.jpg","images/doctor-teal.webp","images/doctor-sky.webp","images/doctor-lilac.webp",
  "assets/inter-latin.woff2","assets/lucide.min.js","assets/qrcode.js","assets/jsQR.js",
  "css/board.css","js/board.js","js/display.js","js/scanner.js","js/roster.js",
  ...["site","units","workflow","insights","vault","intake","preferences","brand","care","domain","ui","directory","overview","workspace","schema","commands","operations","app","login","sample"].map(name=>"js/"+name+".js")
].map(file=>new URL(file,self.registration.scope).href);
self.addEventListener("install",event=>event.waitUntil(caches.open(version).then(cache=>cache.addAll(assets))));
self.addEventListener("activate",event=>event.waitUntil(
  caches.keys().then(names=>Promise.all(names.filter(n=>n.startsWith(prefix) && n!==version).map(n=>caches.delete(n)))).then(()=>self.clients.claim())
));
self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET" || !request.url.startsWith(self.registration.scope)) return;
  if(request.mode==="navigate") {
    event.respondWith(fetch(request,{cache:"no-cache"}).catch(()=>caches.open(version).then(cache=>cache.match(new URL("offline.html",self.registration.scope).href))));
  } else if(assets.includes(request.url)){
    event.respondWith(caches.open(version).then(async cache=>{
      const cached=await cache.match(request);
      if(cached && !request.url.endsWith(".js") && !request.url.endsWith(".css")) return cached;
      try {
        const response=await fetch(request,{cache:"no-cache"});
        if(response.ok && !response.redirected) await cache.put(request,response.clone());
        return response;
      } catch(error) {
        if(cached) return cached;
        throw error;
      }
    }));
  }
});
