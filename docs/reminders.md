# WhatsApp appointment reminders

The server function targets two minutes before the scheduled appointment in Mogadishu. It runs once a minute, independently of the receptionist’s device. Network and provider delays can affect delivery. No browser stores a messaging secret.

## Activation

1. Verify hospital ownership of +252 61 582 0767 with Twilio WhatsApp Business. Approve a utility template with one variable for local time. Suggested wording is “Mogadishu Health Cluster reminder. Your appointment is at {{1}} EAT.” Do not put patient names, visit reasons or medical information in the template.
2. Confirm the hospital authorizes billing for Firebase Functions, Cloud Scheduler and WhatsApp. Use the Firebase Blaze plan for the server deployment. Configure an authorized staff process for opt-outs before activation.
3. From the project root run `firebase functions:secrets:set MHC_TWILIO --project hospital-e5 --config firebase.reminders.json`. Provide a JSON object in the private prompt with the keys `account` (AC account SID), `key` (SK API key SID), `secret` (API key secret) and `template` (HX content SID). Keep all values outside the repository and the browser.
4. Install dependencies with `npm ci --prefix functions`. Run `node tests/reminder.mjs` and deploy only this codebase with `firebase deploy --only functions:reminders --project hospital-e5 --config firebase.reminders.json`. Verify the schedule and a controlled, authorized test before using patient contacts.
5. Staff record verified phone and explicit reminder permission in the patient profile. Clear permission immediately upon withdrawal. Editing the phone clears both options. Training records and training directory doctors are excluded.

## Operations

Only confirmed scheduled appointments are eligible. Check-ins, cancellations and past appointments are skipped. A booking made after the scheduled reminder minute may receive no reminder. Each appointment and start time can be claimed once, including across scheduler retries. Private Firestore reminderReceipts entries hold the state and timestamps. Accepted means the provider accepted the request. Check delivery in the provider console. If the state is unknown or remains claimed, check before manually contacting the patient to avoid duplicates. Use the hospital's approved retention policy for these records.
