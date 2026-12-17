# Hospital workflow pilot

Use fictional records for onboarding and acceptance tests. The public preview runs locally in the browser. It never imports hospital data.

## Scope

- Pharmacy is an administrator pilot. The three read-only examples never change stock. A live prescription supports one inventory batch and one dispensing event per medical record. Staff must check the selected product and quantity manually. Partial fills and multiple products per prescription are unsupported.

- The pilot keeps credential review and insurance screens restricted to administrators. Existing clinician, desk and cashier permissions are unchanged. Validate clinical responsibilities and segregation of duties before clinical rollout.
- Record credential evidence only after checking the issuing authority. The review represents a hospital attestation. No external registry is contacted.
- Payment reconciliation compares payments dated in the selected interval with a manually entered total. Claims are internal tracking entries. Filing, settlement and refunds with providers are external. A settlement reference does not post a second payment.
- A phone QR opens a temporary snapshot for anyone holding it. Obtain consent. A downloaded calendar reminder must be imported into the patient's calendar. No automated texts are sent.
- Workload estimation fits a linear model to eight weeks of aggregate volumes. The optional AI brief requires a browser with an already available Summarizer model. Source totals remain visible. Review estimates manually and never use them for triage.

## Recovery and isolation

Encrypted exports use a staff-held passphrase. Keep recovery material separately. Restore validates core registers and uses the existing numbered register. Restore writes are sequential. A failed operation can be partial. Care history is retained in the encrypted archive for reference, not re-imported. Configure and test separate project-level backups for full recovery, including identity, counters and logs. Clear expired shares and unused booking request documents under the hospital retention policy.

Offline fallback can export a single encrypted registration draft after the service worker has installed. Reconnect, sign in as administrator, choose Backup and import the file, review for duplicates and complete registration. Clear the downloaded draft according to the hospital's retention policy. No clinical record database is stored for offline browsing.

For another hospital, provision independent Firebase Auth, Firestore and a separate HTTPS origin. Run `node build-site.mjs public-web-config.json new-output-directory` using only the Firebase web configuration and an HTTPS publicRoot ending in /. The build output is static. Apply the tested rules separately, configure staff access and verify QR links before launch. No cross-site records or sign-in are shared. The build does not provision accounts, copy records or change the branding. No second hospital is configured here.

## Verification

Run `node tests/domain.mjs` and `node tests/suite.mjs`. The Firestore integration tests require the isolated demo emulator on loopback port 8971 and test dependencies as described in the repository. Never point fixture tests at production.
