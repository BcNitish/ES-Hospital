# 🏥 ES Hospital – Patient Record System

A role-based hospital **Patient Record System** built with **HTML5**, **CSS3**, **Vanilla JavaScript**, **Node.js**, **Firebase Authentication**, **Cloud Firestore**, and **Chart.js** (with internal modules branded under **MedIndex**). It manages patient registration (`MRN-XXXXX`), appointments, clinical encounters, laboratory workflows, and a read-only Patient Portal while providing tools to benchmark indexed Firestore search queries and database performance.

## 📦 Technologies

- `HTML5` — Multi-page semantic UI across staff, clinical, lab, admin, and patient portal screens
- `CSS3` — Custom stylesheets, responsive design, and persistent Light/Dark mode theming
- `JavaScript` — Frontend routing, role guards, charts, query timing, and Firebase client logic
- `Node.js` — Custom HTTP server (`server.js`) serving static pages and backend `/api/*` endpoints
- `Firebase Authentication` — Email/password login, password resets, email verification, and custom role claims
- `Cloud Firestore` — Real-time NoSQL database for `staff`, `patients`, `appointments`, `departments`, clinical, and lab records
- `Firebase Admin SDK` — Trusted user creation, role approvals, invites, and Patient Portal verification
- `Firestore Security Rules` — Server-enforced RBAC rules ([firestore.rules](firestore.rules)) with default-deny protection
- `Chart.js` — Role-specific overview/workload charts and status distribution analytics (`v4.4.1`)

## 🦄 Features

Here's what you can do with **ES Hospital – Patient Record System**:

- **Role-Based Dashboards & Access Control:** Opens tailored views for **Admin**, **Doctor**, **Receptionist**, and **Lab Technician** accounts on [dashboard.html](dashboard.html), enforcing route guards (`PAGE_ROLE_ACCESS` in [js/app.js](js/app.js)) alongside live Firestore KPI cards and notifications.
- **Staff Auth, Approvals & Admin Bootstrap:** Supports staff sign-in with Remember Me and reset emails, approval-gated sign-ups with live 5-rule password validation ([js/password-strength.js](js/password-strength.js)), and dedicated Administrator registration ([admin-register.html](admin-register.html)) via first-admin setup, `ADMIN_SIGNUP_CODE`, or 24-hour invite links.
- **Patient Registration & Directory:** Generates `MRN-XXXXX` patient IDs with `+91` phone formatting and emergency contacts ([patient-registration.html](patient-registration.html)), paired with a searchable, paginated Patient Directory ([patients.html](patients.html)) supporting CRUD edits and Patient Portal access links.
- **Smart Indexed Search & Database Index Analyzer:** Measures patient/staff search latency with `performance.now()` and quick filter chips ([search.html](search.html)), while Admins can compare full collection scans vs. filtered `limit(100)` Firestore queries and inspect composite index recommendations ([index-analyzer.html](index-analyzer.html)).
- **Appointments & Arrival Check-In:** Handles booking and filtering ([appointments.html](appointments.html)) alongside a numbered arrival queue transitioning visits through `Scheduled`, `Checked-In`, `In Consultation`, and `Completed` ([check-in.html](check-in.html)).
- **Clinical & Medical Records:** Enables doctors to record longitudinal Medical History timelines ([medical-history.html](medical-history.html)), ICD-10 Diagnoses ([diagnosis.html](diagnosis.html)), printable Prescriptions ([prescriptions.html](prescriptions.html)), Lab Test Orders ([lab-requests.html](lab-requests.html)), and printable Clinical Reports ([reports.html](reports.html)).
- **End-to-End Laboratory Workflow:** Processes diagnostic orders sequentially across [pending-tests.html](pending-tests.html), [sample-management.html](sample-management.html), [enter-results.html](enter-results.html) (`Normal`, `Abnormal`, `Critical`), [upload-reports.html](upload-reports.html) (inline base64 up to `500KB` or metadata fallback), and [lab-history.html](lab-history.html).
- **Offline Clinical Lookup & Analytics:** Provides a keyword-scoring lookup over a built-in clinical knowledge base with SOAP note export and per-user Firestore history ([ai-search.html](ai-search.html)), plus live status breakdowns on [analytics.html](analytics.html) (Admin & Doctor views; restricted notice for Receptionist & Lab Tech).
- **System Administration & Patient Portal:** Gives Admins staff directory CRUD ([staff.html](staff.html)), department occupancy cards ([departments.html](departments.html)), Cloud Firestore `audit_logs` ([audit-logs.html](audit-logs.html)), and a Firebase Backend Manager ([system-settings.html](system-settings.html)), while giving patients read-only access to their records on [patient-portal.html](patient-portal.html).

## 👨🏽‍🍳 The Process

We started by designing clean multi-page **HTML5** and **CSS3** templates (`css/style.css`, `css/dashboard.css`, `css/lab.css`, `css/patient-portal.css`, `css/responsive.css`) with a persistent Light/Dark theme toggle so every hospital department shared a unified interface.

