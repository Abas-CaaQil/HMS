// No Firebase SDK, credentials, patient references or persistent queue storage.
const $ = id=>document.getElementById(id);
const expand=$("expand");
expand.hidden=!document.fullscreenEnabled;
expand.onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
  catch{expand.textContent="Use browser full screen";}
};
document.onfullscreenchange=()=>expand.textContent=document.fullscreenElement?"Exit full screen":"Full screen";
const key = location.hash.slice(1);
if(new URLSearchParams(location.search).get("demo")==="1") document.querySelector("h1").textContent="Queue board · Preview";
history.replaceState(null,"",location.pathname);
let last = 0, rows = null, page = 0, previous;
const labels = window.mhcText;
function show() {
  const active = navigator.onLine && Date.now()-last < 12000 && rows;
  const called = active ? rows.filter(a=>a.called) : [];
  const waiting = active ? rows.filter(a=>!a.called) : [];
  const pages = Math.max(Math.ceil(called.length/4),Math.ceil(waiting.length/8),1);
  page %= pages;
  const render = (id,list,size)=>{
    const el=$(id);
    el.closest("section").hidden = !list.length;
    const start = page%Math.max(1,Math.ceil(list.length/size))*size;
    el.replaceChildren(...list.slice(start,start+size).map(a=>{
      const li=document.createElement("li");
      const desk=document.createElement("small");
      desk.textContent=labels("Desk")+" "+a.desk;
      li.append("No. "+a.number);
      if(a.name){
        const name=document.createElement("span");
        name.translate=false;
        name.textContent=a.name;
        li.append(name);
      }
      li.append(desk);
      return li;
    }));
  };
  const state=JSON.stringify([active,page]);
  if (state===previous) return;
  previous=state;
  render("called",called,4);
  render("waiting",waiting,8);
  $("pages").textContent=pages>1 ? (page+1)+" / "+pages : "";
  $("message").hidden=Boolean(active && rows.length);
  $("message").textContent=labels(active?"No tickets waiting":"Waiting for the reception screen…");
}
if (/^[a-f0-9-]{36}$/.test(key) && window.BroadcastChannel) {
  const feed = new BroadcastChannel("mhc-"+key);
  feed.onmessage=({data})=>{
    if(data && !Array.isArray(data)){
      if(typeof data.hospital==="string"&&data.hospital){
        const logo=document.querySelector("header img");
        if(logo){const label=document.createElement("strong");label.id="facility";logo.replaceWith(label);}
        $("facility").textContent=data.hospital;
        document.title=data.hospital+" · Queue";
      }
      data=data.rows;
    }
    rows=Array.isArray(data) && data.every(a=>a && Number.isSafeInteger(a.number) && a.number>0 && typeof a.name==="string" && a.name.length<=36 &&
      Number.isInteger(a.desk) && typeof a.called==="boolean") ? data : null;
    last=Date.now();
    show();
  };
  const poll=()=>{feed.postMessage("refresh");show();};
  poll();
  setInterval(poll,3000);
  setInterval(()=>{page++;show();},8000);
  addEventListener("offline",show);
  document.addEventListener("visibilitychange",poll);
}
const clock=()=>$("clock").textContent=new Date().toLocaleTimeString("en-GB",{timeZone:"Africa/Mogadishu",hour:"2-digit",minute:"2-digit"})+" EAT";
clock();
setInterval(clock,10000);
