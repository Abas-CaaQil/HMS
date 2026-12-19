// Each page uses only its own film. No patient data, trackers or third-party embeds.
const path=location.pathname.split("/").pop()||"index.html";
const branded=["app.html","staff.html","book.html","portal.html","board.html","patient.html"];
const key=branded.includes(path)?new URLSearchParams(location.search).get("tenant")||"mhc":"hub";
const titles=new Map([["hub","DaryeelHub"],["mhc","Mogadishu Health Cluster"],["erdogan","Erdoğan Hospital"],["shaafi","Shaafi Hospital"],["madina","Madina Hospital"],["banadir","Banadir Hospital"]]);
const id=titles.has(key)?key:"hub",name=titles.get(id);
const somali=document.documentElement.lang==="so";
const source="images/intro-"+id+".mp4?v=42";
const stage=document.querySelector(".showcase,.hub-cover,.gate-art,.portal main");
if(stage){
  const frame=document.createElement("div");
  frame.className="care-film";
  const video=document.createElement("video");
  video.muted=true;
  video.defaultMuted=true;
  video.playsInline=true;
  video.loop=true;
  video.disablePictureInPicture=true;
  video.setAttribute("aria-hidden","true");
  video.preload="auto";
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  let requested=!motion.matches;
  const toggle=document.createElement("button");
  toggle.type="button";
  toggle.className="care-toggle";
  const mark=document.createElement("a");
  mark.href="https://github.com/Abas-CaaQil/HMS/blob/main/docs/footage.md";
  mark.target="_blank";
  mark.rel="noreferrer noopener";
  mark.className="care-credit";
  mark.textContent=somali?"Soomaaliya iyo dunida · Ilaha":"Somalia + World · Credits";
  frame.append(video,mark,toggle);
  stage.prepend(frame);
  const label=()=>{
    const paused=video.paused;
    toggle.setAttribute("aria-label",paused?(somali?"Daar muuqaalka":"Play video"):(somali?"Jooji muuqaalka":"Pause video"));
    toggle.title=toggle.getAttribute("aria-label");
    toggle.innerHTML=paused?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zm8 0h4v16h-4z"/></svg>';
  };
  // Load the complete, small silent edit once, so replay needs no HTTP range request.
  let localURL="",ready=false,leaving=false;
  function sync(){
    if(!ready)return;
    if(!requested||document.hidden||leaving){video.pause();return}
    if(video.paused)video.play().catch(()=>{stage.classList.add("film-ready");label()});
  }
  toggle.onclick=()=>{requested=video.paused;sync()};
  video.onplay=video.onpause=label;
  video.onloadeddata=()=>stage.classList.add("film-ready");
  // Keep the control available when a browser requires a gesture to decode.
  video.onloadedmetadata=()=>stage.classList.add("film-ready");
  video.onerror=()=>{
    if(localURL){
      URL.revokeObjectURL(localURL);
      localURL="";
      video.src=source;
      sync();
    }else{
      stage.classList.remove("film-ready");
      frame.hidden=true;
    }
  };
  motion.addEventListener("change",()=>{requested=!motion.matches;sync()});
  document.addEventListener("visibilitychange",sync);
  addEventListener("pagehide",e=>{
    leaving=true;
    video.pause();
    if(!e.persisted&&localURL)URL.revokeObjectURL(localURL);
  });
  addEventListener("pageshow",()=>{leaving=false;sync()});
  label();
  toggle.disabled=true;
  async function prepare(){
    try{
      const response=await fetch(source,{cache:"force-cache",signal:AbortSignal.timeout(20000)});
      if(response.status!==200)throw Error("Incomplete video");
      const media=await response.blob();
      if(!media.size)throw Error("Empty video");
      localURL=URL.createObjectURL(media);
    }catch{
      // Native streaming is a fallback for browsers unable to buffer a blob.
    }
    video.src=localURL||source;
    ready=true;
    toggle.disabled=false;
    sync();
  }
  prepare();
}else{
const anchor=document.querySelector(".showcase,.hub-cover,#sidebar .side-foot");
const box=document.createElement("div");
box.className="film-slot noprint";
if(anchor)anchor.prepend(box);
else if(path==="patient.html")document.querySelector("main article")?.append(box);
else if(path==="board.html")document.querySelector("footer")?.append(box);
else document.body.append(box);
const play=document.createElement("button");
play.type="button";
play.className="film-play";
play.title=(somali?"Daawo ":"Watch ")+name;
play.setAttribute("aria-label",play.title);
play.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="1.5" fill="none"/><path fill="currentColor" d="M10 7.5v9l7-4.5z"/></svg><span></span>';
play.querySelector("span").textContent=(somali?"Daawo":"Watch film")+" · 0:20";
box.append(play);
const dialog=document.createElement("dialog");
dialog.className="film-window noprint";
dialog.setAttribute("aria-label",name);
dialog.innerHTML='<div class="film-title"><strong translate="no"></strong><button type="button">×</button></div><video playsinline controls muted preload="none"></video><p hidden></p>';
dialog.querySelector("strong").textContent=name+(somali?" · Soomaaliya iyo dunida · Ilaha":" · Somalia + World · Credits");
const close=dialog.querySelector("button"),video=dialog.querySelector("video"),error=dialog.querySelector("p");
close.setAttribute("aria-label",somali?"Xir":"Close video");
document.body.append(dialog);
play.onclick=()=>{
  error.hidden=true;
  video.src=source;
  dialog.showModal();
  video.play().catch(()=>{ /* Native playback controls remain available. */ });
};
video.onerror=()=>{if(dialog.open){error.hidden=false;error.textContent=somali?"Fiidiyowga lama heli karo.":"Video unavailable. Check your connection and retry.";}};
close.onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
dialog.onclose=()=>{video.pause();video.removeAttribute("src");video.load();};
for(const event of ["pagehide","hashchange"])addEventListener(event,()=>{if(dialog.open)dialog.close()});
document.addEventListener("visibilitychange",()=>{if(document.hidden)video.pause()});

}
