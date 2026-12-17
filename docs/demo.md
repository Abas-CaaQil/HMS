# Mogadishu Health Cluster | Five-minute university demonstration

## A100 and the first booking

For a presentation without staff access, open **Explore the sample hospital** on the sign-in page. It has A100 onward, two inactive patients, eight doctor profiles, appointments, a queue, records, inventory, reports and staff examples. It is a read-only tour. Mutations require the signed-in exercise below.

To demonstrate **A100**, use a separate fresh university test database with the [matching rules](../firestore.rules), an authorized administrator, a department and an available doctor. Leave the patient and appointment registers empty. Keep the read-only dashboard in a second tab for a populated analytics example. Loading samples into the fresh register first consumes A100. Never reset a populated register for a demonstration.

## Before the session

Use a dedicated Firebase demo project with fictional data. Complete the [release steps](upgrade.md) first. Use the read-only tour for samples or a separate populated test database for the queue exercise. Sign in as admin and prepare a second browser as staff. Prepare a doctor login linked to the first demo clinician. Keep a QR image from a fictional patient ID card on this computer. Prepare two scheduled visits for today for the same doctor before the presentation. A late presentation may require booking those visits earlier in the day. Leave both unchecked. Allow the queue board to open in a new tab.

## Presentation

| Time | Show | What to say |
| --- | --- | --- |
| 0:00–0:35 | Dashboard | “This is the operations view for Mogadishu Health Cluster. These figures come from the records the current role can read. The date and daily counts follow Mogadishu time.” Point out today's visits, the queue and the inventory alert. |
| 0:35–1:05 | Doctors | “The same directory supports cards for finding a clinician and a table for administration.” Filter by specialty. Open a profile, point out the days, hours and slot length. Mention the fictional demo portraits. |
| 1:05–1:40 | Patients | Register two fictional patients in the fresh workspace. Point out **A100** and **A101**, refresh, search for A100 and open the ID card. Scan the QR image with an authorized account. “The code carries a record link. Reading the record still requires a permitted account.” |
| 1:40–2:30 | Booking | Select a department and a future slot. Choose the same time in both browsers before submitting. Save both. Point out the conflict and the single appointment. Show **No. 1** for the first appointment of the day and disabled past times. The date counter, doctor slot and appointment commit together. A new date has an independent counter. |
| 2:30–3:30 | Patient queue | Filter by department and check in the two prepared visits. Open **Queue board** and project only that tab. Select **Emergency** on the second visit and check the original appointment number stays unchanged. Show the new position under the urgent-first policy. Call next. Show the code and desk change. As the assigned doctor, start and finish the visit. Staff determine priority. The queue does not perform clinical triage. |
| 3:30–4:05 | Patient ID and history | Use **Patients → Scan patient ID → Choose image** with the prepared QR. Show the timeline under admin, then the assigned doctor's view. The code contains a link. Each viewer must already have permission. |
| 4:05–4:40 | Reports and activity | Filter by date, display department totals and print preview. Show the queue events in **Activity log**. “Each entry stores the actor ID, the record, the outcome and a server timestamp.” |
| 4:40–5:00 | Accessibility and conclusion | Toggle dark mode and Somali. “One responsive application connects reception, clinicians and finance. We tested simultaneous bookings and access rules in a local Firestore emulator.” |

If a phone cannot reach a local development address, use the HTTPS demonstration URL or open the timeline directly. The offline page contains no patient data. A connection is required for the live demonstration.

## Engineering points for questions

- **Contention.** The slot document key combines doctor ID, date and time. Firestore retries a transaction if a document it read changes. The second booking then sees the first reservation. Rescheduling releases the prior slot in the same operation.
- **Access.** The rules and listeners scope doctor appointments and notes to the account's linked doctor profile. Cancellations update the patient assignment in the same transaction.
- **Traceability.** The app writes the event and the associated record together. Rules check the author and server time and disallow changing or deleting events. Client-reported events have limits. A backend would be needed to capture all rejected actions independently.
- **Deployment.** GitHub Pages serves static files. Firebase provides identity, database rules, transactions and real-time subscriptions.
