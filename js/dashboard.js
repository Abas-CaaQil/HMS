import {today,shiftDay,esc,icon,money,locale} from "./ui.js";
import {availability} from "./care.js";

const text=(en,so)=>locale()==="so-SO"?so:en;
const payments=(m)=>m.data.bills.flatMap(b=>b.payments||[]);
export function briefing(m){
  const {data,me,uid}=m,day=today();
  const appts=data.appointments.filter(a=>a.date===day&&a.status!=="Cancelled");
  const done=appts.filter(a=>a.status==="Completed").length;
  const arrivals=appts.filter(a=>a.status==="Scheduled"&&!a.stage).length;
  const waiting=appts.filter(a=>a.stage==="Waiting").length;
  const collected=payments(m).filter(p=>p.date===day&&(me.role==="admin"||p.actor===uid)).reduce((n,p)=>n+Math.round(p.amount*100),0)/100;
  const pending=m.requests?.length||0;
  switch(me.role){
    case "doctor":return text(`Your clinic today · ${waiting} waiting · ${done} of ${appts.length} visits complete`,`Rugtaada maanta · ${waiting} sugaya · ${done} ka mid ah ${appts.length} dhammaaday`);
    case "cashier":return text(`Your drawer today · ${money(collected)} collected · ${data.bills.filter(b=>b.paid<b.total).length} open bills overall`,`Lacagtaada maanta · ${money(collected)} la qabtay · ${data.bills.filter(b=>b.paid<b.total).length} biilal furan`);
    case "admin":return text(`Hospital today · ${appts.length} visits · ${done} completed · ${money(collected)} collected`,`Isbitaalka maanta · ${appts.length} booqasho · ${done} dhammaaday · ${money(collected)} la qabtay`);
    default:return text(`Reception today · ${arrivals} expected · ${waiting} waiting · ${pending} pending requests`,`Soo dhoweynta maanta · ${arrivals} la filayo · ${waiting} sugaya · ${pending} codsi`);
  }
}
export function coverage(m){
  return `<section class="panel desk-panel"><div class="split"><h3>Doctor availability</h3><a href="#doctors" class="link">Directory ↗</a></div>
    <small>Based on shifts, bookings and live visits · EAT</small><div class="duty-list">${m.data.doctors.map(d=>`<div><b translate="no">${esc(d.name)}</b>${availability(d,m)}</div>`).join("")||"No doctors yet"}</div></section>`;
}

