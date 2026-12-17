import {esc,icon} from "./ui.js";

// Remove a route key here when that module is ready to reopen.
const paused=new Set(["rx","medicines","claim"]);
export const isPaused=key=>paused.has(key);

export function comingSoon([,title,symbol]){
  return `<section class="coming-soon" aria-labelledby="launch-title">
    <img class="launch-campus" src="images/hospital-campus.webp" alt="" fetchpriority="high">
    <div class="launch-content">
      <div class="launch-module">${icon(symbol)}<span>${esc(title)}</span></div>
      <h2 id="launch-title">Coming Soon</h2>
      <p class="launch-date"><span aria-hidden="true"></span><span>Launching in 2027</span></p>
      <a class="launch-back" href="#dashboard">${icon("arrow-left")}<span>Back to dashboard</span></a>
    </div>
  </section>`;
}
