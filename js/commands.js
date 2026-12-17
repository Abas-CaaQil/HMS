import { auth,db } from "./firebase.js";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword, verifyBeforeUpdateEmail } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { $, esc, roleName, action } from "./ui.js";
import { slotKey, queueOrder } from "./domain.js";
import { saveVisit, saveEntity, adjustStock, logEvent, numberExisting } from "./operations.js";
import { queueOptions } from "./workspace.js";
import { patientCard, prescription, invoice, squarePhoto } from "./care.js";

export function workspaceActions({model,find,open,ask,edit,toast,updateRows}) {
  function toggle(name,id) {
    document.querySelectorAll(`[data-act="${name}"]`).forEach(b=>b.setAttribute("aria-pressed", b.dataset.id===id));
    updateRows();
  }

  async function progress(id,command) {
    const row = find("appointments",id);
    const context = model();
    if (!row || (!context.canWrite("appointments") && !["consult","finish"].includes(command)))
      throw Error("This visit changed. Refresh the queue and try again.");
    if (command==="cancelVisit" && !await ask("Cancel this visit and release its reservation?")) return;
    if (command==="call") {
      if (!context.policy) throw Error("Queue priority unavailable");
      const list = queueOrder(context.data.appointments,context.policy).filter(a=>a.doctorId===row.doctorId && (a.checkedIn || a.date)===(row.checkedIn || row.date));
      if (list.some(a=>a.stage!=="Waiting") || list[0]?.id!==id) throw Error("The queue has changed. Check the next patient.");
    }
    await saveVisit(context,id,{},command,row);
    toast("Queue updated");
  }

  function checkin() {
    const options = queueOptions(model());
    if (!options) return open("Check in patient",`<p>No appointments are ready for check-in today.</p>
      ${action("quick","calendar-plus","Book appointment","primary","appointments")}`);
    open("Check in patient",`<label class="wide">Today’s appointments<select name="visit" required>
      <option value="">Choose…</option>${options}</select></label>`,({visit})=>progress(visit,"checkin"));
  }

  function rename() {
    const {me}=model();
    open("Edit profile",`<label class="wide">Full name<input name="name" maxlength="100" autocomplete="name" required value="${esc(me.name)}"></label>
      <label>Job title<input name="title" maxlength="90" value="${esc(me.title)}"></label>
      <label>Department<input name="department" maxlength="90" value="${esc(me.department)}"></label>
      <label>Phone<input name="phone" type="tel" maxlength="30" value="${esc(me.phone)}"></label>
      <label>Address<input name="address" maxlength="180" value="${esc(me.address)}"></label>
      <label>About me<textarea rows="3" name="bio" maxlength="500">${esc(me.bio)}</textarea></label>
      <label class="wide">Profile picture<input id="account-photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
      ${me.photo?'<label class="wide clear-photo"><input type="checkbox" name="removePhoto">Remove photo</label>':""}`,
      async values=>{
        const file=$("#account-photo").files[0];
        const {removePhoto,...fields}=values;
        for(const key of Object.keys(fields)) fields[key]=fields[key].trim();
        if(!fields.name) throw Error("Enter your full name.");
        if(file) fields.photo=await squarePhoto(file);
        else if(removePhoto) fields.photo="";
        await saveEntity("users",auth.currentUser.uid,fields,"Profile updated");
      });
  }

  function changeEmail() {
    if(model().me.superAdmin) return;
    const user=auth.currentUser;
    if(model().me.role!=="admin" || !user?.email) return;
    open("Change sign-in email",`<p class="wide" translate="no">${esc(user.email)}</p>
      <label class="wide">New email<input name="email" type="email" autocomplete="off" required maxlength="254"></label>
      <label class="wide">Current password<input type="password" name="current" autocomplete="current-password" required></label>
      <p class="wide">Open the verification link in the new inbox, then sign in with your new email and existing password.</p>`,
      async ({email,current})=>{
        email=email.trim();
        if(email.toLowerCase()===user.email.toLowerCase()) throw Error("Enter a different email.");
        if(!await ask("Send a verification link to "+email+"?")) throw Error("Email unchanged.");
        try {
          await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,current));
          await verifyBeforeUpdateEmail(user,email);
        } catch(error) {
          throw Error(error.code==="auth/too-many-requests"?"Too many attempts. Wait a few minutes.":"Could not request the change. Check your current password, email and connection.");
        }
        await logEvent("Email verification requested",doc(db,"users",user.uid)).catch(()=>{});
        return "Check the new inbox for the verification link. Sign in again after verification.";
      });
  }

  async function numberRegisters(_id,patientsOnly=false){
    if(model().me.role!=="admin") return;
    const {data}=model();
    const patients=data.patients.filter(p=>!p.hospitalId).sort((a,b)=>
      String(a.registered||"").localeCompare(b.registered||"") ||
      (a.createdAt?.seconds||0)-(b.createdAt?.seconds||0) || a.id.localeCompare(b.id));
    if(patientsOnly && !patients.length) return;
    const visits=patientsOnly?[]:data.appointments.filter(v=>v.dayNumber==null).sort((a,b)=>
      (a.date+a.time).localeCompare(b.date+b.time)||a.id.localeCompare(b.id));
    if (!patients.length && !visits.length) return toast("All records are numbered.");
    if (!patientsOnly && !await ask(`Assign missing numbers to ${patients.length} patients and ${visits.length} appointments? Existing numbers will stay unchanged.`)) return;
    let failed=0;
    for(const p of patients) {
      try { await numberExisting("patients",p.id); }
      catch(error) {
        if(!patientsOnly) throw error;
        failed++;
        if(!auth.currentUser || navigator.onLine===false || error.code==="unavailable") break;
      }
    }
    if(patientsOnly) {
      if(failed) toast("Some patient IDs could not be assigned. Check the connection and Firestore rules, then retry in Settings.",true);
      return;
    }
    for(const a of visits) await numberExisting("appointments",a.id);
    toast("All records are numbered.");
  }

  function password() {
    if(model().me.superAdmin) return;
    open("Change password",`<label class="wide">Current password<input type="password" name="current" autocomplete="current-password" required></label>
      <label class="wide">New password<input name="next" type="password" autocomplete="new-password" minlength="10" required></label>
      <label class="wide">Confirm new password<input type="password" name="repeat" autocomplete="new-password" minlength="10" required></label>`,
      async ({current,next,repeat})=>{
        if(next!==repeat) throw Error("The new passwords do not match.");
        const user=auth.currentUser;
        const target=doc(db,"users",user.uid);
        try {
          await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,current));
          await updatePassword(user,next);
        } catch {
          logEvent("Password change",target,"failed").catch(()=>{});
          throw Error("Password change failed. Check your current password and connection.");
        }
        await logEvent("Password changed",target).catch(()=>toast("Password changed. Log unavailable.",true));
      });
  }

  function role(id) {
    const user = model().accounts.find(a=>a.id===id);
    if (!user || user.role==="admin") return;
    const roles = ["staff","receptionist","cashier","doctor","admin"];
    const doctors = model().data.doctors.filter(d=>!model().accounts.some(a=>a.id!==id && a.doctorId===d.id));
    open("Change role",`<p translate="no">${esc(user.name)}</p><label class="wide">Role<select name="role">
      ${roles.map(r=>`<option value="${r}" ${r===user.role?"selected":""}>${roleName(r)}</option>`).join("")}</select></label>
      <label class="wide">Doctor profile<select name="doctorId"><option value="">Choose…</option>
      ${doctors.map(d=>`<option translate="no" value="${esc(d.id)}" ${user.doctorId===d.id?"selected":""}>${esc(d.name)}</option>`).join("")}</select></label>`,
      async ({role,doctorId})=>{
        if (role==="doctor" && !doctorId) throw Error("Select a doctor profile.");
        if (role==="admin" && !await ask("Grant this account full administrative access?")) throw Error("Role unchanged.");
        await saveEntity("users",id,{role,doctorId:role==="doctor"?doctorId:""},"Role updated");
      });
    const sync=()=>$("#dialog [name=doctorId]").closest("label").hidden=$("#dialog [name=role]").value!=="doctor";
    $("#dialog [name=role]").onchange=sync;
    sync();
  }

  async function backfill() {
    const list = model().data.appointments.filter(a=>slotKey(a) && (!a.eventId ||
      find("patients",a.patientId)?.careVisits?.[a.id]!==a.doctorId));
    if(!list.length) return toast("No legacy reservations to sync.");
    if(!await ask("Reserve slots for existing appointments?")) return;
    let saved=0;
    for(const a of list) {
      try { await saveVisit(model(),a.id,{},"save",a); saved++; }
      catch { /* Conflicting legacy appointments must be corrected separately. */ }
    }
    toast(`${saved} / ${list.length} reservations synced`, saved!==list.length);
  }

  return {
    layout:id=>toggle("layout",id), archiveTab:id=>toggle("archiveTab",id),
    doctorEdit:id=>edit("doctors",id),book:id=>edit("appointments",null,{doctorId:id}),
    bookPatient:patientId=>edit("appointments",null,{patientId}),
    note:patientId=>edit("records",null,{patientId}),
    arrive:async id=>{if(await ask("Check in this patient now?")) await progress(id,"checkin");},
    card:id=>open("Staff only · Sign-in required",patientCard(find("patients",id))),
    prescription:id=>open("Prescription",prescription(find("records",id),model())),
    invoice:id=>open("Invoice",invoice(find("bills",id),model())),
    archive:async id=>{
      const archived=!find("patients",id).archived;
      if(await ask(archived?"Archive this patient? Existing records will be kept.":"Restore this patient?"))
        await saveEntity("patients",id,{archived},archived?"Archived":"Restored");
    },
    stock:id=>open("Adjust stock",`<p translate="no">${esc(find("medicines",id).name)}</p>
      <label class="wide">Quantity change (+/−)<input name="delta" type="number" required step="1"></label>`,
      ({delta})=>adjustStock(id,Number(delta))),
    priority:()=>open("Queue priority",`<label class="wide">Queue priority<select name="policy">
      <option value="first">Urgent cases first</option><option value="boost" ${model().policy==="boost"?"selected":""}>30-minute urgent boost</option></select></label>`,
      ({policy})=>saveEntity("settings","queue",{policy},"Queue priority updated",true)),
    ...Object.fromEntries(["urgent","call","consult","finish","cancelVisit"].map(k=>[k,id=>progress(id,k)])),
    checkin,role,password,rename,backfill,changeEmail,numberRegisters
  };
}
