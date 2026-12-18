# DaryeelHub operations

Sign in at owner.html with the platform account. This console manages contracts, subscriptions and branding. The Firestore client policy does not grant the platform owner clinical or staff access. Project console and server credentials remain a separate administrative boundary.

A hospital administrator invited to several hospitals with the same email can open hospitals.html from the directory. Select Activate invitation once, choose a private password of at least 12 characters, verify the inbox and sign in. Existing users can sign in directly. Selecting an assigned hospital claims its invitation on first use. Use Switch hospital in the sidebar to return. Each hospital keeps a separate account profile and records. Never share the login between people. The platform owner uses owner.html separately.

Register a hospital with its first Hospital Super Admin email. Copy the staff link from an active listing. The invited person opens staff.html for that specific hospital, enters the assigned email and a unique password of at least 12 characters, and selects Activate a hospital administrator invitation. They verify the email, then return to the same hospital and select Admin / Hospital Super Admin. Existing verified sign-ins can claim their seat by signing in. Only one verified account can claim each invitation. Changing a claimed administrator requires a privileged, independently verified recovery process.

The hospital Super Admin can create and revoke ordinary administrators. The clinical roles remain Admin, Doctor, Staff and Cashier. The platform owner cannot enter these workspaces. Pending and Suspended block access. Private sites that have no published listing accept their designated verified administrator for setup only. Confirm hospital authorization before collecting any real patient information.

Use the image library in Manage hospital to select independent page images or upload a logo and cover. Keep contracts and internal information out of the public announcement.

## Manual billing

Choose a monthly or annual plan and enter the total fee for one cycle. A zero fee grants free access. Issue each invoice manually. Record payment only after checking the actual transfer. Enter a transaction reference, never card or banking credentials. Paid and void entries remain in the ledger. The amount collected and the sum of open invoices are distinct from the monthly equivalent of contract fees. Billing never changes hospital access.

## Deployment

MHC uses existing root documents. Each additional site uses hospitals/{id}/… with a tenant query parameter. Never infer authorization from this parameter. Edit hospital-template.rules and run node build-rules.mjs, then node build-rules.mjs --check. Deploy the generated firestore.rules only after emulator tests. The owner dashboard manages the shared project. Separate deployments built with build-site.mjs use independent Firebase projects and do not inherit these switches.

Use the hospital backup screen to download encrypted files with separate passphrases. Backups of core registers are not full database snapshots. Keep files and passphrases outside the public repository. Test restoration on an isolated system. Do not assume automatic disaster recovery.

Authenticator enrollment is disabled until Firebase Authentication is upgraded to Identity Platform and TOTP is enabled. Before changing authenticatorEnrollment in js/firebase.js, verify enrollment, recovery and sign-in on a test project and update the deployment note in owner.html. Cloud backup schedules require separate configuration. Custom domains require control of hosting and DNS.

Before a clinical launch, confirm hospital authorization, privacy controls, least-privilege access, staff identity, recovery and audit procedures. Verify contacts and replace platform defaults with authorized contact details as appropriate.
