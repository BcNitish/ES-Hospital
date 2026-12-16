const dns = require('dns');
if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}
const https = require('https');
https.globalAgent.options = Object.assign(https.globalAgent.options || {}, { family: 4 });

const http = require('http');
const fs = require('fs');
const path = require('path');
const { createHash, randomBytes, randomInt, timingSafeEqual } = require('crypto');
const helmet = require('helmet');

try {
  require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
} catch (err) {
  console.warn('[server] dotenv could not be loaded:', err.message);
}

function envValue(name) {
  const raw = process.env[name];
  if (raw == null) return '';
  return String(raw)
    .trim()
    .replace(/^['"]+|['"]+$/g, '');
}

const PORT = Number(envValue('PORT')) || 3000;
const HOST = envValue('HOST') || '127.0.0.1';
const APPROVABLE_ROLES = new Set(['admin', 'doctor', 'receptionist', 'labtech']);
const ROOT_REALPATH = fs.realpathSync(__dirname);
const ALLOWED_HTML_ROOT_PAGES = new Set(
  fs
    .readdirSync(__dirname)
    .filter((file) => file.toLowerCase().endsWith('.html'))
    .map((file) => file.toLowerCase())
);
const ALLOWED_ROOT_IMAGE_EXTS = new Set(['.ico', '.png', '.jpg', '.jpeg', '.svg']);
const BLOCKED_FILENAMES = new Set([
  'server.js',
  'package.json',
  'package-lock.json',
  '.env',
  '.env.example',
  '.gitignore',
  '.eslintrc.json',
  '.prettierrc'
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.rules': 'text/plain; charset=utf-8'
};

const applyHelmet = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", 'https://www.gstatic.com', 'https://cdnjs.cloudflare.com'],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: [
        "'self'",
        'https://*.googleapis.com',
        'https://firebase.googleapis.com',
        'https://www.gstatic.com',
        'https://cdnjs.cloudflare.com',
        'https://*.firebaseio.com',
        'wss://*.firebaseio.com',
        'https://*.firebaseapp.com',
        'https://firebasestorage.googleapis.com',
        'https://*.firebasestorage.app'
      ],
      frameSrc: ["'self'", 'https://*.firebaseapp.com'],
      workerSrc: ["'self'", 'blob:'],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: null
    }
  },
  crossOriginEmbedderPolicy: false,
  frameguard: { action: 'deny' },
  referrerPolicy: { policy: 'no-referrer' },
  hsts: process.env.NODE_ENV === 'production' ? undefined : false
});

let adminApp;
const rateLimitBuckets = new Map();
const adminCodeFailures = new Map();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(res, status, value) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer'
  });
  res.end(JSON.stringify(value));
}

function getClientIp(req) {
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function isLocalIp(ip) {
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function pruneExpired(map, now) {
  if (map.size < 500) return;
  for (const [key, entry] of map.entries()) {
    if (!entry || entry.expiresAt <= now) {
      map.delete(key);
    }
  }
}

function enforceRateLimit(
  req,
  bucketName,
  {
    windowMs = 15 * 60 * 1000,
    maxLocal = 60,
    maxRemote = 20,
    message = 'Too many requests. Please try again later.'
  } = {}
) {
  const now = Date.now();
  pruneExpired(rateLimitBuckets, now);
  const ip = getClientIp(req);
  const key = `${bucketName}:${ip}`;
  const limit = isLocalIp(ip) ? maxLocal : maxRemote;
  const entry = rateLimitBuckets.get(key);
  if (!entry || entry.expiresAt <= now) {
    rateLimitBuckets.set(key, { count: 1, expiresAt: now + windowMs });
    return;
  }
  if (entry.count >= limit) {
    throw new HttpError(429, message);
  }
  entry.count += 1;
}

function checkAdminCodeLockout(req, email) {
  const now = Date.now();
  pruneExpired(adminCodeFailures, now);
  const key = `${getClientIp(req)}:${String(email || '').toLowerCase()}`;
  const entry = adminCodeFailures.get(key);
  if (entry && entry.expiresAt > now && entry.locked) {
    throw new HttpError(429, 'Too many invalid admin verification attempts. Please try again in 15 minutes.');
  }
}

function recordAdminCodeFailure(req, email) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const key = `${getClientIp(req)}:${String(email || '').toLowerCase()}`;
  const entry = adminCodeFailures.get(key);
  if (!entry || entry.expiresAt <= now) {
    adminCodeFailures.set(key, { count: 1, locked: false, expiresAt: now + windowMs });
    return;
  }
  entry.count += 1;
  if (entry.count >= 5) {
    entry.locked = true;
    entry.expiresAt = now + windowMs;
  }
}

function clearAdminCodeFailure(req, email) {
  const key = `${getClientIp(req)}:${String(email || '').toLowerCase()}`;
  adminCodeFailures.delete(key);
}

function timingSafeEqualStrings(a, b) {
  const digestA = createHash('sha256')
    .update(String(a || ''), 'utf8')
    .digest();
  const digestB = createHash('sha256')
    .update(String(b || ''), 'utf8')
    .digest();
  return timingSafeEqual(digestA, digestB);
}

function sanitizeJsonObject(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
  for (const key of ['__proto__', 'constructor', 'prototype']) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      delete obj[key];
    }
  }
  return obj;
}

function getFirebaseAdmin() {
  if (adminApp) return adminApp;
  const projectId = envValue('FIREBASE_PROJECT_ID');
  if (!projectId) throw new HttpError(503, 'Trusted Firebase server credentials are not configured.');

  const firebaseAdmin = require('firebase-admin');
  const serviceAccountJson = envValue('FIREBASE_SERVICE_ACCOUNT_JSON');
  if (serviceAccountJson) {
    let serviceAccount;
    try {
      serviceAccount = JSON.parse(serviceAccountJson);
    } catch {
      throw new HttpError(503, 'Server Firebase credentials configuration is invalid.');
    }
    if (serviceAccount.project_id !== projectId) {
      throw new HttpError(503, 'Server Firebase project configuration mismatch.');
    }
    adminApp = firebaseAdmin.initializeApp({
      credential: firebaseAdmin.credential.cert(serviceAccount),
      projectId
    });
  } else if (envValue('GOOGLE_APPLICATION_CREDENTIALS')) {
    const credentialsSetting = envValue('GOOGLE_APPLICATION_CREDENTIALS');
    const credentialsPath = path.isAbsolute(credentialsSetting)
      ? credentialsSetting
      : path.resolve(__dirname, credentialsSetting);
    let serviceAccount;
    try {
      serviceAccount = JSON.parse(fs.readFileSync(credentialsPath, 'utf8'));
    } catch {
      throw new HttpError(503, 'Server Firebase credential file could not be loaded.');
    }
    if (serviceAccount.project_id !== projectId) {
      throw new HttpError(503, 'Server Firebase project configuration mismatch.');
    }
    adminApp = firebaseAdmin.initializeApp({
      credential: firebaseAdmin.credential.cert(serviceAccount),
      projectId
    });
  } else {
    throw new HttpError(503, 'Trusted Firebase server credentials are not configured.');
  }
  return adminApp;
}

function setFirebaseAdminForTesting(mockApp) {
  adminApp = mockApp;
}

function resetSecurityStateForTesting() {
  rateLimitBuckets.clear();
  adminCodeFailures.clear();
}

function getAdminEmails() {
  const configuredEmails = envValue('FIREBASE_ADMIN_EMAILS') || envValue('ADMIN_EMAIL') || '';
  return new Set(
    configuredEmails
      .split(',')
      .map((email) =>
        email
          .trim()
          .toLowerCase()
          .replace(/^['"]+|['"]+$/g, '')
      )
      .filter(Boolean)
  );
}

async function hasActiveAdmin(app) {
  const snapshot = await app
    .firestore()
    .collection('staff')
    .where('role', '==', 'admin')
    .where('status', '==', 'active')
    .get();
  for (const doc of snapshot.docs) {
    const data = doc.data() || {};
    const uid = typeof data.uid === 'string' && data.uid ? data.uid : '';
    if (!uid) continue;
    try {
      const authUser = await app.auth().getUser(uid);
      if (authUser && !authUser.disabled) return true;
    } catch (err) {
      if (!err || err.code !== 'auth/user-not-found') throw err;
    }
  }
  return false;
}

async function requireAdminAuthority(app, user, decoded) {
  if (user.email && user.emailVerified && getAdminEmails().has(user.email.toLowerCase())) {
    const staffSnap = await app.firestore().collection('staff').doc(user.uid).get();
    if (staffSnap.exists && staffSnap.data()?.status === 'inactive') {
      throw new HttpError(403, 'Your administrator account has been deactivated.');
    }
    return { configured: true };
  }
  const staff = await requireActiveStaff(app, user, decoded, ['admin']);
  return { configured: false, staff };
}

function assertStrongPassword(password) {
  const pwd = typeof password === 'string' ? password : '';
  if (pwd.length < 8 || pwd.length > 128) {
    throw new HttpError(400, 'Password must be between 8 and 128 characters.');
  }
  if (/\s/.test(pwd)) {
    throw new HttpError(400, 'Password cannot contain spaces.');
  }
  const missing = [];
  if (!/[a-z]/.test(pwd)) missing.push('a small letter (a-z)');
  if (!/[A-Z]/.test(pwd)) missing.push('a capital letter (A-Z)');
  if (!/[0-9]/.test(pwd)) missing.push('a number (0-9)');
  if (!/[^A-Za-z0-9\s]/.test(pwd)) missing.push('a special character (!@#$...)');
  if (missing.length) {
    throw new HttpError(400, `Password is too weak. Must include ${missing.join(', ')}.`);
  }
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        reject(new HttpError(413, 'Request body is too large.'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        const parsed = body ? JSON.parse(body) : {};
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new HttpError(400, 'Request body must be a JSON object.'));
          return;
        }
        resolve(sanitizeJsonObject(parsed));
      } catch {
        reject(new HttpError(400, 'Request body must be valid JSON.'));
      }
    });
    req.on('error', reject);
  });
}

