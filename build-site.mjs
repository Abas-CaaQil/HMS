// Create a separate static distribution for a separately provisioned Firebase project.
import {readFile,writeFile,cp,mkdir} from "node:fs/promises";
import {resolve,join} from "node:path";
const config=JSON.parse(await readFile(process.argv[2],"utf8"));
const {projectId,apiKey,appId,authDomain,messagingSenderId,storageBucket,publicRoot}=config;
const url=new URL(publicRoot);
if(!/^https:$/.test(url.protocol)||url.username||url.password||url.hash||url.search||!url.pathname.endsWith("/")||url.hostname==="abas-caaqil.github.io")throw Error("Supply a separate HTTPS origin and a trailing slash.");
if(!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId)||projectId==="hospital-e5"||authDomain!==projectId+".firebaseapp.com"||!apiKey||!appId)throw Error("Supply a separate Firebase web configuration.");
const target=resolve(process.argv[3]);
await mkdir(target);
for(const name of ["index.html","project.html","docs/DaryeelHub.pptx","docs/DaryeelHub-Story.pptx","docs/Project-report.pdf","hospitals.html","staff.html","owner.html","book.html","portal.html","app.html","board.html","offline.html","patient.html","manifest.webmanifest","sw.js","assets","css","images","js"])await cp(name,join(target,name),{recursive:true});
const path=join(target,"js","firebase.js");
const firebase=await readFile(path,"utf8");
const output=firebase.replace(/const config = \{[\s\S]*?\};/,()=>"const config = "+JSON.stringify({projectId,apiKey,appId,authDomain,messagingSenderId,storageBucket})+";");
if(output===firebase)throw Error("No config replacement. Do not deploy.");
await writeFile(path,output.replace("the hospital-e5 project","the "+projectId+" project"));
await writeFile(join(target,"js","site.js"),"export const site="+JSON.stringify({projectId,publicRoot:url.href})+";\n");

// An approved listing points to an independent deployment, never a query-string
// switch on hospital-e5. Existing single-site builds keep their original config.
if(config.hospital){
  const {name,phone,whatsapp,logo}=config.hospital;
  if(typeof name!=="string" || !/^[\p{L}\p{M}\p{N} .()–-]{2,90}$/u.test(name)||!/^\+[1-9]\d{7,14}$/.test(phone)||!/^\+[1-9]\d{7,14}$/.test(whatsapp))throw Error("Supply a hospital name and international contacts.");
  const bytes=await readFile(logo);
  if(bytes.toString("ascii",0,4)!=="RIFF"||bytes.toString("ascii",8,12)!=="WEBP")throw Error("Provide a WebP hospital logo.");
  await writeFile(join(target,"images","mogadishu-health-cluster-logo.webp"),bytes);
  for(const f of ["app.html","staff.html","book.html","portal.html","patient.html","board.html","offline.html","js/app.js","js/hospitals.js","js/overview.js","js/messages.js","js/team-actions.js","js/workspace.js","js/ui.js"]){
    const file=join(target,f);
    let body=(await readFile(file,"utf8")).replaceAll("Mogadishu Health Cluster",name)
      .replaceAll("+252 61 582 0767",phone).replaceAll("+252615820767",phone)
      .replaceAll("+252 62 582 0767",whatsapp).replaceAll("wa.me/252625820767","wa.me/"+whatsapp.slice(1))
      .replaceAll("MHC patient portal",name+" patient portal");
    if(f==="js/app.js")body=body.replace("if(preview || me.role!==\"admin\" || installingDoctors)","if(!manual || preview || me.role!==\"admin\" || installingDoctors)")
      .replace(/^  if\(me.superAdmin&&!preview\).*$/m,"");
    if(f==="js/app.js")body=body.replace('if(!hospital){','if(!hospital||hospital.id!=="mhc"){');
    if(f.endsWith(".html"))body=body.replaceAll('href="index.html"','href="https://abas-caaqil.github.io/HMS/"');
    await writeFile(file,body);
  }
  await writeFile(join(target,"index.html"),'<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=book.html"><a href="book.html">Book a visit</a>');
  await writeFile(join(target,"owner.html"),'<!doctype html><a href="https://abas-caaqil.github.io/HMS/owner.html">DaryeelHub owner</a>');
}

console.log("Built",projectId,"at",target,". Configure authentication, staff accounts and database rules separately before launch.");
