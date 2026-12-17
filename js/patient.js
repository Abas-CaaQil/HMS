import { summary, unseal } from "./share.js";

const main=document.querySelector("main"),button=document.querySelector("#view");
let fragment=location.hash.slice(1),timer,poll,closed=false;
history.replaceState(null,"",location.pathname);
const demo=/^demo-pat\d+$/.test(fragment);
const valid=/^[a-f0-9]{48}\.[a-f0-9]{64}$/.test(fragment);
function end(message="Your information is closed.") {
  closed=true;
  clearTimeout(timer);
  clearInterval(poll);
  fragment="";
  main.textContent=message;
}
window.addEventListener("pagehide",()=>end());
window.addEventListener("hashchange",()=>{
  end();
  if(location.hash) location.reload();
});
const unavailable="This QR is unavailable or expired. Please ask the care team for a new one.";
function add(parent,tag,text) {
  const node=document.createElement(tag);
  if(text!==undefined) node.textContent=text;
  parent.append(node);
  return node;
}
function render(data) {
  main.replaceChildren();
  add(main,"h1",demo?"Fictional patient preview":"Your patient summary");
  add(main,"button","Close my information").onclick=()=>end();
  for(const [heading,rows] of Object.entries(data)) {
    const section=add(main,"section");
    add(section,"h2",heading);
    if(!rows.length) add(section,"p","No entries recorded.");
    for(const row of rows) {
      const list=add(section,"dl");
      for(const [label,value] of Object.entries(row)) {
        if(value==null || value==="") continue;
        add(list,"dt",label);
        add(list,"dd",value);
      }
    }
  }
  window.scrollTo(0,0);
}
button.disabled=false;
button.onclick=async()=>{
  if(!valid && !demo) return end(unavailable);
  button.disabled=true;
  button.textContent="Opening…";
  try {
    let data,remaining=600000;
    if(demo) {
      const {previewData}=await import("./sample.js");
      data=summary(fragment.slice(5),previewData().data);
    } else {
      const [token,secret]=fragment.split(".");
      const url="https://firestore.googleapis.com/v1/projects/hospital-e5/databases/(default)/documents/patientShares/"+token;
      const options={cache:"no-store",credentials:"omit",redirect:"error"};
      const response=await fetch(url,options);
      if(!response.ok) return end(unavailable);
      const {fields}=await response.json();
      remaining=Math.min(remaining,Date.parse(fields.created.timestampValue)+600000-Date.now());
      if(!(remaining>0)) return end(unavailable);
      data=await unseal(secret,fields.sealed.stringValue);
      if(closed) return;
      poll=setInterval(async()=>{
        try {
          const check=await fetch(url+"?mask.fieldPaths=created",options);
          if(!check.ok && !closed) end(unavailable);
        } catch {if(!closed) end("Connection lost. Please scan again.");}
      },30000);
    }
    if(closed) return;
    fragment="";
    render(data);
    timer=setTimeout(()=>end(unavailable),remaining);
  } catch {
    if(closed) return;
    end("Unable to open this summary. Check your connection and scan again.");
  }
};
