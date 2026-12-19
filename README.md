# MineGuard Cloud

A Firebase-backed hackathon demo for five fictional mines. Your existing web project ID is `minegaurd-7881c`. Keep that exact spelling. The Firebase web configuration is already in `src/firebase.ts`.

## First run on Windows

1. Extract the ZIP into a **new folder**. Open the inner **MineGuard-Cloud** folder in VS Code. You should see `package.json` and `firestore.rules` together. Keep your previous folder as a backup.
2. Open [Firebase Console](https://console.firebase.google.com/project/minegaurd-7881c/firestore/rules) → **Firestore Database → Rules**. Copy the current starter rules somewhere safe. Copy **all** of `firestore.rules` from VS Code into the Rules editor, replacing the starter rules, and select **Publish**. This file covers `users` and `mgRows`. If you have unrelated collections, preserve their required rules separately. Remove any overlapping public test-mode grants.
3. In **Authentication → Users**, check the four accounts below. Keep the passwords you set yourself. In **Firestore Database → Data**, check the matching profile documents in the default database. Skip account creation if they already exist.
4. In VS Code open **Terminal → New Terminal**. Run each line separately. Node.js 22 LTS or 24 LTS is recommended. The lockfile keeps the WebAssembly version of Rollup for Windows.

```powershell
npm.cmd ci
npm.cmd run dev
```

5. Open the **Local** URL printed by Vite, usually [http://localhost:5173](http://localhost:5173). Choose **Corporate Admin**, enter your own password, and sign in. The account buttons fill the email only.
6. Click **Initialize network** once if offered. Wait for **Live**. This creates shared sample records in `mgRows`. There is no cloud reset button. Your older browser-only demo stays separate.
7. Keep the terminal running. To stop it, press Ctrl+C. To restart later, run `npm.cmd run dev` from the same folder.

## Accounts and roles

Each profile document ID must equal the exact Authentication UID, with no spaces. Use the path `users/<UID>`. Add three **string** fields called `email`, `name` and `role`. The email must match the sign-in account. Enter a display name, and use the lowercase role in this table.

| Email shortcut | Example name | role | Typical actions |
| --- | --- | --- | --- |
| admin@mineguard.demo | Anita Rao | admin | Initialize the workspace, assign work, review, run shared demo simulations |
| manager@mineguard.demo | Vikram Sethi | manager | Assign and complete site actions, submit photos, manage workforce |
| safety@mineguard.demo | Meera Das | safety | File reports and inspections, record attendance, work on safety assignments |
| regulator@mineguard.demo | R. Khanna | regulator | Inspect evidence, request changes and approve or reject reviews |

The standard manager and officer use Jharia (`mine-jhr`). Omit the optional `mineId` field for this walkthrough. Assignment labels use the starter roster. The demo uses shared role positions, so multiple logins mapped to a role share its work list. Events record the actual Firebase UID and profile name.

**Google login** requires Google enabled in Authentication → Sign-in method. Add `localhost` and any deployed hostname in Authentication → Settings → Authorized domains. Sign in once with **Continue with Google**. If you see **Profile required**, the project owner should verify that account, then add its own UID document using its exact Google email, name and assigned role. Click Retry. No account can grant itself a role in the app.

## Two-minute walkthrough

Use separate Chrome profiles, a normal window and an Incognito window, or two browsers. Tabs in the same profile share a login. Multiple Incognito windows can also share a login.

1. Keep the admin workspace open on **Incidents**. In a separate browser sign in as **Safety Officer**.
2. Click **Online · Go Offline** → **Report Incident** → **Load Step 1 PPE Violation Demo**. Give it a unique title, attach a photo and click **Queue Offline Report**. Reload to show the queue survives.
3. Click **Offline (Demo On)** to restore online mode. Click **Sync Now (1)**. Show the same title and photo on the admin screen. The offline switch affects report submission only.
4. As admin, open the report, add instructions in the required description field and assign the Jharia manager a future deadline. Optional **Demo Controls → Advance Time (+48h)** affects every user's clock and can escalate overdue tasks. It persists, so skip it if you need to keep real dates.
5. Sign out of the Safety Officer window and sign in as **Mine Manager**. Open the new action. Click **Start work**, enter resolution notes, upload a photo, then submit for approval.
6. Sign in as **Regulator**, open **Approvals** and inspect the evidence. Approve the resolution or request more evidence with remarks. Show **Closed** under Incidents after approval, then open **Audit Trail**.
7. Optional demo — use **OCR Doc Scanner** with the included fictional `sample-certificate.png`. Extract text, verify it, complete the form and save it for review.

Wait for **Live** before signing out. **Saving** means confirmation is pending. A red save error means you should check the server state, role and connection before retrying. A queued report stays on that device under the signed-in account until sync succeeds. Other changes use optimistic updates and can roll back when Firestore rejects them.

## If something goes wrong

| What you see | What to check |
| --- | --- |
| Profile required | Use the UID displayed on screen as the Firestore document ID. Check the email, role and name field types and spelling. |
| Permission denied | Check the default Firestore database, published rules and current profile. Sign out and back in. Keep access restricted. |
| The other window changes accounts | Use another browser or a separate browser profile. |
| No updates on the second device | Check that both show Firebase access and Live. Turn off the simulated offline toggle and sync. Local practice is isolated. |
| Google popup fails | Allow popups, enable the Google provider and authorize the hostname. Email/password also works with its provider enabled. |
| An older version appears | Try a new browser profile or a different local port. Sync pending reports before clearing any browser data. |
| PowerShell blocks npm.ps1 | Use the `npm.cmd` commands above. |
| No connection at the venue | Use **Open isolated local practice** from login. Its role controls and reset affect only that browser. |

## Build and share

```powershell
npm.cmd run build
npm.cmd run preview
```

For a real offline reload, open the built preview online once, sign in and let the files finish caching first. Keep the same origin and browser. Use localhost or HTTPS for offline app loading, GPS and camera. Map tiles need internet. On a second phone or laptop use a shared HTTPS deployment. Each device's localhost points to itself.

For Vercel, import the folder containing `package.json`, select Vite, use `npm run build` and output folder `dist`. SPA routing is included in `vercel.json`. Add your final hostname in Firebase Authentication. Leave `VITE_USE_EMULATORS` unset. No separate Node server, private key, Cloud Functions or Storage bucket is required for this version. Publishing the site and publishing Firestore rules are separate steps.

## Backend design and boundaries

- Firebase Authentication handles email/password, Google and sign-out. A live profile listener checks the role. Firestore rules enforce access even when a client bypasses the screen controls.
- `src/services/cloud.ts` sends changed records and listens to the shared `mgRows` collection. An incident and its linked action move together. Revision checks reject stale updates. Batches include append-only event records with the signed-in actor and server time. The client supplies descriptions. Use the history for demonstrations only.
- Firestore stores incidents, corrective actions, inspections, compliance records, documents, environmental readings, workers, contractors and attendance. The mine directory and roster come from the starter dataset. Risk scores, charts and notifications are computed in the browser. No external sensors, SMS or email alerts are connected. Overdue checks run while the app is open.
- Reports and corrective action photos are resized in the browser. Use small images and documents up to 2 MB each. File content is split into bounded Firestore records. The demo reads the whole shared dataset including attachments. Watch Firestore usage. For a large deployment, use object storage and scoped, paginated queries.
- All approved profiles can read the whole demo network. Use fictional data and trusted devices only. Firestore keeps an offline cache on the device after sign-out. Drafts, pending uploads, inbox read flags and risk acknowledgements are stored per account in IndexedDB. Do not clear site data with pending reports.
- Never add private service-account keys, real passwords or admin credentials to the source files.

## Optional developer verification

The normal demo requires only the commands in the first section. To run the included rules tests with Java 21 and Firebase CLI installed, use two terminals in the project folder. Start with fresh emulators.

```powershell
firebase.cmd emulators:start --only "auth,firestore" --project demo-mineguard
```

```powershell
npm.cmd run test:rules
```

The fixtures use a separate local demo project on ports 9099 and 8080. They cannot create or change accounts in your cloud project. For local UI testing only, set `$env:VITE_USE_EMULATORS="true"` in the test terminal before `npm.cmd run dev`. Use a fresh terminal for the actual cloud project.