async function verifyRequestUser(req) {
  const authorization = req.headers.authorization || '';
  if (!authorization.startsWith('Bearer ') || authorization.length <= 7) {
    throw new HttpError(401, 'A valid Firebase sign-in is required.');
  }

  const app = getFirebaseAdmin();
  let decoded;
  try {
    decoded = await app.auth().verifyIdToken(authorization.slice(7), true);
  } catch (err) {
    if (err && err.code === 'auth/id-token-revoked') {
      throw new HttpError(401, 'Your session has been revoked. Sign in again.');
    }
    console.error('[server] verifyIdToken failed:', err.code || err.message);
    throw new HttpError(401, 'Your sign-in has expired. Sign in again.');
  }
  let user;
  try {
    user = await app.auth().getUser(decoded.uid);
  } catch (err) {
    if (err && err.code === 'auth/user-not-found') {
      throw new HttpError(
        401,
        'This sign-in belongs to a different Firebase project or user. Clear browser site data and sign in again.'
      );
    }
    throw err;
  }
  if (user.disabled) throw new HttpError(403, 'This account is disabled.');
  return { app, decoded, user };
}

async function findStaffRecord(app, user) {
  const staff = app.firestore().collection('staff');
  const direct = await staff.doc(user.uid).get();
  if (direct.exists) return { ref: direct.ref, data: direct.data() };

  for (const field of ['uid', 'email']) {
    const value = field === 'uid' ? user.uid : (user.email || '').toLowerCase();
    if (!value) continue;
    const snapshot = await staff.where(field, '==', value).limit(1).get();
    if (!snapshot.empty) return { ref: snapshot.docs[0].ref, data: snapshot.docs[0].data() };
  }
  return null;
}

async function requireActiveStaff(app, user, decoded, allowedRoles) {
  if (!user.email || !user.emailVerified || decoded.staff !== true || !allowedRoles.includes(decoded.role)) {
    throw new HttpError(403, 'Your staff account is not authorized for this action.');
  }

  const staffSnapshot = await app.firestore().collection('staff').doc(user.uid).get();
  const staff = staffSnapshot.exists ? staffSnapshot.data() : null;
  const sessionVersion =
    Number.isSafeInteger(staff?.sessionVersion) && staff.sessionVersion >= 0 ? staff.sessionVersion : 0;
  if (
    !staff ||
    staff.uid !== user.uid ||
    staff.status !== 'active' ||
    String(staff.email || '')
      .trim()
      .toLowerCase() !== user.email.trim().toLowerCase() ||
    staff.role !== decoded.role ||
    (staff.staffId || staff.id) !== decoded.staffId ||
    sessionVersion !== (Number.isSafeInteger(decoded.sessionVersion) ? decoded.sessionVersion : 0)
  ) {
    throw new HttpError(403, 'Your staff account is not authorized for this action.');
  }
  return staff;
}

async function findPatientConflictForUidOrEmail(app, uid, email) {
  const patients = app.firestore().collection('patients');
  const byUid = await patients.where('portalUid', '==', uid).limit(1).get();
  if (!byUid.empty) return true;
  if (email) {
    const byEmail = await patients
      .where('email', '==', email.toLowerCase())
      .where('portalUid', '!=', null)
      .limit(1)
      .get()
      .catch(() => null);
    if (byEmail && !byEmail.empty) return true;
  }
  return false;
}

async function writeServerAuditLog(
  app,
  { action, module, details, actorUid, actorName, actorRole, targetMrn }
) {
  try {
    const entry = {
      action: String(action || 'SERVER_ACTION').slice(0, 64),
      module: String(module || 'System').slice(0, 120),
      details: String(details || '').slice(0, 2000),
      actorUid: String(actorUid || 'system').slice(0, 128),
      actorName: String(actorName || 'System').slice(0, 120),
      actorRole: String(actorRole || 'system').slice(0, 32),
      timestamp: new Date().toISOString()
    };
    if (targetMrn) entry.targetMrn = String(targetMrn).slice(0, 64);
    await app.firestore().collection('audit_logs').add(entry);
  } catch (err) {
    console.warn('[audit] Server audit write failed:', err && err.message ? err.message : err);
  }
}

async function findPatientRecordByMrn(app, mrn) {
  const patients = app.firestore().collection('patients');
  const direct = await patients.doc(mrn).get();
  if (direct.exists) return { ref: direct.ref, data: direct.data() };

  const matches = await patients.where('mrn', '==', mrn).limit(2).get();
  if (matches.size > 1) throw new HttpError(409, 'This patient record needs administrator review.');
  if (matches.empty) return null;
  return { ref: matches.docs[0].ref, data: matches.docs[0].data() };
}

function patientProfile(record) {
  const fields = [
    'name',
    'mrn',
    'age',
    'gender',
    'bloodGroup',
    'phone',
    'email',
    'department',
    'doctor',
    'condition',
    'status',
    'admissionDate'
  ];
  return Object.fromEntries(
    fields
      .filter((field) => ['string', 'number'].includes(typeof record[field]))
      .map((field) => [field, record[field]])
  );
}

function patientRecordItem(document, fields) {
  const data = document.data();
  const item = { id: document.id };
  fields.forEach((field) => {
    if (['string', 'number', 'boolean'].includes(typeof data[field])) item[field] = data[field];
  });
  return item;
}

async function findLinkedPatientRecord(app, user) {
  if (!user.email || !user.emailVerified) return null;
  const patients = app.firestore().collection('patients');
  const matches = await patients.where('portalUid', '==', user.uid).limit(2).get();
  if (matches.size === 1) {
    const doc = matches.docs[0];
    const patient = doc.data();
    if (
      String(patient.email || '')
        .trim()
        .toLowerCase() !== user.email.trim().toLowerCase()
    ) {
      return null;
    }
    if (patient.portalAccess === 'pending_verification') {
      await doc.ref.set({ portalAccess: 'active' }, { merge: true });
      return doc;
    }
    if (patient.portalAccess !== 'active') return null;
    return doc;
  }
  if (matches.size > 1) return null;

  const emailMatches = await patients.where('email', '==', user.email.trim().toLowerCase()).limit(2).get();
  if (emailMatches.size !== 1) return null;
  const candidate = emailMatches.docs[0];
  const candidateData = candidate.data();
  if (candidateData.portalUid || candidateData.portalAccess === 'disabled') return null;
  await candidate.ref.set(
    {
      portalUid: user.uid,
      portalAccess: 'active',
      portalInvitationHash: null,
      portalInvitationExpiresAt: null
    },
    { merge: true }
  );
  return candidate;
}

async function generateUniquePatientMrn(app) {
  const patients = app.firestore().collection('patients');
  for (let i = 0; i < 8; i++) {
    const candidate = `MRN-${randomInt(10000, 100000)}`;
    const snap = await patients.doc(candidate).get();
    if (!snap.exists) return candidate;
  }
  return `MRN-${Date.now().toString().slice(-6)}`;
}

async function queryPatientRecords(app, collectionName, mrn, fields) {
  const collection = app.firestore().collection(collectionName);
  const [byMrn, byPatientId] = await Promise.all([
    collection.where('mrn', '==', mrn).limit(100).get(),
    collection.where('patientId', '==', mrn).limit(100).get()
  ]);
  const documents = new Map();
  byMrn.docs.concat(byPatientId.docs).forEach((document) => documents.set(document.id, document));
  return Array.from(documents.values(), (document) => patientRecordItem(document, fields));
}

