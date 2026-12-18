import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore,doc,getDocFromServer,onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Web config for the hospital-e5 project. Safe to publish: the security rules protect the data.
const config = {
  apiKey: "AIzaSyAmZezIXISzO1cWPv5KLl8H8BOVxV_7p6Q",
  authDomain: "hospital-e5.firebaseapp.com",
  projectId: "hospital-e5",
  storageBucket: "hospital-e5.firebasestorage.app",
  messagingSenderId: "769373302908",
  appId: "1:769373302908:web:a4ff0251de6b92891599f9"
};

export const configured = !config.apiKey.startsWith("YOUR_");
const app = location.pathname.endsWith("/owner.html")?initializeApp(config,"platform"):initializeApp(config);
export const auth = getAuth(app);
export const root=getFirestore(app);
// Enable only after Firebase Identity Platform and TOTP are configured.
globalThis.authenticatorEnrollment=false;
const params=new URLSearchParams(location.search);
export const tenant=/\/(?:staff|app|book|portal)\.html$/.test(location.pathname)?params.get("tenant"):null;
if(tenant!==null && (!/^[a-z0-9-]{2,48}$/.test(tenant)||tenant==="mhc"))throw Error("Invalid hospital");
export const scope=store=>tenant?doc(store,"hospitals",tenant):store;
export const db=scope(root);
export const suffix=tenant?"?tenant="+tenant:"";
export async function membership(user){
  const ref=doc(db,"users",user.uid);
  return ref;
}
export let facility;
if(tenant || (/\/(?:staff|app|book|portal)\.html$/.test(location.pathname))){
  window.facilityLoading=true;
  const {hospitalById}=await import("./hospitals.js");
  const id=tenant||"mhc",preset=hospitalById(id);
  const ref=doc(root,"platformListings",id);
  const block=()=>location.replace("index.html");
  const row=(await getDocFromServer(ref).catch(error=>{
    const message=document.querySelector("#msg,.boot p,#portal,#status");
    if(message)message.textContent="Could not verify hospital access. Reconnect and reload.";
    throw error;
  })).data();
  if(tenant&&!row&&!/\/(app|staff)\.html$/.test(location.pathname)||row&&!row.visible || !row&&!preset || (tenant && row && !row.managed)){block();await new Promise(()=>{});}
  const image=v=>/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v)?v:"";
  facility={...preset,id,customCover:!!image(row?.cover),photo:image(row?.cover)||preset?.photo,name:row?.name||preset?.name,logo:image(row?.logo)||preset?.logo||"images/daryeel.svg",art:image(row?.cover)||preset?.art||"images/daryeel-coast.webp"};
  const picture=(key,backup)=>Number.isInteger(row?.images?.[key]) && row.images[key]>=0 && row.images[key]<8?"images/library-"+row.images[key]+".webp":backup;
  const own=key=>!preset&&!image(row?.cover)?"images/library-"+key+".webp":facility.art;
  facility.pictures={login:picture("login",id==="erdogan"&&!image(row?.cover)?preset.photo:own(1)),booking:picture("booking",own(7)),dashboard:picture("dashboard",own(4)),care:picture("care",own(2)),office:picture("office",own(6)),portal:picture("portal",own(5))};
  if(tenant||row){
    const {applyFacility}=await import("./facility.js");
    applyFacility(facility,row,suffix);
  }
  document.documentElement.removeAttribute("data-loading-site");
  window.facilityLoading=false;
  onSnapshot(ref,{includeMetadataChanges:true},snap=>{
    if(!snap.metadata.fromCache&&(snap.data()?.visible===false||(!snap.exists()&&!preset)))block();
  },block);
}
// A second instance creates doctor logins without signing the admin out.
export const signupAuth = getAuth(initializeApp(config, "signup"));
