# MedIndex Firebase Setup

MedIndex uses Firebase Authentication for staff and patient identities, Firebase Admin on the Node server for authorization, and Firestore for application records. Patient Portal access is mediated by the trusted server; patients do not receive direct Firestore access.

## Prerequisites

- Node.js 20 or newer.
- A Firebase project with Email/Password Authentication enabled and Cloud Firestore created.
- The app served through `node server.js`; do not open the HTML files directly or host this build as static files.

## Configure the Firebase project

1. In Firebase Console, open **Build > Authentication** and select **Get started** if Authentication has not been initialized for this project. Then open **Sign-in method**, enable **Email/Password**, and save. Without this, Firebase Auth returns `auth/configuration-not-found` or `auth/operation-not-allowed`.
2. Add the deployed app's hostname under **Authentication > Settings > Authorized domains** so Firebase can return patients to the invitation link after email verification.
3. Create Cloud Firestore in production mode.
4. Copy the rules from [`firestore.rules`](./firestore.rules) into **Firestore > Rules** and publish them. Do not use test mode or public read/write rules.
5. Register a Firebase Web App and copy its public web configuration values to `.env` (see [`.env.example`](./.env.example)).
6. Create a Firebase service account for the Node server. Store its JSON in a secret manager and provide it as `FIREBASE_SERVICE_ACCOUNT_JSON`, or save the downloaded JSON as `secrets/firebase-admin.json` and set `GOOGLE_APPLICATION_CREDENTIALS=./secrets/firebase-admin.json` in `.env`. The `secrets/` folder and common service-account JSON filenames are ignored by Git. Never put service-account credentials in client code, commit them, or expose them to the browser.
7. Set `FIREBASE_ADMIN_EMAILS` to a comma-separated list of the hospital administrator email addresses. For a single local administrator, `ADMIN_EMAIL` is also accepted. `FIREBASE_ADMIN_EMAILS` takes precedence if both are set. This allowlist is the authority for administrator access; never allow users to self-assign the admin role.
8. Start the server with `npm start`. Deploy behind HTTPS and configure environment secrets in the hosting platform.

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

1. Add the administrator's email to `FIREBASE_ADMIN_EMAILS` on the server.
2. From the sign-in page, register a staff account using that email. The selected requested role does not grant privileges.
3. Verify the email, then sign in. The trusted server recognizes the allowlisted address and assigns the administrator role.
4. Use **Staff Management** to review pending staff registrations. Applicants must verify their email; the administrator chooses the final role when approving.

Staff registrations cannot grant administrator access. The server service account and administrator allowlist must remain private.

## Deploying Firestore rules

Use the exact rules in [`firestore.rules`](./firestore.rules). The application’s Firebase status/settings screens load and copy this file; they no longer provide permissive test rules.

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