async function createPatientInvitation(req, res) {
  enforceRateLimit(req, 'patient-invite', { windowMs: 15 * 60 * 1000, maxLocal: 60, maxRemote: 20 });
  const { app, decoded, user } = await verifyRequestUser(req);
  await requireActiveStaff(app, user, decoded, ['admin', 'doctor', 'receptionist']);
  const body = await readJson(req);
  const mrn = typeof body.mrn === 'string' ? body.mrn.trim() : '';
  if (!mrn || mrn.length > 64 || mrn.includes('/')) {
    throw new HttpError(400, 'A valid patient MRN is required.');
  }

  const patient = await findPatientRecordByMrn(app, mrn);
  const patientEmail = typeof patient?.data.email === 'string' ? patient.data.email.trim().toLowerCase() : '';
  if (
    !patient ||
    patient.data.mrn !== mrn ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patientEmail) ||
    patientEmail.length > 254
  ) {
    throw new HttpError(404, 'The patient record or its contact email was not found.');
  }
  if (patient.data.portalUid) {
    throw new HttpError(409, 'This patient already has an active portal account.');
  }

  const token = randomBytes(32).toString('base64url');
  await patient.ref.set(
    {
      portalInvitationHash: createHash('sha256').update(token).digest('hex'),
      portalInvitationExpiresAt: Date.now() + 24 * 60 * 60 * 1000
    },
    { merge: true }
  );
  await writeServerAuditLog(app, {
    action: 'CREATE_PATIENT_INVITE',
    module: 'Patient Portal',
    details: `Created Patient Portal invitation link for ${mrn}.`,
    actorUid: user.uid,
    actorName: decoded.staffName || user.displayName || user.email,
    actorRole: decoded.role,
    targetMrn: mrn
  });
  sendJson(res, 200, { token, expiresInSeconds: 24 * 60 * 60 });
}

