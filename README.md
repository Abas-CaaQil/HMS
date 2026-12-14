# E5 Hospital Management System

HTML, CSS, vanilla JavaScript, Firebase Authentication and Firestore. No server needed.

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
| role | `admin`, `staff` or `doctor` (lowercase) |

## Run on your computer

The files must be served, not double-clicked. In VS Code, install **Live Server**, right-click `index.html` and choose **Open with Live Server**.

## Deploy to GitHub Pages

1. Create a GitHub repository and upload the **contents** of this folder, so `index.html` is at the top level.
2. Go to **Settings > Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, then Save.
3. In Firebase, open **Authentication > Settings > Authorized domains** and add `YOURNAME.github.io`.

## Demo order

1. Sign in as admin, open **Backup** and click **Load sample data**.
2. Register a patient, then book an appointment.
3. In a second browser (or a private window), sign in as doctor and add a medical record. The first screen updates by itself.
4. As staff, create a bill, record a part payment and print the receipt.

## Who can do what

| Data | Admin | Staff | Receptionist | Cashier | Doctor |
|---|---|---|---|---|---|
| Patients | Manage | Manage | Add and edit | View | View |
| Appointments | Manage | Manage | Manage | No access | View own |
| Doctors, departments | Manage | View | View | View | View |
| Medical records | Manage | No access | No access | No access | Manage |
| Bills and reports | Manage | No delete | No access | No delete | No access |
| Accounts and backup | Yes | No | No | No | No |

The rules in `firestore.rules` enforce this on Firebase's servers; hiding buttons is only for convenience.

## Limits (good to mention in your presentation)

- Accounts and roles are created in the Firebase console.
- Each doctor sees only their own appointments (`doctorId` in their `users` document). Medical records are shared by all doctors.
- Double-booking and "cannot delete a linked record" checks run in the app, not in the rules.
- Restore merges a backup into the database; it does not erase newer entries.
- Use fictional data only.
