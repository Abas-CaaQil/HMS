// Only presentation preferences are persisted. The interface vocabulary below
// never changes option values or translates free text from clinical records.
(() => {
  const root = document.documentElement;
  const get = key => { try { return localStorage.getItem("mhc-"+key); } catch { return null; } };
  const set = (key,value) => { try { localStorage.setItem("mhc-"+key,value); } catch { /* Private browsing */ } };
  root.lang = get("lang")==="so" ? "so" : "en";
  root.dataset.theme = get("theme")==="dark" ? "dark" : "light";
  const strings = {
    "Doctor availability":"Helitaanka dhakhaatiirta","Available":"La heli karo","Busy":"Mashquul","On break":"Nasasho","Away":"Ma joogo",
    "Install app":"Rakib abka","My dashboard":"Guudmarkayga","Edit layout":"Hagaaji muuqaalka","Reset layout":"Soo celi muuqaalka",
    "Compare periods":"Isbarbar dhig xilliyada","Selected":"La doortay","Compare with":"La barbar dhig","Days":"Maalmo","Months":"Bilo","Years":"Sanado",
    "No change":"Isma beddelin","Collections":"Lacagta la qabtay","Cancelled visits":"Booqashooyinka la joojiyey",
    "Message patient":"Farriin u dir bukaanka",
    "Coming Soon":"Dhawaan ayay imanaysaa","Launching in 2027":"Waxaa la bilaabayaa 2027","Back to dashboard":"Ku noqo guudmarka",
    "Dashboard":"Guudmar","Workspace":"Goobta shaqada","Patients":"Bukaannada","Doctors":"Dhakhaatiirta",
    "Appointments":"Ballamaha","My appointments":"Ballamahayga","Medical records":"Diiwaannada caafimaadka",
    "Directory":"Diiwaanka","Departments":"Waaxyaha","Inventory":"Kaydka","Patient queue":"Safka bukaannada",
    "Billing":"Biilasha","Reports":"Warbixinnada","Finance":"Maaliyadda","Administration":"Maamulka",
    "Settings":"Dejinta","Staff accounts":"Akoonnada shaqaalaha","Activity log":"Hawlgallada","Backup":"Kaydin",
    "Staff":"Shaqaale","Admin":"Maamule","Administrator":"Maamule","Super Admin":"Maamulaha guud","Sign-in details are protected.":"Xogta gelitaanka waa la ilaaliyey.","Doctor":"Dhakhtar","Receptionist":"Soo dhaweeye","Cashier":"Khasnaji",
    "Sign out":"Ka bax","Sign in":"Gal","Welcome back":"Soo dhawoow","Sign in to your staff account to continue.":"Gal akoonkaaga shaqaalaha si aad u sii waddo.",
    "Account role":"Doorka akoonka","Select your role":"Dooro doorkaaga","Email address":"Cinwaanka iimaylka",
    "Password":"Furaha sirta","Enter your password":"Geli furaha sirta","Forgot password?":"Ma illowday furaha?",
    "Show password":"Muuji furaha","Hide password":"Qari furaha","Signing in…":"Waa lagu gelinayaa…",
    "Automatic sign-out after 10 minutes of inactivity":"10 daqiiqo oo hawl la’aan ah kadib si toos ah ayaad uga baxaysaa",
    "Connected care.":"Daryeel isku xiran.","One team.":"Hal koox.","Mogadishu, Somalia":"Muqdisho, Soomaaliya",
    "Manage patients, appointments and billing in one shared workspace.":"Maamul bukaannada, ballamaha iyo biilasha hal meel.",
    "Incorrect email, password or role.":"Iimaylka, furaha ama doorka ayaa khaldan.",
    "You were signed out after 10 minutes of inactivity.":"10 daqiiqo oo hawl la’aan ah ka dib ayaa lagaa saaray.",
    "If this email has an account, a reset link was sent. Check spam too.":"Haddii iimaylkan akoon leeyahay, xiriirka beddelka furaha waa la diray.",
    "Could not send the reset email. Try again later.":"Iimaylka lama diri karin. Mar kale isku day.",
    "Type your email above, then click Forgot password.":"Marka hore geli iimaylka, kadib dooro Ma illowday furaha.",
    "Opening your workspace…":"Goobta shaqada waa la furayaa…","Loading records…":"Diiwaannada waa la soo rarayaa…",
    "Search workspace":"Raadi","Search patients, doctors or pages":"Raadi bukaanno, dhakhaatiir ama bogag",
    "Register patient":"Diiwaangeli bukaan","Book appointment":"Qabso ballan","Add medical record":"Ku dar diiwaan caafimaad",
    "Create bill":"Samee biil","Total patients":"Dhammaan bukaannada","Total doctors":"Dhammaan dhakhaatiirta",
    "Today's visits":"Booqashooyinka maanta","Pending overall":"Ballamaha sugaya","On duty today":"Maanta shaqaynaya","Total revenue":"Wadarta dakhliga",
    "Outstanding":"Baaqi","Patient activity":"Dhaqdhaqaaqa bukaannada","Daily totals":"Wadarta maalin kasta","New patients":"Bukaanno cusub",
    "Completed visits":"Booqashooyin dhammaaday","Only dated registrations are counted.":"Waxaa la tiriyey diiwaannada taariikhda leh.",
    "Live queue":"Safka hadda","Active visits":"Booqashooyin socda","Total appointments":"Wadarta ballamaha","Manage":"Maamul",
    "Upcoming appointments":"Ballamaha soo socda","View all":"Wada eeg","Appointment volume":"Tirada ballamaha",
    "Appointment status":"Xaaladda ballamaha","Next 7 days":"7 maalmood ee soo socda","Last 7 days":"7 maalmood ee la soo dhaafay",
    "Excludes cancelled appointments":"Kuma jiraan ballamaha la joojiyey","Revenue by payment method":"Dakhliga habka lacag-bixinta",
    "Patients by gender":"Bukaannada iyo jinsiga","Department activity":"Waxqabadka waaxyaha","Recent activity":"Hawlihii ugu dambeeyay",
    "Patient directory":"Diiwaanka bukaannada","Active patients":"Bukaannada firfircoon","Archived patients":"Bukaannada la kaydiyey",
    "Find patient details and review visit history.":"Raadi xogta bukaanka iyo taariikhda booqashooyinka.",
    "Doctor directory":"Diiwaanka dhakhaatiirta","Find clinicians by name, specialty or department.":"Ku raadi magac, takhasus ama waax.",
    "All specialties":"Dhammaan takhasusyada","Cards":"Kaarar","Table":"Jadwal","Profile":"Faahfaahin","Default hours":"Saacadaha caadiga ah",
    "On leave":"Fasax","Off today":"Maanta ma shaqaynayo","Experience unset":"Khibrad lama gelin","years":"sano",
    "Weekly availability":"Jadwalka toddobaadka","Years of experience":"Sannadaha khibradda",
    "Doctor photograph":"Sawirka dhakhtarka","Start time":"Bilowga","End time":"Dhammaadka","Slot duration":"Muddada ballanta",
    "Availability":"Helitaanka","On schedule":"Jadwalka shaqada","Available slots":"Waqtiyada bannaan","No slots on this day":"Maalintan waqti bannaan ma jiro",
    "Select a doctor to see open slots.":"Dooro dhakhtar si aad u aragto waqtiyada bannaan.","Choose time":"Dooro waqti",
    "Sun":"Axad","Mon":"Isn","Tue":"Tal","Wed":"Arb","Thu":"Kha","Fri":"Jim","Sat":"Sab",
    "Appointment schedule":"Jadwalka ballamaha","Browse visits by patient, doctor, date or status.":"Raadi bukaan, dhakhtar, taariikh ama xaalad.",
    "Scheduled":"La qorsheeyey","Cancelled":"La joojiyey","Completed":"Dhammaatay","All statuses":"Xaalad kasta",
    "Check in patient":"Geli safka","Today’s appointments":"Ballamaha maanta","Call next patient":"U yeer bukaanka xiga",
    "Active visits and today’s completed or cancelled check-ins.":"Booqashooyinka socda iyo kuwa maanta dhammaaday ama la joojiyey.",
    "Waiting":"Sugaya","Called":"Loo yeeray","In consultation":"Baaritaan ku jira","Call next":"U yeer","Patient flow":"Socodka bukaannada",
    "Urgent":"Degdeg","Urgent cases first":"Hormari xaaladaha degdegga ah","Mark urgent":"Degdeg ka dhig","Clear urgent":"Ka saar degdegga",
    "Start visit":"Bilow booqashada","Complete":"Dhammee","Queue updated":"Safka waa la cusboonaysiiyey","My queue":"Safkayga",
    "Position":"Booska","Check-in":"Soo gelid","Ward map":"Khariidadda qaybaha jiifka","Laboratory":"Shaybaarka","Pharmacy":"Farmashiyaha","Insurance":"Caymiska","Booking requests":"Codsiyada ballamaha","Operational alerts":"Ogeysiisyada shaqada","Available":"La heli karo","Cleaning":"Nadiifin","Occupied":"La isticmaalayo","Add bed":"Ku dar sariir","Request test":"Codso baaritaan","Show phone QR":"Tus QR-ka taleefanka","Scan with your phone":"Ku akhri taleefankaaga","Staff tools · sign-in required":"Qalabka shaqaalaha · Gelitaan ayaa loo baahan yahay","Print staff lookup card":"Daabac kaarka raadinta shaqaalaha","Medical history":"Taariikhda caafimaadka","No medical records available":"Diiwaanno caafimaad lama hayo","Visit timeline":"Taariikhda booqashooyinka","Patient ID":"Aqoonsiga bukaanka",
    "Patient ID card":"Kaarka bukaanka","Staff sign-in required":"Shaqaaluhu waa inay galaan","Print card":"Daabac kaarka",
    "Hospital departments":"Waaxyaha isbitaalka","Manage departments and their locations.":"Maamul waaxyaha iyo meelaha ay ku yaallaan.",
    "Ward map":"Khariidadda qaybaha jiifka","Laboratory":"Shaybaarka","Pharmacy":"Farmashiyaha","Insurance":"Caymiska","Booking requests":"Codsiyada ballamaha","Operational alerts":"Ogeysiisyada shaqada","Available":"La heli karo","Cleaning":"Nadiifin","Occupied":"La isticmaalayo","Add bed":"Ku dar sariir","Request test":"Codso baaritaan","Show phone QR":"Tus QR-ka taleefanka","Scan with your phone":"Ku akhri taleefankaaga","Staff tools · sign-in required":"Qalabka shaqaalaha · Gelitaan ayaa loo baahan yahay","Print staff lookup card":"Daabac kaarka raadinta shaqaalaha","Medical history":"Taariikhda caafimaadka","Review diagnoses and treatments by patient or clinician.":"Eeg baaritaannada iyo daawaynta bukaannada.",
    "Prescription":"Warqadda daawada","Print prescription":"Daabac warqadda daawada","Lab results":"Natiijooyinka shaybaarka",
    "Medicine inventory":"Kaydka daawooyinka","Review low stock and batches expiring within 30 days.":"Eeg kaydka yar iyo kuwa dhici doona 30 maalmood gudahood.",
    "Add medicine":"Ku dar daawo","Medicine":"Daawo","Stock":"Kayd","Batch":"Dufcad","Batches":"Dufcadaha","All batches":"Dhammaan dufcadaha",
    "Expiry":"Taariikhda dhicitaanka","Alerts":"Digniino","Low stock at":"Xadka kaydka yar","Low stock":"Kayd yar","Expires soon":"Dhawaan dhacaya",
    "Expired":"Dhacay","In stock":"Kaydka ku jira","Adjust stock":"Beddel kaydka","Quantity change (+/−)":"Tirada lagu darayo ama laga jarayo",
    "inventory batches need attention":"dufcadood ayaa u baahan hubin","Billing overview":"Guudmarka biilasha",
    "Track charges, record payments and print receipts.":"La soco kharashyada, diiwaangeli lacagaha oo daabac rasiidhada.",
    "Total billed":"Wadarta biilasha","Total received":"Lacagta la helay","Record payment":"Diiwaangeli lacag","Payment receipt":"Rasiidka lacagta",
    "Invoice":"Qaansheegad","Print invoice":"Daabac qaansheegad","Print receipt":"Daabac rasiidka","Paid":"La bixiyey","Partial":"Qayb la bixiyey",
    "Unpaid":"Lama bixin","Balance":"Baaqiga","Total":"Wadarta","Total (USD)":"Wadarta (USD)","Service":"Adeeg","All balances":"Dhammaan baaqiyada",
    "Amount":"Lacagta","Payment date":"Taariikhda bixinta","Method":"Habka","Cash":"Caddaan","Mobile money":"Lacagta moobilka","Card":"Kaar","Insurance":"Caymis",
    "Financial summary":"Warbixinta maaliyadda","Print report":"Daabac warbixinta","Received by payment method":"Lacagaha habka loo helay",
    "Appointments by status":"Ballamaha xaalad ahaan","Count":"Tirada","Visits":"Booqashooyin","From":"Laga bilaabo","To":"Ilaa","Reset":"Dib u celi","Apply":"Dhaqangeli",
    "Patient or service":"Bukaan ama adeeg","Invoice and appointment dates":"Taariikhaha biilasha iyo ballamaha",
    "Account settings":"Dejinta akoonka","Manage your profile and workspace preferences.":"Maamul akoonkaaga iyo doorashadaada.",
    "Profile and password":"Akoonka iyo furaha sirta","Preferences":"Doorashooyinka","Language":"Luqadda","Appearance":"Muuqaalka",
    "Dark mode":"Muuqaal madow","Light mode":"Muuqaal iftiin leh","Edit profile":"Beddel magaca","Change password":"Beddel furaha",
    "Current password":"Furaha hadda","New password":"Furaha cusub","Confirm new password":"Xaqiiji furaha cusub",
    "Queue priority":"Mudnaanta safka","Configure priority":"Deji mudnaanta","30-minute urgent boost":"Hormarin 30 daqiiqo ah",
    "Booking reservations":"Xajinta ballamaha","Sync reservations":"Isku xir ballamaha","Full name":"Magaca oo buuxa","Name":"Magac",
    "Age":"Da'da","Gender":"Jinsi","All genders":"Jinsi kasta","Male":"Lab","Female":"Dhedig","Phone":"Telefoon","Address":"Cinwaan",
    "Blood group":"Nooca dhiigga","Unknown":"Lama oga","Specialty":"Takhasus","Department":"Waax","Location":"Goobta",
    "Diagnosis":"Ogaanshaha cudurka","Treatment":"Daawaynta","Date":"Taariikh","Time":"Waqti","Reason":"Sabab","Patient":"Bukaan",
    "Status":"Xaalad","Actions":"Ficillo","Action":"Ficil","Record":"Diiwaan","Result":"Natiijo","User":"Isticmaale","Role":"Door","Email":"Iimayl",
    "Active":"Firfircoon","Archived":"Kaydsan","View patient":"Eeg bukaanka","Archive patient":"Kaydi bukaanka","Restore patient":"Soo celi bukaanka",
    "Add patient":"Ku dar bukaan","Add doctor":"Ku dar dhakhtar","Add department":"Ku dar waax","Add record":"Ku dar diiwaan","Add bill":"Ku dar biil",
    "Edit patient":"Beddel bukaanka","Edit doctor":"Beddel dhakhtarka","Edit record":"Beddel diiwaanka","Edit bill":"Beddel biilka",
    "Add appointment":"Ku dar ballan","Edit appointment":"Beddel ballanta","Edit medicine":"Beddel daawada","Edit department":"Beddel waaxda",
    "Save":"Kaydi","Saved":"La kaydiyey","Saving…":"Waa la kaydinayaa…","Failed":"Fashilmay","Cancel":"Ka noqo","Close":"Xir","Edit":"Beddel",
    "Choose…":"Dooro…","Delete":"Tirtir","Deleted":"La tirtiray","Confirm action":"Xaqiiji tallaabada","Confirm":"Xaqiiji","Try again":"Isku day mar kale",
    "Clear filters":"Tirtir shaandhaynta","Next page":"Bogga xiga","Previous page":"Bogga hore","No matching records":"Diiwaan lama helin",
    "No matches found":"Waxba lama helin","Try a different search or clear your filters.":"Wax kale raadi ama tirtir shaandhaynta.",
    "No upcoming appointments":"Ma jiraan ballamo soo socda","No check-ins yet":"Weli qof safka kuma jiro","No visits recorded":"Booqasho lama diiwaangelin",
    "Your role does not allow this action.":"Doorkaagu ma oggola tallaabadan.","This doctor already has an appointment at that time.":"Dhakhtarku waqtigan ballan ayuu leeyahay.",
    "Choose an available date and time.":"Dooro taariikh iyo waqti bannaan.","The new passwords do not match.":"Labada fure isma waafaqaan.",
    "Staff access":"Gelitaanka shaqaalaha","Manage staff logins and assigned roles.":"Maamul akoonnada iyo doorarka shaqaalaha.",
    "No staff login required":"Looma baahna gelitaanka shaqaalaha","Book an appointment":"Qabso ballan","Duties":"Waajibaadka","Add account":"Ku dar akoon",
    "Manage accounts, doctors, departments, reports and backups.":"Maamul akoonnada, dhakhaatiirta, waaxyaha, warbixinnada iyo kaydka.",
    "Review assigned patients, run consultations and write clinical notes.":"Eeg bukaannada laguu xilsaaray, baar oo qor xogta caafimaadka.",
    "Register patients, schedule appointments, manage check-ins and collect payments.":"Diiwaangeli bukaannada, qorshee ballamaha, maamul soo gelitaanka oo qaado lacagaha.",
    "Register patients, schedule appointments and manage check-ins.":"Diiwaangeli bukaannada, qorshee ballamaha oo maamul soo gelitaanka.",
    "Record payments, issue receipts and reconcile balances.":"Diiwaangeli lacagaha, bixi rasiidhada oo hubi xisaabaadka.",
    "All roles":"Dhammaan doorarka","Add staff login":"Ku dar akoon shaqaale","Change role":"Beddel doorka","Remove access":"Ka saar gelitaanka",
    "Create doctor login":"Samee akoon dhakhtar","Doctor profile":"Aqoonsiga dhakhtarka","Temporary password (8+ characters)":"Fure ku meelgaar ah (8 xaraf ama ka badan)",
    "Backup and restore":"Kaydi oo soo celi","Manage copies of your hospital records.":"Maamul nuqullada diiwaanka isbitaalka.",
    "Download records":"Soo dejiso diiwaannada","Download backup":"Soo dejiso kaydka","Restore from a backup":"Ka soo celi kaydka",
    "Choose JSON file":"Dooro fayl JSON ah","Training records":"Xog tijaabo ah","Import training records":"Geli xog tijaabo ah"
  };
  Object.assign(strings,{
    "Profile picture":"Sawirka astaanta","Uploaded photo":"Sawir la geliyey",
    "Select a portrait or upload a photo.":"Dooro sawir ama soo geli mid.",
    "Teal":"Cagaar badeed","Blue":"Buluug","Plum":"Buluug-guduud",
    "Could not load":"Lama soo dejin karin","Retrying…":"Dib ayaa la isugu dayayaa…",
    "Access denied. Ask an administrator to check your role and the published Firestore rules.":"Gelitaanka waa la diiday. Weydii maamulaha inuu hubiyo doorkaaga iyo xeerarka Firestore ee la daabacay.",
    "Sign in again to restore access.":"Mar kale gal si aad u hesho oggolaansho.",
    "Check your connection and try again.":"Hubi internetka oo isku day mar kale.",
    "The Firestore quota may be exhausted. Contact the administrator.":"Waxaa laga yaabaa in xadka isticmaalka Firestore la gaaray. La xiriir maamulaha.",
    "The request failed. Try again.":"Codsigu wuu fashilmay. Isku day mar kale.",
    "Queue priority unavailable":"Mudnaanta safka lama heli karo","Service unavailable":"Adeegga lama heli karo",
    "Compare the published rules with firestore.rules.":"Isbarbar dhig xeerarka la daabacay iyo firestore.rules.",
    "Open Firestore rules":"Fur xeerarka Firestore","Check-in order only":"Sida loo soo kala galay oo keliya",
    "Queue positions, calls and the board are paused until priority settings load.":"Boosaska safka, u yeerista iyo shaashaddu way hakad galayaan ilaa dejinta mudnaantu soo degto.",
    "Inventory unavailable. Backup paused.":"Kaydka daawada lama heli karo. Kaydinta xogta waa la hakiyey.",
    "Generated":"La diyaariyey","New password":"Furaha cusub","Alert":"Digniin",
    "No archived patients":"Ma jiraan bukaanno la kaydiyey","No check-ins yet":"Weli qof safka kuma jiro",
    "No appointments are ready for check-in today.":"Maanta ma jiraan ballamo diyaar u ah in safka la geliyo.",
    "Select an active patient.":"Dooro bukaan firfircoon.","This visit changed. Refresh the queue and try again.":"Booqashadan way is beddeshay. Dib u cusboonaysii safka.",
    "Cancel this visit and release its reservation?":"Ma joojinaysaa booqashada oo ma bannaynaysaa waqtiga?",
    "Archive this patient? Existing records will be kept.":"Ma kaydinaysaa bukaankan? Diiwaannadiisu way sii jirayaan.",
    "Restore this patient?":"Soo celi bukaankan?","End date must follow start date.":"Taariikhda dhammaadku waa inay ka dambaysaa bilowga.",
    "Payment is more than the balance.":"Lacagtu way ka badan tahay baaqiga.",
    "Choose a JPG, PNG or WebP under 5 MB.":"Dooro JPG, PNG ama WebP ka yar 5 MB.",
    "Select working days and valid hours.":"Dooro maalmaha shaqada iyo saacadaha saxda ah.",
    "Enter your full name.":"Geli magacaaga oo buuxa.","Password change failed. Check your current password and connection.":"Furaha lama beddelin. Hubi furaha iyo internetka.",
    "No legacy reservations to sync.":"Ma jiraan ballamo hore oo la isku xirayo.",
    "Reserve slots for existing appointments?":"Waqtiyada ballamaha hore ma la xajiyaa?",
    "Remove this person's access?":"Ka saar gelitaanka qofkan?","Import training records?":"Ma gelinaysaa xogta tijaabada ah?",
    "Restore this backup? Matching record IDs will be overwritten.":"Soo celi kaydkan? Diiwaannada aqoonsigoodu isku midka yahay waa la beddeli doonaa.",
    "Urgent visits move ahead by 30 minutes of waiting time.":"Booqashooyinka degdegga ah waxaa lagu hormariyaa 30 daqiiqo.",
    "Urgent visits are called before routine visits for the same doctor.":"Bukaanada degdegga ah ayaa laga hormariyaa kuwa kale ee isla dhakhtarka.",
    "Reserve slots for appointments created before this upgrade. Existing reservations stay in place.":"Xaji waqtiyada ballamaha hore. Kuwa hadda la xajiyey way sii jirayaan.",
    "Save all hospital records as a JSON file. Staff accounts are excluded.":"Kaydi diiwaannada isbitaalka oo dhan qaab JSON ah. Akoonnada shaqaalaha kuma jiraan.",
    "Matching IDs will be overwritten. All other entries will be kept.":"Diiwaannada isla aqoonsiga leh waa la beddelayaa. Inta kale way sii jiraysaa.",
    "Import practice records for staff training.":"Ku dar bukaanno, dhakhaatiir, ballamo, diiwaanno iyo biilal tijaabo ah.",
    "No payments yet":"Weli wax lacag ah lama bixin","Latest 100 events · EAT":"100-kii hawlood ee ugu dambeeyey · EAT",
    "Switch language":"Beddel luqadda","Toggle navigation":"Fur ama xir hagidda","Close menu":"Xir liiska",
    "Cancel visit":"Jooji booqashada","Unpaid bills":"Biilasha aan la bixin",
    "Includes partial payments":"Waxaa ku jira lacagaha qayb ahaan la bixiyey","Medical record":"Diiwaanka caafimaadka",
    "No activity yet":"Weli wax hawl ah ma jirto","No doctors yet":"Weli dhakhtar lama diiwaangelin"
  });
  Object.assign(strings,{
    "Staff portal":"Bogga shaqaalaha","All departments":"Dhammaan waaxyaha","My patients":"Bukaannadayda",
    "Offline. Records may be outdated. Reconnect to save changes.":"Internet ma jiro. Xogtu way duugoobi kartaa. Ku xirmo internetka si aad u kaydiso.",
    "Offline. Reconnect to continue.":"Internet ma jiro. Ku xirmo si aad u sii waddo.",
    "No connection. Check your internet and try again.":"Internet ma jiro. Hubi xiriirkaaga oo mar kale isku day.",
    "Too many attempts. Wait a few minutes.":"Isku dayo badan. Sug dhowr daqiiqo.",
    "Database blocked access. Contact the administrator.":"Gelitaanka xogta waa la diiday. La xiriir maamulaha.",
    "Today’s schedule":"Jadwalka maanta","Recent patients":"Bukaannadii ugu dambeeyey",
    "No dated registrations":"Ma jiro diiwaan taariikh leh","No visits today":"Maanta booqasho ma jirto",
    "Completed today":"Maanta dhammaaday","Today":"Maanta","Next opening":"Waqtiga xiga",
    "On shift and free":"Shaqada jooga oo bannaan","No openings in the next 60 days.":"60-ka maalmood ee soo socda waqti bannaan ma jiro.",
    "Billing history":"Taariikhda biilasha","Payments received":"Lacagaha la helay",
    "By payment date, including partial payments.":"Lacagaha oo dhan, oo ay ku jiraan qayb bixinnada, taariikhda la bixiyey.",
    "Check in":"Geli safka","Check in this patient now?":"Hadda bukaankan safka ma gelinaysaa?",
    "Queue board":"Shaashadda safka","Now serving":"Hadda loo adeegayo","Desk":"Miiska",
    "Waiting for the reception screen…":"Waxaa la sugayaa shaashadda soo dhaweynta…",
    "No tickets waiting":"Tigidh sugaya ma jiro","Watch for your appointment number.":"La soco lambarka ballantaada.",
    "Board display":"Muuqaalka shaashadda","Number only":"Lambarka oo keliya","Number and short name":"Lambar iyo magac gaaban","Appointment No.":"Lambarka ballanta",
    "Use the daily appointment number. Only show short names with patient permission. Priority can change the order.":"Isticmaal lambarka ballanta maalinlaha ah. Magacyada gaaban tus oo keliya marka bukaanku oggolaado. Mudnaantu way beddeli kartaa kala horreynta.",
    "Missing or duplicate appointment numbers. Ask Admin to check numbering in Settings.":"Lambarro ballan ayaa maqan ama isku mid ah. Weydii maamulka inuu hubiyo lambarrada.",
    "Scan patient ID":"Akhri aqoonsiga bukaanka","Choose image":"Dooro sawir","Start camera":"Fur kamaradda",
    "Scan an MHC card or select a QR image. Images stay on this device.":"Akhri kaarka MHC ama dooro sawirka QR. Sawirradu qalabkan ayay ku jiraan.",
    "Camera unavailable. Allow camera access on HTTPS or choose an image.":"Kamaraddu ma shaqaynayso. U oggolow bogga HTTPS ama dooro sawir.",
    "This is not an ID card for this site.":"Kaarkani boggan uma shaqeeyo.",
    "No QR code found. Try a clearer image.":"QR lama helin. Isku day sawir ka cad.",
    "Could not read the image.":"Sawirka lama akhrin karo.","Patient no longer available.":"Xogta bukaanka lama heli karo.",
    "Select an assigned patient.":"Dooro bukaan laguu xilsaaray.","Enter a valid payment.":"Geli lacag sax ah.",
    "Payment is more than the balance.":"Lacagtu way ka badan tahay baaqiga.",
    "Care team updated":"Kooxda daryeelka waa la cusboonaysiiyey","Sun":"Axd","Mon":"Isn","Tue":"Tal","Wed":"Arb","Thu":"Kha","Fri":"Jim","Sat":"Sab",
    "Experience unset":"Khibrad lama gelin","Camera preview":"Muuqaalka kamaradda",
    "This browser cannot open the queue board.":"Birawsarkan ma furi karo shaashadda safka.",
    "Select working days and valid hours.":"Dooro maalmaha iyo saacadaha shaqada oo sax ah.",
    "The queue has changed. Check the next patient.":"Safku wuu is beddelay. Hubi bukaanka xiga.",
    "This doctor is already serving another patient.":"Dhakhtarkan wuxuu hadda u adeegayaa bukaan kale.",
    "Training records included":"Xog tijaabo ah ayaa ku jirta",
    "This entry is no longer available.":"Diiwaankan lama heli karo.",
    "Enter a non-zero adjustment that leaves stock at zero or more.":"Geli tiro aan eber ahayn oo kaydka ka dhigaysa eber ama ka badan.",
    "Stock and threshold must be whole numbers of zero or more.":"Kaydka iyo xadku waa inay ahaadaan tiro dhan oo eber ah ama ka badan."
  });
  Object.assign(strings,{
    "All patients":"Dhammaan bukaannada","Inactive":"Aan firfircoonayn","Degree":"Shahaado","University":"Jaamacad",
    "Nationality":"Jinsiyad","Languages":"Luuqadaha","Professional biography":"Taariikhda xirfadda",
    "Training profile":"Faahfaahin tijaabo ah","Job title":"Magaca shaqada","About me":"Warbixin kooban",
    "Change sign-in email":"Beddel iimaylka gelitaanka","New email":"Iimaylka cusub","Remove photo":"Ka saar sawirka",
    "Open the verification link in the new inbox, then sign in with your new email and existing password.":"Fur xiriiriyaha xaqiijinta ee iimaylka cusub, ka dibna ku gal iimaylka cusub iyo furahaaga hadda.",
    "Check the new inbox for the verification link. Sign in again after verification.":"Ka eeg iimaylka cusub xiriiriyaha xaqiijinta. Mar kale gal markaad xaqiijiso.",
    "Check the age and years of experience.":"Hubi da’da iyo sannadaha khibradda.",
    "Hospital IDs":"Aqoonsiyada isbitaalka","Assign missing numbers":"Sii lambarrada maqan","records without numbers":"diiwaan oo aan lambar lahayn",
    "Call":"Wac","Verified for calls and WhatsApp":"Loo xaqiijiyey wicitaannada iyo WhatsApp",
    "Pending ID":"Aqoonsi sugaya","Assigned on save":"La siinayo marka la kaydiyo","Pending number":"Lambar sugaya",
    "Appointment number assigned on save":"Lambarka ballanta waxaa la siinayaa marka la kaydiyo",
    "Patient name":"Magaca bukaanka","Queue date":"Taariikhda safka","Appointment time":"Waqtiga ballanta",
    "Emergency":"Xaalad degdeg ah","Clear emergency":"Ka saar mudnaanta degdegga ah","Registered":"La diiwaangeliyey",
    "Care team":"Kooxda daryeelka","Newest date":"Taariikhda ugu dambaysa","Earliest date":"Taariikhda ugu horraysa",
    "Daily number":"Lambarka maalinta","Training workspace · Read only":"Tusaale la akhrin karo · Xog tijaabo ah",
    "Exit preview":"Ka bax tijaabada","Explore the workspace":"Eeg tusaalaha isbitaalka",
    "Now serving":"Hadda la qaabilayo","All records are numbered.":"Diiwaannada oo dhan waxay leeyihiin lambar."
  });
  Object.assign(strings,{
    "Add missing doctors":"Ku dar dhakhaatiirta maqan",
    "All eight doctors are already in the directory.":"Dhammaan siddeedda dhakhtar way ku jiraan diiwaanka.",
    "Add missing profiles from the eight-doctor directory? Existing profiles will be kept.":"Ma ku darnaa dhakhaatiirta maqan? Xogta hore waa la ilaalinayaa.",
    "Could not add doctors. Retry from Doctors.":"Dhakhaatiirta lama darin. Mar kale ka isku day bogga dhakhaatiirta."
  });
  const translate = value => {
    if (root.lang !== "so") return value;
    const key = value.trim();
    if (Object.hasOwn(strings,key)) return value.replace(key,strings[key]);
    if (/^Good (morning|afternoon|evening), /.test(key))
      return value.replace(/^Good morning,/,"Subax wanaagsan,").replace(/^Good afternoon,/,"Galab wanaagsan,").replace(/^Good evening,/,"Fiid wanaagsan,");
    const nouns = {patients:"bukaanno",doctors:"dhakhaatiir",appointments:"ballamo",departments:"waaxyo",
      "medical records":"diiwaanno caafimaad",medicines:"daawooyin",bills:"biilal","staff accounts":"akoonno shaqaale"};
    for (const [en,so] of Object.entries(nouns)) {
      if (key==="Search "+en) return "Raadi "+so;
      if (key==="No "+en+" yet") return "Weli ma jiraan "+so;
    }
    return value;
  };
  window.mhcText = translate;
  function localize(node) {
    const el=node.nodeType===3?node.parentElement:node;
    if(!el || el.closest('script,style,svg,[translate="no"],textarea,.notes,.avatar,#who strong')) return;
    if(node.nodeType===3) {
      if(el.matches("td,dd") || el.closest(".clinical-note span")) return;
      const next=translate(node.data);
      if(next!==node.data) node.data=next;
      return;
    }
    if(el.tagName==="OPTION" && !el.hasAttribute("value")) el.value=el.textContent;
    for(const attr of ["placeholder","aria-label","data-label","title"]) {
      if(!el.hasAttribute(attr)) continue;
      const prev=el.getAttribute(attr), next=translate(prev);
      if(next!==prev) el.setAttribute(attr,next);
    }
    for(const child of el.childNodes) localize(child);
  }
  function themeControls(){
    const dark=root.dataset.theme==="dark";
    for(const b of document.querySelectorAll('[data-pref="theme"]')) {
      const title=translate(dark?"Light mode":"Dark mode");
      b.title=title;
      b.setAttribute("aria-label",title);
      if(b.classList.contains("icon")) b.innerHTML=dark?'<i data-lucide="sun"></i>':'<i data-lucide="moon"></i>';
      else b.textContent=title;
    }
    window.lucide?.createIcons();
  }
  document.addEventListener("click",e=>{
    const key=e.target.closest("[data-pref]")?.dataset.pref;
    if(key==="theme"){
      root.dataset.theme=root.dataset.theme==="dark"?"light":"dark";
      set("theme",root.dataset.theme);
      themeControls();
    }
    if(key==="language"){set("lang",root.lang==="so"?"en":"so");location.reload();}
  });
  document.addEventListener("DOMContentLoaded",()=>{
    const toggle=document.querySelector(".language span");
    if(toggle) toggle.textContent=root.lang==="so"?"EN":"SO";
    themeControls();
    if(root.lang==="so"){
      localize(document.body);
      new MutationObserver(changes=>{
        for(const change of changes) {
          if(change.type==="characterData") localize(change.target);
          else for(const node of change.addedNodes) if(node.nodeType===1 || node.nodeType===3) localize(node);
        }
      }).observe(document.body,{subtree:true,childList:true,characterData:true});
    }
  });
})();
