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
for(const name of ["index.html","book.html","portal.html","app.html","board.html","offline.html","patient.html","manifest.webmanifest","sw.js","assets","css","images","js"])await cp(name,join(target,name),{recursive:true});
const path=join(target,"js","firebase.js");
const firebase=await readFile(path,"utf8");
const output=firebase.replace(/const config = \{[\s\S]*?\};/,()=>"const config = "+JSON.stringify({projectId,apiKey,appId,authDomain,messagingSenderId,storageBucket})+";");
if(output===firebase)throw Error("No config replacement. Do not deploy.");
await writeFile(path,output);
await writeFile(join(target,"js","site.js"),"export const site="+JSON.stringify({projectId,publicRoot:url.href})+";\n");
console.log("Built",projectId,"at",target,". Configure authentication, staff accounts and database rules separately before launch.");