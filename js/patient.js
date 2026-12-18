import {site} from "./site.js";
import { summary, unseal } from "./share.js";

const main=document.querySelector("main"),button=document.querySelector("#view");
const tenant=new URLSearchParams(location.search).get("tenant");
if(tenant!==null&&!/^[a-z0-9-]{2,48}$/.test(tenant))throw Error("Invalid hospital");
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
  add(main,"h1",demo?"Patient summary · Training record":"Your patient summary");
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
      if(heading==="Appointments" && row.Status==="Scheduled" && /^\d{4}-\d\d-\d\d$/.test(row.Date) && /^\d\d:\d\d$/.test(row.Time)){
        add(list,"button","Add private calendar reminder").onclick=()=>calendar(row);
      }
    }
  }
  window.scrollTo(0,0);
}
button.disabled=false;
function calendar(row){
  const time=new Date(row.Date+"T"+row.Time+":00+03:00");
  const stamp=d=>d.toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//MHC//Patient//EN","BEGIN:VEVENT",
    "UID:"+crypto.randomUUID()+"@mhc","DTSTAMP:"+stamp(new Date()),"DTSTART:"+stamp(time),
    "SUMMARY:Appointment","BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:Appointment",
    "TRIGGER:-PT1H","END:VALARM","END:VEVENT","END:VCALENDAR",""];
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([lines.join("\r\n")],{type:"text/calendar"}));
  link.download="appointment.ics";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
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
      const url="https://firestore.googleapis.com/v1/projects/"+site.projectId+"/databases/(default)/documents/"+(tenant?"hospitals/"+tenant+"/":"")+"patientShares/"+token;
      const options={cache:"no-store",credentials:"omit",redirect:"error"};
      const response=await fetch(url,options);
      if(!response.ok) return end(unavailable);
      const {fields}=await response.json();
      remaining=Math.min(remaining,Date.parse(fields.created.timestampValue)+600000-Date.now());
      if(!(remaining>0)) return end(unavailable);
      const decoded=await unseal(secret,fields.sealed.stringValue);
      data=decoded.copy||decoded;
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
