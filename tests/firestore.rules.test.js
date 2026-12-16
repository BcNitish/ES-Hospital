const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');

let testEnv;

const STAFF_CONTEXTS = {
  admin: {
    uid: 'admin-uid',
    claims: { email_verified: true, staff: true, role: 'admin', staffId: 'ADM-1', sessionVersion: 0 }
  },
  doctor: {
    uid: 'doctor-uid',
    claims: { email_verified: true, staff: true, role: 'doctor', staffId: 'DR-1', sessionVersion: 0 }
  },
  receptionist: {
    uid: 'recep-uid',
    claims: { email_verified: true, staff: true, role: 'receptionist', staffId: 'RC-1', sessionVersion: 0 }
  },
  labtech: {
    uid: 'lab-uid',
    claims: { email_verified: true, staff: true, role: 'labtech', staffId: 'LT-1', sessionVersion: 0 }
  },
  patientA: { uid: 'patient-a-uid', claims: { email_verified: true } },
  patientB: { uid: 'patient-b-uid', claims: { email_verified: true } }
};

function getDb(roleKey) {
  if (!roleKey || roleKey === 'unauth') return testEnv.unauthenticatedContext().firestore();
  const ctx = STAFF_CONTEXTS[roleKey];
  return testEnv.authenticatedContext(ctx.uid, ctx.claims).firestore();
}

