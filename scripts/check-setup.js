/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PLACEHOLDERS = new Set([
  'your-api-key-here',
  'your-project-id',
  'your-project-id.firebaseapp.com',
  'your-project-id.appspot.com',
  '000000000000',
  '1:000000000000:web:0000000000000000',
  'G-XXXXXXXXXX',
  'es-hospital-medindex'
]);

function parseEnvFile(filePath) {
  const values = {};
  const raw = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    values[key] = val;
  }
  return values;
}

function isPlaceholder(val) {
  if (!val) return true;
  if (PLACEHOLDERS.has(val)) return true;
  return /your-project-id|your-api-key/i.test(val);
}

let failures = 0;
let warnings = 0;

function pass(msg) {
  console.log(`[OK]   ${msg}`);
}
function warn(msg) {
  warnings += 1;
  console.log(`[WARN] ${msg}`);
}
function fail(msg) {
  failures += 1;
  console.log(`[FAIL] ${msg}`);
}

console.log('ES Hospital (MedIndex) — Local Setup Verification\n');

const nodeMajor = Number(String(process.versions.node || '0').split('.')[0]);
if (nodeMajor >= 20) {
  pass(`Node.js version v${process.versions.node} (>= 20 required)`);
} else {
  fail(`Node.js v${process.versions.node} detected. Install Node.js 20 or newer.`);
}

if (fs.existsSync(path.join(ROOT, 'node_modules'))) {
  pass('Dependencies installed (node_modules present)');
} else {
  fail('node_modules not found. Run: npm install');
}

for (const rulesFile of ['firestore.rules', 'storage.rules']) {
  if (fs.existsSync(path.join(ROOT, rulesFile))) {
    pass(`${rulesFile} present (deploy this in Firebase Console before using live data)`);
  } else {
    fail(`${rulesFile} is missing`);
  }
}

const envPath = path.join(ROOT, '.env');
let envMap = {};
if (!fs.existsSync(envPath)) {
  fail('.env file is missing. Copy .env.example to .env and add your Firebase settings.');
} else {
  pass('.env file found');
  envMap = parseEnvFile(envPath);
}

const requiredWebKeys = [
  'FIREBASE_API_KEY',
  'FIREBASE_AUTH_DOMAIN',
  'FIREBASE_PROJECT_ID',
  'FIREBASE_STORAGE_BUCKET',
  'FIREBASE_MESSAGING_SENDER_ID',
  'FIREBASE_APP_ID'
];

const missingOrPlaceholder = requiredWebKeys.filter((k) => isPlaceholder(envMap[k]));
if (missingOrPlaceholder.length === 0) {
  pass('All 6 Firebase Web SDK variables are configured in .env');
} else {
  fail(`Update these variables in .env from Firebase Console > Web App: ${missingOrPlaceholder.join(', ')}`);
}

const projectId = envMap.FIREBASE_PROJECT_ID || '';
const saJsonInline = envMap.FIREBASE_SERVICE_ACCOUNT_JSON || '';
const saFileSetting = envMap.GOOGLE_APPLICATION_CREDENTIALS || '';

if (saJsonInline) {
  try {
    const parsed = JSON.parse(saJsonInline);
    if (!parsed.client_email || !parsed.private_key || !parsed.project_id) {
      fail('FIREBASE_SERVICE_ACCOUNT_JSON is missing client_email, private_key, or project_id.');
    } else if (projectId && parsed.project_id !== projectId) {
      fail('FIREBASE_SERVICE_ACCOUNT_JSON project_id does not match FIREBASE_PROJECT_ID.');
    } else {
      pass('Inline FIREBASE_SERVICE_ACCOUNT_JSON is valid and matches FIREBASE_PROJECT_ID');
    }
  } catch {
    fail('FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.');
  }
} else if (saFileSetting) {
  const resolved = path.isAbsolute(saFileSetting) ? saFileSetting : path.resolve(ROOT, saFileSetting);
  if (!fs.existsSync(resolved)) {
    fail(
      `Service account file not found at ${saFileSetting}. Download it from Firebase Console > Project Settings > Service Accounts.`
    );
  } else {
    try {
      const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
      if (!parsed.client_email || !parsed.private_key || !parsed.project_id) {
        fail('Service account JSON file is missing required fields (project_id, client_email, private_key).');
      } else if (projectId && parsed.project_id !== projectId) {
        fail('Service account JSON project_id does not match FIREBASE_PROJECT_ID in .env.');
      } else {
        pass('Service account JSON file verified via GOOGLE_APPLICATION_CREDENTIALS');
      }
    } catch {
      fail(`Could not parse JSON in ${saFileSetting}.`);
    }
  }
} else {
  fail('Neither GOOGLE_APPLICATION_CREDENTIALS nor FIREBASE_SERVICE_ACCOUNT_JSON is set in .env.');
}

if (envMap.FIREBASE_ADMIN_EMAILS || envMap.ADMIN_EMAIL || envMap.ADMIN_SIGNUP_CODE) {
  pass('Administrator allowlist or ADMIN_SIGNUP_CODE configured');
} else {
  warn(
    'No FIREBASE_ADMIN_EMAILS or ADMIN_SIGNUP_CODE set — first-time setup will rely on bootstrapping the first admin at /admin-register.html.'
  );
}

console.log('');
if (failures > 0) {
  console.error(`Setup check failed with ${failures} issue(s) and ${warnings} warning(s).`);
  process.exit(1);
}
console.log(`Setup check passed (${warnings} warning(s)). Run "npm start" and open http://127.0.0.1:3000`);
