import { ROLES, roleGroup, duties } from "./schema.js";
import { auth,db } from "./firebase.js";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword, verifyBeforeUpdateEmail } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { $, esc, roleName, action } from "./ui.js";
import { slotKey, queueOrder, schedule, validDuration } from "./domain.js";
import { saveVisit, saveEntity, adjustStock, logEvent, numberExisting } from "./operations.js";
import { queueOptions } from "./workspace.js";
import { patientCard, prescription, invoice, squarePhoto } from "./care.js";

export function workspaceActions({addAccount,loginFields,model,find,open,ask,edit,toast,updateRows}) {
  function toggle(name,id) {
    document.querySelectorAll(`[data-act="${name}"]`).forEach(b=>b.setAttribute("aria-pressed", b.dataset.id===id));
    updateRows();
  }

  // Re-rendering the queue replaces its buttons while a write is pending.
  // Keep the lock on the visit so replacement buttons cannot submit a stale action.
  const changing=new Set();
  async function progress(id,command) {
    if(changing.has(id))throw Error("This visit is being updated. Wait for the queue to refresh.");
    changing.add(id);
    try { return await updateVisit(id,command); }
    finally { changing.delete(id); }
  }
  async function updateVisit(id,command) {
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
    const controls=[...document.querySelectorAll("button[data-id][data-act]:enabled")].filter(b=>
      b.dataset.id===id && ["urgent","call","consult","finish","cancelVisit","arrive"].includes(b.dataset.act));
    for(const b of controls)b.disabled=true;
    try { await saveVisit(context,id,{},command,row); }
    finally { for(const b of controls)if(b.isConnected)b.disabled=false; }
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
    if(model().me.hospitalSuper) return;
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
          await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,current)).catch(async e=>(await import("./second-factor.js")).challenge(auth,e));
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
    if(model().me.hospitalSuper) return;
    open("Change password",`<label class="wide">Current password<input type="password" name="current" autocomplete="current-password" required></label>
      <label class="wide">New password<input name="next" type="password" autocomplete="new-password" minlength="10" required></label>
      <label class="wide">Confirm new password<input type="password" name="repeat" autocomplete="new-password" minlength="10" required></label>`,
      async ({current,next,repeat})=>{
        if(next!==repeat) throw Error("The new passwords do not match.");
        const user=auth.currentUser;
        const target=doc(db,"users",user.uid);
        try {
          await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,current)).catch(async e=>(await import("./second-factor.js")).challenge(auth,e));
          await updatePassword(user,next);
        } catch {
          logEvent("Password change",target,"failed").catch(()=>{});
          throw Error("Password change failed. Check your current password and connection.");
        }
        await logEvent("Password changed",target).catch(()=>toast("Password changed. Log unavailable.",true));
      });
  }

  function accountForm(id,initial="staff") {
    const {me,accounts,data}=model();
    if(me.role!=="admin") return;
    const user=id && accounts.find(a=>a.id===id);
    if(id && (!user || user.role==="admin")) return;
    const choices=user ? ROLES.filter(r=>r!=='admin') : initial==="admin" && me.hospitalSuper ? ["admin"] : initial==="doctor" ? ["doctor"] : ["staff","cashier"];
    const selected=user ? roleGroup(user.role) : initial;
    const doctors=data.doctors.filter(d=>!accounts.some(a=>a.id!==id && a.doctorId===d.id));
    open(user?"Change role":initial==="admin"?"Create hospital admin":initial==="doctor"?"Create doctor login":"Add staff login",`
      ${user?`<p class="wide" translate="no">${esc(user.name)}</p>`:""}
      <label class="wide">Role<select name="role" required>
      ${choices.map(r=>`<option value="${r}" ${r===selected?"selected":""}>${roleName(r)}</option>`).join("")}</select></label>
      <small class="wide" data-duties aria-live="polite"></small>
      <label class="wide">Doctor profile<select name="doctorId" required><option value="">Choose…</option>
      ${doctors.map(d=>`<option translate="no" value="${esc(d.id)}" ${user?.doctorId===d.id?"selected":""}>${esc(d.name)}</option>`).join("")}</select></label>
      ${user?"":`<label class="wide">Full name<input name="name" required></label>${loginFields}`}`,
      async ({role,doctorId,name,email,password})=>{
        if(!choices.includes(role) || model().me.role!=="admin") throw Error("Role unchanged.");
        const doctor=role==="doctor" && doctors.find(d=>d.id===doctorId);
        if(role==="doctor" && !doctor) throw Error("Select a doctor profile.");
        if(doctor && model().accounts.some(a=>a.id!==id && a.doctorId===doctorId)) throw Error("This doctor already has a login.");
        if(role==="admin" && !await ask("Grant this account full administrative access?")) throw Error("Role unchanged.");

        const profile={role,doctorId:doctor?doctorId:""};
        if(user) return saveEntity("users",id,profile,"Role updated");
        const fullName=doctor?doctor.name:name.trim();
        if(!fullName) throw Error("Enter the name.");
        return addAccount(email,password,{...profile,name:fullName});
      });
    const form=$("#dialog form");
    const sync=()=>{
      const role=form.elements.role.value;
      form.querySelector("[data-duties]").textContent=duties[role];
      for(const key of ["name","doctorId"]) {
        const field=form.elements.namedItem(key);
        if(field) field.closest("label").hidden=field.disabled=(key==="doctorId")!==(role==="doctor");
      }
    };
    form.elements.role.onchange=sync;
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
    consultationLength:()=>{
      const {me,data}=model();
      const doctor=data.doctors.find(d=>d.id===me.doctorId);
      if(me.role!=="doctor" || !doctor)return;
      const current=schedule(doctor);
      open("Consultation duration",`<label class="wide">Minutes per patient<input type="number" min="5" max="120" required name="minutes" value="${current.interval}"></label>
        <p class="wide">A five-minute break follows each visit. Existing appointments keep their original duration.</p>`,
        async ({minutes})=>{
          const interval=Number(minutes);
          if(!validDuration(interval))throw Error("Choose 5 to 120 minutes.");
          await saveEntity("doctors",doctor.id,{schedule:{...current,interval}},"Consultation duration changed");
        });
    },
    authenticator:async()=>{const {enroll}=await import("./second-factor.js");return enroll(auth.currentUser,open,esc);},
    hospitalAdmin:()=>{if(model().me.hospitalSuper)accountForm(null,"admin");},account:()=>accountForm(null,"doctor"),staff:()=>accountForm(null),role:id=>accountForm(id),
    checkin,password,rename,backfill,changeEmail,numberRegisters
  };
}