async function seedFixtureData() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.collection('staff').doc('admin-uid').set({
      uid: 'admin-uid',
      id: 'ADM-1',
      staffId: 'ADM-1',
      name: 'Admin',
      email: 'a@esh.local',
      role: 'admin',
      status: 'active',
      sessionVersion: 0
    });
    await db.collection('staff').doc('doctor-uid').set({
      uid: 'doctor-uid',
      id: 'DR-1',
      staffId: 'DR-1',
      name: 'Doctor',
      email: 'd@esh.local',
      role: 'doctor',
      status: 'active',
      sessionVersion: 0
    });
    await db.collection('staff').doc('recep-uid').set({
      uid: 'recep-uid',
      id: 'RC-1',
      staffId: 'RC-1',
      name: 'Recep',
      email: 'r@esh.local',
      role: 'receptionist',
      status: 'active',
      sessionVersion: 0
    });
    await db.collection('staff').doc('lab-uid').set({
      uid: 'lab-uid',
      id: 'LT-1',
      staffId: 'LT-1',
      name: 'Lab',
      email: 'l@esh.local',
      role: 'labtech',
      status: 'active',
      sessionVersion: 0
    });

    await db.collection('patients').doc('MRN-100').set({
      mrn: 'MRN-100',
      patientId: 'MRN-100',
      name: 'Patient A',
      portalUid: 'patient-a-uid',
      portalAccess: 'active',
      status: 'Active'
    });
    await db.collection('patients').doc('MRN-200').set({
      mrn: 'MRN-200',
      patientId: 'MRN-200',
      name: 'Patient B',
      portalUid: 'patient-b-uid',
      portalAccess: 'active',
      status: 'Active'
    });

    await db
      .collection('appointments')
      .doc('APT-100')
      .set({ id: 'APT-100', mrn: 'MRN-100', patientName: 'Patient A', status: 'Scheduled' });
    await db
      .collection('appointments')
      .doc('APT-200')
      .set({ id: 'APT-200', mrn: 'MRN-200', patientName: 'Patient B', status: 'Scheduled' });
    await db.collection('departments').doc('DEP-CARD').set({
      id: 'DEP-CARD',
      name: 'Cardiology',
      code: 'CARD',
      head: 'Dr. A',
      wardCount: 2,
      staffCount: 5,
      capacity: 20,
      occupied: 10
    });
    await db
      .collection('diagnoses')
      .doc('DIA-100')
      .set({ id: 'DIA-100', mrn: 'MRN-100', patientName: 'Patient A', condition: 'Hypertension' });
    await db
      .collection('diagnoses')
      .doc('DIA-200')
      .set({ id: 'DIA-200', mrn: 'MRN-200', patientName: 'Patient B', condition: 'Asthma' });
    await db.collection('prescriptions').doc('RX-100').set({
      id: 'RX-100',
      mrn: 'MRN-100',
      patientName: 'Patient A',
      medication: 'Lisinopril',
      status: 'Active'
    });
    await db.collection('prescriptions').doc('RX-200').set({
      id: 'RX-200',
      mrn: 'MRN-200',
      patientName: 'Patient B',
      medication: 'Albuterol',
      status: 'Active'
    });
    await db
      .collection('lab_requests')
      .doc('LAB-100')
      .set({ id: 'LAB-100', mrn: 'MRN-100', patientName: 'Patient A', testName: 'CBC', status: 'Ordered' });
    await db
      .collection('lab_requests')
      .doc('LAB-200')
      .set({ id: 'LAB-200', mrn: 'MRN-200', patientName: 'Patient B', testName: 'CMP', status: 'Ordered' });
    await db.collection('lab_samples').doc('SMP-100').set({
      id: 'SMP-100',
      sampleId: 'S-1',
      patient: 'Patient A',
      testName: 'CBC',
      status: 'Collected',
      mrn: 'MRN-100'
    });
    await db
      .collection('lab_results')
      .doc('RES-100')
      .set({ id: 'RES-100', requestId: 'LAB-100', value: '5.1', status: 'Finalized' });
    await db.collection('lab_reports').doc('LREP-100').set({
      id: 'LREP-100',
      patient: 'Patient A',
      mrn: 'MRN-100',
      testName: 'CBC',
      status: 'Uploaded',
      version: 1
    });
    await db.collection('lab_reports').doc('LREP-200').set({
      id: 'LREP-200',
      patient: 'Patient B',
      mrn: 'MRN-200',
      testName: 'CMP',
      status: 'Uploaded',
      version: 1
    });
    await db.collection('reports').doc('REP-100').set({
      id: 'REP-100',
      mrn: 'MRN-100',
      patientName: 'Patient A',
      title: 'Summary A',
      status: 'Finalized'
    });
    await db.collection('reports').doc('REP-200').set({
      id: 'REP-200',
      mrn: 'MRN-200',
      patientName: 'Patient B',
      title: 'Summary B',
      status: 'Finalized'
    });
    await db.collection('medical_reports').doc('MREP-100').set({
      id: 'MREP-100',
      mrn: 'MRN-100',
      patientName: 'Patient A',
      title: 'Legacy A',
      status: 'Finalized'
    });
    await db.collection('medical_reports').doc('MREP-200').set({
      id: 'MREP-200',
      mrn: 'MRN-200',
      patientName: 'Patient B',
      title: 'Legacy B',
      status: 'Finalized'
    });
    await db
      .collection('encounter_notes')
      .doc('NOTE-100')
      .set({ id: 'NOTE-100', mrn: 'MRN-100', title: 'Consult A', content: 'Stable', actorUid: 'doctor-uid' });
    await db.collection('encounter_notes').doc('NOTE-200').set({
      id: 'NOTE-200',
      mrn: 'MRN-200',
      title: 'Consult B',
      content: 'Follow-up',
      actorUid: 'doctor-uid'
    });
    await db.collection('notifications').doc('NOTIF-1').set({
      id: 'NOTIF-1',
      category: 'system',
      title: 'Sync OK',
      desc: 'Synced',
      readBy: [],
      dismissedBy: []
    });
    await db
      .collection('ai_search_history')
      .doc('AIH-DOC')
      .set({ id: 'AIH-DOC', uid: 'doctor-uid', createdAt: '2026-10-01T00:00:00Z', query: 'htn' });
    await db.collection('audit_logs').doc('LOG-1').set({
      action: 'VIEW_PATIENT',
      module: 'Patients',
      details: 'Viewed',
      actorUid: 'doctor-uid',
      actorRole: 'doctor',
      timestamp: '2026-10-01T00:00:00Z'
    });
    await db.collection('_system').doc('health_check').set({ status: 'online', app: 'MedIndex-ESH' });
    await db.collection('_system').doc('admin_bootstrap').set({ claimed: true, adminUid: 'admin-uid' });
    await db.collection('_admin_invitations').doc('hash-1').set({ expiresAt: 9999999999999 });
  });
}