Next, we built client-side **JavaScript** controllers and wrapped **Cloud Firestore** CRUD operations inside [js/firebase-service.js](js/firebase-service.js) to store `staff`, `patients`, `appointments`, `departments`, `diagnoses`, `prescriptions`, `lab_requests`, `lab_samples`, `lab_results`, and `reports`.

To solve the first-run problem where no Administrator exists yet to approve new sign-ups, we added a **Node.js** server ([server.js](server.js)) powered by the **Firebase Admin SDK**. This handles `.env` config loading via `/api/firebase-config`, first-admin bootstrap detection, `ADMIN_SIGNUP_CODE` / 24-hour single-use invite links, staff approvals/deletions, strong password checks, and read-only Patient Portal APIs.

With authentication in place, we locked down collections using [firestore.rules](firestore.rules)—verifying `staff` custom token claims, active staff profiles, and `sessionVersion`—and mapped page-level navigation rules (`PAGE_ROLE_ACCESS` in [js/app.js](js/app.js)).

Finally, we layered on role-specific workflows for doctors, receptionists, lab technicians, and patients, and added **Chart.js** visualizations ([js/charts.js](js/charts.js)), millisecond search timing ([search.html](search.html)), and the **Database Index Analyzer** ([index-analyzer.html](index-analyzer.html)).

## 📚 What We Learned

During this project, we gained practical experience connecting frontend hospital workflows, authentication security, and database performance tooling:

### 🔐 Role-Based Security & Custom Claims:
- **Server-Side Enforcement:** Combining Firebase custom claims (`staff`, `role`, `sessionVersion`) with active staff document lookups in [firestore.rules](firestore.rules) taught us how to prevent unauthorized collection reads even outside the UI.
- **Bootstrap Workflows:** Building [admin-register.html](admin-register.html) and `/api/auth/bootstrap-status` showed how to securely register the initial Administrator while gating later admin creation behind invite codes or approvals.

### 🔍 Indexed Queries & Latency Measurement:
- **Full Scans vs. Filtered Queries:** Creating [index-analyzer.html](index-analyzer.html) and [search.html](search.html) gave us hands-on experience measuring query latency with `performance.now()` and comparing full collection fetches against filtered `limit(100)` Firestore queries.

### 🩺 Multi-Collection Clinical Data Modeling:
- **Consistent Patient Linking:** Connecting each generated `MRN-XXXXX` patient ID cleanly across appointments, check-ins, encounter notes, diagnoses, prescriptions, and lab pipelines required unified service helpers in [js/firebase-service.js](js/firebase-service.js).

### 🛡️ Isolating Privileged Admin Endpoints:
- **Node.js + Firebase Admin SDK:** Keeping user management, staff deletion, Patient Portal provisioning, and service-account credentials inside [server.js](server.js) ensured sensitive privileges stayed on the backend rather than in browser scripts.

### 📈 Overall Growth:
Building **ES Hospital** helped us connect UI engineering, multi-role authentication, NoSQL schema design, and query performance analysis into one working application—turning separate HTML, CSS, JavaScript, Node.js, and Firebase concepts into a cohesive hospital management workflow.

## 💭 How Can It Be Improved?

- Integrate dedicated object storage (such as Firebase Storage) in [upload-reports.html](upload-reports.html) so PDF and imaging attachments larger than `500KB` store full files instead of falling back to metadata.
- Replace the baseline static trend series in [js/charts.js](js/charts.js) with live aggregated time-series queries from Cloud Firestore.
- Connect [ai-search.html](ai-search.html) to a live clinical reference API rather than relying solely on local keyword scoring over `CLINICAL_KNOWLEDGE_BASE`.
- Expand [index-analyzer.html](index-analyzer.html) to inspect live deployed Cloud Firestore index configurations alongside client-side benchmark timings.
- Add automated unit and end-to-end tests covering authentication, role guards, staff approvals, and clinical CRUD modules.

## 🚦 Running the Project

To run the project in your local environment, follow these steps:

1. Clone the repository to your local machine:
   ```bash
   git clone https://github.com/BcNitish/ES-Hospital.git
   cd ES-Hospital
   ```
2. Copy `.env.example` to `.env` and fill in your Firebase Web SDK keys, Admin SDK service-account path, and optional `ADMIN_SIGNUP_CODE` (see [FIREBASE_SETUP.md](FIREBASE_SETUP.md)).
3. Enable **Email/Password Authentication** and **Cloud Firestore** in your Firebase Console, and apply [firestore.rules](firestore.rules).
4. Install dependencies and start the **Node.js** server (required for `.env` injection and `/api/*` auth, admin, staff, and Patient Portal endpoints):
   ```bash
   npm install
   npm start
   ```
5. Open `http://localhost:3000` in your browser *(or run `python -m http.server 8000` and open `http://localhost:8000` for static preview without Node backend routes; do not open `.html` files directly by double-clicking `file://`)*.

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
