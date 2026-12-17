# Mogadishu Health Cluster release guide

[Dashboard](current-dashboard.png) · [Directory](current-doctors.png) · [Appointment table](current-appointments.png) · [Patient queue](current-queue.png)

## Start with the read-only tour

Serve this folder over HTTP and open [Explore the sample hospital](../app.html?demo=1). The same link appears on the sign-in page. This route loads the shared interface with a set of fictional records in memory. It never initializes Firebase or downloads a signed-in person's records. Links to patients, printing, report filters and the ticket board work with the sample set. Updates require a staff login in the main application. A reload rebuilds the preview.

The eight named profiles use illustrative details for a university demonstration. The blue AI portrait was approved for Dr. Abas CaaQil. The woman on the dashboard uses the original team photograph. The labels identify the illustrations and invented profiles. Leave unverified ages, qualifications and phone numbers blank when entering other people. No rating is collected. The existing project did not have a patient review workflow.

## Prepare the existing project

1. Confirm the authenticated project and database in Firebase. Compare the deployed rules to this revision. Export and retain a trusted copy of all Firestore documents, including counters, locks, user profiles, audit events and the current rules. Keep those files outside the web folder and repository. A JSON export from the portal contains only clinical collections.
2. Check existing patient documents for `hospitalId`, appointments for `dayNumber`, and the counters at `counters/patients` and `appointmentDays/{YYYY-MM-DD}`. If numbers already exist, verify uniqueness and the counter high-water marks, including deletions. Any mismatch requires a trusted administrator to reconcile the register before writes resume. Never initialize a counter from collection size.
3. In a maintenance window, pause registrations and bookings, close older tabs, and publish [firestore.rules](../firestore.rules) for the existing database. Deploy the matching frontend from the existing Pages source. Refresh open browsers. Older clients cannot make unnumbered registrations or bookings under the new rules.
4. Sign in as an administrator while online. The first synchronized patient list triggers automatic assignment of missing patient IDs. To retry or number older appointments, use **Settings → Hospital IDs → Assign missing numbers**. This processes legacy patients by registration date, timestamp and stable document key, and appointments by date, time and document key. Each transaction rereads the row before assigning a number. It skips already numbered records. Interrupted work can be resumed. Records without dates should be reviewed first. Existing Firestore keys, references and previously assigned numbers remain unchanged.
5. Run **Settings → Sync reservations** and investigate conflicts before reopening booking. Compare the pre-upgrade copy, review a previous patient and card, and confirm the numbers persist after reload. For a rollback, preserve the updated counters even when restoring the frontend. A trusted restore must recover records, counter history and locks consistently. The browser stops imports when a numbered record does not match its register.
6. The normal **Backup → Load sample data** command writes fictional records to Firestore and consumes sequence numbers. Reserve it for a dedicated demonstration database. It skips existing samples except the original three unchanged sample names, checks collisions and never creates authentication accounts. Prefer the read-only link for a presentation.

## Sign-in identity

Sign in to the intended existing administrator account. Confirm the current address and UID in Firebase Authentication. In **Settings → Change sign-in email**, enter the new address and current password, approve the verification request and open the link in the new mailbox. Sign out and sign in with the new address and unchanged password. Confirm the same UID, administrator role and staff directory address. If the new mailbox is unavailable or already belongs to another user, stop and use Firebase's authorized account recovery process. Never transfer another user's login. No address or password is embedded in the web application.

The [Firebase verification API](https://firebase.google.com/docs/reference/js/auth#verifybeforeupdateemail) handles the sign-in change. Rules restrict the Firestore email mirror to the signed-in administrator's verified token. Profile edits cannot change roles. The [transaction rules](https://firebase.google.com/docs/firestore/manage-data/transactions#data_validation_for_atomic_operations) check both the counter increment and its matching record.

## Operation

On the first connected administrator sign-in, the app adds missing profiles from the eight-doctor directory and their required departments. It keeps name matches, preserves occupied record IDs, and writes an activity entry for each addition. The new records are marked as fictional. No patients, appointments, logins, bills or inventory are imported. To recover a missing profile later, use **Doctors → Add missing doctors**.

* The first hospital ID is **A100**. A single register advances on registration. Appointment numbers use independent date registers starting at **No. 1**. Cancellation and deletion leave gaps. Moving an appointment to another date takes a number on that date. Changing time on the same date keeps its number.
* QR links carry the hospital ID and the original document reference. The application requires staff sign-in and checks both values against the signed-in user's authorized records. Existing cards still use the original protected link. Never publish a QR image for a real patient.
* **Active** and **Inactive** represent registration status. Archive and Restore keep clinical history. The queue date selector separates check-ins by hospital day. Positions apply per doctor. Emergency priority changes the order and writes an audit entry. Only ticket codes and desk numbers appear on the public board.
* Use **Verified for calls and WhatsApp** only after confirming the number and consent for contact. Changing the number clears approval. The app validates the format and provides a dialer link and an empty WhatsApp conversation. It never sends a message.
* A browser test uses simulated sign-ins and a loopback Firestore emulator. A live sign-in, real verification email, mobile camera and deployed Pages site require separate checks. All university demonstrations should use fictional records.