describe('Cloud Firestore Security Rules (all roles x all collections)', () => {
  beforeAll(async () => {
    const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
    const [host, portStr] = emulatorHost.split(':');
    testEnv = await initializeTestEnvironment({
      projectId: 'es-hospital-rules-test',
      firestore: {
        host,
        port: Number(portStr) || 8080,
        rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8')
      }
    });
  });

  afterAll(async () => {
    if (testEnv) await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await seedFixtureData();
  });

  test('staff: admin reads/updates others, users cannot self-change role/status/sessionVersion', async () => {
    await assertSucceeds(getDb('admin').collection('staff').doc('doctor-uid').get());
    await assertFails(getDb('admin').collection('staff').doc('admin-uid').update({ role: 'doctor' }));
    await assertFails(getDb('admin').collection('staff').doc('admin-uid').update({ status: 'inactive' }));
    await assertFails(getDb('admin').collection('staff').doc('admin-uid').update({ sessionVersion: 5 }));
    await assertSucceeds(getDb('doctor').collection('staff').doc('doctor-uid').get());
    await assertFails(getDb('doctor').collection('staff').doc('doctor-uid').update({ role: 'admin' }));
    await assertFails(getDb('receptionist').collection('staff').doc('doctor-uid').get());
    await assertFails(getDb('labtech').collection('staff').doc('doctor-uid').get());
    await assertFails(getDb('patientA').collection('staff').doc('doctor-uid').get());
  });

  test('patients: care roles read/write without portal fields; labtech denied; patient sees only own record', async () => {
    await assertSucceeds(getDb('admin').collection('patients').doc('MRN-100').get());
    await assertSucceeds(getDb('doctor').collection('patients').doc('MRN-100').get());
    await assertSucceeds(
      getDb('receptionist')
        .collection('patients')
        .doc('MRN-300')
        .set({ mrn: 'MRN-300', name: 'New Pat', age: 30 })
    );
    await assertFails(
      getDb('receptionist')
        .collection('patients')
        .doc('MRN-301')
        .set({ mrn: 'MRN-301', name: 'Bad', portalAccess: 'active' })
    );
    await assertFails(
      getDb('receptionist')
        .collection('patients')
        .doc('MRN-302')
        .set({ mrn: 'MRN-302', name: 'Bad Age', age: 'not-a-number' })
    );
    await assertFails(getDb('labtech').collection('patients').doc('MRN-100').get());
    await assertSucceeds(getDb('patientA').collection('patients').doc('MRN-100').get());
    await assertFails(getDb('patientA').collection('patients').doc('MRN-200').get());
    await assertFails(getDb('patientA').collection('patients').doc('MRN-100').update({ name: 'Tamper' }));
  });

  test('appointments: receptionist/admin write, doctor reads, labtech denied, patient isolated', async () => {
    await assertSucceeds(
      getDb('receptionist')
        .collection('appointments')
        .doc('APT-300')
        .set({ id: 'APT-300', mrn: 'MRN-100', patientName: 'Patient A', status: 'Scheduled' })
    );
    await assertSucceeds(getDb('doctor').collection('appointments').doc('APT-100').get());
    await assertFails(
      getDb('doctor').collection('appointments').doc('APT-100').update({ status: 'Completed' })
    );
    await assertFails(getDb('labtech').collection('appointments').doc('APT-100').get());
    await assertSucceeds(getDb('patientA').collection('appointments').doc('APT-100').get());
    await assertFails(getDb('patientA').collection('appointments').doc('APT-200').get());
  });

  test('departments: all staff read, only admin writes', async () => {
    await assertSucceeds(getDb('labtech').collection('departments').doc('DEP-CARD').get());
    await assertSucceeds(getDb('admin').collection('departments').doc('DEP-CARD').update({ occupied: 12 }));
    await assertFails(getDb('doctor').collection('departments').doc('DEP-CARD').update({ occupied: 15 }));
    await assertFails(getDb('patientA').collection('departments').doc('DEP-CARD').get());
  });

  test('diagnoses & prescriptions: clinical roles only; receptionists & labtechs denied; patient reads only own', async () => {
    await assertSucceeds(
      getDb('doctor')
        .collection('diagnoses')
        .doc('DIA-300')
        .set({ id: 'DIA-300', mrn: 'MRN-100', patientName: 'Patient A', condition: 'Fever' })
    );
    await assertFails(getDb('receptionist').collection('diagnoses').doc('DIA-100').get());
    await assertFails(getDb('labtech').collection('diagnoses').doc('DIA-100').get());
    await assertSucceeds(getDb('patientA').collection('diagnoses').doc('DIA-100').get());
    await assertFails(getDb('patientA').collection('diagnoses').doc('DIA-200').get());

    await assertSucceeds(
      getDb('admin').collection('prescriptions').doc('RX-300').set({
        id: 'RX-300',
        mrn: 'MRN-100',
        patientName: 'Patient A',
        medication: 'Paracetamol',
        status: 'Active'
      })
    );
    await assertFails(getDb('receptionist').collection('prescriptions').doc('RX-100').get());
    await assertFails(getDb('labtech').collection('prescriptions').doc('RX-100').get());
    await assertSucceeds(getDb('patientA').collection('prescriptions').doc('RX-100').get());
    await assertFails(getDb('patientA').collection('prescriptions').doc('RX-200').get());
  });

  test('lab_requests, lab_samples, lab_results, lab_reports: proper lab vs doctor vs patient boundaries', async () => {
    await assertSucceeds(
      getDb('doctor').collection('lab_requests').doc('LAB-300').set({
        id: 'LAB-300',
        mrn: 'MRN-100',
        patientName: 'Patient A',
        testName: 'Lipid Panel',
        status: 'Ordered'
      })
    );
    await assertSucceeds(
      getDb('labtech')
        .collection('lab_requests')
        .doc('LAB-100')
        .update({ status: 'Completed', result: 'Normal' })
    );
    await assertFails(
      getDb('labtech')
        .collection('lab_requests')
        .doc('LAB-301')
        .set({ id: 'LAB-301', mrn: 'MRN-100', patientName: 'Patient A', testName: 'X', status: 'Ordered' })
    );
    await assertFails(getDb('receptionist').collection('lab_requests').doc('LAB-100').get());
    await assertSucceeds(getDb('patientA').collection('lab_requests').doc('LAB-100').get());
    await assertFails(getDb('patientA').collection('lab_requests').doc('LAB-200').get());

    await assertSucceeds(
      getDb('labtech')
        .collection('lab_samples')
        .doc('SMP-200')
        .set({ id: 'SMP-200', sampleId: 'S-2', patient: 'Patient A', testName: 'CBC', status: 'Collected' })
    );
    await assertSucceeds(getDb('doctor').collection('lab_samples').doc('SMP-100').get());
    await assertFails(
      getDb('doctor').collection('lab_samples').doc('SMP-100').update({ status: 'Rejected' })
    );
    await assertFails(getDb('receptionist').collection('lab_samples').doc('SMP-100').get());
    await assertFails(getDb('patientA').collection('lab_samples').doc('SMP-100').get());

    await assertSucceeds(
      getDb('labtech')
        .collection('lab_results')
        .doc('RES-200')
        .set({ id: 'RES-200', requestId: 'LAB-100', value: '5.2', status: 'Finalized' })
    );
    await assertFails(getDb('doctor').collection('lab_results').doc('RES-100').delete());
    await assertFails(getDb('receptionist').collection('lab_results').doc('RES-100').get());

    await assertSucceeds(
      getDb('labtech').collection('lab_reports').doc('LREP-300').set({
        id: 'LREP-300',
        patient: 'Patient A',
        mrn: 'MRN-100',
        testName: 'CBC',
        status: 'Uploaded',
        version: 1
      })
    );
    await assertSucceeds(getDb('patientA').collection('lab_reports').doc('LREP-100').get());
    await assertFails(getDb('patientA').collection('lab_reports').doc('LREP-200').get());
    await assertFails(getDb('receptionist').collection('lab_reports').doc('LREP-100').get());
  });

  test('reports, medical_reports, encounter_notes: clinical only, labtech & receptionist denied, patient isolated', async () => {
    await assertSucceeds(getDb('doctor').collection('reports').doc('REP-100').get());
    await assertFails(getDb('labtech').collection('reports').doc('REP-100').get());
    await assertFails(getDb('receptionist').collection('medical_reports').doc('MREP-100').get());
    await assertFails(getDb('labtech').collection('encounter_notes').doc('NOTE-100').get());
    await assertFails(getDb('receptionist').collection('encounter_notes').doc('NOTE-100').get());
    await assertSucceeds(
      getDb('doctor')
        .collection('encounter_notes')
        .doc('NOTE-300')
        .set({ id: 'NOTE-300', mrn: 'MRN-100', title: 'Exam', content: 'Normal', actorUid: 'doctor-uid' })
    );
    await assertFails(
      getDb('doctor')
        .collection('encounter_notes')
        .doc('NOTE-301')
        .set({ id: 'NOTE-301', mrn: 'MRN-100', title: 'Spoof', content: 'X', actorUid: 'admin-uid' })
    );
    await assertSucceeds(getDb('patientA').collection('reports').doc('REP-100').get());
    await assertFails(getDb('patientA').collection('reports').doc('REP-200').get());
    await assertSucceeds(getDb('patientA').collection('encounter_notes').doc('NOTE-100').get());
    await assertFails(getDb('patientA').collection('encounter_notes').doc('NOTE-200').get());
  });

  test('notifications, ai_search_history, audit_logs, _system, and catch-all deny', async () => {
    await assertSucceeds(
      getDb('doctor')
        .collection('notifications')
        .doc('NOTIF-1')
        .update({ readBy: ['doctor-uid'] })
    );
    await assertFails(
      getDb('doctor').collection('notifications').doc('NOTIF-1').update({ title: 'Tampered Title' })
    );

    await assertSucceeds(getDb('doctor').collection('ai_search_history').doc('AIH-DOC').get());
    await assertFails(getDb('admin').collection('ai_search_history').doc('AIH-DOC').get());

    await assertSucceeds(
      getDb('receptionist').collection('audit_logs').add({
        action: 'VIEW_PATIENT',
        module: 'Patients',
        details: 'Read',
        actorUid: 'recep-uid',
        actorRole: 'receptionist',
        timestamp: '2026-10-01T00:00:00Z'
      })
    );
    await assertFails(
      getDb('receptionist').collection('audit_logs').add({
        action: 'SPOOF',
        module: 'Patients',
        details: 'Read',
        actorUid: 'admin-uid',
        actorRole: 'admin',
        timestamp: '2026-10-01T00:00:00Z'
      })
    );
    await assertSucceeds(getDb('admin').collection('audit_logs').doc('LOG-1').get());
    await assertFails(getDb('doctor').collection('audit_logs').doc('LOG-1').get());
    await assertFails(getDb('admin').collection('audit_logs').doc('LOG-1').delete());

    await assertSucceeds(getDb('doctor').collection('_system').doc('health_check').get());
    await assertFails(getDb('doctor').collection('_system').doc('admin_bootstrap').get());
    await assertFails(getDb('doctor').collection('_system').doc('admin_bootstrap').set({ claimed: false }));
    await assertFails(getDb('admin').collection('_admin_invitations').doc('hash-1').get());
    await assertFails(getDb('admin').collection('unknown_collection').doc('x').get());
    await assertFails(getDb('unauth').collection('patients').doc('MRN-100').get());
  });
});
