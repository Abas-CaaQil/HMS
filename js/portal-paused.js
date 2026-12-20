import {hospitalById} from "./hospitals.js";
import {comingSoon} from "./coming-soon.js?v=46";
import {icons} from "./ui.js";
import {site} from "./site.js";

const query=new URLSearchParams(location.search);
const id=query.get("tenant") || query.get("hospital") || "mhc";
const preset=hospitalById(id);
const so=document.documentElement.lang==="so";
const title=so?"Bogga bukaanka":"Patient portal";
const back=document.querySelector("#directory");
back.querySelector("span").textContent=so?"Isbitaallada":"All hospitals";

function show(name,logo,campus){
  document.title=title+" | "+name;
  document.querySelector("#hospital").textContent=name;
  const mark=document.querySelector("#mark");
  mark.hidden=!logo;
  if(logo)mark.src=logo;
  document.querySelector("main").innerHTML=comingSoon(["portal",title,"shield-check"],{
    campus,
    href:back.getAttribute("href"),
    back:so?"Ku noqo isbitaallada":"Back to hospitals",
    heading:so?"Dhawaan":"Coming Soon",
    date:so?"Wuxuu furmayaa 2027":"Launching in 2027"
  });
  icons();
}

// Built-in sites need neither an account nor a network request for their branding.
if(preset){
  show(preset.name,preset.logo,preset.art || preset.photo);
}else{
  show("DaryeelHub","images/dh-192.png","images/daryeel-coast.webp");
  if(/^[a-z0-9-]{2,48}$/.test(id))loadPublicBrand().catch(()=>{});
}

// For owner-added hospitals, read only the public directory entry, never a patient document.
async function loadPublicBrand(){
  const url="https://firestore.googleapis.com/v1/projects/"+site.projectId+
    "/databases/(default)/documents/platformListings/"+id;
  const response=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer"});
  if(!response.ok)return;
  const {fields}=await response.json();
  if(!fields?.visible?.booleanValue || !fields.name?.stringValue)return;
  const image=field=>/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(field?.stringValue)?field.stringValue:"";
  const choice=Number(fields.images?.mapValue?.fields?.portal?.integerValue);
  const campus=Number.isInteger(choice)&&choice>=0&&choice<8
    ?"images/library-"+choice+".webp":image(fields.cover)||"images/library-5.webp";
  show(fields.name.stringValue,image(fields.logo),campus);
}
