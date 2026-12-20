// Run only against a dedicated loopback Firestore emulator. Auth is simulated.
// The browser cannot reach the configured Firebase project, even on a bad route.
import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";
import { createServer } from "node:http";

const tools=process.env.MHC_TOOLS || join(process.cwd(),"tests");
const require=createRequire(join(tools,"package.json"));
const {chromium}=require(process.env.MHC_PLAYWRIGHT || "playwright-core");
const output=join(tools,"previews");
await mkdir(output,{recursive:true});
const project="demo-mhc-browser", endpoint="http://127.0.0.1:8971";
const emulator=endpoint+"/emulator/v1/projects/"+project;
const rules=await readFile("firestore.rules","utf8");
async function installRules(content) {
  const setup=await fetch(emulator+":securityRules",{method:"PUT",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({rules:{files:[{name:"firestore.rules",content}]}})});
  assert.equal(setup.status,200,await setup.text());
}
await installRules(rules);
assert.equal((await fetch(emulator+"/databases/(default)/documents",{method:"DELETE"})).ok,true);
for(const role of ["admin","doctor","staff","cashier"]) {
  const fields={name:{stringValue:"Demo "+role},role:{stringValue:role}};
  if(role==="doctor") fields.doctorId={stringValue:process.argv.includes("--booking")?"testdoctor":"doc1"};
  // The emulator's local fixture identity is used only to seed the three profiles.
  const url=endpoint+"/v1/projects/"+project+"/databases/(default)/documents/users/"+role;
  const seeded=await fetch(url,{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer owner"},body:JSON.stringify({fields})});
  assert.equal(seeded.status,200,await seeded.text());
}
const sdk="https://www.gstatic.com/firebasejs/10.12.2/";
// Serve the intercepted app under the emulator origin so the SDK's streaming
// requests stay same-origin even when Playwright intercepts all other routes.
const origin=endpoint+"/";
const widths=[320,375,430,768,1024,1440];
const browser=await chromium.launch({headless:true,executablePath:process.env.MHC_BROWSER,timeout:90000});
let page;
const errors=[],overflows=[];
async function offlineCheck() {
  // Use a fresh origin under a subdirectory, like a GitHub Pages project.
  const server=createServer(async(req,res)=>{
    const file=new URL(req.url,"http://localhost").pathname.slice("/cluster/".length);
    if (!req.url.startsWith("/cluster/") || file.includes("..") ||
        !/^(sw\.js|offline\.html|(?:assets|images|css|js)\/[\w.-]+)$/.test(file)) {
      res.writeHead(404).end(); return;
    }
    try {
      const data=await readFile(file);
      const types={js:"application/javascript",css:"text/css",html:"text/html",webp:"image/webp",woff2:"font/woff2"};
      res.writeHead(200,{"Content-Type":types[file.split(".").pop()]||"application/octet-stream"}).end(data);
    } catch {res.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const ctx=await browser.newContext();
  try {
    const p=await ctx.newPage(), url=`http://127.0.0.1:${server.address().port}/cluster/`;
    await p.goto(url+"offline.html");
    await p.evaluate(()=>navigator.serviceWorker.register("./sw.js").then(()=>true));
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:30000});
    const cache=await p.evaluate(async()=>{
      const files=await (await caches.open((await caches.keys())[0])).keys();
      return files.map(f=>f.url);
    });
    assert.ok(cache.includes(url+"offline.html"));
    assert.ok(cache.every(link=>link.startsWith(url) && (!new URL(link).search || /^\?v=\d+$/.test(new URL(link).search)) &&
      !/firebase\.js|app\.html|board\.html|index\.html/.test(link)));
    // The worker has a separate network context. Stop the loopback origin too
    // so it gets a genuine connection failure instead of a synthetic HTTP 404.
    server.close();
    server.closeAllConnections();
    await ctx.setOffline(true);
    const fallback=await p.goto(url+"app.html#patient/fictional");
    assert.ok(fallback.fromServiceWorker());
    assert.equal(fallback.status(),200);
    assert.match(await p.innerText("body"),/Reconnect to open patient records/);
    console.log("OK public shell cache and offline fallback under subpath");
  } finally {await ctx.close();if(server.listening) server.close();}
}
async function workspace(role, entry="app.html") {
  const ctx=await browser.newContext({viewport:{width:1440,height:960},serviceWorkers:"block"});
  ctx.setDefaultTimeout(60000);
  ctx.on("page",p=>p.on("pageerror",e=>errors.push(e.message)));
  const auth=`export const onAuthStateChanged=(auth,cb)=>{auth.notify=cb;queueMicrotask(()=>cb(auth.currentUser));},
    signOut=async auth=>{auth.currentUser=null;auth.notify?.(null);},createUserWithEmailAndPassword=async(auth,email)=>({user:{uid:"sample-colleague",email}}),deleteUser=()=>{},setPersistence=async()=>{},
    inMemoryPersistence={},EmailAuthProvider={credential:(email,pw)=>({email,pw})},
    reauthenticateWithCredential=async(user,c)=>{if(c.email!==user.email||c.pw!=="example-only")throw Error("denied");},
    verifyBeforeUpdateEmail=async(user,mail)=>{window.mockVerification=mail;},updatePassword=async()=>{window.mockChanged=true;},
    signInWithEmailAndPassword=async()=>{throw new Error("test")},sendEmailVerification=()=>{},sendPasswordResetEmail=()=>{},getMultiFactorResolver=()=>{},TotpMultiFactorGenerator={},multiFactor=()=>({}),browserSessionPersistence={};`;
  const db=`import {initializeApp} from "${sdk}firebase-app.js";
    import {initializeFirestore,connectFirestoreEmulator,doc} from "${sdk}firebase-firestore.js";
    const app=initializeApp({projectId:"${project}",apiKey:"demo",appId:"demo"});
    export const db=initializeFirestore(app,{experimentalForceLongPolling:true}), configured=true, signupAuth={},auth={currentUser:location.pathname.endsWith("/staff.html")?null:${role?JSON.stringify({uid:role,email:role+"@demo.invalid"}):"null"}};
    export const root=db,tenant=null,suffix="",facility={id:"mhc",name:"Mogadishu Health Cluster"},membership=async user=>doc(db,"users",user.uid);
    connectFirestoreEmulator(db,"127.0.0.1",8971,{mockUserToken:{sub:"${role || "visitor"}"}});`;
  await ctx.route(url=>!url.pathname.startsWith("/google.firestore.") && !url.pathname.startsWith("/v1/"),async route=>{
    const url=route.request().url();
    const script=body=>route.fulfill({contentType:"application/javascript",headers:{"Access-Control-Allow-Origin":"*"},body});
    if(url===origin+"js/firebase.js")return script(db);
    if(url===sdk+"firebase-auth.js") return script(auth);
    if([sdk+"firebase-app.js",sdk+"firebase-firestore.js"].includes(url))
      return script(await readFile(join(tools,url.slice(sdk.length)),"utf8"));
    const file=new URL(url).pathname.slice(1);
    if(url.startsWith(origin) && /^(?:(?:css|js|assets|images)\/)?[\w.-]+$/.test(file) && !file.includes(".."))
      return route.fulfill({path:join(process.cwd(),file)});
    return route.abort();
  });
  const p=await ctx.newPage();
  p.on("requestfailed",r=>{if(r.failure()?.errorText!=="net::ERR_ABORTED") console.log("Network",new URL(r.url()).pathname,r.failure()?.errorText);});
  p.on("response",r=>{if(r.status()>=400) console.log("Response",new URL(r.url()).pathname,r.status());});
  p.on("console",m=>{if(m.type()==="error") console.log(m.text().slice(0,200));});
  await p.goto(origin+entry);
  if(role) await p.waitForSelector("#main[data-view]");
  return p;
}

const click=async selector=>page.locator(selector).first().click();
const action=async name=>click('[data-act="'+name+'"]');
const go=async view=>{
  await page.evaluate(v=>location.hash=v,view);
  await page.waitForSelector('#main[data-view="'+view+'"]');
};
const snap=async name=>page.screenshot({path:join(output,name+".png"),animations:"disabled"});
async function checkPhoneQR(id,name) {
  await page.click('#list [data-act="sharePatient"][data-id="'+id+'"]');
  await page.click('#confirm [value="yes"]');
  const shot=await page.locator('#dialog .qr').screenshot();
  const address=await page.evaluate(async encoded=>{
    const image=new Image();
    image.src="data:image/png;base64,"+encoded;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=image.width;canvas.height=image.height;
    const context=canvas.getContext('2d');
    context.drawImage(image,0,0);
    return window.jsQR(context.getImageData(0,0,image.width,image.height).data,image.width,image.height)?.data;
  },shot.toString("base64"));
  const site="https://abas-caaqil.github.io/HMS/";
  assert.ok(address?.startsWith(site+"patient.html#"));
  const phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,serviceWorkers:"block"});
  const reads=[];
  await phone.route("**/*",async route=>{
    const url=route.request().url();
    const prefix="https://firestore.googleapis.com/v1/projects/hospital-e5/databases/(default)/documents/patientShares/";
    if(url.startsWith(prefix)){
      reads.push(url);
      const result=await fetch(endpoint+"/v1/projects/"+project+"/databases/(default)/documents/patientShares/"+url.slice(prefix.length));
      return route.fulfill({status:result.status,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:await result.text()});
    }
    if(url.startsWith(site)&&/^(patient\.html|js\/[\w.-]+|assets\/[\w.-]+)$/.test(url.slice(site.length)))
      return route.fulfill({path:join(process.cwd(),url.slice(site.length))});
    return route.abort();
  });
  const mobile=await phone.newPage();
  mobile.setDefaultTimeout(12000);
  await mobile.goto(address);
  await mobile.waitForSelector("#view:enabled");
  assert.equal(reads.length,0);
  assert.equal(mobile.url(),site+"patient.html");
  await mobile.click("#view");
  await mobile.waitForSelector("dl");
  assert.ok((await mobile.innerText("main")).includes(name));
  assert.equal(reads.length,1);
  await page.click("#revoke-share");
  await page.waitForSelector("#share-note:has-text('QR access ended')");
  await mobile.goto(address);
  await mobile.click("#view");
  await mobile.waitForSelector("main:has-text('unavailable')");
  await phone.close();
  await page.keyboard.press("Escape");
  console.log("OK desktop QR to independent phone browser, no login, then revoked");
}
async function responsive(area){
  for(const width of widths){
    await page.setViewportSize({width,height:width>1000?960:810});
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      await Promise.allSettled(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished));
    });
    const failures=await page.evaluate(()=>{
      const overflow=[];
      const root=document.documentElement;
      if(root.scrollWidth>innerWidth+1)overflow.push("page:"+root.scrollWidth);
      for (const el of document.querySelectorAll(".doctor-card, .hero, .chart, .stat, .day-row, .topbar, .dialog-body, dialog[open], .signin, .panel, .switcher")) {
        if(el.clientWidth && el.scrollWidth>el.clientWidth+2) overflow.push(el.className+":"+(el.scrollWidth-el.clientWidth));
      }
      return overflow;
    });
    if(failures.length) overflows.push({area,width,failures});
    if (area==="portrait-picker") {
      const sizes=await page.locator(".portrait-options img").evaluateAll(images=>images.map(i=>i.clientWidth));
      assert.equal(sizes.length,8);
      assert.ok(Math.min(...sizes)>0 && Math.max(...sizes)-Math.min(...sizes)<=1,"Portrait widths at "+width+": "+sizes);
    }
    if(width===320 || (width===1440 && ["dashboard","doctors","queue","slots","login"].includes(area))) await snap(area+width);
  }
}
async function portraitChecks() {
  const sky='.doctor-card:has([data-act="profile"][data-id="doc2"])';
  const edit=()=>click(sky+' [data-act="doctorEdit"]');
  const save=async()=>{
    await click("#dialog menu .primary");
    await page.waitForSelector("#dialog",{state:"hidden"});
  };
  await page.waitForFunction(()=>[...document.querySelectorAll(".doctor-card .portrait")].every(i=>i.naturalWidth>0));
  const photos=await page.locator(".doctor-card img.ai-portrait").evaluateAll(images=>images.map(i=>i.getAttribute("src")).sort());
  assert.equal(photos.length,8);
  assert.equal(photos.filter(p=>p.endsWith("doctor-sky.webp")).length,1);
  assert.equal(await page.locator(sky+" h3").innerText(),"Dr. Abas CaaQil");
  assert.ok(await page.locator(sky+' img[src$="doctor-sky.webp"]').isVisible());
  await page.mouse.move(0,0);
  await snap("doctor-portraits");
  assert.ok(await page.evaluate(async()=>{
    const {portrait}=await import("./js/care.js");
    const legacy={name:"Example",id:"existing-without-photo"};
    return portrait(legacy).includes("ai-portrait") && portrait(legacy)===portrait({...legacy,name:"Renamed"});
  }));
  await click('[data-act="layout"][data-id="table"]');
  assert.equal(await page.locator("#list td img.portrait").count(),8);
  await click('[data-act="layout"][data-id="cards"]');
  await action("find");
  await page.fill("#lookup","Abas CaaQil");
  await page.waitForSelector('#matches img[src$="doctor-sky.webp"]');
  await action("dismiss");
  await page.waitForSelector("#finder",{state:"hidden"});
  await edit();
  await responsive("portrait-picker");
  assert.ok(await page.isChecked('.portrait-options [value="2"]'));
  await page.setInputFiles("#photo",join(process.cwd(),"images/doctor-teal.webp"));
  await save();
  await page.waitForSelector(sky+' img[src^="data:image/jpeg"]');
  await edit();
  await page.check('.portrait-options [value="2"]');
  await save();
  await page.waitForSelector(sky+' img[src$="doctor-sky.webp"]');
  await edit();
  assert.equal(await page.locator('.portrait-options [value="uploaded"]').count(),1);
  assert.ok(await page.isChecked('.portrait-options [value="2"]'));
  await page.keyboard.press("Escape");
  console.log("OK AI portraits, missing photos, table, search, upload, selection and saved photo preservation");
}
async function serviceRecovery() {
  // Reproduce the failure with the optional collections absent from the rules.
  const limited=rules.replace(/match \/(activity|medicines|settings)\//g,"match /disabled_$1/");
  await installRules(limited);
  try {
    page=await workspace("admin");
    await page.waitForFunction(()=>document.querySelectorAll("#service-errors li").length===3);
    const text=await page.innerText("#setup-hint");
    for(const label of ["Inventory","Activity log","Queue priority","permission-denied"])
      assert.ok(text.includes(label),text);
    assert.ok(await page.locator(".metrics").isVisible());
    await go("activity");
    assert.match(await page.innerText("#main"),/Service unavailable/);
    await go("settings");
    assert.ok(await page.locator('[data-act="rename"]').isVisible());
    assert.equal(await page.locator('[data-act="priority"]').count(),0);
    await action("rename");
    await page.fill("#dialog [name=name]","Unsaved test");
    await installRules(rules);
    await page.keyboard.press("Escape");
    await page.evaluate(()=>window.sameWorkspace=true);
    await action("retryServices");
    await page.waitForSelector("#setup-hint",{state:"hidden"});
    assert.ok(await page.evaluate(()=>window.sameWorkspace));
    await page.waitForSelector('[data-act="priority"]');
    await go("medicines");
    await page.waitForSelector(".coming-soon");
    await go("activity");
    assert.match(await page.innerText("#main"),/No activity yet/);
    console.log("OK denied services named, access restored in place, empty collections allowed");
    await page.context().close();
    await installRules(rules.replace("match /settings/queue","match /disabled_settings/queue"));
    page=await workspace("admin","app.html#queue");
    await page.waitForSelector("#setup-hint:not([hidden])");
    assert.equal(await page.locator("#service-errors li").count(),1);
    assert.match(await page.innerText("#setup-hint"),/settings\/queue/);
    assert.ok(await page.locator('[data-act="checkin"]').isVisible());
    assert.equal(await page.locator('[data-act="board"]').count(),0);
    assert.match(await page.innerText("#main"),/Check-in order only/);
    await installRules(rules);
    await action("retryServices");
    await page.waitForSelector('[data-act="board"]');
    assert.ok(await page.locator("#setup-hint").isHidden());
    console.log("OK admin queue policy permission denied, retry and default read");
  } finally {
    await page?.context().close();
    await installRules(rules);
  }
}
try {
  if(process.argv.includes("--offline")){await offlineCheck();await browser.close();process.exit(0);}
  if(process.argv.includes("--journey")||process.argv.includes("--access")||process.argv.includes("--links")){
    const {runJourney}=await import((await import("node:url")).pathToFileURL(join(process.cwd(),"tests/journey.mjs")));
    await runJourney({workspace,errors,origin,endpoint,project,checkPhoneQR,focus:p=>{page=p;}});
    await browser.close();process.exit(0);
  }
  if(process.argv.includes("--booking")){
    const base=endpoint+"/v1/projects/"+project+"/databases/(default)/documents/";
    const fields={schedule:{mapValue:{fields:{days:{arrayValue:{values:[0,1,2,3,4,6].map(integerValue=>({integerValue}))}},start:{stringValue:"08:00"},end:{stringValue:"17:00"},interval:{integerValue:30}}}},name:{stringValue:"Test doctor"},department:{stringValue:"General"},specialty:{stringValue:"General"},onLeave:{booleanValue:false}};
    for(const area of ["doctors","onlineDoctors"]){
      const response=await fetch(base+area+"/testdoctor",{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer owner"},body:JSON.stringify({fields})});
      assert.equal(response.status,200,await response.text());
    }
    page=await workspace(null,"staff.html?role=admin");
    await page.waitForFunction(()=>window.loginReady);
    assert.equal(await page.inputValue("[name=role]"),"admin");
    await page.fill("[name=email]","demo@example.invalid");
    await page.fill("#password","fictional-only");
    await click("#login [type=submit]");
    await page.waitForSelector("#msg:not(:empty)");
    assert.equal(await page.inputValue("#password"),"");
    console.log("OK login role and simulated failed login");
    await page.goto(origin+"book.html");
    await page.waitForSelector("[data-id=testdoctor]");
    await responsive("online booking");
    await page.setViewportSize({width:390,height:844});
    const d=new Date(Date.now()+4*86400000);if(d.getUTCDay()===5)d.setUTCDate(d.getUTCDate()+1);
    await page.fill("#day",d.toISOString().slice(0,10));
    await page.fill("#pick","10:00");
    await page.fill("[name=patient]","Sample Visitor");
    await page.fill("[name=phone]","0611234567");
    await page.fill("[name=age]","35");
    await page.selectOption("[name=gender]","Female");
    await page.fill("[name=address]","Sample District");
    await click("#language");await click("#language");
    assert.equal(await page.inputValue("[name=age]"),"35");
    await click("#submit");
    await page.waitForSelector("#qr svg,output:not(:empty)");
    await page.waitForSelector("#qr svg",{timeout:24000});
    const visitor=page;
    console.log("OK mobile booking and private tracking");
    page=await workspace("admin","app.html#requests");
    await action("confirmOnline");
    assert.equal(await page.inputValue("#dialog [name=patientId]"),"__new__");
    assert.match(await page.innerText("#dialog"),/Sample District/);
    await click("#dialog menu .primary");
    await visitor.waitForFunction(()=>document.querySelector("#result").innerText.includes("Appointment confirmed"));
    assert.doesNotMatch(await visitor.innerText("#result"),/Sample District|Sample Visitor/);
    console.log("OK save once, patient registered, appointment confirmed, ticket private");
    await page.reload();await page.waitForSelector("#main[data-view]");
    // A shared telephone number is not proof of identity.
    const sibling={name:{stringValue:"Sample Relative"},phone:{stringValue:"+252611234567"},address:{stringValue:"District 2"},gender:{stringValue:"Male"},age:{integerValue:5},blood:{stringValue:"Unknown"},status:{stringValue:"Pending"},reason:{stringValue:"Check-up"},date:{stringValue:d.toISOString().slice(0,10)},time:{stringValue:"14:00"},doctorId:{stringValue:"testdoctor"}};
    const second=await fetch(base+"onlineRequests/"+"d".repeat(40),{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer owner"},body:JSON.stringify({fields:sibling})});
    assert.equal(second.status,200);
    await action("confirmOnline");
    assert.equal(await page.inputValue("#dialog [name=patientId]"),"");
    assert.equal(await page.locator('#dialog [name=patientId] option').filter({hasText:"Matching phone"}).count(),1);
    await click('#dialog menu [data-act="close"]');
    console.log("OK shared phone requires identity review");
    for(const role of ["admin","staff","cashier","doctor"]){
      if(role!=="admin")page=await workspace(role);
      const links=await page.locator('#nav a[href^="#"]').evaluateAll(nodes=>nodes.map(a=>a.hash.slice(1)));
      assert(links.includes("dashboard"));
      for(const key of new Set(links)){
        await go(key);
        await page.setViewportSize({width:375,height:820});
        await page.waitForTimeout(165);
        if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))overflows.push(role+" "+key);
        if(await page.locator("#main").innerText().then(text=>/Could not load|permission-denied|Some services are unavailable/.test(text)))errors.push(role+" "+key+" access error");
      }
      console.log(role,links.join(","));
      await page.context().close();
    }

    assert.deepEqual(errors,[]);assert.deepEqual(overflows,[]);
    await browser.close();process.exit(0);
  }
  if(process.argv.includes("--directory-only")){
    page=await workspace("admin","app.html#doctors");
    await page.waitForFunction(()=>document.querySelectorAll(".doctor-card").length===8,null,{timeout:65000});
    assert.equal(await page.locator('.doctor-card:has-text("Dr. Abas CaaQil") img[src$="doctor-sky.webp"]').count(),1);
    await responsive("signed-directory");
    await snap("signed-directory");
    await go("departments");
    assert.equal(await page.locator("#list tbody tr").count(),4);
    for(const v of ["patients","appointments","records","bills"]){
      await go(v);assert.equal(await page.locator("#list tbody tr").count(),0);
    }
    await go("doctors");
    await page.reload();
    await page.waitForSelector(".doctor-card");
    await action("restoreDoctors");
    await click("#confirm .primary");
    await page.waitForFunction(()=>document.querySelector("#toast").textContent.includes("already in"));
    assert.equal(await page.locator(".doctor-card").count(),8);
    await page.context().close();
    page=await workspace("staff","app.html#doctors");
    assert.equal(await page.locator(".doctor-card").count(),8);
    assert.equal(await page.locator('[data-act="restoreDoctors"]').count(),0);
    assert.deepEqual(errors,[]);
    assert.deepEqual(overflows,[]);
    console.log("OK signed-in admin initial roster, 8 doctors, 4 departments, no clinical samples, reload, duplicate prevention, shared staff directory");
    await browser.close();process.exit(0);
  }
  page=await workspace(null,"app.html?demo=1");
  await page.waitForSelector("#main[data-view=dashboard]");
  await page.waitForSelector("#demo-notice");
  await page.waitForFunction(() => document.querySelector('.hero-photo')?.naturalWidth > 0);
  assert.equal(await page.evaluate(()=>performance.getEntriesByType("resource").some(r=>/firebase|firestore/.test(r.name))),false);
  for(const [key,name] of Object.entries({rx:"Pharmacy",medicines:"Inventory",claim:"Insurance"})){
    await click('#nav a[href="#'+key+'"]');
    await page.waitForSelector('#main[data-view="'+key+'"] .coming-soon');
    await page.reload();
    await page.waitForSelector(".coming-soon");
    assert.equal(await page.innerText(".launch-module span"),name);
    assert.equal(await page.innerText("#launch-title"),"Coming Soon");
    assert.match(await page.innerText(".launch-date"),/Launching in 2027/);
    assert.equal(await page.locator("#main :is(.unit-card,#list,#stock-totals,[data-act])").count(),0);
    await click(".launch-back");
    await page.waitForSelector(".hero");
  }
  for(const v of ["dashboard","doctors","appointments","queue","patients","settings","reports","accounts","activity","medicines","bills","records","departments","backup"]){
    await go(v);
    if(["dashboard","appointments","queue","doctors","patients"].includes(v)){
      await responsive("demo-"+v);
      await snap("preview-"+v);
    }
    assert.equal(await page.locator('[data-act=add]:visible,[data-act=rename]:visible,[data-act=delete]:visible').count(),0);
  }
  await go("doctors");
  const doctors=(await page.locator(".doctor-card h3").allTextContents()).sort();
  assert.deepEqual(doctors,["Dr. Abas CaaQil","Dr. Mohamed Jaliil","Dr. Mohamed Ahmed","Dr. Ikram Omar","Dr. Yasmin Mohamud","Dr. Huria Abdifitah","Dr. Kawther Dayib","Dr. Maryama Abdiaziz"].sort());
  await go("patients");
  await click('[data-act=archiveTab][data-id=archived]');
  assert.equal(await page.locator('#list tbody tr').count(),2);
  await page.context().close();
  console.log("OK public preview, isolated from Firebase and live controls");
  if(process.argv.includes("--preview")){
    console.log("Errors",errors,overflows);
    await browser.close();process.exit(errors.length||overflows.length?1:0);
  }
  await serviceRecovery();
  if (process.argv.includes("--services-only")) {
    await browser.close();
    process.exit(0);
  }
  page=await workspace(null,"index.html");
  await responsive("login");
  await page.selectOption("[name=role]","admin");
  await page.fill("[name=email]","demo@example.invalid");
  await page.fill("#password","fictional");
  await click('#login [type=submit]');
  await page.waitForSelector("#msg:not(:empty)");
  assert.equal(await page.inputValue("#password"),"");
  await page.context().close();
  console.log("OK login layout and simulated failure");
  page=await workspace("admin");
  await go("backup");
  await action("sample");
  await click("#confirm .primary");
  await page.waitForFunction(()=>document.querySelector("#toast").textContent.includes("entries saved"),null,{timeout:180000});
  console.log("OK imported fictional data through app");
  for(const area of ["dashboard","doctors","appointments","patients","records","bills","reports","medicines","settings","activity","accounts","departments"]) {
    await go(area);
    await responsive(area);
  }
  await go("doctors");
  assert.equal(await page.locator(".doctor-card").count(),8);
  await portraitChecks();
  await go("settings");
  await action("rename");
  await page.fill("#dialog [name=title]","Office manager");
  await page.fill("#dialog [name=department]","Front office");
  await page.fill("#dialog [name=bio]","Sample biography");
  await click("#dialog menu .primary");
  await page.waitForSelector(".settings-layout dd:has-text('Office manager')");
  await action("changeEmail");
  await page.fill("#dialog [name=email]","new@example.invalid");
  await page.fill("#dialog [name=current]","example-only");
  await click("#dialog menu .primary");
  await click("#confirm .primary");
  await page.waitForFunction(()=>window.mockVerification==="new@example.invalid");
  await page.waitForSelector("#dialog",{state:"hidden"});
  assert.ok((await page.innerText(".settings-layout")).includes("admin@demo.invalid"));
  await go("patients");
  await page.fill("#search","A100");
  await page.waitForSelector('#list [data-id=pat1]');
  assert.equal(await page.locator("#list tbody tr").count(),1);
  await go("appointments");
  await page.selectOption("#sort-order","number");
  await page.waitForSelector(".visit-number:has-text('No. 1')");
  console.log("OK admin profile, simulated reauthentication and verification request, patient ID and daily numbers");
  await go("doctors");
  await action("profile");
  await page.waitForSelector(".doc-summary img.ai-portrait");
  await responsive("doctor-profile");
  await click('#dialog [data-act="book"]');
  await page.selectOption("#booking-department","dep2");
  await page.selectOption("[name=doctorId]","doc2");
  assert.equal(await page.inputValue('[name=doctorId]'),"doc2");
  await click("[data-time]");
  assert.ok(await page.inputValue('[name=time]'));
  await responsive("slots");
  await page.keyboard.press("Escape");
  await go("patients");
  await action("add");
  for(const [key,value] of Object.entries({name:"Test Patient",age:"27",phone:"000-000-000",address:"Demo"}))
    await page.fill('[name="'+key+'"]',value);
  await page.selectOption('[name=gender]',"Female");
  await click("#dialog menu .primary");
  await page.waitForSelector("#dialog",{state:"hidden"});
  await go("dashboard");
  await page.waitForSelector('.recent button:has-text("Test Patient")');
  await click('.recent button:has-text("Test Patient")');
  await responsive("patient-profile");
  await page.click("#dialog details:has([data-act=card]) summary");
  await action("card");
  assert.match(await page.innerText(".id-card"),/A108/);
  await responsive("qr");
  await page.emulateMedia({media:"print"});
  assert.equal(await page.locator(".page").isVisible(),false);
  assert.ok(await page.locator(".qr").isVisible());
  await page.emulateMedia({media:"screen"});
  const qr=await page.locator(".qr").screenshot();
  await page.keyboard.press("Escape");
  await go("patients");
  await action("scan");
  await page.setInputFiles("#qr-file",{name:"card.png",mimeType:"image/png",buffer:qr});
  await page.waitForSelector('#dialog-title:has-text("Test Patient")');
  assert.match(await page.innerText("#dialog"),/Medical history/);
  assert.match(await page.innerText("#dialog"),/Phone/);
  assert.match(await page.innerText("#dialog"),/A108/);
  await page.keyboard.press("Escape");
  await checkPhoneQR(await page.locator('.patient-link:has-text("Test Patient")').first().getAttribute("data-id"),"Test Patient");
  console.log("OK profiles, slots, registration, live dashboard and QR image round trip");
  const staff=await workspace("staff","app.html#doctors");
  await go("doctors");
  assert.equal(await staff.locator('a[href="#records"],a[href="#accounts"]').count(),0);
  const contenders=[page,staff];
  for (const p of contenders) {
    await p.click('[data-act="book"][data-id="doc2"]');
    await p.selectOption('[name="patientId"]',"pat1");
    await p.click("[data-time]");
    await p.fill('[name="reason"]',"Test slot");
  }
  const selected=await Promise.all(contenders.map(p=>p.inputValue('[name="time"]')));
  assert.equal(selected[0],selected[1]);
  await Promise.all(contenders.map(p=>p.click("#dialog menu .primary")));
  await Promise.all(contenders.map(p=>p.waitForFunction(()=>!document.querySelector("#dialog").open ||
    document.querySelector("#dialog .error")?.textContent)));
  const outcomes=await Promise.all(contenders.map(p=>p.evaluate(()=>document.querySelector("#dialog[open] .error")?.textContent||"saved")));
  assert.equal(outcomes.filter(v=>v==="saved").length,1);
  assert.match(outcomes.find(v=>v!=="saved"),/already has an appointment/);
  await staff.context().close();
  await page.keyboard.press("Escape");
  console.log("OK two simultaneous browser submissions, one success");
  await go("queue");
  await page.selectOption("#queue-department","dep1");
  await action("checkin");
  await page.selectOption("[name=visit]","apt1");
  await click("#dialog menu .primary");
  await page.waitForSelector(".ticket");
  await responsive("queue");
  const code=await page.innerText(".ticket");
  const display=page.context().waitForEvent("page");
  await action("board");
  const board=await display;
  await board.waitForSelector("#waiting li");
  assert((await board.innerText("#waiting")).includes(code));
  await action("urgent");
  await page.waitForSelector(".badge.red");
  await action("call");
  await board.waitForSelector("#called li");
  assert(!(await board.innerText("body")).match(/Sahra|Fever|urgent|Warsame/i));
  await board.screenshot({path:join(output,"board.png")});
  const doctor=await workspace("doctor","app.html#queue");
  await doctor.waitForSelector('#who img[src$="doctor-teal.webp"]');
  await doctor.waitForSelector('.call-grid img[src$="doctor-teal.webp"]');
  assert.equal(await doctor.locator('[href="#bills"],[data-act="urgent"],[data-act="board"]').count(),0);
  await doctor.click('[data-act="consult"]');
  await doctor.waitForSelector('[data-act="finish"]');
  await board.waitForSelector("#called li",{state:"hidden"});
  await doctor.click('[data-act="finish"]');
  await page.waitForSelector("td .badge.green");
  console.log("OK department, board, live call, assigned doctor consultation");
  await doctor.context().close();
  await board.close();
  await go("bills");
  await action("invoice");
  const invoice=await page.innerText(".receipt-head");
  await page.emulateMedia({media:"print"});
  assert.ok(await page.locator(".receipt-total").isVisible());
  await page.emulateMedia({media:"screen"});
  await page.keyboard.press("Escape");
  await action("receipt");
  assert.equal((await page.innerText(".receipt-head")).split("\n")[0],invoice.split("\n")[0]);
  await page.keyboard.press("Escape");
  console.log("OK IDs and invoice print layout");
  await action("find");await page.keyboard.press("Escape");
  await go("dashboard");
  await click('[data-pref="theme"]');
  await click('[data-pref="language"]');
  await page.waitForSelector('html[lang=so][data-theme=dark] #main[data-view=dashboard]');
  await responsive("somali-dark");
  await snap("dark");
  await go("doctors");await responsive("somali-doctors");
  assert.deepEqual(errors,[]);
  assert.deepEqual(overflows,[]);
  console.log("OK six widths, EN/SO, dark mode, no page errors");
  await offlineCheck();
} catch(e) {
  console.error("Browser diagnostics",errors,overflows);
  if(page && !page.isClosed()) {
    await snap("failed").catch(()=>{});
    console.error((await page.innerText("body").catch(()=>"")).slice(-600));
  }
  throw e;
} finally {await browser.close();}
