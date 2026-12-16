# Contributing to ES Hospital

Thank you for helping improve **ES Hospital – Patient Record System (MedIndex)**!

## Architecture Rules

- Keep the frontend **vanilla HTML5, CSS3, and JavaScript** — do not introduce frontend build frameworks without prior discussion.
- Treat `PAGE_ROLE_ACCESS` (`js/app.js`) strictly as UI navigation hints. Enforce every security boundary inside `firestore.rules`, `storage.rules`, and `server.js`.
- Escape untrusted text before rendering HTML (`escapeHtml`), never cache secrets in browser storage, and never log or commit `.env`, `secrets/`, or service-account keys.
- Log audit events (`ESH_Firebase.logAudit`, `ESH_Firebase.logRecordView`, or `writeServerAuditLog`) for creates, updates, deletes, and patient record views.

## Development Workflow

1. Fork or branch from `main`:
   ```bash
   git checkout -b feat/short-description
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Format, lint, and test your changes:
   ```bash
   npm run format:check
   npm run lint
   npm test
   ```
4. If editing `firestore.rules`, also run the Firestore Emulator rule tests:
   ```bash
   npm run test:rules
   ```
5. Open a concise pull request describing what changed, why, and how it was verified.
