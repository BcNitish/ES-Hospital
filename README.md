# 🏥 ES Hospital – Patient Record System

A role-based hospital **Patient Record System** built with **HTML5**, **CSS3**, **Vanilla JavaScript**, **Node.js**, **Firebase Authentication**, **Cloud Firestore**, **Firebase Storage**, and **Chart.js** (with internal modules branded under **MedIndex**). It manages patient registration (`MRN-XXXXX`), appointments, clinical encounters, laboratory workflows, and a read-only Patient Portal while benchmarking indexed Firestore queries and database performance.

> **Disclaimer (Demo System Only):** This project is built for academic DBMS study and demonstration. **Do not store or process real patient data (PHI/PII)** without full regulatory compliance (such as **HIPAA** or India’s **Digital Personal Data Protection [DPDP] Act**), production encryption controls, access governance, and verified encrypted backups.

## 📦 Technologies

- `HTML5` — Multi-page semantic UI using the shared [js/app-shell.js](js/app-shell.js) header, sidebar, and footer component
- `CSS3` — Custom stylesheets, responsive design, and persistent Light/Dark mode theming
- `JavaScript` — Vanilla client logic, role guards, live Chart.js aggregations, query timing, and Firebase SDK integration
- `Node.js` — Custom HTTP server ([server.js](server.js)) with `helmet` security headers, rate limiting, and `/api/*` endpoints
- `Firebase Authentication` — Email/password sign-in, password resets, email verification, and custom role claims
- `Cloud Firestore` — Real-time NoSQL storage for `staff`, `patients`, `appointments`, `departments`, clinical, lab, and `audit_logs` records
- `Firebase Storage` — Binary PDF, PNG, and JPG storage for lab report uploads ([storage.rules](storage.rules)) with legacy base64 migration
- `Firebase Admin SDK` — Privileged account creation, custom claims, invites, audit logging, and Patient Portal APIs
- `Firestore & Storage Rules` — Server-enforced RBAC rules ([firestore.rules](firestore.rules), [storage.rules](storage.rules)) with default-deny catch-all
- `Chart.js` — Role-specific live Firestore charts (`v4.4.1`) in [js/charts.js](js/charts.js)

## 🏗️ Architecture

```mermaid
flowchart LR
  User["Browser (Vanilla HTML/CSS/JS + app-shell.js)"]
  Node["Node.js Server (server.js + helmet + Rate Limits)"]
  Auth["Firebase Auth (ID Tokens & Custom Claims)"]
  DB["Cloud Firestore (firestore.rules)"]
  Store["Firebase Storage (storage.rules)"]

  User -- "Static pages & /api/* (Bearer JWT)" --> Node
  User -- "Sign-in & Token Refresh" --> Auth
  User -- "Role-Scoped Queries & Audit Views" --> DB
  User -- "Lab Report Uploads (PDF/PNG/JPG)" --> Store
  Node -- "Admin SDK (Claims, Invites, Portal APIs)" --> Auth
  Node -- "Admin SDK (Privileged Reads/Writes & Audits)" --> DB
```

- **Defense in Depth:** `PAGE_ROLE_ACCESS` in [js/app.js](js/app.js) only controls UI navigation. Authoritative authorization is enforced inside [firestore.rules](firestore.rules), [storage.rules](storage.rules), and [server.js](server.js).

## 🦄 Features

Here's what you can do with **ES Hospital – Patient Record System**:

