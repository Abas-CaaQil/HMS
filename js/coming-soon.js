import {esc,icon} from "./ui.js";

// Remove a route key here when that module is ready to reopen.
const paused=new Set(["rx","medicines","claim","portal"]);
export const isPaused=key=>paused.has(key);

const campus={rx:"reception",medicines:"entrance",claim:"garden"};
export function comingSoon([key,title,symbol],options={}){
  return `<section class="coming-soon" aria-labelledby="launch-title">
    <img class="launch-campus" src="${esc(options.campus||globalThis.facilityCampus||`images/mhc-${campus[key]}.webp`)}" alt="" fetchpriority="high">
    <div class="launch-content">
      <div class="launch-module">${icon(symbol)}<span>${esc(title)}</span></div>
      <h2 id="launch-title">${esc(options.heading||"Coming Soon")}</h2>
      <p class="launch-date"><span aria-hidden="true"></span><span>${esc(options.date||"Launching in 2027")}</span></p>
      <a class="launch-back" href="${esc(options.href||"#dashboard")}">${icon("arrow-left")}<span>${esc(options.back||"Back to dashboard")}</span></a>
    </div>
  </section>`;
}
