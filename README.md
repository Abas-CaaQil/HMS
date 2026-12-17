# Mogadishu Health Cluster

A staff portal built with HTML, CSS, vanilla JavaScript, Firebase Authentication and Firestore. The static frontend needs no build step.

## Current release

[Dashboard preview](docs/current-dashboard.png) · [Daily appointments](docs/current-appointments.png) · [Reception queue](docs/current-queue.png) · [Read-only demo](https://abas-caaqil.github.io/HMS/app.html?demo=1) · [Registration and deployment guide](docs/registers.md) · [Five-minute presentation](docs/demo.md)

For an existing installation, review the numbering migration before publishing the frontend. The demo link is also available on the sign-in page.

## Guides

[Doctor directory](docs/current-doctors.png) ? [Release steps](docs/upgrade.md) ? [Sign-in page](https://abas-caaqil.github.io/HMS/)

This is a university demonstration. Use fictional data only. Never commit a database export, credentials or personal records.

## Local use

Serve the folder over HTTP. In VS Code, open `index.html` with Live Server. The existing Firebase project is already configured. The initial Firebase project creation instructions below are for a new project only. Use fictional data for demonstrations.

- Press **Ctrl + K** or **Command + K** to find a patient, doctor or permitted page. Press **Escape** to close search.
- Use the top-left button to collapse the sidebar or open the phone menu.
- Record directories show ten rows per page. Search and filters apply to the entire list.
- The overview reflects records available to the current role. The appointment chart includes scheduled and completed visits. Choose either seven-day period to include today.
- **Reports** and individual payment receipts have separate print layouts.


## Firebase setup (first time)

1. **Create a project.** Go to https://console.firebase.google.com, choose **Create a project** and name it (Google Analytics is not needed).
2. **Register the web app.** In Project settings, under "Your apps", click the web icon `</>`. Copy the values of `firebaseConfig` into `js/firebase.js`. This config is safe to publish; the security rules protect the data.
3. **Enable login.** Open **Authentication**, click Get started, and enable **Email/Password**.
4. **Create the database.** Open **Firestore Database**, create a database, and pick **production mode**.
5. **Add the rules.** In Firestore, open the **Rules** tab, replace everything with the contents of `firestore.rules`, and click **Publish**.
6. **Create accounts.** In Authentication > Users > **Add user**, create three accounts (admin, staff, doctor). Copy each **User UID**.
7. **Give each account a role.** In Firestore > Data, start a collection named `users`. For each account add a document whose **Document ID is the User UID**, with two string fields:

| Field | Value |
|---|---|
| name | for example `Admin User` |
| role | `admin`, `staff`, `doctor`, `receptionist` or `cashier` (lowercase) |

## Deploy to GitHub Pages

1. Publish `index.html`, `app.html`, `board.html`, `offline.html`, `sw.js`, `manifest.webmanifest`, `assets/`, `css/`, `images/` and `js/` at the top level.
2. Go to **Settings > Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, then Save.
3. In Firebase, open **Authentication > Settings > Authorized domains** and add `YOURNAME.github.io`.

## Demo order

1. Only in a dedicated fictional demo database, sign in as admin and use **Backup → Load sample data** once. Fixed example IDs may overwrite matching records.
2. Register a patient, then book an appointment.
3. In a second browser, sign in as the doctor assigned to that appointment and add a medical record. The first screen updates automatically.
4. As staff, create a bill, record a part payment and print the receipt.

## Who can do what

| Data | Admin | Staff | Receptionist | Cashier | Doctor |
|---|---|---|---|---|---|
| Patients | Manage | Manage | Add and edit | View | Assigned patients |
| Appointments | Manage | Manage | Manage | No access | View own |
| Doctors, departments | Manage | View | View | View | View |
| Medical records | Manage | No access | No access | No access | Read and edit own, add for assigned patients |
| Bills and reports | Manage | No delete | No access | No delete | No access |
| Queue | Manage | Manage | Manage | No access | Assigned visits |
| Inventory | Manage | Manage | No access | No access | View |
| Account settings | Own | Own | Own | Own | Own |
| Activity log | View | No access | No access | No access | No access |
| Accounts and backup | Yes | No | No | No | No |

This table describes the interface. The Firestore rules define server-side access separately.

## Existing limitations

- Set up the first admin in the Firebase console. Admins can add staff logins in **Staff accounts** and doctor logins in **Doctors**.
- Each doctor needs a valid `doctorId` in their `users` profile. A non-cancelled appointment, including a completed visit, links the patient to that doctor. Only admins can delete medical notes. Doctors retain access to their own notes.
- Active appointments reserve a unique slot in a Firestore transaction. Linked-record deletion checks still run in the UI.
- Restore merges a backup into the database; it does not erase newer entries.
- Use fictional data only.
