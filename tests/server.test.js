const http = require('http');
const {
  handleRequest,
  timingSafeEqualStrings,
  assertStrongPassword,
  enforceRateLimit,
  setFirebaseAdminForTesting,
  resetSecurityStateForTesting
} = require('../server');

function createMockFirestore(initialData = {}) {
  const store = new Map();
  for (const [col, docs] of Object.entries(initialData)) {
    const colMap = new Map();
    for (const [id, data] of Object.entries(docs)) {
      colMap.set(id, JSON.parse(JSON.stringify(data)));
    }
    store.set(col, colMap);
  }

  function ensureCol(name) {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name);
  }

  function makeDocSnapshot(colName, id) {
    const data = ensureCol(colName).get(id);
    return {
      id,
      exists: data !== undefined,
      ref: makeDocRef(colName, id),
      data: () => (data === undefined ? undefined : JSON.parse(JSON.stringify(data)))
    };
  }

  function makeDocRef(colName, id) {
    return {
      id,
      get: async () => makeDocSnapshot(colName, id),
      set: async (payload, opts = {}) => {
        const col = ensureCol(colName);
        const next =
          opts && opts.merge && col.has(id)
            ? Object.assign({}, col.get(id), JSON.parse(JSON.stringify(payload)))
            : JSON.parse(JSON.stringify(payload));
        col.set(id, next);
      },
      update: async (patch) => {
        const col = ensureCol(colName);
        if (!col.has(id)) throw new Error('Document not found');
        col.set(id, Object.assign({}, col.get(id), JSON.parse(JSON.stringify(patch))));
      },
      delete: async () => {
        ensureCol(colName).delete(id);
      }
    };
  }

  function makeQuery(colName, filters = [], limitCount = Infinity) {
    return {
      where: (field, op, value) => makeQuery(colName, [...filters, { field, op, value }], limitCount),
      limit: (n) => makeQuery(colName, filters, n),
      get: async () => {
        const col = ensureCol(colName);
        const docs = [];
        for (const [id, data] of col.entries()) {
          const matches = filters.every(({ field, op, value }) => {
            if (op === '==') return data[field] === value;
            if (op === '!=') return data[field] !== value && data[field] !== undefined;
            return true;
          });
          if (matches) docs.push(makeDocSnapshot(colName, id));
        }
        const sliced = docs.slice(0, limitCount);
        return {
          docs: sliced,
          size: sliced.length,
          empty: sliced.length === 0,
          forEach: (cb) => sliced.forEach(cb)
        };
      }
    };
  }

  return {
    _store: store,
    collection: (colName) =>
      Object.assign(makeQuery(colName), {
        doc: (id) => makeDocRef(colName, id),
        add: async (data) => {
          const id = `auto-${ensureCol(colName).size + 1}`;
          await makeDocRef(colName, id).set(data);
          return makeDocRef(colName, id);
        }
      }),
    runTransaction: async (fn) =>
      fn({
        get: (ref) => ref.get(),
        set: (ref, data, opts) => ref.set(data, opts),
        update: (ref, patch) => ref.update(patch)
      }),
    batch: () => {
      const ops = [];
      return {
        delete: (ref) => ops.push(() => ref.delete()),
        set: (ref, data, opts) => ops.push(() => ref.set(data, opts)),
        commit: async () => {
          for (const op of ops) await op();
        }
      };
    }
  };
}

function createMockFirebaseAdmin(usersByToken, usersByUid, firestoreData) {
  const db = createMockFirestore(firestoreData);
  return {
    firestore: () => db,
    auth: () => ({
      verifyIdToken: async (token, checkRevoked) => {
        const decoded = usersByToken[token];
        if (!decoded) {
          const err = new Error('Invalid token');
          err.code = 'auth/argument-error';
          throw err;
        }
        if (checkRevoked && decoded.revoked) {
          const err = new Error('Token revoked');
          err.code = 'auth/id-token-revoked';
          throw err;
        }
        return decoded;
      },
      getUser: async (uid) => {
        const u = usersByUid[uid];
        if (!u) {
          const err = new Error('Not found');
          err.code = 'auth/user-not-found';
          throw err;
        }
        return u;
      },
      getUserByEmail: async (email) => {
        const found = Object.values(usersByUid).find(
          (u) => (u.email || '').toLowerCase() === email.toLowerCase()
        );
        if (!found) {
          const err = new Error('Not found');
          err.code = 'auth/user-not-found';
          throw err;
        }
        return found;
      },
      createUser: async (payload) => {
        const uid = `uid-${Object.keys(usersByUid).length + 1}`;
        usersByUid[uid] = { uid, customClaims: {}, disabled: false, ...payload };
        return usersByUid[uid];
      },
      updateUser: async (uid, patch) => {
        usersByUid[uid] = Object.assign({}, usersByUid[uid], patch);
        return usersByUid[uid];
      },
      setCustomUserClaims: async (uid, claims) => {
        if (usersByUid[uid]) usersByUid[uid].customClaims = claims;
      },
      revokeRefreshTokens: async () => {},
      deleteUser: async (uid) => {
        delete usersByUid[uid];
      }
    })
  };
}

