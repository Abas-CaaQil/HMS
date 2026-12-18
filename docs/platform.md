# DaryeelHub operations

Sign in at owner.html as the protected Group 5 account. Use Manage to change an existing hospital or Register hospital to add a new one. Active grants access immediately, including public requests. Confirm approval first. Pending and Suspended close access. The four named directory contacts initially have owner-only workspaces. They remain public contact listings until configured.

Open Accounts from an active hospital and choose Create hospital admin. Use a different email for each employee login. Firebase Authentication is shared. A hospital administrator manages Doctor, Staff and Cashier memberships within that hospital. Register the doctor before linking a doctor login. Revoking a membership removes that hospital's access, while preserving the underlying login. To publish availability, use Booking requests → Online directory. Do not use private setup areas for patient data.

## Manual billing

Choose a monthly or annual plan and enter the total fee for one cycle. A zero fee grants free access. Issue each invoice manually. Record payment only after checking the actual transfer. Enter a transaction reference, never card or banking credentials. Paid and void entries remain in the ledger. The amount collected and the sum of open invoices are distinct from the monthly equivalent of contract fees. Billing never changes hospital access.

## Deployment

MHC uses existing root documents. Each additional site uses hospitals/{id}/… with a tenant query parameter. Never infer authorization from this parameter. Edit hospital-template.rules and run node build-rules.mjs, then node build-rules.mjs --check. Deploy the generated firestore.rules only after emulator tests. The owner dashboard manages the shared project. Separate deployments built with build-site.mjs use independent Firebase projects and do not inherit these switches.

Use the hospital backup screen to download encrypted files with separate passphrases. Backups of core registers are not full database snapshots. Keep files and passphrases outside the public repository. Test restoration on an isolated system. Do not assume automatic disaster recovery.

Authenticator enrollment is disabled until Firebase Authentication is upgraded to Identity Platform and TOTP is enabled. Before changing authenticatorEnrollment in js/firebase.js, verify enrollment, recovery and sign-in on a test project and update the deployment note in owner.html. Cloud backup schedules require separate configuration. Custom domains require control of hosting and DNS.

Before a clinical launch, confirm hospital authorization, privacy controls, least-privilege access, staff identity, recovery and audit procedures. Verify contacts and replace platform defaults with authorized contact details as appropriate.