- **Role-Based Dashboards & Access Control:** Tailored views for **Admin**, **Doctor**, **Receptionist**, and **Lab Technician** accounts on [dashboard.html](dashboard.html) with live Firestore KPIs, live Chart.js aggregations, and shared shell markup rendered by [js/app-shell.js](js/app-shell.js).
- **Staff Auth, Approvals & Admin Bootstrap:** Supports staff sign-in, approval-gated sign-ups with live 5-rule password validation ([js/password-strength.js](js/password-strength.js)), constant-time `ADMIN_SIGNUP_CODE` verification with failure lockout, and Administrator registration ([admin-register.html](admin-register.html)) via bootstrap, invite code, or 24-hour single-use invite links.
- **Patient Registration & Directory:** Generates `MRN-XXXXX` patient IDs with `+91` phone formatting ([patient-registration.html](patient-registration.html)) and manages filterable, paginated patient records and Patient Portal provisioning ([patients.html](patients.html)).
- **Smart Search & Database Index Analyzer:** Measures search latency in milliseconds ([search.html](search.html)) across patient records (or lab orders for Lab Technicians), while Admins benchmark full scans vs. filtered `limit(100)` Firestore queries on [index-analyzer.html](index-analyzer.html).
- **Appointments & Arrival Check-In:** Handles booking ([appointments.html](appointments.html)) and queue progression through `Scheduled`, `Checked-In`, `In Consultation`, and `Completed` ([check-in.html](check-in.html)).
- **Clinical & Medical Records:** Longitudinal Medical History ([medical-history.html](medical-history.html)), ICD-10 Diagnoses ([diagnosis.html](diagnosis.html)), printable Prescriptions ([prescriptions.html](prescriptions.html)), Lab Test Orders ([lab-requests.html](lab-requests.html)), and printable Clinical Reports ([reports.html](reports.html)).
- **End-to-End Laboratory Workflow & Storage Uploads:** Processes orders across [pending-tests.html](pending-tests.html), [sample-management.html](sample-management.html), [enter-results.html](enter-results.html) (`Normal`, `Abnormal`, `Critical`), [upload-reports.html](upload-reports.html) (uploading validated PDF, PNG, and JPG files up to `10 MB` to **Firebase Storage** with one-click migration for legacy base64 reports), and [lab-history.html](lab-history.html).
- **Clinical Lookup (Keyword-Based Reference) & Analytics:** Provides keyword-matched educational reference lookups with SOAP summary export and a clear non-medical-advice disclaimer ([ai-search.html](ai-search.html)), plus live status breakdowns on [analytics.html](analytics.html).
- **Audit Logging & Patient Portal:** Logs creates, updates, deletes, server portal access, and record views (`VIEW_*`) into `audit_logs` ([audit-logs.html](audit-logs.html)), manages staff/departments ([staff.html](staff.html), [departments.html](departments.html), [system-settings.html](system-settings.html)), and serves a read-only Patient Portal on [patient-portal.html](patient-portal.html).

## 👨🏽‍🍳 The Process

We started with modular multi-page **HTML5** and **CSS3** templates (`css/style.css`, `css/dashboard.css`, `css/lab.css`, `css/patient-portal.css`, `css/responsive.css`) and later unified header, sidebar, and footer markup into [js/app-shell.js](js/app-shell.js).

Next, we structured **Cloud Firestore** collections inside [js/firebase-service.js](js/firebase-service.js) and added a **Node.js** server ([server.js](server.js)) using the **Firebase Admin SDK** and `helmet` for `.env` injection, first-admin bootstrap, timing-safe admin code checks, rate limits, staff approvals, and read-only Patient Portal APIs.

We hardened database and file boundaries in [firestore.rules](firestore.rules) and [storage.rules](storage.rules)—isolating patient self-reads (`portalUid`), scoping clinical/lab/front-desk collections by role, preventing self-modification of `role`/`status`/`sessionVersion`, validating schemas, and migrating lab file uploads from base64 strings to Firebase Storage.

Finally, we replaced static chart placeholders in [js/charts.js](js/charts.js) with live Firestore aggregations, wired audit logging across mutations and record views, and added Jest + Firebase Emulator rule test suites and GitHub Actions CI.

## 📚 What We Learned

During this project, we gained practical experience connecting frontend hospital workflows, security hardening, and automated testing:

### 🔐 Role-Based Security & Custom Claims:
- **Authoritative Backend Boundaries:** Client checks in [js/app.js](js/app.js) only improve UX; real isolation comes from custom claims (`staff`, `role`, `sessionVersion`), [firestore.rules](firestore.rules), [storage.rules](storage.rules), and token-verified endpoints in [server.js](server.js).
- **Rate Limits & Timing-Safe Secrets:** Combining `crypto.timingSafeEqual`, repeated-failure lockouts, and per-endpoint rate limiting prevents brute-forcing setup codes and invite endpoints.

### 🔍 Indexed Queries, Live Charts & Auditing:
- **Live Aggregations & Performance Benchmarking:** Building [index-analyzer.html](index-analyzer.html), [search.html](search.html), and live queries in [js/charts.js](js/charts.js) showed the real cost of full scans vs. filtered queries and how to derive metrics directly from Firestore.
- **Complete Audit Trails:** Recording both mutations and `VIEW_*` record accesses (`audit_logs`) makes patient data visibility accountable.

### 📈 Overall Growth:
Building **ES Hospital** connected UI component design, multi-role authentication, Firebase Storage uploads, automated security rule testing, and CI hygiene into a cohesive healthcare workflow prototype.

## 💭 How Can It Be Improved?

- Connect [ai-search.html](ai-search.html) to vetted clinical guidelines APIs rather than local static keyword matching.
- Upgrade [index-analyzer.html](index-analyzer.html) to inspect deployed Cloud Firestore composite index status via GCP management APIs.
- Add automated browser end-to-end tests (such as Playwright) covering full multi-role UI flows on top of the Jest and Firestore Emulator suites.

## 🚦 Running the Project (Step-by-Step Setup)

