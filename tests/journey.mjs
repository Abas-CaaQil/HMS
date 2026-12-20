import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

export async function runJourney({workspace,errors,endpoint,project,checkPhoneQR,focus}){
  assert.match(endpoint,/^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(project,"demo-mhc-browser");
  const url=s=>"data:text/javascript;base64,"+Buffer.from(s).toString("base64");
  const ui=url(await readFile("js/ui.js","utf8"));
  const {previewData}=await import(url((await readFile("js/sample.js","utf8")).replace("./ui.js",ui)));
  const {data}=previewData();
  const encode=v=>Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:
    typeof v==="object"?{mapValue:{fields:fields(v)}}:typeof v==="boolean"?{booleanValue:v}:
    typeof v==="number"?(Number.isInteger(v)?{integerValue:v}:{doubleValue:v}):{stringValue:v};
  const fields=row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,encode(v)]));
  const path="projects/"+project+"/databases/(default)/documents",writes=[];
  const put=(key,row)=>writes.push({update:{name:path+"/"+key,fields:fields(row)}});
  for(const p of data.patients){
    p.careVisits=Object.fromEntries(data.appointments.filter(a=>a.patientId===p.id&&a.status!=="Cancelled").map(a=>[a.id,a.doctorId]));
    p.assignedDoctors=[...new Set(Object.values(p.careVisits))];
  }
  put("counters/patients",{value:107,record:"pat8"});
  for(const a of data.appointments){
    if(a.status!=="Cancelled")put("appointmentSlots/"+[a.doctorId,a.date,a.time].join("_"),{visit:a.id});
    const {patientId,doctorId,date,time,status,dayNumber}=a;
    put("visitIndex/"+a.id,{patientId,doctorId,date,time,status,dayNumber,stage:a.stage||""});
    if(!data.appointments.some(x=>x.date===a.date&&x.dayNumber>dayNumber))put("appointmentDays/"+date,{value:dayNumber,record:a.id});
  }
  for(const [area,rows] of Object.entries(data))for(const {id,...row} of rows)put(area+"/"+id,row);
  const seeded=await fetch(endpoint+"/v1/"+path+":commit",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer owner"},body:JSON.stringify({writes})});
  assert.equal(seeded.status,200,(await seeded.text()).slice(0,200));
  const p=await workspace("admin");
  focus(p);p.setDefaultTimeout(12000);
  const go=async (key,page=p)=>{await page.evaluate(k=>location.hash=k,key);await page.waitForSelector('#main[data-view="'+key+'"]');await page.waitForTimeout(230)};

  const failures=[];
  const check=async (name,work)=>{
    try{await work();console.log("PASS",name)}
    catch(e){
      const context=await p.locator("#toast,dialog[open] .error,dialog[open] h2").allTextContents().catch(()=>[]);
      console.log("State",await p.evaluate(()=>[document.querySelector(".page-heading")?.innerText.slice(-135),[...document.querySelectorAll("dialog[open] :invalid")].map(el=>el.name+":"+el.validationMessage).slice(-5),document.querySelector("#dialog[open] #slot-help")?.innerText.slice(0,95)]));console.log("FAIL",name,e.message.slice(0,145),context.join(" ").slice(-105));failures.push(name);
      await p.keyboard.press("Escape").catch(()=>{});
      await p.keyboard.press("Escape").catch(()=>{});
    }
  };
  const act=(key,id="",page=p)=>page.locator('[data-act="'+key+'"]'+(id?'[data-id="'+id+'"]':'')+':visible').first().click();
  const save=async (values={},page=p)=>{
    const dialog=page.locator("#dialog[open]");
    await dialog.waitFor();
    for(const [key,value] of Object.entries(values)){
      const field=dialog.locator('[name="'+key+'"]');
      if(await field.evaluate(el=>el.tagName)==="SELECT")await field.selectOption(value);
      else await field.fill(value);
    }
    if(!await dialog.locator("form").evaluate(f=>f.checkValidity()))throw Error("Invalid form");
    await dialog.locator("menu .primary").click();
    await page.waitForFunction(()=>!document.querySelector("#dialog").open||document.querySelector("#dialog .error")?.textContent);
    if(await dialog.count())throw Error(await dialog.innerText());
  };
  const close=async (page=p)=>{await page.keyboard.press("Escape");await page.waitForTimeout(125)};
  const approve=(page=p)=>page.click("#confirm[open] .primary");
  const contains=(text,page=p)=>page.locator("#main").getByText(text,{exact:false}).first().waitFor();
  if(process.argv.includes("--links")){
    await check("live queue board, default privacy, and logout",async()=>{
      await go("queue");
      const opened=p.context().waitForEvent("page",{timeout:15000});
      await act("board");
      const board=await opened;board.setDefaultTimeout(16000);
      await board.waitForSelector("#waiting li");await board.waitForSelector("#called li");
      const text=await board.innerText("body");
      for(const person of data.patients)assert(!text.includes(person.name));
      await act("logout");await p.waitForURL("**/staff.html");
      await board.waitForSelector("#waiting li",{state:"detached"});
      await board.waitForSelector("#called li",{state:"detached"});
      await board.close();
    });
    const admin=await workspace("admin","app.html#patients");focus(admin);
    await check("private QR in isolated phone and revocation",async()=>{
      await checkPhoneQR("pat1",data.patients.find(p=>p.id==="pat1").name);
    });
    assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);return;
  }
  if(process.argv.includes("--access")){
    await check("test login lifecycle",async()=>{
      await go("accounts");await act("staff");
      await save({name:"Test colleague",email:"mock@example.invalid",password:"example-only-credential",role:"staff"});
      await contains("Test colleague");await act("role","sample-colleague");await save({role:"cashier"});
      await p.reload();await p.waitForSelector("#main[data-view=accounts]");await contains("Test colleague");
      await act("role","sample-colleague");
      assert.equal(await p.inputValue('#dialog [name=role]'),"cashier");await close();
      await act("revoke","sample-colleague");await approve();
      await p.waitForSelector('[data-act=role][data-id="sample-colleague"]',{state:"detached"});
    });
    await check("profile verification and password validation with simulated auth",async()=>{
      await go("settings");await act("changeEmail");
      await p.fill('#dialog [name=email]',"new@example.invalid");await p.fill('#dialog [name=current]',"example-only");
      await p.click("#dialog menu .primary");await approve();
      await p.waitForFunction(()=>window.mockVerification==="new@example.invalid");
      await p.waitForSelector("#dialog[open]",{state:"detached"});
      await act("password");
      await p.fill('#dialog [name=current]',"example-only");await p.fill('#dialog [name=next]',"sample-credential");
      await p.fill('#dialog [name=repeat]',"sample-different");await p.click("#dialog menu .primary");
      await p.waitForSelector("#dialog .error:not(:empty)");
      assert.equal(await p.evaluate(()=>window.mockChanged),undefined);
      await save({repeat:"sample-credential"});assert.equal(await p.evaluate(()=>window.mockChanged),true);
    });
    for(const role of ["staff","cashier","doctor"])await check(role+" scope, direct links, logout",async()=>{
      const d=await workspace(role,"app.html#accounts");d.setDefaultTimeout(15000);
      try{
        assert.equal(await d.locator("#main").getAttribute("data-view"),"dashboard");
        assert.equal(await d.locator('#nav a[href="#accounts"]').count(),0);
        await go("settings",d);
        assert.equal(await d.locator('[data-act="changeEmail"]').count(),0);
        if(role==="doctor"){await act("consultationLength","",d);await save({minutes:"20"},d)}
        await d.setViewportSize({width:375,height:812});
        await act("menu","",d);await act("logout","",d);
        await d.waitForURL("**/staff.html");await d.waitForSelector("#login");
      }finally{await d.context().close()}
    });
    assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);return;
  }
  await check("dashboard layout and search",async()=>{
    await p.click('[data-layout-control="edit"]');
    await p.click('[data-widget-action="down"]');
    await p.click('[data-widget-action="size"]');
    await p.click('[data-layout-control="reset"]');
    await p.click('[data-layout-control="edit"]');
    await p.keyboard.press("Control+k");
    await p.waitForSelector("#finder[open]");
    await close();
  });
  await check("patient registration, editing and archiving",async()=>{
    await go("patients");await act("add");
    await save({name:"Example Person",age:"27",gender:"Female",address:"Test district",phone:"0611234567"});
    await p.fill("#search","Example Person");await contains("Example Person");
    await act("edit");await save({age:"28"});
    await act("archive");await approve();
    await act("archiveTab","archived");await p.fill("#search","Example Person");await contains("Example Person");
    await act("archive");await approve();
  });
  await check("department create and edit",async()=>{
    await go("departments");await act("add");await save({name:"Test department",location:"Wing 2"});
    await p.fill("#search","Test department");await contains("Test department");await act("edit");await save({location:"Wing 3"});await contains("Wing 3");
  });
  await check("appointments and doctor directory",async()=>{
    await go("doctors");await act("profile");await p.waitForSelector("#dialog[open]");await close();
    await act("book","doc1");
    const date=new Date(Date.now()+9*86400000);if(date.getUTCDay()===5)date.setUTCDate(date.getUTCDate()+1);
    await save({patientId:"pat1",date:date.toISOString().slice(0,10),time:"09:40",reason:"Example checkup"});
    await go("appointments");await p.fill("#search","Example checkup");await contains("Example checkup");
  });
  await check("check in, vitals and call",async()=>{
    await go("queue");await act("checkin");await save({visit:"apt1"});
    await act("measure","apt1");await save({systolic:"110",diastolic:"70",weight:"65",temp:"36.6",pulse:"75"});
    await act("urgent","apt1");await act("call","apt1");
    await p.waitForSelector('[data-act="consult"][data-id="apt1"]');
  });
  await check("assigned doctor, chart, prescription and checkout",async()=>{
    const d=await workspace("doctor","app.html#queue");
    d.setDefaultTimeout(14000);
    try{
      await act("consult","apt1",d);
      await d.waitForSelector('[data-act=finish][data-id=apt1]');
      await act("room","apt1",d);
      await d.waitForSelector("#room-form textarea:not(:disabled)");
      assert.match(await d.innerText(".consult-room"),/110/);
      for(const k of ["diagnosis","treatment","prescription"])await d.fill('#room-form [name="'+k+'"]',"Sample "+k);
      await d.click('[form="room-form"][type=submit]');
      await d.waitForSelector('#room-status:has-text("Consultation saved")');
      await d.click("#room-print");await d.click("#back-chart");
      await d.click("#end-room");await approve(d);
      await d.waitForSelector(".consult-room",{state:"hidden"});
    }finally{await d.context().close()}
    await go("records");await contains("Sample diagnosis");
  });
  await check("doctor leave and administrator approval",async()=>{
    const d=await workspace("doctor","app.html#team");d.setDefaultTimeout(12000);
    try{
      await act("requestDay","",d);
      const day=new Date(Date.now()+15*86400000).toISOString().slice(0,10);
      await save({date:day},d);
      await go("team");await act("approveDay");await approve();
      await contains("Approved",d);
      await act("reopenDay");await approve();await contains("Reopened",d);
    }finally{await d.context().close()}
  });
  await check("drawer, expense, payment, receipt, reconciliation",async()=>{
    await go("cashdesk");await act("begin");await save({opening:"10"});
    await act("expense");await save({label:"Example supplies",amount:"3.50"});await contains("Example supplies");
    await go("bills");await act("pay");await save({amount:"1.25"});
    for(const key of ["invoice","receipt"]){await act(key);await p.waitForSelector(".receipt-head");await close()}
    await go("cashdesk");await act("seal");await save({counted:"11.25"});await p.waitForSelector("[data-act=seal]",{state:"detached"});await contains("Closed today");
  });
  await check("attendance and staff card",async()=>{
    await go("team");await act("clockIn");await act("clockOut");await p.waitForSelector("[data-act=clockOut]",{state:"detached"});await contains("Checked out");
    await act("employee");await p.waitForSelector("#dialog[open]");await close();
  });
  await check("branch and branding",async()=>{
    await go("network");await act("branch");await save({name:"Example branch",address:"Demo district"});await contains("Example branch");
    await act("identity");await p.waitForSelector("#dialog[open]");await close();
  });
  await check("profile and settings",async()=>{
    await go("settings");await act("rename");await save({title:"Coordinator",department:"Reception",bio:"Demo biography"});await contains("Coordinator");
    await act("priority");await save();
  });
  for(const key of ["rx","medicines","claim"])await check(key+" pause",async()=>{
    await go(key);await p.waitForSelector(".coming-soon");await p.click(".launch-back");await p.waitForSelector('#main[data-view="dashboard"]');
  });
  const dialogs={
    dashboard:["brief","dailyDetail","methodDetail"],
    patients:["view","edit","scan"],
    appointments:["view","edit","visitMessage"],
    requests:["publishDoctor"],
    records:["add","edit","view","prescription"],
    doctors:["add","doctorEdit","profile","account"],
    departments:["edit"],bills:["view","add","edit"],network:["branch","identity"],
    accounts:["staff","role"],settings:["changeEmail","password","rename","priority"]
  };
  for(const [view,list] of Object.entries(dialogs)){
    await go(view);
    for(const key of list)await check(view+" / "+key+" open and cancel",async()=>{
      await act(key);
      await p.waitForSelector("#dialog[open]",{timeout:4000});
      assert.ok((await p.innerText("#dialog-title")).trim());
      if(key==="staff")assert.deepEqual(await p.locator("#dialog [name=role] option").evaluateAll(nodes=>nodes.map(o=>o.value).filter(Boolean)),["staff","cashier"]);
      await close();
      await p.waitForSelector("#dialog",{state:"hidden"});
    });
  }
  await check("dashboard dark theme persists",async()=>{
    await go("dashboard");await p.click('[data-pref="theme"]');
    await p.reload();await p.waitForSelector('html[data-theme="dark"] #main[data-view=dashboard]');
    await p.click('[data-pref="theme"]');
  });
  await check("reports and print layout",async()=>{
    await go("reports");await act("resetReport");
    await p.emulateMedia({media:"print"});assert.equal(await p.locator("#sidebar").isVisible(),false);
    await p.emulateMedia({media:"screen"});
  });
  await check("encrypted backup",async()=>{
    await go("backup");
    await act("export");
    const download=p.waitForEvent("download",{timeout:20000}).catch(()=>null);
    await save({password:"sample-only-phrase-783",repeat:"sample-only-phrase-783"});
    const file=await download;assert.ok(file);
    const body=await readFile(await file.path(),"utf8");
    assert.doesNotMatch(body,/Example Person|Example supplies/);
    assert.ok(body.length>250);await file.delete();
  });
  await check("logout",async()=>{
    await act("logout");await p.waitForURL("**/staff.html");await p.waitForSelector("#login");
    assert.equal(await p.locator("#main").count(),0);
  });
  assert.deepEqual(errors,[]);
  assert.deepEqual(failures,[]);
}
