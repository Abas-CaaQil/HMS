import {lockFile,downloadFile} from "./vault.js";
const form=document.querySelector("#intake");
form.onsubmit=async e=>{
  e.preventDefault();
  const {password,repeat,...patient}=Object.fromEntries(new FormData(form));
  const status=form.querySelector("output");
  try{
    if(password!==repeat)throw Error("Passphrases do not match.");
    downloadFile(await lockFile({type:"intake",patient},password),"intake-"+crypto.randomUUID());
    form.reset();
    status.textContent="Encrypted draft downloaded. Reconnect and import in Backup to review and register.";
  }catch(error){status.textContent=error.message;}
};