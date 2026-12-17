# Upgrade and release notes

## Design review

The reference photos show a compact left menu, patient archive tabs, doctor cards and table views, a reception queue, account settings and dashboard shortcuts. The photos do not show how roles, concurrency or storage work. At laptop size the low-contrast controls and dense tables in the reference are difficult to scan. The updated app pairs the existing navy navigation and blue actions with labelled mobile rows, larger touch targets, a separate urgent indicator and direct links from profiles into booking.

## Release order

Read the [register and identity migration guide](registers.md) before enabling any new writes.

1. Use a separate demo Firebase project with fictional records. Save a copy of the existing data before a rollout. The Firebase configuration in this workspace is unchanged.
2. Close old clients during the change. Publish the complete `firestore.rules` file in the intended project's Firestore Rules panel and release this version of the static files together. Both versions rely on matching rules. The old rules reject new activity, inventory and reservation writes. The updated rules require matching audit entries for most writes, which old clients do not supply.
3. Publish `index.html`, `app.html`, `board.html`, `offline.html`, `manifest.webmanifest`, `sw.js`, and the `assets/`, `css/`, `images/` and `js/` directories at the same level on GitHub Pages. Authorize the Pages domain in Firebase Authentication. Use HTTPS for installation and camera access.
4. Before doctor sign-in or new bookings, have an admin run **Settings → Hospital IDs → Assign missing numbers**, then **Settings → Sync reservations**. This now links existing non-cancelled appointments to their patients as well as reserving slots. It records assignment changes and never runs automatically. Check the count. Reconcile duplicates or missing patient references before retrying. Check a known assignment in a doctor account. Missing assignments hide patient profiles from doctors.
5. Review doctor schedules. Profiles without saved hours start with Saturday through Thursday, 08:00–17:00, 30-minute appointments. Edit the schedule, days, leave, photo, degree and biography under **Doctors**. The demo doctors have explicitly different hours for presentation. Times follow local time in Mogadishu, Somalia. Patient counts include archived entries, which stay linked to history. Growth counts only dated registrations.
6. Use a dedicated demo project to load samples. The read-only sample hospital is available from sign-in. Importing the sample records consumes permanent numbers and can update legacy fictional profiles. Restores run sequentially and preserve unrelated records. If an error interrupts restore, earlier entries may have committed. Staff accounts, logs and settings are separate from the record backup.

## How to use the new tools

- **Doctors** see their own notes and appointments. A new doctor note needs a matching non-cancelled appointment. Assignment fields on the patient are maintained in the booking transaction and reconstructed during restore. A completed appointment retains the assignment. Removing or cancelling the last matching appointment removes that doctor's access to the patient profile. Front desk roles manage these links through bookings. The fields are part of the existing patient documents. For larger deployments, move assignment history and staff-specific projections to a trusted service.
- **Queue board** opens a new tab on the reception computer. Move only that tab to the projector. It receives daily appointment numbers, desk numbers and call state over a local browser channel. Reception can enable first names and last initials with patient permission. Keep the signed-in reception tab open. If it loses the feed, the board clears after about 12 seconds. A refresh or sign-out requires relaunching from reception. Use Admin settings to assign any missing appointment numbers before presenting. Desk numbers follow sorted doctor IDs, so keep the roster fixed during a demonstration.
- **Availability** estimates use working hours, leave and the called or consulting queue. Only reception roles see the next opening across all appointments. Final slot availability is checked on save. The seven-day payment trend uses individually dated payments. Undated historical amounts remain in lifetime totals only.