async function provisionPatientPortal(req, res) {
  enforceRateLimit(req, 'patient-provision', { windowMs: 15 * 60 * 1000, maxLocal: 40, maxRemote: 15 });
  const { app, decoded, user } = await verifyRequestUser(req);
  await requireActiveStaff(app, user, decoded, ['admin', 'doctor', 'receptionist']);
  const body = await readJson(req);
  const mrn = typeof body.mrn === 'string' ? body.mrn.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!mrn || mrn.length > 64 || mrn.includes('/'))
    throw new HttpError(400, 'A valid patient MRN is required.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    throw new HttpError(400, 'Enter a valid patient email address.');
  assertStrongPassword(password);

  if (getAdminEmails().has(email)) {
    throw new HttpError(409, 'This email belongs to a hospital administrator account.');
  }

  const patient = await findPatientRecordByMrn(app, mrn);
  if (!patient || patient.data.mrn !== mrn) throw new HttpError(404, 'Patient record was not found.');

  const firebaseAdminApp = getFirebaseAdmin();
  let portalUser;
  try {
    portalUser = await firebaseAdminApp.auth().getUserByEmail(email);
    const staffConflict = await findStaffRecord(app, portalUser);
    if (staffConflict || portalUser.customClaims?.staff === true) {
      throw new HttpError(
        409,
        'This email is already associated with a hospital staff account and cannot be provisioned for Patient Portal.'
      );
    }
    portalUser = await firebaseAdminApp.auth().updateUser(portalUser.uid, {
      password,
      emailVerified: true,
      disabled: false,
      displayName: patient.data.name || mrn
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (error.code !== 'auth/user-not-found') throw error;
    portalUser = await firebaseAdminApp.auth().createUser({
      email,
      password,
      emailVerified: true,
      disabled: false,
      displayName: patient.data.name || mrn
    });
  }

  await patient.ref.set(
    {
      email,
      portalUid: portalUser.uid,
      portalAccess: 'active',
      portalInvitationHash: null,
      portalInvitationExpiresAt: null
    },
    { merge: true }
  );
  await writeServerAuditLog(app, {
    action: 'PROVISION_PATIENT_PORTAL',
    module: 'Patient Portal',
    details: `Provisioned active Patient Portal account for ${mrn}.`,
    actorUid: user.uid,
    actorName: decoded.staffName || user.displayName || user.email,
    actorRole: decoded.role,
    targetMrn: mrn
  });
  sendJson(res, 200, { status: 'active', email });
}

async function revokePatientPortal(req, res) {
  const { app, decoded, user } = await verifyRequestUser(req);
  await requireActiveStaff(app, user, decoded, ['admin']);
  const body = await readJson(req);
  const mrn = typeof body.mrn === 'string' ? body.mrn.trim() : '';
  if (!mrn || mrn.length > 64 || mrn.includes('/')) {
    throw new HttpError(400, 'A valid patient MRN is required.');
  }
  const patient = await findPatientRecordByMrn(app, mrn);
  if (!patient || patient.data.mrn !== mrn) throw new HttpError(404, 'Patient record was not found.');

  const portalUid = typeof patient.data.portalUid === 'string' ? patient.data.portalUid : '';
  await patient.ref.set(
    {
      portalUid: null,
      portalAccess: 'disabled',
      portalInvitationHash: null,
      portalInvitationExpiresAt: null
    },
    { merge: true }
  );
  if (portalUid) {
    await app
      .auth()
      .revokeRefreshTokens(portalUid)
      .catch(() => {});
  }
  await writeServerAuditLog(app, {
    action: 'REVOKE_PATIENT_PORTAL',
    module: 'Patient Portal',
    details: `Revoked Patient Portal access for ${mrn}.`,
    actorUid: user.uid,
    actorName: decoded.staffName || user.displayName || user.email,
    actorRole: decoded.role,
    targetMrn: mrn
  });
  sendJson(res, 200, { status: 'revoked' });
}

async function claimPatientInvitation(req, res) {
  enforceRateLimit(req, 'patient-claim', { windowMs: 15 * 60 * 1000, maxLocal: 30, maxRemote: 10 });
  const { app, user } = await verifyRequestUser(req);
  if (!user.email || !user.emailVerified) {
    throw new HttpError(403, 'Verify the invited email address before activating portal access.');
  }
  const staffConflict = await findStaffRecord(app, user);
  if (staffConflict || user.customClaims?.staff === true) {
    throw new HttpError(409, 'Hospital staff accounts cannot claim a patient invitation.');
  }
  const body = await readJson(req);
  const token = typeof body.token === 'string' ? body.token : '';
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new HttpError(400, 'A valid patient invitation is required.');

  const invitationHash = createHash('sha256').update(token).digest('hex');
  const matches = await app
    .firestore()
    .collection('patients')
    .where('portalInvitationHash', '==', invitationHash)
    .limit(2)
    .get();
  if (matches.size !== 1) {
    if (matches.empty && (await findLinkedPatientRecord(app, user))) {
      sendJson(res, 200, { status: 'active' });
      return;
    }
    throw new HttpError(403, 'This patient invitation is invalid or expired.');
  }

  const patientRef = matches.docs[0].ref;
  const existingLinks = await app
    .firestore()
    .collection('patients')
    .where('portalUid', '==', user.uid)
    .limit(1)
    .get();
  try {
    await app.firestore().runTransaction(async (transaction) => {
      const patientSnapshot = await transaction.get(patientRef);
      if (!patientSnapshot.exists) throw new HttpError(403, 'This patient invitation is invalid or expired.');
      const patient = patientSnapshot.data();
      if (
        !existingLinks.empty ||
        patient.portalInvitationHash !== invitationHash ||
        !Number.isSafeInteger(patient.portalInvitationExpiresAt) ||
        patient.portalInvitationExpiresAt <= Date.now() ||
        patient.portalUid ||
        typeof patient.email !== 'string' ||
        patient.email.trim().toLowerCase() !== user.email.trim().toLowerCase()
      ) {
        throw new HttpError(403, 'This patient invitation is invalid or expired.');
      }
      transaction.update(patientRef, {
        portalUid: user.uid,
        portalAccess: 'active',
        portalInvitationHash: null,
        portalInvitationExpiresAt: null
      });
    });
  } catch (error) {
    if (await findLinkedPatientRecord(app, user)) {
      sendJson(res, 200, { status: 'active' });
      return;
    }
    throw error;
  }
  sendJson(res, 200, { status: 'active' });
}

async function patientSelfSignup(req, res) {
  enforceRateLimit(req, 'patient-signup', { windowMs: 15 * 60 * 1000, maxLocal: 60, maxRemote: 15 });
  const { app, user } = await verifyRequestUser(req);
  if (!user.email) throw new HttpError(400, 'A valid email address is required.');

  const email = user.email.trim().toLowerCase();
  const staffConflict = await findStaffRecord(app, user);
  if (staffConflict || user.customClaims?.staff === true || getAdminEmails().has(email)) {
    throw new HttpError(
      409,
      'This email is already registered as a hospital staff account. Use Staff Sign In instead.'
    );
  }

  const body = await readJson(req);
  const name = typeof body.name === 'string' ? body.name.trim() : (user.displayName || '').trim();
  const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 32) : '';
  const gender = typeof body.gender === 'string' ? body.gender.trim().slice(0, 32) : 'Not specified';
  const bloodGroup = typeof body.bloodGroup === 'string' ? body.bloodGroup.trim().slice(0, 8) : '';
  const requestedMrn = typeof body.mrn === 'string' ? body.mrn.trim().toUpperCase() : '';
  const rawAge = body.age !== undefined && body.age !== null && body.age !== '' ? Number(body.age) : null;
  const age = Number.isFinite(rawAge) && rawAge >= 0 && rawAge <= 130 ? Math.round(rawAge) : null;

  if (name.length < 2 || name.length > 100) {
    throw new HttpError(400, 'Enter your full name (at least 2 characters).');
  }
  if (requestedMrn && (requestedMrn.length > 64 || requestedMrn.includes('/'))) {
    throw new HttpError(400, 'Enter a valid Patient ID (MRN).');
  }

  const patients = app.firestore().collection('patients');
  const alreadyLinked = await patients.where('portalUid', '==', user.uid).limit(1).get();
  if (!alreadyLinked.empty) {
    const existing = alreadyLinked.docs[0].data();
    sendJson(res, 200, {
      status: user.emailVerified ? 'active' : 'verification_required',
      mrn: existing.mrn
    });
    return;
  }

  if (requestedMrn) {
    const existingByMrn = await findPatientRecordByMrn(app, requestedMrn);
    if (!existingByMrn) {
      throw new HttpError(
        404,
        `No hospital patient record found for ${requestedMrn}. Leave MRN blank to register as a new patient.`
      );
    }
    const data = existingByMrn.data;
    if (data.portalAccess === 'disabled') {
      throw new HttpError(
        403,
        'Portal access for this patient record has been disabled. Contact the hospital.'
      );
    }
    if (data.portalUid && data.portalUid !== user.uid) {
      throw new HttpError(409, 'This patient record is already linked to another portal account.');
    }
    const recordEmail = String(data.email || '')
      .trim()
      .toLowerCase();
    if (!recordEmail || recordEmail !== email) {
      throw new HttpError(403, 'The email address must match the email registered on this MRN record.');
    }
    if (user.emailVerified) {
      await existingByMrn.ref.set(
        {
          portalUid: user.uid,
          portalAccess: 'active',
          portalInvitationHash: null,
          portalInvitationExpiresAt: null
        },
        { merge: true }
      );
      sendJson(res, 200, { status: 'active', mrn: data.mrn, existingPatient: true });
      return;
    }
    sendJson(res, 200, { status: 'verification_required', mrn: data.mrn, existingPatient: true });
    return;
  }

  const existingByEmail = await patients.where('email', '==', email).limit(2).get();
  if (!existingByEmail.empty) {
    const doc = existingByEmail.docs[0];
    const data = doc.data();
    if (data.portalAccess === 'disabled') {
      throw new HttpError(
        403,
        'Portal access for this patient record has been disabled. Contact the hospital.'
      );
    }
    if (data.portalUid && data.portalUid !== user.uid) {
      throw new HttpError(409, 'A patient portal account already exists for this email.');
    }
    if (user.emailVerified) {
      await doc.ref.set(
        {
          portalUid: user.uid,
          portalAccess: 'active',
          portalInvitationHash: null,
          portalInvitationExpiresAt: null
        },
        { merge: true }
      );
      sendJson(res, 200, { status: 'active', mrn: data.mrn, existingPatient: true });
      return;
    }
    sendJson(res, 200, { status: 'verification_required', mrn: data.mrn, existingPatient: true });
    return;
  }

  const mrn = await generateUniquePatientMrn(app);
  const newPatient = {
    mrn,
    patientId: mrn,
    name,
    email,
    phone,
    gender,
    bloodGroup,
    department: 'General Medicine',
    doctor: 'Unassigned',
    condition: 'Portal Self-Registration',
    status: 'Active',
    admissionDate: new Date().toISOString().slice(0, 10),
    createdAt: new Date().toISOString(),
    portalUid: user.uid,
    portalAccess: user.emailVerified ? 'active' : 'pending_verification',
    portalInvitationHash: null,
    portalInvitationExpiresAt: null
  };
  if (age !== null) newPatient.age = age;

  await patients.doc(mrn).set(newPatient);
  await writeServerAuditLog(app, {
    action: 'PATIENT_SELF_SIGNUP',
    module: 'Patient Portal',
    details: `Patient self-registered via portal (${mrn}).`,
    actorUid: user.uid,
    actorName: name,
    actorRole: 'patient',
    targetMrn: mrn
  });
  sendJson(res, 201, {
    status: user.emailVerified ? 'active' : 'verification_required',
    mrn
  });
}

async function getPatientPortalRecords(req, res) {
  const { app, user } = await verifyRequestUser(req);
  if (!user.email || !user.emailVerified)
    throw new HttpError(403, 'Verify your email address to access the Patient Portal.');
  if (user.customClaims?.staff === true) {
    throw new HttpError(403, 'Staff accounts must use the clinical portal.');
  }

  const patientDocument = await findLinkedPatientRecord(app, user);
  if (!patientDocument) {
    throw new HttpError(
      403,
      'This account does not have an active patient portal record. Sign up or activate an invitation first.'
    );
  }

  const patient = patientDocument.data();
  const mrn = typeof patient.mrn === 'string' ? patient.mrn : '';
  if (!mrn) throw new HttpError(403, 'This patient account is not linked to a valid patient record.');

  const [appointments, diagnoses, prescriptions, labRequests, primaryReports, legacyReports] =
    await Promise.all([
      queryPatientRecords(app, 'appointments', mrn, [
        'date',
        'time',
        'type',
        'doctorName',
        'doctor',
        'dept',
        'status'
      ]),
      queryPatientRecords(app, 'diagnoses', mrn, [
        'condition',
        'category',
        'icdCode',
        'severity',
        'date',
        'doctor',
        'notes'
      ]),
      queryPatientRecords(app, 'prescriptions', mrn, [
        'medication',
        'dosage',
        'frequency',
        'duration',
        'doctor',
        'date',
        'status',
        'notes'
      ]),
      queryPatientRecords(app, 'lab_requests', mrn, [
        'testName',
        'urgency',
        'date',
        'doctor',
        'status',
        'department',
        'specimen',
        'notes',
        'result',
        'resultNotes'
      ]),
      queryPatientRecords(app, 'reports', mrn, [
        'title',
        'type',
        'doctor',
        'date',
        'status',
        'findings',
        'summary',
        'plan'
      ]),
      queryPatientRecords(app, 'medical_reports', mrn, [
        'title',
        'type',
        'doctor',
        'date',
        'status',
        'findings',
        'summary',
        'plan'
      ])
    ]);
  const mergedReports = Array.from(
    new Map(primaryReports.concat(legacyReports).map((item) => [item.id, item])).values()
  );
  await writeServerAuditLog(app, {
    action: 'VIEW_PATIENT_PORTAL_RECORDS',
    module: 'Patient Portal',
    details: `Patient accessed own portal medical summary (${mrn}).`,
    actorUid: user.uid,
    actorName: patient.name || user.displayName || user.email,
    actorRole: 'patient',
    targetMrn: mrn
  });
  sendJson(res, 200, {
    patient: patientProfile(patient),
    appointments,
    diagnoses,
    prescriptions,
    labRequests,
    reports: mergedReports
  });
}

async function createStaffSession(req, res) {
  enforceRateLimit(req, 'login', {
    windowMs: 15 * 60 * 1000,
    maxLocal: 600,
    maxRemote: 120,
    message: 'Too many sign-in attempts. Try again later.'
  });
  const { app, user } = await verifyRequestUser(req);
  if (!user.email) {
    throw new HttpError(400, 'A valid email address is required.');
  }

  const firestore = app.firestore();
  const adminEmails = getAdminEmails();
  let record = await findStaffRecord(app, user);
  const isAllowlistedAdmin = adminEmails.has(user.email.toLowerCase());

  if (record && record.data.status === 'inactive') {
    throw new HttpError(403, 'This staff account has been deactivated. Contact the hospital administrator.');
  }

  if (!user.emailVerified) {
    if (isAllowlistedAdmin || (record && record.data.status === 'active')) {
      await app
        .auth()
        .updateUser(user.uid, { emailVerified: true })
        .catch(() => {});
    } else if (record && record.data.status === 'pending' && !(await hasActiveAdmin(app))) {
      throw new HttpError(
        403,
        'Your registration is pending and no Hospital Administrator exists yet. Create the first Administrator account on Staff Sign Up to approve staff.'
      );
    } else {
      throw new HttpError(
        403,
        'Verify your email address before signing in, or wait for administrator approval.'
      );
    }
  }
  let profile;

  if (isAllowlistedAdmin) {
    const existingStaffId = record?.data.staffId || record?.data.id || '';
    const staffId =
      existingStaffId && !/^PENDING-/i.test(existingStaffId)
        ? existingStaffId
        : `ADM-${user.uid.slice(0, 8).toUpperCase()}`;
    profile = Object.assign({}, record ? record.data : {}, {
      uid: user.uid,
      id: staffId,
      staffId,
      name: record?.data.name || user.displayName || user.email.split('@')[0],
      email: user.email.toLowerCase(),
      role: 'admin',
      dept:
        record?.data.dept && record.data.dept !== 'Pending approval'
          ? record.data.dept
          : 'Hospital Administration',
      status: 'active'
    });
  } else {
    if (!record) throw new HttpError(403, 'No staff account is approved for this email.');
    if (record.data.status === 'pending') {
      const adminReady = await hasActiveAdmin(app);
      throw new HttpError(
        403,
        adminReady
          ? 'Your staff registration is awaiting administrator approval in Staff Management.'
          : 'Your registration is pending and no Hospital Administrator exists yet. Create the first Administrator account on Staff Sign Up to approve staff.'
      );
    }
    if (record.data.status !== 'active' || !APPROVABLE_ROLES.has(record.data.role)) {
      throw new HttpError(403, 'This staff account is not active. Contact the hospital administrator.');
    }
    profile = Object.assign({}, record.data, {
      uid: user.uid,
      email: user.email.toLowerCase()
    });
  }

  delete profile.password;
  profile.sessionVersion =
    Number.isSafeInteger(profile.sessionVersion) && profile.sessionVersion >= 0 ? profile.sessionVersion : 0;
  const staffRef = firestore.collection('staff').doc(user.uid);
  await staffRef.set(profile, { merge: true });
  if (record && record.ref.id !== user.uid) {
    await record.ref.delete().catch(() => {});
  }
  const claims = Object.assign({}, user.customClaims || {}, {
    staff: true,
    role: profile.role,
    staffId: profile.staffId || profile.id,
    staffName: profile.name,
    sessionVersion: profile.sessionVersion
  });
  await app.auth().setCustomUserClaims(user.uid, claims);

  sendJson(res, 200, {
    uid: user.uid,
    name: profile.name,
    email: profile.email,
    role: profile.role,
    staffId: profile.staffId || profile.id,
    dept: profile.dept || 'General Medicine'
  });
}

async function saveStaffAccount(req, res) {
  const { app, decoded, user } = await verifyRequestUser(req);
  await requireAdminAuthority(app, user, decoded);
  const body = await readJson(req);

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const role = typeof body.role === 'string' ? body.role.trim().toLowerCase() : '';
  const dept = typeof body.dept === 'string' ? body.dept.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const status = body.status === 'inactive' ? 'inactive' : 'active';
  const password = typeof body.password === 'string' ? body.password : '';
  const requestedId = typeof body.id === 'string' ? body.id.trim() : '';
  const requestedUid = typeof body.uid === 'string' ? body.uid.trim() : '';

  if (name.length < 2 || name.length > 100) throw new HttpError(400, 'Enter a valid full name.');
  if (!APPROVABLE_ROLES.has(role)) throw new HttpError(400, 'Select a valid staff role.');
  if (!dept || dept.length > 100) throw new HttpError(400, 'Department is required.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new HttpError(400, 'Enter a valid email address.');
  }
  if (requestedId && !/^[A-Za-z0-9_-]{2,64}$/.test(requestedId)) {
    throw new HttpError(400, 'Staff ID contains invalid characters.');
  }
  if (requestedUid && !/^[A-Za-z0-9_-]{1,128}$/.test(requestedUid)) {
    throw new HttpError(400, 'Invalid user identifier.');
  }
  if (password) {
    assertStrongPassword(password);
  }

  const staffCol = app.firestore().collection('staff');
  let targetUser = null;
  if (requestedUid) {
    targetUser = await app
      .auth()
      .getUser(requestedUid)
      .catch((err) => {
        if (err.code === 'auth/user-not-found') return null;
        throw err;
      });
  }
  if (!targetUser) {
    targetUser = await app
      .auth()
      .getUserByEmail(email)
      .catch((err) => {
        if (err.code === 'auth/user-not-found') return null;
        throw err;
      });
  }

  if (targetUser && targetUser.uid === user.uid) {
    const selfSnap = await staffCol.doc(user.uid).get();
    const selfData = selfSnap.exists ? selfSnap.data() : {};
    if (role !== (selfData.role || 'admin') || status !== 'active') {
      throw new HttpError(400, 'Administrators cannot change their own role or deactivate themselves.');
    }
  }

  if (!targetUser) {
    if (!password) {
      throw new HttpError(400, 'Set an initial password (at least 8 characters) for a new staff login.');
    }
    targetUser = await app.auth().createUser({
      email,
      password,
      displayName: name,
      emailVerified: true,
      disabled: status !== 'active'
    });
  } else {
    const updatePayload = {
      displayName: name,
      emailVerified: true,
      disabled: status !== 'active'
    };
    if (email !== String(targetUser.email || '').toLowerCase()) {
      updatePayload.email = email;
    }
    if (password) updatePayload.password = password;
    targetUser = await app.auth().updateUser(targetUser.uid, updatePayload);
  }

  const uid = targetUser.uid;
  const currentDoc = await staffCol.doc(uid).get();
  const existingData = currentDoc.exists ? currentDoc.data() : {};
  const prefixes = { admin: 'ADM', doctor: 'DR', receptionist: 'RC', labtech: 'LT' };
  const staffId =
    requestedId || existingData.staffId || existingData.id || `${prefixes[role]}-${randomInt(1000, 10000)}`;
  const prevVersion =
    Number.isSafeInteger(existingData.sessionVersion) && existingData.sessionVersion >= 0
      ? existingData.sessionVersion
      : 0;
  const needsSessionBump = status !== 'active' || (existingData.role && existingData.role !== role);
  const sessionVersion = needsSessionBump ? prevVersion + 1 : prevVersion;

  const savedProfile = Object.assign({}, existingData, {
    uid,
    id: staffId,
    staffId,
    name,
    email,
    role,
    dept,
    status,
    sessionVersion,
    joinedDate: existingData.joinedDate || new Date().toISOString().slice(0, 10)
  });
  delete savedProfile.password;
  delete savedProfile._docId;

  await staffCol.doc(uid).set(savedProfile, { merge: true });
  const dupesByEmail = await staffCol.where('email', '==', email).get();
  const cleanupRefs = [];
  dupesByEmail.forEach((d) => {
    if (d.id !== uid) cleanupRefs.push(d.ref);
  });
  if (
    typeof body.documentId === 'string' &&
    /^[A-Za-z0-9_-]{1,128}$/.test(body.documentId) &&
    body.documentId !== uid
  ) {
    const legacyRef = staffCol.doc(body.documentId);
    if (!cleanupRefs.some((r) => r.id === legacyRef.id)) cleanupRefs.push(legacyRef);
  }
  await Promise.all(cleanupRefs.map((r) => r.delete().catch(() => {})));

  await app.auth().setCustomUserClaims(uid, {
    staff: status === 'active',
    role,
    staffId,
    staffName: name,
    sessionVersion
  });
  if (needsSessionBump) {
    await app
      .auth()
      .revokeRefreshTokens(uid)
      .catch(() => {});
  }

  sendJson(res, 200, Object.assign({ _docId: uid }, savedProfile));
}

async function endStaffSession(req, res) {
  const { app, user } = await verifyRequestUser(req);
  const staffRef = app.firestore().collection('staff').doc(user.uid);
  const staffRecord = await staffRef.get();
  if (staffRecord.exists && staffRecord.data().uid === user.uid) {
    const currentVersion = staffRecord.data().sessionVersion;
    const sessionVersion =
      Number.isSafeInteger(currentVersion) && currentVersion >= 0 ? currentVersion + 1 : 1;
    await staffRef.update({ sessionVersion });
    await app
      .auth()
      .setCustomUserClaims(user.uid, Object.assign({}, user.customClaims || {}, { sessionVersion }));
  }
  await app.auth().revokeRefreshTokens(user.uid);
  sendJson(res, 200, { status: 'signed-out' });
}

async function createPendingStaff(req, res) {
  enforceRateLimit(req, 'staff-signup', { windowMs: 15 * 60 * 1000, maxLocal: 60, maxRemote: 15 });
  const { app, user } = await verifyRequestUser(req);
  const body = await readJson(req);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const requestedRole = typeof body.requestedRole === 'string' ? body.requestedRole : '';
  if (name.length < 2 || name.length > 100) throw new HttpError(400, 'Enter a valid full name.');
  if (!APPROVABLE_ROLES.has(requestedRole)) throw new HttpError(400, 'Select a valid requested staff role.');
  if (!user.email) throw new HttpError(400, 'A valid email address is required.');

  const email = user.email.toLowerCase();
  if (await findPatientConflictForUidOrEmail(app, user.uid, email)) {
    throw new HttpError(409, 'This email is linked to a Patient Portal account. Use a staff email address.');
  }

  const existing = await findStaffRecord(app, user);
  if (existing) {
    throw new HttpError(
      409,
      'A staff registration already exists for this account. Sign in, or wait for administrator approval.'
    );
  }

  const isConfiguredAdmin = getAdminEmails().has(email);
  const activateAdminAccount = async (bootstrapped) => {
    if (!user.emailVerified) {
      await app
        .auth()
        .updateUser(user.uid, { emailVerified: true })
        .catch(() => {});
    }
    const staffId = `ADM-${user.uid.slice(0, 8).toUpperCase()}`;
    const adminDoc = {
      uid: user.uid,
      id: staffId,
      staffId,
      name,
      email,
      role: 'admin',
      dept: 'Hospital Administration',
      status: 'active',
      sessionVersion: 0,
      joinedDate: new Date().toISOString().slice(0, 10)
    };
    if (bootstrapped) {
      const firestore = app.firestore();
      const bootstrapRef = firestore.collection('_system').doc('admin_bootstrap');
      const staffRef = firestore.collection('staff').doc(user.uid);
      const activeAdminExists = await hasActiveAdmin(app);
      await firestore.runTransaction(async (tx) => {
        const bootSnap = await tx.get(bootstrapRef);
        const claimedUid = bootSnap.exists ? bootSnap.data().adminUid : '';
        let claimedStillActive = false;
        if (claimedUid && claimedUid !== user.uid) {
          const claimedDoc = await tx.get(firestore.collection('staff').doc(claimedUid));
          if (
            claimedDoc.exists &&
            claimedDoc.data().role === 'admin' &&
            claimedDoc.data().status === 'active'
          ) {
            claimedStillActive = true;
          }
        }
        if (activeAdminExists || claimedStillActive) {
          throw new HttpError(
            403,
            'An active hospital administrator already exists. Register as Doctor, Receptionist, or Lab Technician for admin approval.'
          );
        }
        tx.set(bootstrapRef, {
          claimed: true,
          adminUid: user.uid,
          email,
          claimedAt: new Date().toISOString()
        });
        tx.set(staffRef, adminDoc);
      });
    } else {
      await app.firestore().collection('staff').doc(user.uid).set(adminDoc);
    }
    await app.auth().setCustomUserClaims(user.uid, {
      staff: true,
      role: 'admin',
      staffId,
      staffName: name,
      sessionVersion: 0
    });
    sendJson(res, 201, { status: 'active', role: 'admin', bootstrapped: Boolean(bootstrapped) });
  };

  if (isConfiguredAdmin) {
    await activateAdminAccount(false);
    return;
  }

  if (requestedRole === 'admin') {
    if (await hasActiveAdmin(app)) {
      throw new HttpError(
        403,
        'An active hospital administrator already exists. Sign up as Doctor, Receptionist, or Lab Technician for administrator approval.'
      );
    }
    await activateAdminAccount(true);
    return;
  }

  const staffId = `PENDING-${user.uid}`;
  await app
    .firestore()
    .collection('staff')
    .doc(user.uid)
    .set({
      uid: user.uid,
      id: staffId,
      staffId,
      name,
      email,
      requestedRole,
      role: 'pending',
      dept: 'Pending approval',
      status: 'pending',
      joinedDate: new Date().toISOString().slice(0, 10)
    });
  await app.auth().setCustomUserClaims(user.uid, {});
  const adminExists = await hasActiveAdmin(app);
  sendJson(res, 201, { status: 'pending', adminExists });
}

async function registerAdmin(req, res) {
  enforceRateLimit(req, 'admin-register', { windowMs: 15 * 60 * 1000, maxLocal: 30, maxRemote: 10 });
  const { app, user } = await verifyRequestUser(req);
  const body = await readJson(req);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const inviteToken = typeof body.inviteToken === 'string' ? body.inviteToken.trim() : '';
  if (name.length < 2 || name.length > 100) throw new HttpError(400, 'Enter a valid full name.');
  if (inviteToken.length > 256) throw new HttpError(400, 'Invalid admin setup or invitation code.');
  if (!user.email) throw new HttpError(400, 'A valid email address is required.');

  const email = user.email.toLowerCase();
  checkAdminCodeLockout(req, email);

  if (await findPatientConflictForUidOrEmail(app, user.uid, email)) {
    throw new HttpError(
      409,
      'This email is linked to a Patient Portal account. Use an administrator email address.'
    );
  }

  const existing = await findStaffRecord(app, user);
  if (existing) {
    throw new HttpError(
      409,
      'A staff or admin registration already exists for this account. Sign in, or wait for approval.'
    );
  }

  const isConfiguredAdmin = getAdminEmails().has(email);
  const configuredCode = envValue('ADMIN_SIGNUP_CODE');
  const matchesConfiguredCode = Boolean(
    configuredCode && inviteToken && timingSafeEqualStrings(inviteToken, configuredCode)
  );

  const finalizeActiveAdmin = async (mode) => {
    clearAdminCodeFailure(req, email);
    if (!user.emailVerified) {
      await app
        .auth()
        .updateUser(user.uid, { emailVerified: true })
        .catch(() => {});
    }
    const staffId = `ADM-${user.uid.slice(0, 8).toUpperCase()}`;
    const adminDoc = {
      uid: user.uid,
      id: staffId,
      staffId,
      name,
      email,
      role: 'admin',
      dept: 'Hospital Administration',
      status: 'active',
      sessionVersion: 0,
      joinedDate: new Date().toISOString().slice(0, 10)
    };
    await app.firestore().collection('staff').doc(user.uid).set(adminDoc);
    await app.auth().setCustomUserClaims(user.uid, {
      staff: true,
      role: 'admin',
      staffId,
      staffName: name,
      sessionVersion: 0
    });
    sendJson(res, 201, { status: 'active', role: 'admin', staffId, mode });
  };

  if (isConfiguredAdmin) {
    await finalizeActiveAdmin('allowlist');
    return;
  }

  if (matchesConfiguredCode) {
    await finalizeActiveAdmin('setup-code');
    return;
  }

  if (inviteToken) {
    const tokenHash = createHash('sha256').update(inviteToken).digest('hex');
    const firestore = app.firestore();
    const tokenRef = firestore.collection('_admin_invitations').doc(tokenHash);
    try {
      await firestore.runTransaction(async (tx) => {
        const snap = await tx.get(tokenRef);
        if (!snap.exists) throw new HttpError(403, 'Invalid or expired admin invitation token.');
        const data = snap.data() || {};
        if (data.usedAt || !Number.isSafeInteger(data.expiresAt) || data.expiresAt <= Date.now()) {
          throw new HttpError(403, 'This admin invitation token has expired or has already been used.');
        }
        tx.update(tokenRef, {
          usedAt: Date.now(),
          usedByUid: user.uid,
          usedByEmail: email
        });
      });
    } catch (err) {
      recordAdminCodeFailure(req, email);
      throw err;
    }
    await finalizeActiveAdmin('invite-token');
    return;
  }

  if (!(await hasActiveAdmin(app))) {
    const firestore = app.firestore();
    const bootstrapRef = firestore.collection('_system').doc('admin_bootstrap');
    const staffRef = firestore.collection('staff').doc(user.uid);
    const staffId = `ADM-${user.uid.slice(0, 8).toUpperCase()}`;
    const adminDoc = {
      uid: user.uid,
      id: staffId,
      staffId,
      name,
      email,
      role: 'admin',
      dept: 'Hospital Administration',
      status: 'active',
      sessionVersion: 0,
      joinedDate: new Date().toISOString().slice(0, 10)
    };
    await firestore.runTransaction(async (tx) => {
      const bootSnap = await tx.get(bootstrapRef);
      const claimedUid = bootSnap.exists ? bootSnap.data().adminUid : '';
      let claimedStillActive = false;
      if (claimedUid && claimedUid !== user.uid) {
        const claimedDoc = await tx.get(firestore.collection('staff').doc(claimedUid));
        if (
          claimedDoc.exists &&
          claimedDoc.data().role === 'admin' &&
          claimedDoc.data().status === 'active'
        ) {
          claimedStillActive = true;
        }
      }
      if (claimedStillActive) {
        throw new HttpError(409, 'An initial administrator already exists.');
      }
      tx.set(bootstrapRef, {
        claimed: true,
        adminUid: user.uid,
        email,
        claimedAt: new Date().toISOString()
      });
      tx.set(staffRef, adminDoc);
    });
    if (!user.emailVerified) {
      await app
        .auth()
        .updateUser(user.uid, { emailVerified: true })
        .catch(() => {});
    }
    await app.auth().setCustomUserClaims(user.uid, {
      staff: true,
      role: 'admin',
      staffId,
      staffName: name,
      sessionVersion: 0
    });
    sendJson(res, 201, { status: 'active', role: 'admin', staffId, mode: 'bootstrap', bootstrapped: true });
    return;
  }

  const staffId = `PENDING-${user.uid}`;
  await app
    .firestore()
    .collection('staff')
    .doc(user.uid)
    .set({
      uid: user.uid,
      id: staffId,
      staffId,
      name,
      email,
      requestedRole: 'admin',
      role: 'pending',
      dept: 'Pending approval',
      status: 'pending',
      joinedDate: new Date().toISOString().slice(0, 10)
    });
  await app.auth().setCustomUserClaims(user.uid, {});
  sendJson(res, 201, { status: 'pending', requestedRole: 'admin', adminExists: true });
}

async function createAdminInvitation(req, res) {
  enforceRateLimit(req, 'admin-invite', { windowMs: 15 * 60 * 1000, maxLocal: 30, maxRemote: 10 });
  const { app, decoded, user } = await verifyRequestUser(req);
  await requireAdminAuthority(app, user, decoded);
  const token = randomBytes(24).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
  await app
    .firestore()
    .collection('_admin_invitations')
    .doc(tokenHash)
    .set({
      createdByUid: user.uid,
      createdByEmail: user.email || '',
      createdAt: Date.now(),
      expiresAt,
      usedAt: null
    });
  sendJson(res, 200, { token, expiresInSeconds: 24 * 60 * 60 });
}

async function listPendingStaff(req, res) {
  const { app, decoded, user } = await verifyRequestUser(req);
  await requireAdminAuthority(app, user, decoded);
  const snapshot = await app.firestore().collection('staff').where('status', '==', 'pending').get();
  const requests = (
    await Promise.all(
      snapshot.docs.map(async (doc) => {
        const data = doc.data();
        let authUser = null;
        try {
          authUser = await app.auth().getUser(data.uid || doc.id);
        } catch (err) {
          if (err && err.code === 'auth/user-not-found') {
            await doc.ref.delete().catch(() => {});
            return null;
          }
          authUser = null;
        }
        return {
          uid: data.uid || doc.id,
          name: data.name || '',
          email: data.email || '',
          requestedRole: data.requestedRole || '',
          joinedDate: data.joinedDate || '',
          emailVerified: Boolean(authUser && authUser.emailVerified)
        };
      })
    )
  ).filter(Boolean);
  sendJson(res, 200, { requests });
}

async function updatePendingStaff(req, res, approve) {
  const { app, decoded, user } = await verifyRequestUser(req);
  await requireAdminAuthority(app, user, decoded);
  const body = await readJson(req);
  const uid = typeof body.uid === 'string' ? body.uid.trim() : '';
  if (!uid || uid.length > 128 || uid.includes('/'))
    throw new HttpError(400, 'A valid registration ID is required.');

  const firestore = app.firestore();
  const pendingRef = firestore.collection('staff').doc(uid);
  const pendingSnap = await pendingRef.get();
  if (!pendingSnap.exists || pendingSnap.data().status !== 'pending') {
    throw new HttpError(404, 'Pending staff registration was not found.');
  }

  if (!approve) {
    await app.auth().updateUser(uid, { disabled: true });
    await app.auth().revokeRefreshTokens(uid);
    await pendingRef.update({ status: 'rejected', role: 'pending' });
    sendJson(res, 200, { status: 'rejected' });
    return;
  }

  const role = typeof body.role === 'string' ? body.role : '';
  const account = await app.auth().getUser(uid);
  if (!APPROVABLE_ROLES.has(role)) throw new HttpError(400, 'Select a valid staff role.');
  if (!account.emailVerified) {
    await app.auth().updateUser(uid, { emailVerified: true });
  }

  const prefixes = { admin: 'ADM', doctor: 'DR', receptionist: 'RC', labtech: 'LT' };
  const staffId = `${prefixes[role]}-${randomInt(1000, 10000)}`;
  const departments = {
    admin: 'Hospital Administration',
    doctor: 'General Medicine',
    receptionist: 'Front Desk',
    labtech: 'Pathology & Lab'
  };
  const approvedRecord = pendingSnap.data();
  delete approvedRecord.requestedRole;
  Object.assign(approvedRecord, {
    id: staffId,
    staffId,
    role,
    dept: departments[role],
    status: 'active',
    sessionVersion:
      Number.isSafeInteger(approvedRecord.sessionVersion) && approvedRecord.sessionVersion >= 0
        ? approvedRecord.sessionVersion
        : 0
  });
  await pendingRef.set(approvedRecord);
  await app.auth().setCustomUserClaims(uid, {
    staff: true,
    role,
    staffId,
    staffName: approvedRecord.name,
    sessionVersion: approvedRecord.sessionVersion
  });
  sendJson(res, 200, { status: 'active', staffId, role });
}

async function deleteStaff(req, res) {
  const { app, decoded, user } = await verifyRequestUser(req);
  await requireAdminAuthority(app, user, decoded);
  const body = await readJson(req);
  const staffId = typeof body.staffId === 'string' ? body.staffId.trim() : '';
  const requestedDocId =
    typeof body.documentId === 'string' && !body.documentId.includes('/') ? body.documentId.trim() : '';
  const requestedUid = typeof body.uid === 'string' && !body.uid.includes('/') ? body.uid.trim() : '';
  const requestedEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!staffId && !requestedDocId && !requestedUid) {
    throw new HttpError(400, 'A valid staff identifier is required.');
  }

  const staffCollection = app.firestore().collection('staff');
  let recordRef = null;
  let recordData = null;

  if (requestedDocId) {
    const candidate = await staffCollection.doc(requestedDocId).get();
    if (candidate.exists) {
      recordRef = candidate.ref;
      recordData = candidate.data();
    }
  }

  if (!recordRef && requestedUid) {
    const candidate = await staffCollection.doc(requestedUid).get();
    if (candidate.exists) {
      recordRef = candidate.ref;
      recordData = candidate.data();
    }
  }

  if (!recordRef && staffId) {
    for (const field of ['id', 'staffId']) {
      const snapshot = await staffCollection.where(field, '==', staffId).limit(1).get();
      if (!snapshot.empty) {
        recordRef = snapshot.docs[0].ref;
        recordData = snapshot.docs[0].data();
        break;
      }
    }
  }

  if (!recordRef || !recordData) {
    throw new HttpError(404, 'Staff record was not found.');
  }

  const resolvedStaffId = String(recordData.id || recordData.staffId || staffId || recordRef.id).trim();
  const targetEmail = String(recordData.email || requestedEmail || '')
    .trim()
    .toLowerCase();
  let uid = typeof recordData.uid === 'string' && recordData.uid ? recordData.uid : requestedUid;
  if (!uid && targetEmail) {
    const byEmailUser = await app
      .auth()
      .getUserByEmail(targetEmail)
      .catch(() => null);
    if (byEmailUser && byEmailUser.customClaims && byEmailUser.customClaims.staff !== undefined) {
      uid = byEmailUser.uid;
    } else if (byEmailUser && recordData.status !== undefined) {
      uid = byEmailUser.uid;
    }
  }

  if (uid && uid === user.uid) {
    throw new HttpError(400, 'You cannot delete your own active administrator account.');
  }

  if (recordData.role === 'admin' && recordData.status === 'active') {
    const allAdmins = await staffCollection
      .where('role', '==', 'admin')
      .where('status', '==', 'active')
      .get();
    let otherActiveAdmins = 0;
    for (const doc of allAdmins.docs) {
      const data = doc.data() || {};
      const otherEmail = String(data.email || '')
        .trim()
        .toLowerCase();
      if (
        doc.id === recordRef.id ||
        (uid && (doc.id === uid || data.uid === uid)) ||
        (targetEmail && otherEmail === targetEmail)
      ) {
        continue;
      }
      if (data.uid) {
        const authUser = await app
          .auth()
          .getUser(data.uid)
          .catch(() => null);
        if (authUser && !authUser.disabled) {
          otherActiveAdmins++;
          break;
        }
      }
    }
    if (otherActiveAdmins === 0) {
      throw new HttpError(400, 'Cannot delete the last remaining active administrator account.');
    }
  }

  const refsToDelete = new Map();
  refsToDelete.set(recordRef.id, recordRef);

  const matchQueries = [];
  if (uid) {
    refsToDelete.set(uid, staffCollection.doc(uid));
    matchQueries.push(staffCollection.where('uid', '==', uid).get());
  }
  if (resolvedStaffId) {
    matchQueries.push(staffCollection.where('id', '==', resolvedStaffId).get());
    matchQueries.push(staffCollection.where('staffId', '==', resolvedStaffId).get());
  }
  if (targetEmail) {
    matchQueries.push(staffCollection.where('email', '==', targetEmail).get());
  }

  const snaps = await Promise.all(matchQueries);
  snaps.forEach((snap) => {
    snap.forEach((doc) => refsToDelete.set(doc.id, doc.ref));
  });

  if (uid) {
    await app
      .auth()
      .revokeRefreshTokens(uid)
      .catch(() => {});
    await app
      .auth()
      .deleteUser(uid)
      .catch((err) => {
        if (err.code !== 'auth/user-not-found') throw err;
      });
  }

  const batch = app.firestore().batch();
  refsToDelete.forEach((ref) => batch.delete(ref));
  await batch.commit();
  sendJson(res, 200, { status: 'deleted', removedDocs: refsToDelete.size });
}

