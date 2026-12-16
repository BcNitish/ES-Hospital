# ES Hospital – Patient Record System

Role-based hospital patient record management with indexed Firestore queries, clinical workflows, and database performance analysis.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white) ![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black) ![Firebase](https://img.shields.io/badge/Firebase-FFCA28?logo=firebase&logoColor=black) ![Chart.js](https://img.shields.io/badge/Chart.js-FF6384?logo=chartdotjs&logoColor=white) ![Domain: Healthcare](https://img.shields.io/badge/Domain-Healthcare-0D9488)

---

## Overview

**ES Hospital – Patient Record System** (with internal modules branded under **MedIndex**) is a multi-page web application backed by Firebase Authentication and Cloud Firestore for managing patient records, clinical encounters, appointments, and diagnostic laboratory workflows. It enforces strict role-based access control across hospital **Administrators**, **Doctors**, **Receptionists**, **Lab Technicians**, and **Patients**. In addition to day-to-day clinical and front-desk operations, the system includes dedicated database tooling to measure query execution latency and study Firestore index performance across full collection scans versus filtered indexed queries.

---

## Features

- **Authentication, Admin Bootstrap & Strong Passwords**: Staff Sign In with password reset emails, Staff Sign Up requests requiring Admin review, dedicated Administrator registration (`admin-register.html`) with initial setup, `ADMIN_SIGNUP_CODE`, or 24-hour single-use invite links, and live 5-rule password strength validation.
- **Role-Based Dashboards & Access Control**: Unified dashboard (`dashboard.html`) displaying live Firestore KPI cards, role-specific module shortcuts, real-time notifications, Chart.js visualizations, and route-level access enforcement (`PAGE_ROLE_ACCESS`).
- **Patient Registration & Directory**: Full patient intake (`patient-registration.html`) with Indian `+91` phone formatting, emergency contacts, and auto-generated `MRN-XXXXX` IDs, plus a searchable, paginated Patient Directory (`patients.html`) supporting quick registration, edits, deletes, and Patient Portal access management.
- **Smart Indexed Search**: Filtered Firestore search (`search.html`) across patient records (and staff records for Admins) with quick filter chips and live client-side millisecond (`performance.now()`) query timing.
- **Database Index Analyzer**: Admin diagnostic tool (`index-analyzer.html`) running side-by-side full collection scan vs filtered `limit(100)` Firestore query benchmarks across core collections alongside composite index recommendations.
- **Clinical & Medical Records**: Doctor workflows for longitudinal Medical History timelines (`medical-history.html`), Encounter Notes, ICD-10 Diagnoses (`diagnosis.html`), printable Prescriptions (`prescriptions.html`), Lab Test Orders (`lab-requests.html`), and printable Clinical Reports (`reports.html`).
- **Front-Desk Appointments & Check-In**: Appointment booking and tracking (`appointments.html`) paired with a numbered Arrival Check-In Queue (`check-in.html`) transitioning visits through `Scheduled`, `Checked-In`, `In Consultation`, and `Completed`.
- **Laboratory Workflow**: End-to-end sample and diagnostics pipeline across Pending Tests (`pending-tests.html`), Sample Management (`sample-management.html`), Enter Results (`enter-results.html` with `Normal` / `Abnormal` / `Critical` flags), Report Uploads (`upload-reports.html` storing files `<= 500KB` inline or metadata above `500KB`), and Lab History (`lab-history.html`).
- **Clinical Decision Support Lookup**: Offline keyword-scoring lookup (`ai-search.html`) over a built-in clinical knowledge base with patient-aware context, SOAP note copy, and per-user query history stored in Firestore.
- **Role-Scoped Analytics & System Administration**: Live Firestore status charts (`analytics.html` for Admin and Doctor roles), Staff Directory & approvals (`staff.html`), Departments CRUD (`departments.html`), Audit Logs (`audit-logs.html`), and Firebase Backend Manager (`system-settings.html` and topbar modal) with ping testing, rules export, and sample DB seeding.
- **Patient Portal & Light/Dark Theme**: Self-contained Patient Portal (`patient-portal.html`) supporting 24-hour invite claims, self-signup, and read-only viewing of personal profiles, appointments, diagnoses, prescriptions, lab requests, and reports, plus a persistent Light/Dark mode toggle across the UI.

---

## User Roles

| Role | What they can do |
| :--- | :--- |
| **Admin** | Open `dashboard.html` and all staff modules—including `staff.html`, `departments.html`, `system-settings.html`, `audit-logs.html`, `index-analyzer.html`, `analytics.html`, and all Doctor, Receptionist, and Lab Technician pages—to approve/reject staff sign-ups, generate 24-hour admin invite links, and revoke Patient Portal access. |
| **Doctor** | Open `dashboard.html`, `patients.html`, `medical-history.html`, `diagnosis.html`, `prescriptions.html`, `lab-requests.html`, `reports.html`, `lab-history.html`, `analytics.html`, `search.html`, and `ai-search.html` to manage clinical notes, diagnoses, prescriptions, lab orders, reports, and clinical analytics. |
| **Receptionist** | Open `dashboard.html`, `patients.html`, `patient-registration.html`, `appointments.html`, `check-in.html`, `search.html`, and `ai-search.html` to register patients (`MRN-XXXXX`), manage appointments and check-in queues, and provision or copy Patient Portal invite links (`analytics.html` displays an access-restricted notice). |
| **Lab Technician** | Open `dashboard.html`, `pending-tests.html`, `sample-management.html`, `enter-results.html`, `upload-reports.html`, `lab-history.html`, `search.html`, and `ai-search.html` to process pending orders, log/reject samples, enter results, and upload lab reports (`analytics.html` displays an access-restricted notice). |
| **Patient** | Sign in or claim an invitation via `patient-portal.html` (or the Patient Portal tab on `index.html`) to view read-only personal profile details, appointments, diagnoses, prescriptions, lab requests, and reports via `/api/patient/records`. |

---

## Technology Stack

| Technology | Purpose |
| :--- | :--- |
| **HTML5 / CSS3 / Vanilla JavaScript** | Multi-page hospital UI, theme persistence, live password validation, role guards, and DOM workflows |
| **Chart.js (v4.4.1)** | Role-specific dashboard Overview/Workload charts (`js/charts.js`) and analytics visualizations (`analytics.html`) |
| **Firebase Authentication** | Email/password login, email verification, password resets, and custom role/session claims |
| **Cloud Firestore** | Real-time NoSQL storage for `staff`, `patients`, `appointments`, `departments`, clinical records, lab collections, `notifications`, `ai_search_history`, and `audit_logs` |
| **Firestore Security Rules** | Role-based document rules (`firestore.rules`) verifying `staff` custom claims, active `staff` records, and `sessionVersion`, with default-deny catch-all |
| **Node.js & Firebase Admin SDK** | Local HTTP server (`server.js` with `dotenv` and `firebase-admin`) serving static files, `/api/firebase-config`, and privileged `/api/*` auth, admin, staff, and patient-portal endpoints |

---

## Demo

<table>
  <tr>
    <td align="center"><img src="demo/01-login.png" width="100%"><br><sub>Staff Sign In</sub></td>
    <td align="center"><img src="demo/02-staff-signup.png" width="100%"><br><sub>Staff Sign Up & Password Meter</sub></td>
    <td align="center"><img src="demo/03-patient-portal.png" width="100%"><br><sub>Patient Portal</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="demo/04-admin-dashboard.png" width="100%"><br><sub>Admin Dashboard</sub></td>
    <td align="center"><img src="demo/05-doctor-dashboard.png" width="100%"><br><sub>Doctor Dashboard</sub></td>
    <td align="center"><img src="demo/06-receptionist-dashboard.png" width="100%"><br><sub>Receptionist Dashboard</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="demo/07-lab-dashboard.png" width="100%"><br><sub>Lab Technician Dashboard</sub></td>
    <td align="center"><img src="demo/08-patient-registration.png" width="100%"><br><sub>Patient Registration</sub></td>
    <td align="center"><img src="demo/09-smart-search.png" width="100%"><br><sub>Smart Search</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="demo/10-index-analyzer.png" width="100%"><br><sub>Database Index Analyzer</sub></td>
    <td align="center"><img src="demo/11-analytics.png" width="100%"><br><sub>Analytics Overview</sub></td>
    <td align="center"><img src="demo/12-firebase-manager.png" width="100%"><br><sub>Firebase Backend Manager</sub></td>
  </tr>
</table>

---

## Project Structure

```text
ES-Hospital/
├── css/                         # Shared, dashboard, lab workflow, patient portal, and responsive styles
├── demo/                        # Screenshot directory (.gitkeep and demo/README.md capture checklist)
├── js/                          # Auth, Firebase wrapper, role guards, dashboards, charts, lab & portal scripts
├── index.html                   # Entry page with Staff Sign In, Staff Sign Up, and Patient Portal tabs
├── admin-register.html          # Dedicated Administrator bootstrap and invite-code registration page
├── patient-portal.html          # Standalone Patient Portal login, invite claiming, and record viewer
├── dashboard.html               # Role-aware home dashboard with live KPI cards and Chart.js panels
├── staff.html                   # Admin Staff Directory, approval queue, and 24-hour admin invite links
├── departments.html             # Admin hospital department CRUD and live staff/bed occupancy cards
├── system-settings.html         # Admin Firestore status, ping test, credentials config, and DB seeder
├── audit-logs.html              # Admin Cloud Firestore audit_logs activity viewer
├── index-analyzer.html          # Admin full-scan vs indexed Firestore query benchmark and tips
├── patients.html                # Patient directory with filters, CRUD, portal provisioning, and pagination
├── patient-registration.html    # Full patient intake form generating MRN-XXXXX IDs
├── appointments.html            # Receptionist/Admin appointment booking and status management
├── check-in.html                # Receptionist/Admin numbered patient arrival check-in queue
├── medical-history.html         # Longitudinal patient timeline and clinical encounter notes
├── diagnosis.html               # ICD-10 diagnosis registry and clinical note tracking
├── prescriptions.html           # Prescription pad with printable Rx views
├── lab-requests.html            # Lab test order entry and status tracking
├── reports.html                 # Printable clinical reports synced across Firestore collections
├── pending-tests.html           # Lab Technician pending test order queue
├── sample-management.html       # Lab sample tracking, processing, and rejection workflow
├── enter-results.html           # Lab result entry (Normal, Abnormal, Critical)
├── upload-reports.html          # Lab report PDF/image upload (<= 500KB inline base64)
├── lab-history.html             # Searchable completed laboratory test archive
├── search.html                  # Smart indexed search with quick filters and query duration readout
├── analytics.html               # Live Firestore distribution charts (Admin & Doctor; restricted for others)
├── ai-search.html               # Offline clinical knowledge-base lookup with SOAP notes and Firestore history
├── server.js                    # Node.js HTTP server serving static pages, .env config, and /api/* routes
├── firestore.rules              # Role-based Cloud Firestore security rules
├── FIREBASE_SETUP.md            # Firebase Auth, Firestore, and Admin SDK setup instructions
├── .env.example                 # Sample environment variables template for Firebase configuration
├── .gitignore                   # Ignores .env files, secrets, service-account keys, and node_modules
└── package.json                 # Node.js dependencies (dotenv, firebase-admin) and start script
```

---

## Getting Started

1. **Clone the repository**
   ```bash
   git clone https://github.com/BcNitish/ES-Hospital.git
   cd ES-Hospital
   ```

2. **Copy the environment template**
   ```bash
   cp .env.example .env
   ```
   *(On Windows PowerShell/CMD: `copy .env.example .env`.)* Fill in your Firebase Web SDK keys, Admin service-account path, and optional `ADMIN_SIGNUP_CODE`.

3. **Create and configure your Firebase project**
   Create a project in the Firebase Console with **Email/Password Authentication** and **Cloud Firestore**, then add your Web App and Admin SDK credentials by following [FIREBASE_SETUP.md](FIREBASE_SETUP.md).

4. **Apply Firestore security rules**
   Copy or deploy [firestore.rules](firestore.rules) under **Firestore Database > Rules** in the Firebase Console.

5. **Run a local HTTP server**
   > **Important:** Opening HTML files by double-clicking (`file://`) will not work due to browser security restrictions and API/module resolution. Always serve the project over HTTP.

   Start a quick local static server on port `8000`:
   ```bash
   python -m http.server 8000
   ```
   *(Required for full authentication and backend features: because staff registration, admin bootstrap/invites, `.env` injection via `/api/firebase-config`, and Patient Portal record APIs run in [server.js](server.js), install Node dependencies and start the app server with `npm install && npm start` on port `3000`.)*

6. **Open in your browser**
   Navigate to `http://localhost:8000` (or `http://localhost:3000` when running `npm start` / `node server.js`).

---

## Team

> _Placeholder table — replace these entries with contributor names and roles._

| Name | Role / Contribution | GitHub |
| :--- | :--- | :--- |
| `[Team Member 1]` | `[Role / Module]` | `[@username]` |
| `[Team Member 2]` | `[Role / Module]` | `[@username]` |
| `[Team Member 3]` | `[Role / Module]` | `[@username]` |
| `[Team Member 4]` | `[Role / Module]` | `[@username]` |