export function periods(unit,day=today()){
  const current=day.slice(0,{day:10,month:7,year:4}[unit]);
  const before=unit==="day"?shiftDay(day,-1):unit==="month"?shiftDay(current+"-01",-1).slice(0,7):String(Number(current)-1);
  return [current,before];
}
export function metrics(m,key){
  const inRange=date=>typeof date==="string" && date.startsWith(key);
  const d=m.data;
  const rows=[["New patients",d.patients.filter(p=>inRange(p.registered)).length]];
  if(m.canRead("appointments")){
    const visits=d.appointments.filter(a=>inRange(a.date));
    rows.push(["Completed visits",visits.filter(a=>a.status==="Completed").length],["Cancelled visits",visits.filter(a=>a.status==="Cancelled").length]);
  }
  if(m.canRead("bills"))rows.push(["Collections",payments(m).filter(p=>inRange(p.date)).reduce((n,p)=>n+Math.round(p.amount*100),0),true]);
  return rows;
}
let unit="day",pair=null,editing=false;
export function comparison(m){
  const [a,b]=pair||periods(unit);
  const other=metrics(m,b);
  const control=(v,index,label)=>`<label>${label}<input aria-label="${label}" data-period="${index}" type="${unit==="year"?"number":unit==="day"?"date":"month"}" ${unit==="year"?'min="1900" max="9999" step="1"':""} value="${esc(v)}" required></label>`;
  return `<section class="panel desk-panel analytics"><div class="split"><h3>Compare periods</h3><select aria-label="Period type" id="period-unit">${["day","month","year"].map(u=>`<option value="${u}" ${u===unit?"selected":""}>${u[0].toUpperCase()+u.slice(1)}s</option>`).join("")}</select></div>
    <div class="period-pair">${control(a,0,"Selected")}${control(b,1,"Compare with")}</div>
    ${metrics(m,a).map(([label,x,cash],i)=>{
      const y=other[i][1],max=Math.max(1,x,y),fmt=n=>cash?money(n/100):n;
      const change=x===y?"No change":y===0?"New":((x>y?"+":"")+((x-y)*100/y).toFixed(1)+"%");
      return `<div class="period-row"><div class="split"><b>${label}</b><small>${change}</small></div>${[x,y].map((n,j)=>`<div class="period-value" title="${esc(j?b:a)}"><span style="--amount:${100*n/max}%"></span><strong>${fmt(n)}</strong></div>`).join("")}</div>`;
    }).join("")}<small>Recorded totals · Current periods may be incomplete.</small></section>`;
}
const prefs=new Map();
const storageKey=m=>"mhc.widgets.1."+(m.hospital?.id&&m.hospital.id!=="mhc"?m.hospital.id+".":"")+m.me.role+"."+m.uid;
export function arrange(defaults,stored){
  const byId=new Map(defaults.map(item=>[item[0],item])),list=[];
  for(const entry of Array.isArray(stored)?stored:[]){
    const row=byId.get(entry?.id);
    if(!row)continue;
    list.push([...row.slice(0,2),!!entry.full]);byId.delete(entry.id);
  }
  return list.concat([...byId.values()]);
}
function saved(m){
  const key=storageKey(m);
  if(!prefs.has(key)){
    try{prefs.set(key,JSON.parse(localStorage.getItem(key)));}catch{prefs.set(key,null);}
  }
  return prefs.get(key);
}
export function widgets(m,items){
  const list=arrange(items.filter(x=>x&&x[1]),saved(m));
  const button=(cmd,symbol,label,disabled=false)=>`<button type="button" title="${label}" aria-label="${label}" data-widget-action="${cmd}" ${disabled?"disabled":""}>${icon(symbol)}</button>`;
  return `<div class="split desk-tools"><h3>My dashboard</h3><div class="actions">
    <button type="button" data-install>${icon("download")}Install app</button>
    ${editing?'<button type="button" data-layout-control="reset">Reset layout</button>':""}
    <button type="button" data-layout-control="edit" aria-pressed="${editing}">${icon(editing?"check":"sliders-horizontal")}${editing?"Done":"Edit layout"}</button></div></div>
    ${editing?'<small class="layout-tip">Drag a handle or use the arrows. Expand a widget to fill the row. Changes save in this browser.</small>':""}
    <div class="widget-grid">${list.map(([id,body,full],i)=>`<div class="widget ${full?"wide-widget":""}" data-widget="${id}">
      ${editing?`<div class="widget-controls"><span draggable="true" title="Drag to reorder">${icon("grip-vertical")}${i+1}</span>
      ${button("up","arrow-up","Move earlier",i===0)}${button("down","arrow-down","Move later",i===list.length-1)}
      ${button("size",full?"minimize-2":"maximize-2",full?"Compact widget":"Expand widget")}</div>`:""}${body}</div>`).join("")}</div>`;
}
export function connectDashboard(m,render,toast){
  const grid=document.querySelector(".widget-grid");
  if(!grid)return;
  const refresh=(selector)=>{
    render();
    document.querySelector(selector)?.focus({preventScroll:true});
  };
  const update=(list,id,cmd)=>{
    const key=storageKey(m);prefs.set(key,list);
    try{localStorage.setItem(key,JSON.stringify(list));}catch{toast("Layout available for this session only.",true);}
    refresh(id?`[data-widget="${id}"] [data-widget-action="${cmd}"]`:'[data-layout-control="edit"]');
    if(id)document.querySelector(`[data-widget="${id}"]`)?.scrollIntoView({block:"nearest"});
  };
  document.querySelector(".desk-tools").onclick=ev=>{
    const cmd=ev.target.closest("[data-layout-control]")?.dataset.layoutControl;
    if(cmd==="reset")update(null);
    if(cmd==="edit"){editing=!editing;refresh('[data-layout-control="edit"]');}
  };
  const layout=()=>Array.from(grid.children,x=>({id:x.dataset.widget,full:x.classList.contains("wide-widget")}));
  function move(id,cmd,target){
    const list=layout(),i=list.findIndex(x=>x.id===id);
    if(i<0)return;
    if(cmd==="size")list[i].full=!list[i].full;
    else{
      const j=target?list.findIndex(x=>x.id===target):i+(cmd==="up"?-1:1);
      if(j<0||j>=list.length||i===j)return;
      list.splice(j,0,...list.splice(i,1));
    }
    update(list,id,cmd==="sizeHandle"?"size":cmd);
  }
  grid.onclick=ev=>{
    const b=ev.target.closest("[data-widget-action]");
    if(b)move(b.closest("[data-widget]").dataset.widget,b.dataset.widgetAction);
  };
  let drag;
  grid.ondragstart=ev=>{
    if(!ev.target.matches(".widget-controls span"))return;
    drag=ev.target.closest(".widget").dataset.widget;ev.dataTransfer.setData("text/plain",drag);
  };
  grid.ondragover=ev=>{if(drag)ev.preventDefault();};
  grid.ondrop=ev=>{
    if(!drag)return;
    ev.preventDefault();
    const target=ev.target.closest(".widget")?.dataset.widget;
    if(target)move(drag,"sizeHandle",target);
    drag=null;
  };
  grid.ondragend=()=>{drag=null;};
  document.querySelector("#period-unit").onchange=ev=>{
    unit=ev.target.value;pair=null;refresh("#period-unit");
  };
  for(const input of grid.querySelectorAll("[data-period]"))input.onchange=()=>{
    if(!input.reportValidity())return;
    const valid={year:/^\d{4}$/,month:/^\d{4}-(0[1-9]|1[0-2])$/,day:/^\d{4}-\d\d-\d\d$/};
    if(!valid[unit].test(input.value)){input.value=(pair||periods(unit))[Number(input.dataset.period)];return;}
    pair=pair||periods(unit);pair[Number(input.dataset.period)]=input.value;
    refresh(`[data-period="${input.dataset.period}"]`);
  };
}