function routeApi(req, res, pathname) {
  if (pathname === '/api/firebase-config' && req.method === 'GET') {
    enforceRateLimit(req, 'firebase-config', { windowMs: 15 * 60 * 1000, maxLocal: 2000, maxRemote: 400 });
    sendJson(res, 200, {
      apiKey: envValue('FIREBASE_API_KEY'),
      authDomain: envValue('FIREBASE_AUTH_DOMAIN'),
      projectId: envValue('FIREBASE_PROJECT_ID'),
      storageBucket: envValue('FIREBASE_STORAGE_BUCKET'),
      messagingSenderId: envValue('FIREBASE_MESSAGING_SENDER_ID'),
      appId: envValue('FIREBASE_APP_ID'),
      measurementId: envValue('FIREBASE_MEASUREMENT_ID')
    });
    return true;
  }

  if (pathname === '/api/auth/bootstrap-status' && req.method === 'GET') {
    Promise.resolve()
      .then(async () => {
        enforceRateLimit(req, 'bootstrap-status', { windowMs: 15 * 60 * 1000, maxLocal: 120, maxRemote: 30 });
        const app = getFirebaseAdmin();
        const hasAdmin = await hasActiveAdmin(app);
        sendJson(res, 200, { hasAdmin, allowAdminBootstrap: !hasAdmin });
      })
      .catch((err) => {
        const status = err instanceof HttpError ? err.status : 500;
        const safeMsg =
          status === 503
            ? 'Service temporarily unavailable.'
            : status >= 500
              ? 'Could not inspect admin status.'
              : err.message;
        sendJson(res, status, { error: safeMsg });
      });
    return true;
  }

  const actions = {
    'POST /api/auth/session': () => createStaffSession(req, res),
    'POST /api/auth/logout': () => endStaffSession(req, res),
    'POST /api/staff/signup': () => createPendingStaff(req, res),
    'POST /api/admin/register': () => registerAdmin(req, res),
    'POST /api/admin/invitation': () => createAdminInvitation(req, res),
    'GET /api/staff/pending': () => listPendingStaff(req, res),
    'POST /api/staff/approve': () => updatePendingStaff(req, res, true),
    'POST /api/staff/reject': () => updatePendingStaff(req, res, false),
    'POST /api/staff/save': () => saveStaffAccount(req, res),
    'POST /api/staff/delete': () => deleteStaff(req, res),
    'POST /api/patient/signup': () => patientSelfSignup(req, res),
    'POST /api/patient/invitation': () => createPatientInvitation(req, res),
    'POST /api/patient/portal/provision': () => provisionPatientPortal(req, res),
    'POST /api/patient/portal/revoke': () => revokePatientPortal(req, res),
    'POST /api/patient/invitation/claim': () => claimPatientInvitation(req, res),
    'GET /api/patient/records': () => getPatientPortalRecords(req, res)
  };
  const action = actions[`${req.method} ${pathname}`];
  if (!action) {
    sendJson(res, pathname.startsWith('/api/') ? 404 : 405, { error: 'API endpoint not found.' });
    return true;
  }
  action().catch((err) => {
    const status = err instanceof HttpError ? err.status : 500;
    if (status >= 500) console.error('[server] API request failed:', err.message || err);
    sendJson(res, status, { error: status >= 500 ? 'The request could not be completed.' : err.message });
  });
  return true;
}

