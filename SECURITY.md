# Security Policy

## Scope & Demo Notice

**ES Hospital (MedIndex)** is an educational and demonstration hospital record management system designed to study role-based access control and Cloud Firestore index performance.

> **Do not deploy or populate this repository with real patient data (PHI/PII)** without full regulatory compliance (e.g., HIPAA, India DPDP Act 2023), encryption at rest/in transit controls, key-management rotation, formal BAA agreements, and verified disaster-recovery backups.

## Reporting a Vulnerability

If you discover a security weakness in `firestore.rules`, `storage.rules`, `server.js`, or client scripts:

1. **Do not** open a public GitHub issue containing exploit payloads, credentials, or personal data.
2. Report it privately to the repository maintainer (**@BcNitish**) via GitHub private vulnerability reporting (Security tab → Advisories) or direct contact.
3. Include reproduction steps, affected endpoint/collection, and suggested mitigation.

## Security Architecture Summary

- **Authentication & Custom Claims:** Managed through Firebase Authentication with server-issued claims (`staff`, `role`, `staffId`, `sessionVersion`) via `server.js` and the Firebase Admin SDK.
- **Database & File Enforcement:** Authoritative access enforcement lives in [firestore.rules](firestore.rules), [storage.rules](storage.rules), and verified server routes (`server.js`), while `PAGE_ROLE_ACCESS` in `js/app.js` only controls UI navigation.
- **Credential Hygiene:** Never commit `.env`, `secrets/`, or any `*firebase-admin*.json` service-account key.