- **Patient cards** contain a URL with the Firestore record ID in its fragment. New patients receive automatically generated IDs. Do not put names, phone numbers or clinical information in custom document IDs. Use **Patients → Scan patient ID** with a camera or image, or scan the printed card with the phone camera. The in-app reader accepts links for this site only. Sign-in and access to that specific patient are required. The short ID is for searching. The QR uses the complete ID.
- **Reception** checks in a scheduled appointment for today. For a walk-in, register the patient and book an open slot first. Waiting positions are per doctor. Admins can set urgent-first or a 30-minute priority boost. A clinician can start and finish a called appointment assigned to their profile. Older active entries remain visible until finished or cancelled.
- **Inventory** is available to admin and staff for entry and stock adjustments. Doctors have read access. Quantity changes run in a transaction. Alerts appear at or below the batch threshold, within 30 days of expiry, or after expiry.
- **Reports** use invoice and appointment dates. The payment-method breakdown shows payments attached to the matching invoices. Department counts use each doctor's current assignment. Unverified ratings are no longer shown.
- **Settings** supports profile, photo and password changes. Administrators can verify a new sign-in address with their current password and the link sent to the new mailbox. Account roles remain in Firestore. Admins can change non-admin roles and revoke access. Revocation removes the role profile, retaining the existing Firebase Auth account behavior.
- **Activity log** shows up to 100 recent entries to admins. The rules bind the actor to the authenticated UID, require server time and forbid modification and deletion of entries. Some failed actions are recorded on a best-effort basis. Events generated by the client cannot guarantee independent capture of every rejected operation.
- **Installation** uses the browser’s install or Add to Home Screen command when available. Public assets and the offline explanation are cached. Login and hospital data require connectivity. No persistent Firestore offline database is enabled. The language and theme preferences are saved locally. Somali covers the main interface. Clinical text stays in its entered language. Some technical errors and secondary text can remain in English.

## Verification

Doctor listeners include the same constraints as their read rules because Firestore evaluates the whole potential result of a query. See [Firebase guidance on secure queries](https://firebase.google.com/docs/firestore/security/rules-query). The booking and call handlers read their reservation documents before issuing writes. A concurrent change can rerun the handler, so visible success feedback stays outside the transaction. See [Firebase transactions](https://firebase.google.com/docs/firestore/manage-data/transactions).

The isolated Firestore emulator suite uses only a loopback emulator and the project ID `demo-mhc`. It clears that demo database at the start. Never use a shared emulator for the suite. With a dedicated Firestore emulator on port 8971, run the following from the workspace root. These test packages stay outside the hosted app.

```powershell
npm.cmd install --prefix tests --no-save --ignore-scripts firebase@10.12.2 @firebase/rules-unit-testing@3.0.4
node tests/firestore.mjs
```

The suite exercises the transaction code and rules using fictional identities. To run the independent logic tests, use `node tests/domain.mjs` with Node 22 or later.

The Chrome suite uses separate fictional fixtures. It resets only `demo-mhc-browser` on the dedicated loopback emulator at port 8971. Firebase Auth identities are simulated, while Firestore listeners, writes and rules use the emulator. Install the browser runner outside the hosted folder, with the emulator already running. Set `MHC_BROWSER` to your installed Chromium executable if it differs.

```powershell
$env:MHC_TOOLS = Join-Path $env:TEMP 'mhc-browser-tests'
$env:MHC_BROWSER = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm.cmd install --prefix $env:MHC_TOOLS --no-audit --ignore-scripts playwright-core@1.57.0
foreach ($module in @('app','firestore')) {
  $file = "firebase-$module.js"
  Invoke-WebRequest -Uri "https://www.gstatic.com/firebasejs/10.12.2/$file" -OutFile (Join-Path $env:MHC_TOOLS $file)
}
node tests/browser.mjs
```

The test runner writes screenshots to the temporary `previews` directory. There is no test login or emulator switch in the hosted app. No production deployment, real account change, physical print, phone camera scan or device installation was performed.

## Earlier release file inventory

See the [numbering and account migration guide](registers.md) before deployment.

| Area | Changed or added files |
| --- | --- |
| Entry points and installation | `app.html`, `index.html`, `offline.html`, `manifest.webmanifest`, `sw.js` |
| Interface and language | `css/clinical.css`, `js/brand.js`, `js/preferences.js`, `js/ui.js` |
| Views and actions | `js/app.js`, `js/care.js`, `js/commands.js`, `js/directory.js`, `js/login.js`, `js/overview.js`, `js/workspace.js` |
| Data and verification | `js/domain.js`, `js/operations.js`, `js/sample.js`, `js/schema.js`, `firestore.rules`, `tests/firestore.mjs` |
| Assets | `assets/qrcode.js`, `assets/qr-LICENSE.txt`, `images/demo-doctors.jpg`, `images/install.svg` |
| Documentation | `README.md`, `docs/visual-assets.md`, `docs/demo.md`, `docs/upgrade.md` |
| Preview images in docs | `dashboard.jpg`, `doctors.jpg`, `medicines.jpg`, `phone.jpg`, `queue.jpg`, `sign-in.jpg`, `slots.jpg`, `somali.jpg`, `timeline.jpg` |

The original bilingual wordmark, square icon, Firebase project configuration, existing style sheets and hosting stack are preserved.