function isAllowedStaticPath(relativePath) {
  if (!relativePath || relativePath.includes('\0') || relativePath.includes('..')) return false;
  const pathParts = relativePath.split(/[\\/]+/).filter(Boolean);
  if (pathParts.length === 0) return false;
  if (
    pathParts.some(
      (part) => part.startsWith('.') || part === 'secrets' || part === 'node_modules' || part === 'tests'
    )
  ) {
    return false;
  }
  const baseLower = pathParts[pathParts.length - 1].toLowerCase();
  const extLower = path.extname(baseLower);

  if (BLOCKED_FILENAMES.has(baseLower)) return false;
  if (/firebase-adminsdk|service-account|\.env|\.pem$|\.key$/i.test(relativePath)) return false;

  if (pathParts.length === 1) {
    if (ALLOWED_HTML_ROOT_PAGES.has(baseLower)) return true;
    if (ALLOWED_ROOT_IMAGE_EXTS.has(extLower)) return true;
    if (baseLower === 'firestore.rules' || baseLower === 'storage.rules') return true;
    return false;
  }

  if (pathParts.length === 2) {
    const dir = pathParts[0].toLowerCase();
    if (dir === 'js' && extLower === '.js') return true;
    if (dir === 'css' && extLower === '.css') return true;
    if (dir === 'demo' && ALLOWED_ROOT_IMAGE_EXTS.has(extLower)) return true;
  }
  return false;
}

