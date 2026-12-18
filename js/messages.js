import {dialNumber} from "./domain.js";
import {esc,icon} from "./ui.js";

const labels={
  Pending:["Request received","Codsi la helay"],
  Declined:["Request declined","Codsi la diiday"],
  Scheduled:["Confirmation","Xaqiijin"],
  Changed:["New appointment time","Waqtiga cusub"],
  Reminder:["Appointment reminder","Xusuusin"],
  Delay:["Running late","Dib u dhac"],
  Cancelled:["Cancellation","Baajin"],
  Completed:["Visit complete","Booqasho dhammaatay"],
  Contact:["Please call reception","La xiriir soo dhaweynta"],
  Custom:["Write a message","Qor farriin"]
};
export function messageText(visit,kind,language){
  const when=visit.date+" · "+visit.time+" EAT";
  const text={
    Pending:[`We received your request for ${when}. Please wait for confirmation.`,`Waxaan helnay codsigaaga ${when}. Fadlan sug xaqiijinta.`],
    Declined:[`We could not confirm your request for ${when}. Please contact reception for another time.`,`Ma xaqiijin karin codsigaaga ${when}. Fadlan la xiriir soo dhaweynta si aad u doorato waqti kale.`],
    Scheduled:[`Your appointment is confirmed for ${when}.`,`Ballantaada waa la xaqiijiyey ${when}.`],
    Changed:[`Your appointment has been moved to ${when}. Please let us know if this time works for you.`,`Ballantaada waxaa loo beddelay ${when}. Fadlan noo sheeg haddii waqtigan kugu habboon yahay.`],
    Reminder:[`A reminder about your appointment on ${when}.`,`Waxaan ku xusuusinaynaa ballantaada ${when}.`],
    Delay:[`Your appointment on ${when} is running late. We apologize for the delay and will update you shortly.`,`Ballantaada ${when} dib ayey u dhacday. Waan ka xunnahay dib u dhaca. Waan kula soo socodsiin doonnaa.`],
    Cancelled:[`Your appointment on ${when} has been cancelled. Please contact reception to rebook.`,`Ballantaada ${when} waa la baajiyey. Fadlan la xiriir soo dhaweynta si aad ballan kale u qabsato.`],
    Completed:["Thank you for your visit. Contact reception if you need another appointment.","Waad ku mahadsan tahay booqashadaada. La xiriir soo dhaweynta haddii aad u baahan tahay ballan kale."],
    Contact:["Please call reception about your appointment.","Fadlan kala xiriir soo dhaweynta arrinta ballantaada."]
  }[kind];
  return text?[globalThis.facilityName||"Mogadishu Health Cluster",text[language==="so"?1:0],"+252 61 582 0767"].join("\n\n"):"";
}

export function messageLinks(raw,body){
  const phone=dialNumber(raw);
  if(!phone || !body.trim())return null;
  const encoded=encodeURIComponent(body.trim());
  return {whatsapp:"https://wa.me/"+phone.slice(1)+"?text="+encoded,sms:"sms:"+phone+"?body="+encoded};
}

export function compose(open,visit,recipient,preview=false,current=()=>true){
  const phone=dialNumber(recipient?.phone);
  const training=preview || visit.demo || recipient?.demo;
  const kinds=visit.status==="Scheduled"?["Scheduled","Changed","Reminder","Delay"]: [visit.status];
  kinds.push("Contact","Custom");
  const so=document.documentElement.lang==="so";
  const t=(en,som)=>so?som:en;
  const canContact=phone && !training;
  open(t("Message patient","Farriin u dir bukaanka"),`<div class="message-panel">
    <div class="booking-summary"><strong translate="no">${esc(recipient?.name)}</strong><span translate="no">${esc(phone||"—")}</span></div>
    <div class="message-fields"><label>${t("Update","Ogeysiis")}<select id="message-kind">${kinds.map(k=>`<option value="${k}">${labels[k][+so]}</option>`).join("")}</select></label>
    <label>${t("Language","Luuqadda")}<select id="message-lang" translate="no"><option value="en">English</option><option value="so" ${so?"selected":""}>Soomaali</option></select></label></div>
    <label>${t("Message","Farriin")}<textarea id="message-body" rows="6" maxlength="900" translate="no"></textarea></label>
    <small>${t("Keep medical details out of messages. Review the draft and press Send in your messaging app.","Ha ku darin xog caafimaad. Hubi farriinta kadibna ku dir barnaamijka farriimaha.")}</small>
    ${canContact?`<label class="clear-photo"><input type="checkbox" id="message-ok">${t("I verified this number and the patient agreed to receive this update.","Waxaan hubiyey lambarka, bukaankuna wuu oggolaaday farriintan.")}</label>`:
      `<small>${training?t("Training preview only","Tababar keliya"):t("Add a valid phone number to contact this patient.","Ku dar lambar sax ah si aad ula xiriirto bukaanka.")}</small>`}
    <div class="actions"><button type="button" class="primary" id="message-wa" disabled>${icon("message-circle")}WhatsApp</button>
      <button type="button" id="message-sms" disabled>${icon("smartphone")}SMS</button>
      <button type="button" id="message-copy">${icon("copy")}${t("Copy","Nuqul")}</button></div>
    <small id="message-status" role="status"></small></div>`);
  const get=id=>document.getElementById("message-"+id);
  const kind=get("kind"),lang=get("lang"),body=get("body"),ok=get("ok"),status=get("status");
  const sync=()=>{
    get("wa").disabled=get("sms").disabled=!ok?.checked || !body.value.trim();
    get("copy").disabled=!body.value.trim();
    status.textContent="";
  };
  const draft=()=>{body.value=messageText(visit,kind.value,lang.value);sync();};
  kind.onchange=lang.onchange=draft;
  body.oninput=sync;
  if(ok)ok.onchange=sync;
  const fresh=()=>{
    if(current())return true;
    status.textContent=t("The booking or contact changed. Close and reopen this message.","Ballanta ama lambarka ayaa is beddelay. Xir oo mar kale fur.");
    return false;
  };
  get("copy").onclick=async()=>{
    if(!fresh())return;
    try{await navigator.clipboard.writeText(body.value);status.textContent=t("Copied","La guuriyey");}
    catch{body.select();status.textContent=t("Select Copy on your device.","Dooro Nuqul.");}
  };
  for(const channel of ["wa","sms"])get(channel).onclick=()=>{
    if(!ok?.checked || !canContact || !fresh())return;
    const links=messageLinks(phone,body.value);
    if(!links)return;
    if(channel==="wa")window.open(links.whatsapp,"_blank","noopener,noreferrer");
    else location.href=links.sms;
  };
  draft();
}
