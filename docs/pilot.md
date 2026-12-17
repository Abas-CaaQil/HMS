# Hospital workflow pilot

Use fictional records for onboarding and acceptance tests. The public preview runs locally in the browser. It never imports hospital data.

## Scope

- The pilot keeps new ward, lab, pharmacy, credential review, insurance and request management screens restricted to administrators. Existing clinician, desk and cashier permissions are unchanged. Validate clinical responsibilities and segregation of duties before clinical rollout.
- The ward map groups beds by ward and room label. It represents capacity, not building geometry. The same patient cannot occupy two beds through the admission transaction. A discharge summary moves the bed to Cleaning. Mark it cleaned before the next admission.
- Lab orders start from a medical record. A reviewer must check the result and supply a confirmation before attachment. Integration with analyzers and independent reviewer identity enforcement require further work.
- A prescription is free text. A trained operator checks the selected product, patient, batch and quantity. One dispensing operation per record is supported. Do not use for partial fills, substitutions or multiple lines. The app does not check interactions or provide treatment advice.
- Record credential evidence only after checking the issuing authority. The review represents a hospital attestation. No external registry is contacted.
- Payment reconciliation compares payments dated in the selected interval with a manually entered total. Claims are internal tracking entries. Filing, settlement and refunds with providers are external. A settlement reference does not post a second payment.
- A phone QR opens a temporary snapshot for anyone holding it. Obtain consent. The patient can submit one preferred follow-up date and period during the sharing window. Confirm identity and time before using Book. A downloaded calendar reminder must be imported into the patient's calendar. No automated texts are sent.
- Workload estimation fits a linear model to eight weeks of aggregate volumes. The optional AI brief requires a browser with an already available Summarizer model. Source totals remain visible. Review estimates manually and never use them for triage.

## Recovery and isolation

Encrypted exports use a staff-held passphrase. Keep recovery material separately. Restore validates core registers and uses the existing numbered register. Restore writes are sequential. A failed operation can be partial. Care history is retained in the encrypted archive for reference, not re-imported. Configure and test separate project-level backups for full recovery, including identity, counters and logs. Clear expired shares and unused booking request documents under the hospital retention policy.

Offline fallback can export a single encrypted registration draft after the service worker has installed. Reconnect, sign in as administrator, choose Backup and import the file, review for duplicates and complete registration. Clear the downloaded draft according to the hospital's retention policy. No clinical record database is stored for offline browsing.

For another hospital, provision independent Firebase Auth, Firestore and a separate HTTPS origin. Run `node build-site.mjs public-web-config.json new-output-directory` using only the Firebase web configuration and an HTTPS publicRoot ending in /. The build output is static. Apply the tested rules separately, configure staff access and verify QR links before launch. No cross-site records or sign-in are shared. The build does not provision accounts, copy records or change the branding. No second hospital is configured here.

## Verification

Run `node tests/domain.mjs` and `node tests/suite.mjs`. The Firestore integration tests require the isolated demo emulator on loopback port 8971 and test dependencies as described in the repository. Never point fixture tests at production.
