const encode=bytes=>{
  let chars="";
  for(let i=0;i<bytes.length;i+=8192)chars+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(chars);
};
const bytes=str=>Uint8Array.from(atob(str),c=>c.charCodeAt(0));
async function key(password,salt){
  const base=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},base,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
export async function lockFile(value,password){
  if(password.length<14)throw Error("Enter at least 14 characters.");
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const body=await crypto.subtle.encrypt({name:"AES-GCM",iv},await key(password,salt),new TextEncoder().encode(JSON.stringify(value)));
  return {format:"mhc-v1",salt:encode(salt),iv:encode(iv),body:encode(new Uint8Array(body))};
}
export async function unlockFile(file,password){
  try {
    if(file.format!=="mhc-v1")throw Error();
    const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(file.iv)},await key(password,bytes(file.salt)),bytes(file.body));
    return JSON.parse(new TextDecoder().decode(plain));
  } catch {throw Error("Wrong passphrase or damaged file.");}
}
export function downloadFile(value,name){
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:"application/json"}));
  link.download=name+".json";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
export const passphrase=`<label class="wide">File passphrase<input required type="password" name="password" minlength="14" autocomplete="off"></label>`;
export function archiveActions({open,model,log,restore,edit}){
  function backup(){
    const m=model();
    if(m.preview || m.me.role!=="admin" || !m.ops || m.missing.has("medicines"))throw Error("Connect all registers first.");
    open("Encrypted backup",passphrase+`<label class="wide">Repeat passphrase<input required type="password" name="repeat" autocomplete="off"></label><p class="wide">Keep the passphrase separate. Lost passphrases cannot be recovered. Care operations are included as an archive only.</p>`,async v=>{
      if(v.password!==v.repeat)throw Error("Passphrases do not match.");
      const copy=await lockFile({type:"records",site:location.origin+location.pathname+(globalThis.facilityQuery||""),data:m.data,archive:m.ops},v.password);
      await log();
      downloadFile(copy,(m.hospital?.id||"mhc")+"-"+new Date().toISOString().slice(0,10));
    });
  }
  function readFile(file){
    if(model().preview||model().me.role!=="admin")return;
    if(file.format!=="mhc-v1"){if(globalThis.facilityQuery)throw Error("Use an encrypted backup for this hospital.");return restore(file);}
    open("Open encrypted file",passphrase,async v=>{
      const item=await unlockFile(file,v.password);
      if(item.type==="intake"){
        if(globalThis.facilityQuery)throw Error("This draft has no matching hospital.");
        const p=item.patient;
        if(model().data.patients.some(r=>r.name.trim().toLowerCase()===p.name.trim().toLowerCase()&&String(r.age)===String(p.age)))
          throw Error("Possible duplicate. Check the patient directory before registration.");
        edit("patients",null,p);
        return "Check the draft and save to register.";
      }
      if(item.type!=="records"||item.site!==location.origin+location.pathname+(globalThis.facilityQuery||""))throw Error("Backup belongs to another site.");
      await restore(item.data);
    });
  }
  return {backup,readFile};
}