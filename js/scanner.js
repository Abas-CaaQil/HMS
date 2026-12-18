import {site} from "./site.js";
import { $, icon } from "./ui.js";

// Accept only the existing site's ID-card links. Never navigate to arbitrary QR URLs.
export function patientIdFromCode(value, base=location.href) {
  try {
    const expected=new URL("app.html",base);
    const url=new URL(value);
    if (url.origin!==expected.origin || url.pathname!==expected.pathname || url.search!==(new URL(base).searchParams.get("demo")==="1"?"?demo=1":globalThis.facilityQuery||"") ||
        url.username || url.password || !url.hash.startsWith("#patient/")) return "";
    const id=decodeURIComponent(url.hash.slice(9));
    return id && !/[/\u0000-\u001f]/.test(id) && id.length<=1500 ? id : "";
  } catch { return ""; }
}

export function scanPatient(open,viewPatient) {
  open("Scan patient ID",`<div class="scanner">
    <video hidden muted playsinline aria-label="Camera preview"></video>
    <p>Scan a hospital card or select a QR image. Images stay on this device.</p>
    <div class="actions"><button type="button" class="primary" id="camera">${icon("camera")}Start camera</button>
    <label class="file-button">${icon("image")}Choose image<input type="file" accept="image/*" id="qr-file"></label></div>
    <p role="status" class="scan-status"></p></div>`);
  const video=$(".scanner video");
  const camera=$("#camera"), file=$("#qr-file"), status=$(".scan-status");
  const canvas=document.createElement("canvas");
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  const active=()=>video.isConnected && $("#dialog").open;
  let stream, timer;
  function stop() {
    clearTimeout(timer);
    stream?.getTracks().forEach(t=>t.stop());
    video.srcObject=null;
    video.hidden=true;
    camera.disabled=false;
  }
  function cleanup() {
    stop();
    window.removeEventListener("pagehide",cleanup);
  }
  $("#dialog").addEventListener("close",cleanup,{once:true});
  window.addEventListener("pagehide",cleanup,{once:true});
  function read(source,w,h) {
    if(!active() || !w || !h) return false;
    const scale=Math.min(1,1000/Math.max(w,h));
    canvas.width=Math.max(1,Math.floor(w*scale));
    canvas.height=Math.max(1,Math.floor(h*scale));
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const frame=ctx.getImageData(0,0,canvas.width,canvas.height);
    const result=window.jsQR(frame.data,frame.width,frame.height);
    if(!result) return false;
    const target=new URL("patient.html",site.publicRoot);
    if(globalThis.facilityQuery)target.search=globalThis.facilityQuery;
    const fragment=result.data.slice(target.href.length);
    if(result.data.startsWith(target.href) && (/^#[a-f0-9]{48}\.[a-f0-9]{64}$/.test(fragment) || /^#demo-pat\d+$/.test(fragment))) {
      stop();
      location.replace(result.data);
      return true;
    }
    const id=patientIdFromCode(result.data);
    if(!id) {status.textContent="This is not an ID card for this site.";return true;}
    stop();
    $("#dialog").close();
    viewPatient(id);
    return true;
  }
  function frame() {
    if(!active()) return stop();
    try {
      if(read(video,video.videoWidth,video.videoHeight)) return stop();
      timer=setTimeout(frame,250);
    } catch {stop();status.textContent="Could not read the image.";}
  }
  camera.onclick=async()=>{
    camera.disabled=true;
    status.textContent="";
    try {
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
      if(!active()) return stop();
      video.srcObject=stream;
      video.hidden=false;
      await video.play();
      frame();
    } catch {
      stop();
      status.textContent="Camera unavailable. Allow camera access on HTTPS or choose an image.";
    }
  };
  file.onchange=async()=>{
    if(!file.files.length) return;
    stop();
    let image;
    try {
      image=await createImageBitmap(file.files[0]);
      if (!read(image,image.width,image.height)) status.textContent="No QR code found. Try a clearer image.";
    } catch {status.textContent="Could not read the image.";}
    finally {image?.close();file.value="";}
  };
}