function httpRequest(port, method, path, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers: Object.assign(
          payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {},
          headers
        )
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          let json = null;
          try {
            json = JSON.parse(raw);
          } catch {}
          resolve({ status: res.statusCode, headers: res.headers, raw, json });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

describe('server.js security & API role enforcement', () => {
  let testServer;
  let port;
  let mockAdmin;
  let usersByUid;
  let usersByToken;
  const prevSignupCode = process.env.ADMIN_SIGNUP_CODE;

  beforeAll((done) => {
    testServer = http.createServer(handleRequest);
    testServer.listen(0, '127.0.0.1', () => {
      port = testServer.address().port;
      done();
    });
  });

  afterAll((done) => {
    setFirebaseAdminForTesting(null);
    if (prevSignupCode === undefined) delete process.env.ADMIN_SIGNUP_CODE;
    else process.env.ADMIN_SIGNUP_CODE = prevSignupCode;
    testServer.close(done);
  });

  beforeEach(() => {
    resetSecurityStateForTesting();
    process.env.ADMIN_SIGNUP_CODE = 'TEST-SECRET-ADMIN-99';

    usersByUid = {
      'admin-uid': {
        uid: 'admin-uid',
        email: 'admin@esh.local',
        emailVerified: true,
        displayName: 'Admin One',
        disabled: false,
        customClaims: { staff: true, role: 'admin', staffId: 'ADM-1001', sessionVersion: 0 }
      },
      'doc-uid': {
        uid: 'doc-uid',
        email: 'doc@esh.local',
        emailVerified: true,
        displayName: 'Dr. Rao',
        disabled: false,
        customClaims: { staff: true, role: 'doctor', staffId: 'DR-1002', sessionVersion: 0 }
      },
      'rec-uid': {
        uid: 'rec-uid',
        email: 'rec@esh.local',
        emailVerified: true,
        displayName: 'Front Desk',
        disabled: false,
        customClaims: { staff: true, role: 'receptionist', staffId: 'RC-1003', sessionVersion: 0 }
      },
      'lab-uid': {
        uid: 'lab-uid',
        email: 'lab@esh.local',
        emailVerified: true,
        displayName: 'Lab Tech',
        disabled: false,
        customClaims: { staff: true, role: 'labtech', staffId: 'LT-1004', sessionVersion: 0 }
      },
      'pat-uid': {
        uid: 'pat-uid',
        email: 'patient@example.com',
        emailVerified: true,
        displayName: 'Alice Patient',
        disabled: false,
        customClaims: {}
      },
      'cand-uid': {
        uid: 'cand-uid',
        email: 'newadmin@esh.local',
        emailVerified: true,
        displayName: 'Candidate Admin',
        disabled: false,
        customClaims: {}
      }
    };

    usersByToken = {
      'tok-admin': {
        uid: 'admin-uid',
        staff: true,
        role: 'admin',
        staffId: 'ADM-1001',
        staffName: 'Admin One',
        sessionVersion: 0
      },
      'tok-doc': {
        uid: 'doc-uid',
        staff: true,
        role: 'doctor',
        staffId: 'DR-1002',
        staffName: 'Dr. Rao',
        sessionVersion: 0
      },
      'tok-rec': {
        uid: 'rec-uid',
        staff: true,
        role: 'receptionist',
        staffId: 'RC-1003',
        staffName: 'Front Desk',
        sessionVersion: 0
      },
      'tok-lab': {
        uid: 'lab-uid',
        staff: true,
        role: 'labtech',
        staffId: 'LT-1004',
        staffName: 'Lab Tech',
        sessionVersion: 0
      },
      'tok-pat': { uid: 'pat-uid' },
      'tok-cand': { uid: 'cand-uid' },
      'tok-revoked': { uid: 'admin-uid', revoked: true }
    };

    const firestoreData = {
      staff: {
        'admin-uid': {
          uid: 'admin-uid',
          id: 'ADM-1001',
          staffId: 'ADM-1001',
          name: 'Admin One',
          email: 'admin@esh.local',
          role: 'admin',
          dept: 'Admin',
          status: 'active',
          sessionVersion: 0
        },
        'doc-uid': {
          uid: 'doc-uid',
          id: 'DR-1002',
          staffId: 'DR-1002',
          name: 'Dr. Rao',
          email: 'doc@esh.local',
          role: 'doctor',
          dept: 'Cardiology',
          status: 'active',
          sessionVersion: 0
        },
        'rec-uid': {
          uid: 'rec-uid',
          id: 'RC-1003',
          staffId: 'RC-1003',
          name: 'Front Desk',
          email: 'rec@esh.local',
          role: 'receptionist',
          dept: 'Front Desk',
          status: 'active',
          sessionVersion: 0
        },
        'lab-uid': {
          uid: 'lab-uid',
          id: 'LT-1004',
          staffId: 'LT-1004',
          name: 'Lab Tech',
          email: 'lab@esh.local',
          role: 'labtech',
          dept: 'Pathology',
          status: 'active',
          sessionVersion: 0
        }
      },
      patients: {
        'MRN-101': {
          mrn: 'MRN-101',
          patientId: 'MRN-101',
          name: 'Alice Patient',
          email: 'patient@example.com',
          status: 'Active',
          portalUid: 'pat-uid',
          portalAccess: 'active'
        },
        'MRN-202': {
          mrn: 'MRN-202',
          patientId: 'MRN-202',
          name: 'Bob Other',
          email: 'bob@example.com',
          status: 'Active',
          portalUid: 'other-uid',
          portalAccess: 'active'
        }
      },
      diagnoses: {
        'DIA-1': { mrn: 'MRN-101', condition: 'Hypertension', date: '2026-10-01', doctor: 'Dr. Rao' },
        'DIA-2': { mrn: 'MRN-202', condition: 'Asthma', date: '2026-10-01', doctor: 'Dr. Rao' }
      },
      appointments: {},
      prescriptions: {},
      lab_requests: {},
      reports: {},
      medical_reports: {},
      audit_logs: {}
    };

    mockAdmin = createMockFirebaseAdmin(usersByToken, usersByUid, firestoreData);
    setFirebaseAdminForTesting(mockAdmin);
  });

  test('static serving exposes public assets with security headers and blocks secret/server files', async () => {
    const okHtml = await httpRequest(port, 'GET', '/index.html');
    expect(okHtml.status).toBe(200);
    expect(okHtml.headers['x-frame-options']).toBe('DENY');
    expect(okHtml.headers['x-content-type-options']).toBe('nosniff');
    expect(okHtml.headers['content-security-policy']).toContain("default-src 'self'");

    for (const blocked of [
      '/server.js',
      '/package.json',
      '/package-lock.json',
      '/.env',
      '/.env.example',
      '/secrets/setup-admin.js',
      '/js/secret.json',
      '/../package.json',
      '/%2e%2e/package.json'
    ]) {
      const res = await httpRequest(port, 'GET', blocked);
      expect(res.status).toBe(403);
    }
  });

  test('/api/firebase-config exposes only public Web SDK keys', async () => {
    const res = await httpRequest(port, 'GET', '/api/firebase-config');
    expect(res.status).toBe(200);
    expect(Object.keys(res.json).sort()).toEqual([
      'apiKey',
      'appId',
      'authDomain',
      'measurementId',
      'messagingSenderId',
      'projectId',
      'storageBucket'
    ]);
    expect(res.json.ADMIN_SIGNUP_CODE).toBeUndefined();
    expect(res.json.FIREBASE_SERVICE_ACCOUNT_JSON).toBeUndefined();
  });

  test('rejects unauthenticated and revoked Bearer tokens', async () => {
    const unauth = await httpRequest(port, 'GET', '/api/staff/pending');
    expect(unauth.status).toBe(401);

    const revoked = await httpRequest(port, 'GET', '/api/staff/pending', {
      Authorization: 'Bearer tok-revoked'
    });
    expect(revoked.status).toBe(401);
  });

  test('enforces admin-only boundaries across staff and invitation endpoints', async () => {
    for (const tok of ['tok-doc', 'tok-rec', 'tok-lab', 'tok-pat']) {
      const res = await httpRequest(
        port,
        'POST',
        '/api/admin/invitation',
        { Authorization: `Bearer ${tok}` },
        {}
      );
      expect(res.status).toBe(403);

      const delRes = await httpRequest(
        port,
        'POST',
        '/api/staff/delete',
        { Authorization: `Bearer ${tok}` },
        { uid: 'doc-uid' }
      );
      expect(delRes.status).toBe(403);
    }

    const okInvite = await httpRequest(
      port,
      'POST',
      '/api/admin/invitation',
      { Authorization: 'Bearer tok-admin' },
      {}
    );
    expect(okInvite.status).toBe(200);
    expect(okInvite.json.token).toBeTruthy();
  });

  test('prevents admin from modifying their own role or status via /api/staff/save', async () => {
    const selfChange = await httpRequest(
      port,
      'POST',
      '/api/staff/save',
      { Authorization: 'Bearer tok-admin' },
      {
        uid: 'admin-uid',
        name: 'Admin One',
        role: 'doctor',
        dept: 'Cardiology',
        email: 'admin@esh.local',
        status: 'active'
      }
    );
    expect(selfChange.status).toBe(400);
  });

  test('blocks labtech from patient portal provisioning and blocks overwriting staff accounts', async () => {
    const labDenied = await httpRequest(
      port,
      'POST',
      '/api/patient/invitation',
      { Authorization: 'Bearer tok-lab' },
      { mrn: 'MRN-101' }
    );
    expect(labDenied.status).toBe(403);

    const staffTakeover = await httpRequest(
      port,
      'POST',
      '/api/patient/portal/provision',
      { Authorization: 'Bearer tok-rec' },
      {
        mrn: 'MRN-101',
        email: 'admin@esh.local',
        password: 'Strong#Password1'
      }
    );
    expect(staffTakeover.status).toBe(409);
  });

  test('scopes GET /api/patient/records exclusively to the authenticated linked patient and audits views', async () => {
    const patRes = await httpRequest(port, 'GET', '/api/patient/records', {
      Authorization: 'Bearer tok-pat'
    });
    expect(patRes.status).toBe(200);
    expect(patRes.json.patient.mrn).toBe('MRN-101');
    expect(patRes.json.diagnoses).toHaveLength(1);
    expect(patRes.json.diagnoses[0].condition).toBe('Hypertension');

    const staffDenied = await httpRequest(port, 'GET', '/api/patient/records', {
      Authorization: 'Bearer tok-doc'
    });
    expect(staffDenied.status).toBe(403);

    const auditSnap = await mockAdmin
      .firestore()
      .collection('audit_logs')
      .where('action', '==', 'VIEW_PATIENT_PORTAL_RECORDS')
      .get();
    expect(auditSnap.size).toBe(1);
  });

  test('constant-time ADMIN_SIGNUP_CODE comparison and 5-failure lockout work cleanly', async () => {
    expect(timingSafeEqualStrings('SecretCode#1', 'SecretCode#1')).toBe(true);
    expect(timingSafeEqualStrings('SecretCode#1', 'SecretCode#2')).toBe(false);
    expect(timingSafeEqualStrings('short', 'much-longer-code')).toBe(false);

    for (let i = 0; i < 5; i += 1) {
      const bad = await httpRequest(
        port,
        'POST',
        '/api/admin/register',
        { Authorization: 'Bearer tok-cand' },
        {
          name: 'Candidate Admin',
          inviteToken: `wrong-code-${i}`
        }
      );
      expect(bad.status).toBe(403);
    }

    const locked = await httpRequest(
      port,
      'POST',
      '/api/admin/register',
      { Authorization: 'Bearer tok-cand' },
      {
        name: 'Candidate Admin',
        inviteToken: 'TEST-SECRET-ADMIN-99'
      }
    );
    expect(locked.status).toBe(429);
  });

  test('assertStrongPassword and enforceRateLimit enforce constraints cleanly', () => {
    expect(() => assertStrongPassword('weak')).toThrow();
    expect(() => assertStrongPassword('Strong#Pass1')).not.toThrow();

    const fakeReq = { socket: { remoteAddress: '10.0.0.55' } };
    for (let i = 0; i < 3; i += 1) {
      enforceRateLimit(fakeReq, 'unit-test', { maxLocal: 3, maxRemote: 3 });
    }
    expect(() => enforceRateLimit(fakeReq, 'unit-test', { maxLocal: 3, maxRemote: 3 })).toThrow();
  });
});