Anyone cloning this repository only needs their own **Firebase project**, **`.env`**, and **service-account JSON** to run it locally:

### Prerequisites

- **Node.js `20+`** (`node -v`) and **npm**
- A free [Firebase](https://console.firebase.google.com) project

### 1. Clone & Install

```bash
git clone https://github.com/BcNitish/ES-Hospital.git
cd ES-Hospital
npm install
```

### 2. Enable Firebase Services & Publish Rules

In your Firebase Console project:

1. **Authentication:** Go to **Build → Authentication → Get started → Sign-in method**, enable **Email/Password**, and save.
2. **Cloud Firestore:** Go to **Build → Firestore Database → Create database** (Production mode). Under the **Rules** tab, paste [firestore.rules](firestore.rules) and click **Publish**.
3. **Firebase Storage:** Go to **Build → Storage → Get started**. Under the **Rules** tab, paste [storage.rules](storage.rules) and click **Publish**.

### 3. Add Only Your Local Credentials (`.env` + `secrets/`)

1. Copy the template file:
   - **Windows (Command Prompt / PowerShell):** `copy .env.example .env`
   - **macOS / Linux:** `cp .env.example .env`
2. In Firebase Console → **Project Settings → General → Your apps → Web app (`</>`)**, copy the Web SDK values into `.env` (`FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_APP_ID`).
3. In Firebase Console → **Project Settings → Service accounts**, click **Generate new private key** and save the JSON file to `secrets/firebase-admin.json` (or paste its JSON into `FIREBASE_SERVICE_ACCOUNT_JSON` in `.env`).
4. Set `FIREBASE_ADMIN_EMAILS` (your admin email) and/or `ADMIN_SIGNUP_CODE` (for registering admins via `admin-register.html`). See [FIREBASE_SETUP.md](FIREBASE_SETUP.md) for full details.

### 4. Verify Setup & Start the Server

```bash
npm run check:setup
npm start
```

Open `http://127.0.0.1:3000` (or `http://localhost:3000`) in your browser. *(Do not open `.html` files directly via `file://`.)*

### 5. First-Time Login & Sample Data

1. Create your first **Administrator** at `http://127.0.0.1:3000/admin-register.html` (bootstraps the first admin automatically when none exists, or uses `ADMIN_SIGNUP_CODE` / invite link).
2. Sign in on `http://127.0.0.1:3000`, click the **Firebase status icon** in the top bar (or open **System Settings**), click **Test Ping**, and optionally click **Seed Sample Hospital Data** to populate sample patients, departments, appointments, and clinical records.

## 🧪 Tests & Code Quality

- **Verify local environment & credentials (no secrets printed):**
  ```bash
  npm run check:setup
  ```
- **Syntax check & Jest server/role suite (no Firebase emulator required):**
  ```bash
  npm test
  ```
- **Firestore Security Rules emulator suite** *(requires **Java 21+** and **Node 22+** for `firebase-tools@13` — loads [firebase.json](firebase.json) + [firestore.rules](firestore.rules) and verifies allowed/denied access across all roles and collections)*:
  ```bash
  npx --yes firebase-tools@13 emulators:exec --only firestore --project es-hospital-rules-test "npm run test:rules"
  ```
- **Lint & formatting:**
  ```bash
  npm run lint
  npm run format:check
  ```
- CI automatically runs `npm ci`, `npm run format:check`, `npm run lint`, `npm test`, and Firestore Emulator rule tests on every push via [.github/workflows/ci.yml](.github/workflows/ci.yml).

## 🤝 Security, Contributing & License

- Read [SECURITY.md](SECURITY.md) before reporting vulnerabilities or deploying.
- Follow [CONTRIBUTING.md](CONTRIBUTING.md) when submitting pull requests.
- Licensed under the [MIT License](LICENSE).

## 🖼️ Demo

<table>
  <tr>
    <td align="center"><img src="demo/01-login.png" alt="ES Hospital Staff Sign In" width="100%"><br><sub>Staff Sign In</sub></td>
    <td align="center"><img src="demo/02-staff-signup.png" alt="ES Hospital Staff Registration and Password Strength Meter" width="100%"><br><sub>Staff Registration &amp; Password Strength Meter</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="demo/03-admin-dashboard.png" alt="ES Hospital Admin Dashboard Live KPIs and Quick Access" width="100%"><br><sub>Admin Dashboard — Live KPIs &amp; Quick Access</sub></td>
    <td align="center"><img src="demo/04-admin-charts.png" alt="ES Hospital Admin Dashboard Activity and Department Workload Charts" width="100%"><br><sub>Admin Dashboard — Activity &amp; Department Workload Charts</sub></td>
  </tr>
</table>
