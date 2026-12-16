# MedIndex · ES Hospital

Role-based Hospital Management and Clinical Information System powered by Node.js, Firebase Authentication, Firebase Admin SDK, and Cloud Firestore.

## Features

- **Role-Based Authentication & Approval**:
  - Separate sign-in, staff registration (`index.html`), dedicated Administrator registration (`admin-register.html`), and Patient Portal (`patient-portal.html`).
  - Automatic first-administrator bootstrap when no active admin exists, plus single-use 24-hour Admin Invite links and admin approval workflows for subsequent admins and staff (`doctor`, `receptionist`, `labtech`, `admin`).
  - Strong password enforcement (8–128 characters with lowercase, uppercase, numeric, and special character requirements, no spaces) with a live strength meter on account creation forms and trusted server verification.
- **Administration Modules**: Staff Directory (`staff.html`) with live role summaries and single-use invite generation, Departments (`departments.html`), System Settings & Firebase Manager (`system-settings.html`), Audit Logs (`audit-logs.html`), and Database Index Analyzer (`index-analyzer.html`).
- **Clinical & Reception Modules**: Live KPI Dashboard (`dashboard.html`), Patient Directory (`patients.html`) & Intake (`patient-registration.html`), Appointments (`appointments.html`), Patient Check-In (`check-in.html`), Diagnoses (`diagnosis.html`), Prescriptions (`prescriptions.html`), Lab Requests (`lab-requests.html`), Medical History Timeline (`medical-history.html`), Medical Reports (`reports.html`), Smart Search (`search.html`), Analytics (`analytics.html`), and AI Clinical Recommendations (`ai-search.html`).
- **Laboratory Workflows**: Pending Tests (`pending-tests.html`), Sample Management (`sample-management.html`), Enter Results (`enter-results.html`), Upload Reports (`upload-reports.html`), and Lab History (`lab-history.html`).
- **Security**: Strict Cloud Firestore rules (`firestore.rules`) enforced with server-issued custom claims (`staff`, `role`, `staffId`, `sessionVersion`) and token/session revocation; Patient Portal queries mediated exclusively through authenticated server API endpoints.

## Prerequisites

- **Node.js** `20.0.0` or newer
- A **Firebase project** with **Email/Password** authentication enabled and **Cloud Firestore** created in production mode

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Fill in your Firebase Web App config (`FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, etc.) and server credentials (`GOOGLE_APPLICATION_CREDENTIALS` pointing to your service-account JSON file inside `secrets/`, or `FIREBASE_SERVICE_ACCOUNT_JSON`). See [FIREBASE_SETUP.md](./FIREBASE_SETUP.md) for detailed Firebase setup instructions.

3. **Deploy Firestore Security Rules**
   Publish the contents of [`firestore.rules`](./firestore.rules) to **Firebase Console → Firestore Database → Rules**.

4. **Run the server**
   ```bash
   npm start
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

5. **Run syntax verification**
   ```bash
   npm test
   ```

## Security Notice

- Never commit `.env`, service-account JSON keys (`secrets/`, `*firebase-admin*.json`, `*service-account*.json`), or private keys. These paths are ignored in `.gitignore` and blocked from HTTP static serving by `server.js`.
- Always serve the application through `node server.js` (`npm start`) rather than opening HTML files directly via `file://`.
