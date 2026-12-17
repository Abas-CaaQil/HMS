import {site} from "./site.js";
import { summary, unseal } from "./share.js";

const main=document.querySelector("main"),button=document.querySelector("#view");
let fragment=location.hash.slice(1),timer,poll,closed=false,requestKey="";
history.replaceState(null,"",location.pathname);
const demo=/^demo-pat\d+$/.test(fragment);
const valid=/^[a-f0-9]{48}\.[a-f0-9]{64}$/.test(fragment);
function end(message="Your information is closed.") {
  closed=true;
  clearTimeout(timer);
  clearInterval(poll);
  fragment="";
  requestKey="";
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
      if(heading==="Appointments" && row.Status==="Scheduled" && /^\d{4}-\d\d-\d\d$/.test(row.Date) && /^\d\d:\d\d$/.test(row.Time)){
        add(list,"button","Add private calendar reminder").onclick=()=>calendar(row);
      }
    }
  }
  if(requestKey||demo)booking();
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
function booking(){
  const section=add(main,"section");
  add(section,"h2","Request a follow-up");
  add(section,"p","The clinic will need to confirm your appointment. Times are in Mogadishu.");
  const day=add(add(section,"label","Preferred date"),"input");
  day.type="date";day.required=true;
  day.min=new Date(Date.now()+10800000).toISOString().slice(0,10);
  const period=add(add(section,"label","Time of day"),"select");
  for(const text of ["Morning","Afternoon"])add(period,"option",text);
  const send=add(section,"button",demo?"Preview request":"Send request");
  const status=add(section,"p");status.setAttribute("role","status");
  send.onclick=async()=>{
    if(!day.reportValidity())return;
    if(demo){status.textContent="Preview only. No request was sent.";return;}
    send.disabled=true;
    try{
      const url="https://firestore.googleapis.com/v1/projects/"+site.projectId+"/databases/(default)/documents/bookingRequests/"+requestKey;
      const result=await fetch(url+"?updateMask.fieldPaths=date&updateMask.fieldPaths=status&updateMask.fieldPaths=period&mask.fieldPaths=status",{
        method:"PATCH",credentials:"omit",redirect:"error",cache:"no-store",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({fields:{date:{stringValue:day.value},period:{stringValue:period.value},status:{stringValue:"Requested"}}})
      });
      if(!result.ok)throw Error();
      day.disabled=period.disabled=true;
      status.textContent="Request received. Please wait for confirmation from the clinic.";
    }catch{send.disabled=false;status.textContent="Unable to confirm the request. Please check with the clinic.";}
  };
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
      const url="https://firestore.googleapis.com/v1/projects/"+site.projectId+"/databases/(default)/documents/patientShares/"+token;
      const options={cache:"no-store",credentials:"omit",redirect:"error"};
      const response=await fetch(url,options);
      if(!response.ok) return end(unavailable);
      const {fields}=await response.json();
      remaining=Math.min(remaining,Date.parse(fields.created.timestampValue)+600000-Date.now());
      if(!(remaining>0)) return end(unavailable);
      const decoded=await unseal(secret,fields.sealed.stringValue);
      data=decoded.copy||decoded;
      if(/^[a-f0-9]{48}$/.test(decoded.requestKey))requestKey=decoded.requestKey;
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