function handleStaticRequest(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('405 Method Not Allowed');
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendJson(res, 400, { error: 'Invalid request path.' });
    return;
  }
  if (decodedPath.includes('..') || decodedPath.includes('\0')) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^[/\\]+/, '');
  if (!isAllowedStaticPath(relativePath)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  const candidatePath = path.resolve(ROOT_REALPATH, relativePath);
  if (!candidatePath.startsWith(`${ROOT_REALPATH}${path.sep}`)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  let realTarget;
  try {
    realTarget = fs.realpathSync(candidatePath);
  } catch (err) {
    const status = err && err.code === 'ENOENT' ? 404 : 403;
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(status === 404 ? '404 Not Found' : '403 Forbidden');
    return;
  }

  if (!realTarget.startsWith(`${ROOT_REALPATH}${path.sep}`)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  fs.readFile(realTarget, (err, content) => {
    if (err) {
      const status = err.code === 'ENOENT' ? 404 : 500;
      res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(status === 404 ? '404 Not Found' : '500 Internal Server Error');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[path.extname(realTarget).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
    });
    res.end(req.method === 'HEAD' ? undefined : content);
  });
}

function handleRequest(req, res) {
  applyHelmet(req, res, () => {
    let requestUrl;
    try {
      requestUrl = new URL(req.url, 'http://localhost');
    } catch {
      sendJson(res, 400, { error: 'Invalid request URL.' });
      return;
    }
    const pathname = requestUrl.pathname;
    if (pathname.startsWith('/api/')) {
      try {
        routeApi(req, res, pathname);
      } catch (err) {
        const status = err instanceof HttpError ? err.status : 500;
        sendJson(res, status, { error: status >= 500 ? 'The request could not be completed.' : err.message });
      }
      return;
    }
    handleStaticRequest(req, res, pathname);
  });
}

const server = http.createServer(handleRequest);

if (require.main === module) {
  server.listen(PORT, HOST, () => {
    console.log(`Server listening on ${HOST}:${PORT}`);
  });
}

module.exports = {
  server,
  handleRequest,
  HttpError,
  isAllowedStaticPath,
  timingSafeEqualStrings,
  assertStrongPassword,
  enforceRateLimit,
  checkAdminCodeLockout,
  recordAdminCodeFailure,
  clearAdminCodeFailure,
  setFirebaseAdminForTesting,
  resetSecurityStateForTesting
};
