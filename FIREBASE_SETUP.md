# MedIndex Firebase Setup

MedIndex uses Firebase Authentication for staff and patient identities, Firebase Admin on the Node server for authorization, and Firestore for application records. Patient Portal access is mediated by the trusted server; patients do not receive direct Firestore access.

## Prerequisites

- Node.js 20 or newer.
- A Firebase project with **Authentication** (Email/Password), **Cloud Firestore**, and **Firebase Storage** enabled.
- The app served through `node server.js` (`npm start`); do not open `.html` files directly via `file://` or host this build as static files.

## Configure the Firebase project (what you change for your system)

1. In Firebase Console, click **Add project** (or select your project).
2. Open **Build > Authentication**, select **Get started**, then under **Sign-in method** enable **Email/Password** and click **Save**. Without this, Firebase Auth returns `auth/configuration-not-found` or `auth/operation-not-allowed`.
3. Add any custom hosting domain under **Authentication > Settings > Authorized domains** (`localhost` and `127.0.0.1` are enabled by default).
4. Open **Build > Firestore Database**, click **Create database**, and start in **Production mode**.
5. Open the **Rules** tab in Firestore Database, paste the contents of [`firestore.rules`](./firestore.rules), and click **Publish**. Do not use test mode or public read/write rules.
6. Open **Build > Storage**, click **Get started**, then open the **Rules** tab, paste [`storage.rules`](./storage.rules), and click **Publish** (required for PDF/PNG/JPG lab report uploads).
7. Open **Project Settings > General > Your apps**, add a **Web app (`</>`)**, and copy its config values (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`, `measurementId`) into your `.env` file (copied from [`.env.example`](./.env.example)).
8. Open **Project Settings > Service accounts**, click **Generate new private key**, and save the downloaded JSON file to `secrets/firebase-admin.json` (with `GOOGLE_APPLICATION_CREDENTIALS=./secrets/firebase-admin.json` in `.env`) — or store its JSON string in `FIREBASE_SERVICE_ACCOUNT_JSON`. The `secrets/` folder and service-account filenames are gitignored. Never put service-account credentials in client code or commit them.
9. Set `FIREBASE_ADMIN_EMAILS` (comma-separated admin emails) and/or `ADMIN_SIGNUP_CODE` (an admin invite code used on `admin-register.html`) in `.env`.
10. Run `npm install` and `npm run check:setup` to verify `.env`, keys, and files, then start the server with `npm start`.

Example server environment settings:

```text
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_ADMIN_EMAILS=admin@your-hospital.org
FIREBASE_SERVICE_ACCOUNT_JSON={"type":"service_account", "...":"..."}
# Alternative to FIREBASE_SERVICE_ACCOUNT_JSON:
GOOGLE_APPLICATION_CREDENTIALS=./secrets/firebase-admin.json
```

Use a secure secret store for the service-account JSON in real deployments; the example above is only illustrative.

## First administrator

1. **Bootstrap or Admin Code (recommended locally):** Open `http://127.0.0.1:3000/admin-register.html`. When no active administrator exists yet, the first verified account can bootstrap directly—or enter `ADMIN_SIGNUP_CODE` from `.env` (or an admin invite link generated from **User Management**).
2. **Allowlist alternative:** Add the administrator's email to `FIREBASE_ADMIN_EMAILS` (or `ADMIN_EMAIL`) in `.env`, register from the sign-in page, verify the email, and sign in. The server recognizes the allowlisted address and assigns the `admin` role.
3. Use **Staff Management** (`staff.html`) to review pending staff registrations. Applicants must verify their email; the administrator selects the final role when approving.

Staff registrations cannot self-assign administrator access. The server service account and administrator allowlist must remain private.

## Deploying Firestore & Storage rules

Use the exact rules in [`firestore.rules`](./firestore.rules) and [`storage.rules`](./storage.rules). The application’s Firebase status/settings screens load and copy [`firestore.rules`](./firestore.rules); they no longer provide permissive test rules.

The rules require verified server-issued staff claims and apply role-specific access to clinical collections. Patient Portal data is returned only by trusted server routes after the authenticated UID has been linked to a patient record using a single-use invitation. Do not grant patients direct Firestore access or weaken the rules to make a connection test pass.

## Patient Portal invitations

1. Add the patient's current email address to the patient record. Staff can update it from Patient Information.
2. From Patient Information, right-click the patient's row and select **Create portal invitation**. Only active administrators, doctors, and receptionists can issue invitations.
3. The server creates a random, one-use invitation that expires after 24 hours. It stores only a SHA-256 hash of the token. Share the copied link privately with the patient using a verified contact channel; the app does not email invitations automatically.
4. The patient creates an account using the email address on the record, verifies that email, and signs in through the invitation link. The trusted server checks the invitation, email, and Firebase UID before linking the account.
5. After activation, the invitation token is consumed. Patients can later sign in at `patient-portal.html`; the server verifies their linked account on every records request. Patient records and related clinical records are never queried directly from the browser.

An administrator can revoke an active account from the Patient Information context menu. Revocation immediately removes the UID-to-record link, so old ID tokens cannot read the patient's records; a new invitation can then be issued. Update the record email before sending a replacement invitation. Do not send invitation links through public channels.

## Database seeding and sample records

An approved administrator may use the existing database seeder to write sample patients, appointments, departments, and clinical records. It does not provision staff accounts. Review and remove sample records before using a real hospital dataset.

## Operational notes

- No demo passwords or reusable patient access codes are provided.
- Staff access requires a verified Firebase email, an approved staff record or administrator allowlist membership, and server-issued claims.
- Patient access requires a verified email, a valid one-time staff invitation, and an active UID-to-record link.
- Live authentication and cloud access cannot work until the server service-account credentials and administrator allowlist are configured.
- Never commit `.env`, service-account keys, patient records, or other secrets.
- A successful local UI test is not a substitute for reviewing deployed Firebase rules, HTTPS configuration, backups, and account recovery procedures.
