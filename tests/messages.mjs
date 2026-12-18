import assert from "node:assert/strict";
import {messageLinks,messageText} from "../js/messages.js";
const visit={date:"2030-04-03",time:"13:07",reason:"private detail",patientId:"private id"};
for(const lang of ["en","so"])for(const kind of ["Scheduled","Changed","Cancelled","Pending","Declined","Delay","Reminder"]){
  const draft=messageText(visit,kind,lang);
  assert(draft.includes("2030-04-03 · 13:07 EAT"));
  assert(!draft.includes("private"));
  assert(draft.includes("+252 61 582 0767"));
}
assert.equal(messageLinks("invalid","Hello"),null);
assert.equal(messageLinks("0610000000","   "),null);
assert.deepEqual(messageLinks("0610000000","Time & date"),{
  whatsapp:"https://wa.me/252610000000?text=Time%20%26%20date",
  sms:"sms:+252610000000?body=Time%20%26%20date"
});
console.log("OK English and Somali drafts, no medical details, phone and URL validation");
