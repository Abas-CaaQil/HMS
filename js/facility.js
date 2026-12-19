// All hospital pages use the URL as their scope, never shared browser storage.
export function applyFacility(h,row,suffix){
  globalThis.facilityName=h.name;
  globalThis.facilityCampus=h.pictures.care;
  globalThis.facilityQuery=suffix;
  const accent=/^#[0-9a-f]{6}$/i.test(row?.accent)?row.accent:({erdogan:"#bc2133",banadir:"#006d82",madina:"#80522c",shaafi:"#303090"}[h.id]||"#1956be");
  document.documentElement.dataset.site=h.id;
  const heading=document.querySelector("#login h1");
  if(heading){
    heading.textContent=h.name;
    heading.translate=false;
    heading.nextElementSibling.textContent="Staff sign in";
    const hero=document.querySelector(".showcase h2");
    hero.textContent=h.name;
    hero.translate=false;
    if(!row?.visible&&suffix){
      const so=document.documentElement.lang==="so";
      const portal=document.querySelector('#login a[href="portal.html"]');
      const booking=document.querySelector('#login a[href^="book.html"]');
      portal.href="index.html?hospital="+encodeURIComponent(h.id);
      portal.querySelector("span").innerHTML=so?"Macluumaadka bukaanka<small>Goobta iyo xiriirka</small>":"Patient information<small>Directions and hospital contacts</small>";
      booking.href="tel:"+h.phone;
      booking.querySelector("span").innerHTML=so?"Wac si aad ballan u qabsato<small></small>":"Call for an appointment<small></small>";
      booking.querySelector("small").textContent=h.phone;
    }
  }
  document.documentElement.style.setProperty("--blue",accent);
  const url=k=>new URL(h.pictures[k],document.baseURI).href;
  document.title=document.title.replace(/Mogadishu Health Cluster|DaryeelHub/,()=>h.name);
  for(const icon of document.querySelectorAll('link[rel="icon"]'))icon.href=h.logo;
  const style=document.createElement("style");
  style.textContent=`.showcase::before{background-image:url("${url("login")}")!important}
    #main{--campus:url("${url("care")}")!important}
    #main:is([data-view=accounts],[data-view=settings],[data-view=reports],[data-view=backup],[data-view=team]){--campus:url("${url("office")}")!important}
    .cover{background-image:linear-gradient(90deg,#0b1e47ef,#14224a60),url("${url("booking")}")!important}
    body.portal main::before{content:"";display:block;aspect-ratio:4;background:url("${url("portal")}") center/cover;border-radius:16px}
    .dh-notice{padding:10px 18px;background:${accent};color:white;position:relative;z-index:5;overflow-wrap:anywhere}
    .dh-logo{display:inline-block;max-width:100%;font-weight:750;font-size:1rem;overflow-wrap:anywhere}
    #submit,.primary:not(.danger){background-color:${accent}}`;
  document.head.append(style);
  // The standard greeting belongs to the sign-in page, not the announcements.
  if(row?.notice && !/^\s*welcome\s+to\s+daryeel\s*hub[.! ]*$/i.test(row.notice)){
    const n=document.createElement("div");n.className="dh-notice noprint";n.textContent=row.notice;
    if(heading)heading.after(n);
    else if(document.querySelector(".page .topbar"))document.querySelector(".page .topbar").after(n);
    else document.body.prepend(n);
  }
  const refresh=node=>{
    if(node.nodeType!==1)return;
    const all=sel=>[...(node.matches(sel)?[node]:[]),...node.querySelectorAll(sel)];
    for(const a of all("a[href]")){
      const attr=a.getAttribute("href");
      if(suffix && /^(staff|app|book|portal|board)\.html(\?hospital=mhc)?(#.*)?$/.test(attr)){
        a.setAttribute("href",attr.split(/[?#]/)[0]+suffix+a.hash);
      }
    }
    if(h.id!=="mhc"||row?.logo)for(const img of all('img[src="images/mogadishu-health-cluster-logo.webp"]')){
      img.src=h.logo;img.alt=h.name;img.style.objectFit="contain";
      if(h.logo==="images/daryeel.svg"){const title=document.createElement("span");title.className="dh-logo";title.textContent=h.name;img.replaceWith(title);}
    }
    if(h.name!=="Mogadishu Health Cluster")for(const el of all("footer,p,title,small,.site-location")){
      for(const child of el.childNodes)if(child.nodeType===3&&child.data.includes("Mogadishu Health Cluster"))child.data=child.data.replaceAll("Mogadishu Health Cluster",()=>h.name);
    }
  };
  refresh(document.documentElement);
  new MutationObserver(events=>{for(const event of events)for(const n of event.addedNodes)refresh(n)}).observe(document.body,{childList:true,subtree:true});
}
