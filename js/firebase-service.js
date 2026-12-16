/* ==========================================================================
   MedIndex · ES Hospital — Firebase Backend Service (js/firebase-service.js)
   Full Firestore & Firebase Auth data layer with fallback, seeding,
   connection verification, and real-time operations.
   ========================================================================== */

(function () {
  function validateStrongPassword(password) {
    if (window.ESH_PasswordPolicy?.check) {
      const res = window.ESH_PasswordPolicy.check(password);
      if (!res.valid) throw new Error(res.message);
      return;
    }
    const pwd = String(password || '');
    const missing = [];
    if (pwd.length < 8 || pwd.length > 128) missing.push('at least 8 characters');
    if (!/[a-z]/.test(pwd)) missing.push('a small letter (a-z)');
    if (!/[A-Z]/.test(pwd)) missing.push('a capital letter (A-Z)');
    if (!/[0-9]/.test(pwd)) missing.push('a number (0-9)');
    if (!/[^A-Za-z0-9\s]/.test(pwd)) missing.push('a special character (!@#$...)');
    if (/\s/.test(pwd)) throw new Error('Password cannot contain spaces.');
    if (missing.length) throw new Error(`Password is too weak. Must include ${missing.join(', ')}.`);
  }

  function withoutPassword(record) {
    const safeRecord = Object.assign({}, record);
    delete safeRecord.password;
    return safeRecord;
  }

  function readArrayCache(key, fallback) {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    try {
      const records = JSON.parse(raw);
      if (!Array.isArray(records)) throw new Error('Cached data is not a list.');
      return records;
    } catch (error) {
      console.error(`[Cache] Could not read ${key}:`, error);
      throw new Error(`Stored ${key} data is invalid. Clear the local cache and try again.`);
    }
  }

  function withPromiseTimeout(promise, ms = 12000, errorMessage = 'Cloud Firestore request timed out.') {
    let timerId;
    const timeoutPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => reject(new Error(errorMessage)), ms);
    });
    return Promise.race([Promise.resolve(promise), timeoutPromise]).finally(() => {
      clearTimeout(timerId);
    });
  }

  async function trustedApiRequest(path, method, body, user) {
    const signedInUser = user || ESH_Firebase.auth?.currentUser;
    if (!signedInUser) throw new Error('A Firebase sign-in is required.');
    const token = await withPromiseTimeout(
      signedInUser.getIdToken(),
      8000,
      'Authentication token lookup timed out. Refresh and try again.'
    );
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let response;
    try {
      response = await fetch(path, {
        method: method || 'GET',
        headers: Object.assign(
          { Authorization: 'Bearer ' + token },
          body ? { 'Content-Type': 'application/json' } : {}
        ),
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
        signal: controller.signal
      });
    } catch (error) {
      if (error && error.name === 'AbortError')
        throw new Error('The server did not respond. Check that npm start is running and try again.');
      throw error;
    } finally {
      clearTimeout(timeout);
    }
    let result;
    try {
      result = await response.json();
    } catch {
      result = {};
    }
    if (!response.ok) throw new Error(result.error || 'The trusted server rejected the request.');
    return result;
  }

  const SEED_PATIENTS_DATA = [
    {
      mrn: 'MRN-10492',
      patientId: 'MRN-10492',
      name: 'Eleanor Vance',
      age: 46,
      gender: 'Female',
      bloodGroup: 'A+',
      phone: '+91 98452 34890',
      email: 'eleanor.vance@example.com',
      address: '124 MG Road, Indiranagar, Bengaluru, Karnataka 560038',
      emergencyContact: 'Rajesh Vance (Spouse) - +91 98452 34891',
      doctor: 'Dr. Aisha Rao',
      doctorId: 'DR-2291',
      department: 'Cardiology',
      condition: 'Hypertension Stage II',
      admissionDate: '2026-03-28',
      status: 'Active'
    },
    {
      mrn: 'MRN-10493',
      patientId: 'MRN-10493',
      name: 'David Chen',
      age: 34,
      gender: 'Male',
      bloodGroup: 'O+',
      phone: '+91 97413 45671',
      email: 'david.chen@example.com',
      address: '42 80ft Road, Koramangala 4th Block, Bengaluru, Karnataka 560034',
      emergencyContact: 'Lily Chen (Sister) - +91 97413 45672',
      doctor: 'Dr. Meera Iyer',
      doctorId: 'DR-2308',
      department: 'Neurology',
      condition: 'Chronic Migraine',
      admissionDate: '2026-04-01',
      status: 'Active'
    },
    {
      mrn: 'MRN-10494',
      patientId: 'MRN-10494',
      name: 'Amara Okafor',
      age: 29,
      gender: 'Female',
      bloodGroup: 'B+',
      phone: '+91 98804 56782',
      email: 'amara.okafor@example.com',
      address: '88 Road No. 36, Jubilee Hills, Hyderabad, Telangana 500033',
      emergencyContact: 'Chidi Okafor (Brother) - +91 98804 56783',
      doctor: 'Dr. Aisha Rao',
      doctorId: 'DR-2291',
      department: 'Cardiology',
      condition: 'Mitral Valve Prolapse',
      admissionDate: '2026-04-02',
      status: 'Under Observation'
    },
    {
      mrn: 'MRN-10495',
      patientId: 'MRN-10495',
      name: 'Lucas Rossi',
      age: 62,
      gender: 'Male',
      bloodGroup: 'AB-',
      phone: '+91 99015 67893',
      email: 'lucas.rossi@example.com',
      address: '302 Bandra West, Mumbai, Maharashtra 400050',
      emergencyContact: 'Sofia Rossi (Wife) - +91 99015 67894',
      doctor: 'Dr. Aisha Rao',
      doctorId: 'DR-2291',
      department: 'Cardiology',
      condition: 'Coronary Artery Disease',
      admissionDate: '2026-03-15',
      status: 'Active'
    },
    {
      mrn: 'MRN-10496',
      patientId: 'MRN-10496',
      name: 'Hannah Wright',
      age: 8,
      gender: 'Female',
      bloodGroup: 'O-',
      phone: '+91 94486 78904',
      email: 'parent.wright@example.com',
      address: '15 Anna Nagar 2nd Avenue, Chennai, Tamil Nadu 600040',
      emergencyContact: 'James Wright (Father) - +91 94486 78905',
      doctor: 'Dr. Wen Zhao',
      doctorId: 'DR-2314',
      department: 'Pediatrics',
      condition: 'Pediatric Asthma',
      admissionDate: '2026-04-03',
      status: 'Active'
    },
    {
      mrn: 'MRN-10497',
      patientId: 'MRN-10497',
      name: 'Marcus Sterling',
      age: 51,
      gender: 'Male',
      bloodGroup: 'A-',
      phone: '+91 96117 89015',
      email: 'm.sterling@example.com',
      address: '77 Poorvi Marg, Vasant Vihar, New Delhi 110057',
      emergencyContact: 'Claire Sterling (Daughter) - +91 96117 89016',
      doctor: 'Dr. Meera Iyer',
      doctorId: 'DR-2308',
      department: 'Neurology',
      condition: 'Peripheral Neuropathy',
      admissionDate: '2026-03-22',
      status: 'Discharged'
    }
  ];

  const SEED_APPOINTMENTS_DATA = [
    {
      id: 'APT-801',
      mrn: 'MRN-10492',
      patientId: 'MRN-10492',
      patientName: 'Eleanor Vance',
      doctorId: 'DR-2291',
      doctorName: 'Dr. Aisha Rao',
      dept: 'Cardiology',
      time: '09:30 AM',
      date: '2026-10-03',
      type: 'Follow-up',
      status: 'Checked-In'
    },
    {
      id: 'APT-802',
      mrn: 'MRN-10493',
      patientId: 'MRN-10493',
      patientName: 'David Chen',
      doctorId: 'DR-2308',
      doctorName: 'Dr. Meera Iyer',
      dept: 'Neurology',
      time: '10:15 AM',
      date: '2026-10-03',
      type: 'Consultation',
      status: 'Scheduled'
    },
    {
      id: 'APT-803',
      mrn: 'MRN-10494',
      patientId: 'MRN-10494',
      patientName: 'Amara Okafor',
      doctorId: 'DR-2291',
      doctorName: 'Dr. Aisha Rao',
      dept: 'Cardiology',
      time: '11:00 AM',
      date: '2026-10-03',
      type: 'Echocardiogram Review',
      status: 'Scheduled'
    },
    {
      id: 'APT-804',
      mrn: 'MRN-10496',
      patientId: 'MRN-10496',
      patientName: 'Hannah Wright',
      doctorId: 'DR-2314',
      doctorName: 'Dr. Wen Zhao',
      dept: 'Pediatrics',
      time: '02:00 PM',
      date: '2026-10-03',
      type: 'Routine Checkup',
      status: 'Scheduled'
    },
    {
      id: 'APT-805',
      mrn: 'MRN-10495',
      patientId: 'MRN-10495',
      patientName: 'Lucas Rossi',
      doctorId: 'DR-2291',
      doctorName: 'Dr. Aisha Rao',
      dept: 'Cardiology',
      time: '03:30 PM',
      date: '2026-10-03',
      type: 'ECG Analysis',
      status: 'Completed'
    }
  ];

  const SEED_DEPARTMENTS_DATA = [
    {
      id: 'DEP-CARD',
      name: 'Cardiology',
      code: 'CARD',
      head: 'Dr. Aisha Rao',
      wardCount: 4,
      staffCount: 14,
      capacity: 45,
      occupied: 38
    },
    {
      id: 'DEP-NEUR',
      name: 'Neurology',
      code: 'NEUR',
      head: 'Dr. Meera Iyer',
      wardCount: 3,
      staffCount: 11,
      capacity: 30,
      occupied: 22
    },
    {
      id: 'DEP-PEDI',
      name: 'Pediatrics',
      code: 'PEDI',
      head: 'Dr. Wen Zhao',
      wardCount: 3,
      staffCount: 9,
      capacity: 25,
      occupied: 19
    },
    {
      id: 'DEP-PATH',
      name: 'Pathology & Lab',
      code: 'PATH',
      head: 'Priya Menon',
      wardCount: 2,
      staffCount: 8,
      capacity: 20,
      occupied: 11
    },
    {
      id: 'DEP-RADI',
      name: 'Radiology',
      code: 'RADI',
      head: 'Carlos Mendez',
      wardCount: 2,
      staffCount: 6,
      capacity: 15,
      occupied: 8
    }
  ];

  const SEED_PRESCRIPTIONS_DATA = [
    {
      id: 'RX-501',
      mrn: 'MRN-10492',
      patientId: 'MRN-10492',
      patientName: 'Eleanor Vance',
      medication: 'Lisinopril 20mg',
      dosage: '20mg',
      frequency: 'Once daily PO',
      duration: '30 days',
      doctor: 'Dr. Aisha Rao',
      date: '2026-10-02',
      status: 'Active',
      notes: 'Take every morning with a full glass of water. Monitor blood pressure weekly.'
    },
    {
      id: 'RX-502',
      mrn: 'MRN-10492',
      patientId: 'MRN-10492',
      patientName: 'Eleanor Vance',
      medication: 'Amlodipine 5mg',
      dosage: '5mg',
      frequency: 'Once daily PO',
      duration: '30 days',
      doctor: 'Dr. Aisha Rao',
      date: '2026-10-02',
      status: 'Active',
      notes: 'Evening dose after dinner. Report any peripheral ankle edema.'
    },
    {
      id: 'RX-503',
      mrn: 'MRN-10493',
      patientId: 'MRN-10493',
      patientName: 'David Chen',
      medication: 'Sumatriptan 50mg',
      dosage: '50mg',
      frequency: 'PRN at onset',
      duration: '14 days',
      doctor: 'Dr. Meera Iyer',
      date: '2026-10-01',
      status: 'Active',
      notes: 'Take at first sign of migraine aura. Maximum 2 doses (100mg) in 24 hours.'
    },
    {
      id: 'RX-504',
      mrn: 'MRN-10494',
      patientId: 'MRN-10494',
      patientName: 'Amara Okafor',
      medication: 'Metoprolol Tartrate 25mg',
      dosage: '25mg',
      frequency: 'Twice daily',
      duration: '60 days',
      doctor: 'Dr. Aisha Rao',
      date: '2026-10-03',
      status: 'Active',
      notes: 'Take with or immediately after a meal. Do not discontinue abruptly.'
    },
    {
      id: 'RX-505',
      mrn: 'MRN-10495',
      patientId: 'MRN-10495',
      patientName: 'Lucas Rossi',
      medication: 'Atorvastatin 40mg',
      dosage: '40mg',
      frequency: 'Once daily (Night)',
      duration: '90 days',
      doctor: 'Dr. Aisha Rao',
      date: '2026-09-28',
      status: 'Active',
      notes: 'Take at bedtime. Fasting lipid panel repeat scheduled for 6 weeks.'
    },
    {
      id: 'RX-506',
      mrn: 'MRN-10496',
      patientId: 'MRN-10496',
      patientName: 'Hannah Wright',
      medication: 'Albuterol HFA Inhaler 90mcg',
      dosage: '2 puffs',
      frequency: 'Q4-6H PRN',
      duration: '30 days',
      doctor: 'Dr. Wen Zhao',
      date: '2026-10-01',
      status: 'Active',
      notes: 'Use with spacer device for pediatric administration. Rinse mouth after use.'
    },
    {
      id: 'RX-507',
      mrn: 'MRN-10497',
      patientId: 'MRN-10497',
      patientName: 'Marcus Sterling',
      medication: 'Gabapentin 300mg',
      dosage: '300mg',
      frequency: 'TID (3x daily)',
      duration: '14 days',
      doctor: 'Dr. Meera Iyer',
      date: '2026-09-20',
      status: 'Completed',
      notes: 'Post-discharge neuropathic pain management. Successfully completed.'
    }
  ];

  const SEED_DIAGNOSES_DATA = [
    {
      id: 'DIA-301',
      mrn: 'MRN-10492',
      patientId: 'MRN-10492',
      patientName: 'Eleanor Vance',
      icdCode: 'I10',
      condition: 'Essential (Primary) Hypertension',
      category: 'Cardiovascular',
      severity: 'Moderate',
      date: '2026-03-28',
      doctor: 'Dr. Aisha Rao',
      notes:
        'Resting BP consistently > 146/94 mmHg. Initiated combination ACE inhibitor and CCB therapy. Low sodium dietary guidance provided.'
    },
    {
      id: 'DIA-302',
      mrn: 'MRN-10493',
      patientId: 'MRN-10493',
      patientName: 'David Chen',
      icdCode: 'G43.909',
      condition: 'Migraine, unspecified, intractable',
      category: 'Neurological',
      severity: 'Moderate',
      date: '2026-04-01',
      doctor: 'Dr. Meera Iyer',
      notes:
        'Severe unilateral throbbing headache with photophobia and nausea lasting 12-18 hours. Triptan prescribed.'
    },
    {
      id: 'DIA-303',
      mrn: 'MRN-10494',
      patientId: 'MRN-10494',
      patientName: 'Amara Okafor',
      icdCode: 'I34.1',
      condition: 'Mitral Valve Prolapse without Regurgitation',
      category: 'Cardiovascular',
      severity: 'Mild',
      date: '2026-04-02',
      doctor: 'Dr. Aisha Rao',
      notes:
        'Auscultation revealed characteristic midsystolic click. 2D echocardiography shows minor posterior leaflet displacement with normal LV function.'
    },
    {
      id: 'DIA-304',
      mrn: 'MRN-10495',
      patientId: 'MRN-10495',
      patientName: 'Lucas Rossi',
      icdCode: 'I25.10',
      condition: 'Atherosclerotic Heart Disease',
      category: 'Cardiovascular',
      severity: 'Severe',
      date: '2026-03-15',
      doctor: 'Dr. Aisha Rao',
      notes:
        'Documented coronary artery disease with exertional angina pectoris. High-potency statin and antiplatelet regimen active.'
    },
    {
      id: 'DIA-305',
      mrn: 'MRN-10496',
      patientId: 'MRN-10496',
      patientName: 'Hannah Wright',
      icdCode: 'J45.909',
      condition: 'Unspecified Pediatric Asthma',
      category: 'Respiratory',
      severity: 'Mild',
      date: '2026-04-03',
      doctor: 'Dr. Wen Zhao',
      notes:
        'Intermittent nocturnal cough and wheezing following viral upper respiratory tract infection. Rescue bronchodilator supplied.'
    }
  ];

  const SEED_LAB_REQUESTS_DATA = [
    {
      id: 'LAB-701',
      mrn: 'MRN-10492',
      patientId: 'MRN-10492',
      patientName: 'Eleanor Vance',
      testName: 'Comprehensive Metabolic Panel (CMP) + Serum K+',
      urgency: 'Urgent',
      date: '2026-10-03',
      doctor: 'Dr. Aisha Rao',
      status: 'In Analysis',
      department: 'Pathology & Lab',
      specimen: 'Venous Blood',
      notes: 'Baseline electrolytes and renal function evaluation for ACE inhibitor monitoring.'
    },
    {
      id: 'LAB-702',
      mrn: 'MRN-10493',
      patientId: 'MRN-10493',
      patientName: 'David Chen',
      testName: 'Brain MRI with Contrast & Neuro Panel',
      urgency: 'Routine',
      date: '2026-10-02',
      doctor: 'Dr. Meera Iyer',
      status: 'Sample Collected',
      department: 'Radiology',
      specimen: 'Imaging',
      notes: 'Rule out secondary intracranial mass lesions or vascular abnormalities.'
    },
    {
      id: 'LAB-703',
      mrn: 'MRN-10494',
      patientId: 'MRN-10494',
      patientName: 'Amara Okafor',
      testName: 'Transthoracic Echocardiogram (TTE)',
      urgency: 'Urgent',
      date: '2026-10-03',
      doctor: 'Dr. Aisha Rao',
      status: 'Completed',
      department: 'Cardiology Lab',
      specimen: 'Ultrasound',
      notes: 'Assess leaflet prolapse and trace mitral regurgitant volume. EF confirmed 62%.'
    },
    {
      id: 'LAB-704',
      mrn: 'MRN-10495',
      patientId: 'MRN-10495',
      patientName: 'Lucas Rossi',
      testName: 'High-Sensitivity Cardiac Troponin I + Fasting Lipids',
      urgency: 'STAT',
      date: '2026-10-03',
      doctor: 'Dr. Aisha Rao',
      status: 'Completed',
      department: 'Pathology & Lab',
      specimen: 'Serum Blood',
      notes: 'Negative for acute myocardial injury. Troponin <0.01 ng/mL. LDL cholesterol 134 mg/dL.'
    },
    {
      id: 'LAB-705',
      mrn: 'MRN-10496',
      patientId: 'MRN-10496',
      patientName: 'Hannah Wright',
      testName: 'Pediatric Inhalant Allergy Screen & Spirometry',
      urgency: 'Routine',
      date: '2026-10-02',
      doctor: 'Dr. Wen Zhao',
      status: 'Ordered',
      department: 'Pathology & Lab',
      specimen: 'Venous Blood',
      notes: 'Identify environmental aeroallergens triggers for recurring cough.'
    }
  ];

  const SEED_REPORTS_DATA = [
    {
      id: 'REP-901',
      mrn: 'MRN-10492',
      patientId: 'MRN-10492',
      patientName: 'Eleanor Vance',
      title: 'Cardiology Outpatient Follow-up & BP Assessment',
      type: 'Cardiology ECG',
      doctor: 'Dr. Aisha Rao',
      date: '2026-10-03',
      status: 'Finalized',
      findings:
        '12-lead electrocardiogram demonstrates sinus rhythm at 72 bpm without ischemic ST-T abnormalities. Blood pressure is well-controlled at 128/82 mmHg under dual ACEI/CCB therapy.',
      plan: 'Continue Lisinopril 20mg daily and Amlodipine 5mg daily. Repeat basic metabolic panel in 6 months.'
    },
    {
      id: 'REP-902',
      mrn: 'MRN-10493',
      patientId: 'MRN-10493',
      patientName: 'David Chen',
      title: 'Neurology Consultation & Migraine Workup',
      type: 'Neurology Consultation',
      doctor: 'Dr. Meera Iyer',
      date: '2026-10-02',
      status: 'Approved',
      findings:
        'Cranial nerve exam intact. No focal sensory or motor deficits. MRI brain shows no acute intracranial pathology or structural abnormality.',
      plan: 'Maintain sumatriptan 50mg PRN for acute attacks. Patient provided with headache diary.'
    },
    {
      id: 'REP-903',
      mrn: 'MRN-10494',
      patientId: 'MRN-10494',
      patientName: 'Amara Okafor',
      title: 'Echocardiography Report: Mitral Valve Analysis',
      type: 'Cardiology ECG',
      doctor: 'Dr. Aisha Rao',
      date: '2026-10-03',
      status: 'Finalized',
      findings:
        'Normal left ventricular chamber size and systolic function with LVEF 62%. Posterior mitral leaflet mild systolic prolapse without significant regurgitant jet.',
      plan: 'Reassurance provided. Low-dose beta-blocker prescribed for symptomatic palpitation relief.'
    },
    {
      id: 'REP-904',
      mrn: 'MRN-10495',
      patientId: 'MRN-10495',
      patientName: 'Lucas Rossi',
      title: 'Cardiac Biomarker & Lipid Profile Panel',
      type: 'Pathology Lab Analysis',
      doctor: 'Dr. Aisha Rao',
      date: '2026-10-03',
      status: 'Finalized',
      findings:
        'Serial hs-cTnI is non-elevated (<0.01 ng/mL). Fasting total cholesterol: 218 mg/dL, HDL: 44 mg/dL, LDL: 134 mg/dL, Triglycerides: 198 mg/dL.',
      plan: 'Atorvastatin dosage increased to 40mg nightly. Recheck lipid panel in 8 weeks.'
    }
  ];

  const ESH_Firebase = {
    state: {
      initialized: false,
      connected: false,
      isReal: false,
      latencyMs: null,
      lastChecked: null,
      errorMessage: null,
      activeUser: null,
      sessionValidated: false
    },

    assertStaffAccess: async function (requiredRoles) {
      await this.ensureReady();
      const current = typeof getCurrentUser === 'function' ? getCurrentUser() : null;
      const user = this.auth?.currentUser;
      if (!user) {
        throw new Error('Sign in with an approved staff account to access hospital records.');
      }

      let token = await user.getIdTokenResult(false);
      const allowedRoles = ['admin', 'doctor', 'receptionist', 'labtech'];
      if (!token?.claims?.staff || !allowedRoles.includes(token.claims.role)) {
        token = await user.getIdTokenResult(true);
      }
      if (!token?.claims?.staff || !allowedRoles.includes(token.claims.role)) {
        throw new Error('Your staff account is not authorized for this action.');
      }
      if (requiredRoles) {
        const list = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];
        if (!list.includes(token.claims.role) && token.claims.role !== 'admin') {
          throw new Error('Your staff role is not permitted for this operation.');
        }
      }
      if (!current && typeof this._recordSession === 'function') {
        this._recordSession({
          name: token.claims.staffName || user.displayName || 'Staff Member',
          role: token.claims.role,
          staffId: token.claims.staffId || user.uid,
          dept: 'Hospital Staff',
          email: user.email
        });
      }
    },

    withTimeout: function (promise, ms = 12000, errorMessage = 'Cloud Firestore request timed out.') {
      return withPromiseTimeout(promise, ms, errorMessage);
    },

    ensureReady: async function () {
      if (!this._initPromise) this._initPromise = this.init();
      await this._initPromise;
      if (this._authReadyPromise) {
        await withPromiseTimeout(
          this._authReadyPromise,
          12000,
          'Authentication session verification timed out. Refresh the page or sign in again.'
        );
      }
      if (!this.auth || !this.db) {
        throw new Error(
          'Firebase is not connected. Start the app with npm start and confirm Firebase keys are set in .env.'
        );
      }
      return this.state;
    },

    /**
     * Initializes Firebase connection using ESH_FIREBASE_CONFIG.
     */
    init: async function () {
      if (this.state.initialized && this.auth) return this.state;
      if (typeof window.ESH_FIREBASE_CONFIG === 'undefined') {
        this.state.errorMessage = 'Configuration manager not loaded.';
        return this.state;
      }

      const res = await window.ESH_FIREBASE_CONFIG.init();
      if (!res.success) {
        this.state.initialized = false;
        this.state.errorMessage = res.reason;
        return this.state;
      }

      this.app = res.app;
      this.auth = res.auth;
      this.db = res.db;
      this.storage = res.storage;
      this.state.initialized = true;
      this.state.isReal = res.isReal;

      // Wait for Firebase Auth to restore the user session before queries execute.
      if (this.auth) {
        let initialAuthResolved = false;
        let resolveAuthReady;
        let authFallbackTimer;
        const finishInitialAuth = (resolvedUser) => {
          if (authFallbackTimer) {
            clearTimeout(authFallbackTimer);
            authFallbackTimer = null;
          }
          if (!initialAuthResolved) {
            initialAuthResolved = true;
            resolveAuthReady(resolvedUser);
          }
        };
        this._authReadyPromise = new Promise((resolve) => {
          resolveAuthReady = resolve;
        });
        authFallbackTimer = setTimeout(() => {
          finishInitialAuth(this.auth?.currentUser || null);
        }, 10000);

        this.auth.onAuthStateChanged(async (user) => {
          this.state.activeUser = user;
          if (!user) {
            this.state.sessionValidated = false;
            this.state.connected = false;
            const page = (location.pathname.split('/').pop() || '').toLowerCase();
            const isPublicAuthPage =
              page === '' ||
              page === 'index.html' ||
              page === 'patient-portal.html' ||
              page === 'admin-register.html' ||
              !!document.getElementById('formStaffLogin') ||
              !!document.getElementById('portalLoginForm') ||
              !!document.getElementById('formAdminRegister');
            if (!isPublicAuthPage && !this.authFlowInProgress && !this.signupInProgress) {
              sessionStorage.removeItem('hps-auth');
              sessionStorage.removeItem('hps-user');
              localStorage.removeItem('hps-auth');
              localStorage.removeItem('hps-user');
              finishInitialAuth(null);
              location.replace('index.html');
              return;
            }
            window.dispatchEvent(new CustomEvent('esh-firebase-auth-changed', { detail: { user: null } }));
            finishInitialAuth(null);
            return;
          }
          if (this.authFlowInProgress || this.signupInProgress) {
            finishInitialAuth(user);
            return;
          }
          try {
            await this.validateRestoredSession(user);
          } catch (error) {
            console.warn('[Auth] Background session check notice:', error.message || error);
            window.dispatchEvent(new CustomEvent('esh-firebase-auth-changed', { detail: { user } }));
          } finally {
            finishInitialAuth(user);
          }
        });
      }

      window.dispatchEvent(new CustomEvent('esh-firebase-state-changed', { detail: this.state }));
      return this.state;
    },

    validateRestoredSession: async function (user) {
      if (!user) return;
      try {
        const account = await trustedApiRequest('/api/auth/session', 'POST', {}, user);
        const currentToken = await user.getIdTokenResult(false);
        const needsRefresh =
          !currentToken?.claims?.staff ||
          currentToken.claims.role !== account.role ||
          currentToken.claims.staffId !== account.staffId;
        if (needsRefresh) {
          await user.getIdToken(true);
        }
        const verifiedToken = await user.getIdTokenResult(false);
        if (verifiedToken?.claims?.staff === true) {
          this.state.sessionValidated = true;
          this._recordSession(account);
          window.dispatchEvent(new CustomEvent('esh-firebase-auth-changed', { detail: { user } }));
          this.testConnection().catch(() => {});
          return;
        }
      } catch (err) {
        console.warn('[Auth] Validate session warning:', err.message);
        const message = String(err?.message || '');
        const isAuthRejection =
          /not authorized|not active|awaiting|expired|disabled|verify your email|sign-in/i.test(message);
        if (isAuthRejection) {
          this.state.sessionValidated = false;
          this.state.connected = false;
          sessionStorage.removeItem('hps-auth');
          sessionStorage.removeItem('hps-user');
          localStorage.removeItem('hps-auth');
          localStorage.removeItem('hps-user');
          await this.auth.signOut().catch(() => {});
          const page = (location.pathname.split('/').pop() || '').toLowerCase();
          if (
            page !== '' &&
            page !== 'index.html' &&
            page !== 'patient-portal.html' &&
            page !== 'admin-register.html' &&
            !document.getElementById('formAdminRegister')
          ) {
            location.replace('index.html');
          }
        }
      }
    },

    _markOnline: function () {
      if (!this.state.connected) {
        this.state.connected = true;
        this.state.errorMessage = null;
        this.state.lastChecked = new Date();
        window.dispatchEvent(new CustomEvent('esh-firebase-state-changed', { detail: this.state }));
      }
    },

    /**
     * Tests live connection to Cloud Firestore with latency benchmark.
     */
    testConnection: async function () {
      if (!this.db) {
        throw new Error('Firestore is not initialized.');
      }
      await this.assertStaffAccess();

      const t0 = performance.now();
      try {
        const healthRef = this.db.collection('_system').doc('health_check');

        await withPromiseTimeout(
          healthRef.set(
            {
              timestamp: firebase.firestore.FieldValue.serverTimestamp(),
              clientTime: new Date().toISOString(),
              status: 'online',
              app: 'MedIndex-ESH'
            },
            { merge: true }
          ),
          10000,
          'Firestore connection timed out. Check Firestore rules in Firebase Console.'
        );

        const snap = await withPromiseTimeout(healthRef.get(), 10000, 'Read timed out.');
        const latency = Math.round(performance.now() - t0);

        this.state.connected = snap.exists;
        this.state.latencyMs = latency;
        this.state.lastChecked = new Date();
        this.state.errorMessage = null;

        window.dispatchEvent(new CustomEvent('esh-firebase-state-changed', { detail: this.state }));
        return { success: true, latencyMs: latency, timestamp: new Date() };
      } catch (err) {
        this.state.connected = false;
        let cleanErr = err.message || 'Connection failed';
        if (cleanErr.includes('permission') || cleanErr.includes('insufficient permissions')) {
          cleanErr =
            'Firestore denied access. Deploy the secure rules from firestore.rules and verify this staff account is approved.';
        }
        this.state.errorMessage = cleanErr;
        this.state.lastChecked = new Date();
        window.dispatchEvent(new CustomEvent('esh-firebase-state-changed', { detail: this.state }));
        throw new Error(cleanErr);
      }
    },

    /**
     * Formats Firebase Auth error codes into clear, user-friendly inline messages.
     */
    formatAuthError: function (err) {
      if (!err) return 'Authentication error. Please try again.';
      const code = err.code || '';
      switch (code) {
        case 'auth/user-not-found':
          return 'No staff account found with this email address. Please check spelling or sign up.';
        case 'auth/wrong-password':
          return 'Incorrect password. Please verify and try again, or reset your password.';
        case 'auth/invalid-credential':
        case 'auth/invalid-login-credentials':
          return 'Email or password is incorrect. Please check both and try again.';
        case 'auth/invalid-email':
          return 'Please enter a valid email address.';
        case 'auth/user-disabled':
          return 'This staff account has been deactivated. Contact the hospital administrator.';
        case 'auth/too-many-requests':
          return 'Access temporarily blocked due to multiple failed login attempts. Please try again later.';
        case 'auth/email-already-in-use':
          return 'An account with this email address is already registered. Please sign in instead.';
        case 'auth/weak-password':
          return 'Password must be at least 8 characters long.';
        case 'auth/configuration-not-found':
          return 'Firebase Authentication is not initialized for this project. In Firebase Console, open Build > Authentication and select Get started, then enable Email/Password under Sign-in method.';
        case 'auth/operation-not-allowed':
          return 'Email/Password sign-in is not enabled. In Firebase Console, open Authentication > Sign-in method, enable Email/Password, and save.';
        case 'auth/network-request-failed':
          return 'Network error. Please check your internet connection.';
        default:
          return err.message || 'Authentication failed. Please verify credentials.';
      }
    },

    /**
     * Authenticate staff through Firebase and grant access only after server authorization.
     */
    staffLogin: async function (email, password, options) {
      await this.ensureReady();
      const cleanEmail = (email || '').trim().toLowerCase();
      if (!cleanEmail.includes('@') || !password) throw new Error('Enter your staff email and password.');
      const persist = !(options && options.remember === false);

      let user;
      this.authFlowInProgress = true;
      try {
        await this.auth.setPersistence(
          persist ? firebase.auth.Auth.Persistence.LOCAL : firebase.auth.Auth.Persistence.SESSION
        );
        const credential = await this.auth.signInWithEmailAndPassword(cleanEmail, password);
        user = credential.user;
        const response = await trustedApiRequest('/api/auth/session', 'POST', {}, user);
        if (!response || !response.role) {
          throw new Error('The server could not verify your staff access. Contact the administrator.');
        }
        // Force refresh so custom claims (staff, role, sessionVersion) are immediately present for Firestore rules.
        await user.getIdToken(true);
        this.state.sessionValidated = true;
        const session = this._recordSession(response, { persist });
        window.dispatchEvent(new CustomEvent('esh-firebase-auth-changed', { detail: { user } }));
        this.testConnection().catch(() => {});
        return session;
      } catch (err) {
        this.state.sessionValidated = false;
        sessionStorage.removeItem('hps-auth');
        sessionStorage.removeItem('hps-user');
        localStorage.removeItem('hps-auth');
        localStorage.removeItem('hps-user');
        if (user) await this.auth.signOut().catch(() => {});
        if (err.code) throw new Error(this.formatAuthError(err));
        throw err;
      } finally {
        this.authFlowInProgress = false;
      }
    },

    /** Create a Firebase identity and submit it for administrator approval. */
    staffSignUp: async function ({ name, role, email, password }) {
      await this.ensureReady();
      const cleanName = (name || '').trim();
      const cleanRole = (role || '').trim().toLowerCase();
      const cleanEmail = (email || '').trim().toLowerCase();
      if (cleanName.length < 2) throw new Error('Enter your full name.');
      if (!['admin', 'doctor', 'receptionist', 'labtech'].includes(cleanRole))
        throw new Error('Select a valid requested role.');
      if (!cleanEmail.includes('@')) throw new Error('Enter a valid email address.');
      validateStrongPassword(password);

      this.signupInProgress = true;
      let credential;
      let result = { status: 'pending', email: cleanEmail };
      try {
        credential = await this.auth.createUserWithEmailAndPassword(cleanEmail, password);
        await credential.user.updateProfile({ displayName: cleanName });
        result = Object.assign(
          result,
          await trustedApiRequest(
            '/api/staff/signup',
            'POST',
            { name: cleanName, requestedRole: cleanRole },
            credential.user
          )
        );
        try {
          await credential.user.sendEmailVerification();
        } catch (verificationError) {
          result.verificationWarning = this.formatAuthError(verificationError);
        }
      } catch (err) {
        const friendly = err.code ? this.formatAuthError(err) : err.message || 'Registration failed.';
        if (!credential) throw new Error(friendly);
        try {
          await credential.user.delete();
        } catch (cleanupError) {
          console.error('[Staff Signup] Could not remove the incomplete Firebase account:', cleanupError);
          await this.auth.signOut();
          throw new Error(
            `${friendly} The incomplete account could not be removed; contact the administrator before trying again.`
          );
        }
        throw new Error(friendly);
      } finally {
        this.signupInProgress = false;
      }
      await this.auth.signOut();
      return result;
    },

    resendEmailVerification: async function (email, password) {
      await this.ensureReady();
      const cleanEmail = (email || '').trim().toLowerCase();
      if (!cleanEmail.includes('@') || !password)
        throw new Error('Enter your staff email and password to resend verification.');
      this.authFlowInProgress = true;
      try {
        const credential = await this.auth.signInWithEmailAndPassword(cleanEmail, password);
        if (credential.user.emailVerified) {
          await this.auth.signOut();
          return { alreadyVerified: true };
        }
        await credential.user.sendEmailVerification();
        await this.auth.signOut();
        return { sent: true };
      } catch (err) {
        if (this.auth.currentUser) await this.auth.signOut().catch(() => {});
        if (err.code) throw new Error(this.formatAuthError(err));
        throw err;
      } finally {
        this.authFlowInProgress = false;
      }
    },

    getPendingStaff: function () {
      return trustedApiRequest('/api/staff/pending');
    },

    approveStaff: function (uid, role) {
      return trustedApiRequest('/api/staff/approve', 'POST', { uid, role });
    },

    rejectStaff: function (uid) {
      return trustedApiRequest('/api/staff/reject', 'POST', { uid });
    },

    createAdminInvitation: function () {
      return trustedApiRequest('/api/admin/invitation', 'POST', {});
    },

    adminRegister: async function ({ name, email, password, inviteToken }) {
      await this.ensureReady();
      const cleanName = (name || '').trim();
      const cleanEmail = (email || '').trim().toLowerCase();
      const cleanToken = (inviteToken || '').trim();
      if (cleanName.length < 2) throw new Error('Enter your full name.');
      if (!cleanEmail.includes('@')) throw new Error('Enter a valid email address.');
      validateStrongPassword(password);

      this.signupInProgress = true;
      let credential;
      let result = { status: 'pending', email: cleanEmail };
      try {
        credential = await this.auth.createUserWithEmailAndPassword(cleanEmail, password);
        await credential.user.updateProfile({ displayName: cleanName });
        result = Object.assign(
          result,
          await trustedApiRequest(
            '/api/admin/register',
            'POST',
            {
              name: cleanName,
              inviteToken: cleanToken
            },
            credential.user
          )
        );

        if (result.status === 'active') {
          await credential.user.getIdToken(true);
          const session = await trustedApiRequest('/api/auth/session', 'POST', {}, credential.user);
          await credential.user.getIdToken(true);
          this.state.sessionValidated = true;
          this._recordSession(session, { persist: true });
          window.dispatchEvent(
            new CustomEvent('esh-firebase-auth-changed', { detail: { user: credential.user } })
          );
          this.testConnection().catch(() => {});
          return result;
        }

        try {
          await credential.user.sendEmailVerification();
        } catch (verificationError) {
          result.verificationWarning = this.formatAuthError(verificationError);
        }
      } catch (err) {
        const friendly = err.code ? this.formatAuthError(err) : err.message || 'Admin registration failed.';
        if (!credential) throw new Error(friendly);
        try {
          await credential.user.delete();
        } catch (cleanupError) {
          console.error('[Admin Register] Could not remove incomplete Firebase account:', cleanupError);
          await this.auth.signOut().catch(() => {});
        }
        throw new Error(friendly);
      } finally {
        this.signupInProgress = false;
      }
      await this.auth.signOut();
      return result;
    },

    createPatientInvitation: function (mrn) {
      return trustedApiRequest('/api/patient/invitation', 'POST', { mrn });
    },

    provisionPatientPortal: function (mrn, email, password) {
      return trustedApiRequest('/api/patient/portal/provision', 'POST', { mrn, email, password });
    },

    revokePatientPortal: function (mrn) {
      return trustedApiRequest('/api/patient/portal/revoke', 'POST', { mrn });
    },

    signOut: async function () {
      const user = this.auth?.currentUser;
      if (!user) return;
      try {
        void trustedApiRequest('/api/auth/logout', 'POST', {}, user).catch((err) => {
          console.warn('[Auth] Server sign-out cleanup could not complete:', err.message);
        });
      } finally {
        this.state.sessionValidated = false;
        await Promise.race([this.auth.signOut(), new Promise((resolve) => setTimeout(resolve, 1200))]);
      }
    },

    /**
     * 3. FORGOT PASSWORD — Send password reset link via Firebase Auth
     */
    sendPasswordReset: async function (email) {
      await this.ensureReady();
      const cleanEmail = (email || '').trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('Please enter a valid email address.');
      }
      try {
        await this.auth.sendPasswordResetEmail(cleanEmail);
        return { success: true, email: cleanEmail };
      } catch (err) {
        throw new Error(this.formatAuthError(err));
      }
    },

    /**
     * Backward-compatible login method (delegates to staffLogin).
     */
    login: async function (identifier, password) {
      return this.staffLogin(identifier, password);
    },

    _recordSession: function (account, options) {
      const roleLabels = {
        admin: 'Administrator',
        doctor: 'Doctor',
        receptionist: 'Receptionist',
        labtech: 'Lab Technician',
        patient: 'Patient'
      };

      const persist = !(options && options.persist === false);
      const rawStaffId = account.staffId || account.id || '';
      const cleanStaffId = /^PENDING-/i.test(String(rawStaffId)) ? '' : String(rawStaffId);
      const sessionObj = {
        name: account.name,
        role: account.role,
        roleLabel: account.roleLabel || roleLabels[account.role] || account.role,
        id: cleanStaffId,
        staffId: cleanStaffId,
        dept: account.dept || 'General',
        email: account.email
      };

      sessionStorage.setItem('hps-auth', '1');
      sessionStorage.setItem('hps-user', JSON.stringify(sessionObj));
      if (persist) {
        localStorage.setItem('hps-auth', '1');
        localStorage.setItem('hps-user', JSON.stringify(sessionObj));
      } else {
        localStorage.removeItem('hps-auth');
        localStorage.removeItem('hps-user');
      }
      return sessionObj;
    },

    /**
     * Signs out from Firebase and clears session.
     */
    logout: async function () {
      if (this.auth) {
        try {
          await this.auth.signOut();
        } catch (signOutError) {
          console.error('[Auth] Could not clear the failed Firebase session:', signOutError);
        }
      }
      sessionStorage.removeItem('hps-auth');
      sessionStorage.removeItem('hps-user');
      localStorage.removeItem('hps-auth');
      localStorage.removeItem('hps-user');
      location.href = 'index.html';
    },

    /**
     * Staff Collection Operations
     */
    Staff: {
      getAll: async function () {
        await ESH_Firebase.assertStaffAccess('admin');
        try {
          const snap = await withPromiseTimeout(
            ESH_Firebase.db.collection('staff').get(),
            12000,
            'Loading staff directory from Firestore timed out.'
          );
          const records = new Map();
          snap.forEach((doc) => {
            const raw = withoutPassword(Object.assign({ _docId: doc.id }, doc.data()));
            raw.id = raw.id || raw.staffId || doc.id;
            raw.staffId = raw.staffId || raw.id;
            const key = String(raw.email || raw.id || doc.id)
              .trim()
              .toLowerCase();
            const current = records.get(key);
            if (!current || (raw.uid && doc.id === raw.uid)) records.set(key, raw);
          });
          const list = Array.from(records.values()).filter(
            (record) => record.status !== 'pending' && record.status !== 'rejected'
          );
          ESH_Firebase._markOnline();
          localStorage.setItem('hps-staff', JSON.stringify(list));
          return list;
        } catch (e) {
          console.error('[Staff] Firestore read failed:', e);
          throw e;
        }
      },

      save: async function (staffMember) {
        await ESH_Firebase.assertStaffAccess('admin');
        const safeMember = withoutPassword(staffMember);
        const saved = await trustedApiRequest('/api/staff/save', 'POST', {
          id: safeMember.id || '',
          uid: safeMember.uid || '',
          documentId: safeMember._docId || '',
          name: safeMember.name,
          role: safeMember.role,
          dept: safeMember.dept,
          email: safeMember.email,
          status: safeMember.status,
          password: staffMember.password || ''
        });
        await ESH_Firebase.logAudit(
          safeMember.uid || safeMember._docId ? 'UPDATE_STAFF' : 'CREATE_STAFF',
          'Staff Directory',
          `Staff record ${saved.name} (${saved.id}) saved.`
        );
        return saved;
      },

      delete: async function (id, recordHint) {
        await ESH_Firebase.assertStaffAccess('admin');
        const current = await this.getAll();
        const existing =
          current.find((s) => s.id === id || s.staffId === id || s._docId === id) || recordHint;
        if (!existing) throw new Error('Staff member was not found.');

        const resolvedId = existing.id || existing.staffId || existing._docId || id;
        await trustedApiRequest('/api/staff/delete', 'POST', {
          staffId: resolvedId,
          uid: existing.uid || null,
          documentId: existing._docId || null,
          email: existing.email || ''
        });
        const remaining = current.filter(
          (s) => s.id !== resolvedId && s.staffId !== resolvedId && s._docId !== existing._docId
        );
        localStorage.setItem('hps-staff', JSON.stringify(remaining));
        await ESH_Firebase.logAudit(
          'DELETE_STAFF',
          'Staff Directory',
          `Deleted staff account ${existing.name || resolvedId} (${resolvedId}).`
        ).catch(() => {});
        return true;
      }
    },

    /**
     * Patient Collection Operations
     */
    Patients: {
      getAll: async function () {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor', 'receptionist']);
        try {
          const snap = await withPromiseTimeout(
            ESH_Firebase.db.collection('patients').get(),
            12000,
            'Loading patient directory from Firestore timed out.'
          );
          const list = [];
          snap.forEach((doc) => {
            const patient = Object.assign({ _docId: doc.id }, doc.data());
            delete patient.accessCode;
            list.push(patient);
          });
          list.sort((a, b) =>
            String(b.admissionDate || b.createdAt || '').localeCompare(
              String(a.admissionDate || a.createdAt || '')
            )
          );
          ESH_Firebase._markOnline();
          localStorage.setItem('esh_patients_cache', JSON.stringify(list));
          return list;
        } catch (e) {
          console.error('[Patients] Firestore fetch failed:', e);
          throw e;
        }
      },

      register: async function (patient) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor', 'receptionist']);
        if (!patient.name) throw new Error('Patient name is required.');
        if (!patient.mrn) {
          const randArr = new Uint32Array(1);
          crypto.getRandomValues(randArr);
          patient.mrn = 'MRN-' + (10000 + (randArr[0] % 90000));
        }
        patient.patientId = patient.mrn;
        if (typeof patient.email === 'string') {
          patient.email = patient.email.trim().toLowerCase();
        }
        delete patient.accessCode;
        patient.createdAt = new Date().toISOString();
        patient.status = patient.status || 'Active';

        try {
          await withPromiseTimeout(
            ESH_Firebase.db.collection('patients').doc(patient.mrn).set(patient),
            12000,
            'Saving patient record to Firestore timed out.'
          );
          ESH_Firebase._markOnline();
          await ESH_Firebase.logAudit(
            'REGISTER_PATIENT',
            'Patient Intake',
            `New patient registered: ${patient.name} (${patient.mrn}).`,
            patient.mrn
          );
        } catch (e) {
          console.error('[Patients] Firestore save error:', e);
          throw e;
        }
        const all = readArrayCache('esh_patients_cache', []);
        all.unshift(patient);
        localStorage.setItem('esh_patients_cache', JSON.stringify(all));
        return patient;
      },

      create: async function (patient) {
        return this.register(patient);
      },

      update: async function (mrn, updates) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor', 'receptionist']);
        if (!mrn) throw new Error('Patient MRN is required.');
        const patients = await this.getAll();
        const index = patients.findIndex((patient) => patient.mrn === mrn);
        if (index === -1) throw new Error(`Patient ${mrn} was not found.`);

        const current = patients[index];
        const safeUpdates = Object.assign({}, updates);
        if (typeof safeUpdates.email === 'string') {
          safeUpdates.email = safeUpdates.email.trim().toLowerCase();
        }
        delete safeUpdates.portalUid;
        delete safeUpdates.portalAccess;
        delete safeUpdates.portalInvitationHash;
        delete safeUpdates.portalInvitationExpiresAt;

        const docId = current._docId || mrn;
        await withPromiseTimeout(
          ESH_Firebase.db
            .collection('patients')
            .doc(docId)
            .set(Object.assign({}, safeUpdates, { accessCode: firebase.firestore.FieldValue.delete() }), {
              merge: true
            }),
          12000,
          'Updating patient record in Firestore timed out.'
        );
        ESH_Firebase._markOnline();

        const updated = Object.assign({}, current, safeUpdates);
        patients[index] = updated;
        localStorage.setItem('esh_patients_cache', JSON.stringify(patients));
        await ESH_Firebase.logAudit(
          'UPDATE_PATIENT',
          'Patient Directory',
          `Updated patient ${updated.name || mrn} (${mrn}).`,
          mrn
        );
        return updated;
      },

      delete: async function (mrn) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor', 'receptionist']);
        if (!mrn) throw new Error('Patient MRN is required.');
        const patients = await this.getAll();
        const patient = patients.find((item) => item.mrn === mrn || item._docId === mrn);
        if (!patient) throw new Error(`Patient ${mrn} was not found.`);

        await withPromiseTimeout(
          ESH_Firebase.db
            .collection('patients')
            .doc(patient._docId || mrn)
            .delete(),
          12000,
          'Deleting patient record from Firestore timed out.'
        );
        ESH_Firebase._markOnline();
        await ESH_Firebase.logAudit(
          'DELETE_PATIENT',
          'Patient Directory',
          `Deleted patient ${patient.name || mrn} (${patient.mrn || mrn}).`,
          patient.mrn || mrn
        );
        localStorage.setItem(
          'esh_patients_cache',
          JSON.stringify(
            patients.filter((item) => item.mrn !== patient.mrn && item._docId !== patient._docId)
          )
        );
      },

      search: async function (query) {
        const q = (query || '').toLowerCase().trim();
        const all = await this.getAll();
        if (!q) return all;
        return all.filter(
          (p) =>
            (p.name && p.name.toLowerCase().includes(q)) ||
            (p.mrn && p.mrn.toLowerCase().includes(q)) ||
            (p.phone && p.phone.includes(q)) ||
            (p.doctor && p.doctor.toLowerCase().includes(q)) ||
            (p.condition && p.condition.toLowerCase().includes(q)) ||
            (p.department && p.department.toLowerCase().includes(q))
        );
      }
    },

    /**
     * Appointments Collection Operations
     */
    Appointments: {
      getAll: async function () {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor', 'receptionist']);
        try {
          const snap = await withPromiseTimeout(
            ESH_Firebase.db.collection('appointments').get(),
            12000,
            'Loading appointments from Firestore timed out.'
          );
          const list = [];
          snap.forEach((doc) => list.push(Object.assign({ _docId: doc.id }, doc.data())));
          list.sort((a, b) =>
            String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || ''))
          );
          ESH_Firebase._markOnline();
          localStorage.setItem('esh_appointments_cache', JSON.stringify(list));
          return list;
        } catch (e) {
          console.error('[Appointments] Firestore read failed:', e);
          throw e;
        }
      },

      create: async function (apt) {
        await ESH_Firebase.assertStaffAccess(['admin', 'receptionist']);
        apt.id = apt.id || 'APT-' + Math.floor(100 + Math.random() * 900);
        apt.createdAt = new Date().toISOString();

        try {
          await withPromiseTimeout(
            ESH_Firebase.db.collection('appointments').doc(apt.id).set(apt),
            12000,
            'Booking appointment in Firestore timed out.'
          );
          ESH_Firebase._markOnline();
          await ESH_Firebase.logAudit(
            'CREATE_APPOINTMENT',
            'Scheduling',
            `Appointment ${apt.id} booked for ${apt.patientName}.`,
            apt.mrn
          );
        } catch (e) {
          console.error('[Appointments] Firestore save error:', e);
          throw e;
        }

        const all = readArrayCache('esh_appointments_cache', []);
        all.unshift(apt);
        localStorage.setItem('esh_appointments_cache', JSON.stringify(all));
        return apt;
      },

      updateStatus: async function (id, status) {
        await ESH_Firebase.assertStaffAccess(['admin', 'receptionist']);
        if (!id || !status) throw new Error('Appointment ID and status are required.');
        const all = await this.getAll().catch(() => readArrayCache('esh_appointments_cache', []));
        const target = all.find((apt) => apt.id === id || apt._docId === id);
        const docId = target?._docId || id;

        await withPromiseTimeout(
          ESH_Firebase.db.collection('appointments').doc(docId).update({ status }),
          12000,
          'Updating appointment status in Firestore timed out.'
        );
        ESH_Firebase._markOnline();
        await ESH_Firebase.logAudit('UPDATE_APPOINTMENT', 'Check-In', `Appointment ${id} marked ${status}.`);

        if (target) {
          target.status = status;
          localStorage.setItem('esh_appointments_cache', JSON.stringify(all));
        }
        return true;
      },

      delete: async function (id) {
        await ESH_Firebase.assertStaffAccess(['admin', 'receptionist']);
        if (!id) throw new Error('Appointment ID is required.');
        const all = await this.getAll().catch(() => readArrayCache('esh_appointments_cache', []));
        const target = all.find((apt) => apt.id === id || apt._docId === id);
        const docId = target?._docId || id;

        await withPromiseTimeout(
          ESH_Firebase.db.collection('appointments').doc(docId).delete(),
          12000,
          'Deleting appointment from Firestore timed out.'
        );
        ESH_Firebase._markOnline();
        await ESH_Firebase.logAudit('DELETE_APPOINTMENT', 'Scheduling', `Deleted appointment ${id}.`).catch(
          () => {}
        );
        localStorage.setItem(
          'esh_appointments_cache',
          JSON.stringify(all.filter((apt) => apt.id !== id && apt._docId !== docId))
        );
        return true;
      }
    },

    /**
     * Departments
     */
    Departments: {
      getAll: async function () {
        await ESH_Firebase.assertStaffAccess();
        try {
          const snap = await withPromiseTimeout(
            ESH_Firebase.db.collection('departments').get(),
            12000,
            'Loading departments from Firestore timed out.'
          );
          const list = [];
          snap.forEach((doc) => list.push(Object.assign({ _docId: doc.id }, doc.data())));
          ESH_Firebase._markOnline();
          localStorage.setItem('esh_departments_cache', JSON.stringify(list));
          return list;
        } catch (e) {
          console.error('[Departments] Firestore read failed:', e);
          throw e;
        }
      },

      save: async function (dept) {
        await ESH_Firebase.assertStaffAccess('admin');
        if (!dept || !dept.name) throw new Error('Department name is required.');
        const cleanCode =
          (dept.code || dept.name.slice(0, 4)).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'DEPT';
        const id = dept.id || `DEP-${cleanCode}`;
        const record = {
          id,
          name: dept.name.trim(),
          code: cleanCode,
          head: (dept.head || 'Unassigned').trim(),
          wardCount: Number(dept.wardCount) || 1,
          staffCount: Number(dept.staffCount) || 0,
          capacity: Number(dept.capacity) || 20,
          occupied: Number(dept.occupied) || 0
        };
        await withPromiseTimeout(
          ESH_Firebase.db.collection('departments').doc(id).set(record, { merge: true }),
          12000,
          'Saving department in Firestore timed out.'
        );
        ESH_Firebase._markOnline();
        await ESH_Firebase.logAudit(
          'SAVE_DEPARTMENT',
          'Departments',
          `Saved department ${record.name} (${id}).`
        ).catch(() => {});
        return Object.assign({ _docId: id }, record);
      },

      delete: async function (id) {
        await ESH_Firebase.assertStaffAccess('admin');
        if (!id) throw new Error('Department ID is required.');
        await withPromiseTimeout(
          ESH_Firebase.db.collection('departments').doc(id).delete(),
          12000,
          'Deleting department from Firestore timed out.'
        );
        ESH_Firebase._markOnline();
        await ESH_Firebase.logAudit('DELETE_DEPARTMENT', 'Departments', `Deleted department ${id}.`).catch(
          () => {}
        );
        return true;
      }
    },

    /**
     * Prescriptions Operations
     */
    Prescriptions: {
      getAll: async function () {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor']);
        try {
          const snap = await withPromiseTimeout(
            ESH_Firebase.db.collection('prescriptions').get(),
            12000,
            'Loading prescriptions from Firestore timed out.'
          );
          const list = [];
          snap.forEach((doc) => list.push(Object.assign({ _docId: doc.id }, doc.data())));
          list.sort((a, b) =>
            String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || ''))
          );
          ESH_Firebase._markOnline();
          localStorage.setItem('esh_prescriptions_cache', JSON.stringify(list));
          return list;
        } catch (e) {
          console.error('[Prescriptions] Firestore fetch failed:', e);
          throw e;
        }
      },

      create: async function (rx) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor']);
        if (!rx.patientName || !rx.medication) throw new Error('Patient and medication are required.');
        rx.id = rx.id || 'RX-' + Math.floor(500 + Math.random() * 500);
        rx.patientId = rx.patientId || rx.mrn;
        rx.mrn = rx.mrn || rx.patientId;
        rx.date = rx.date || new Date().toISOString().split('T')[0];
        rx.status = rx.status || 'Active';

        try {
          await withPromiseTimeout(
            ESH_Firebase.db.collection('prescriptions').doc(rx.id).set(rx),
            12000,
            'Saving prescription to Firestore timed out.'
          );
          ESH_Firebase._markOnline();
          await ESH_Firebase.logAudit(
            'CREATE_PRESCRIPTION',
            'Prescriptions',
            `Issued ${rx.medication} for ${rx.patientName} (${rx.id})`,
            rx.mrn
          );
        } catch (e) {
          console.error('[Prescriptions] Firestore save error:', e);
          throw e;
        }

        const all = readArrayCache('esh_prescriptions_cache', []);
        all.unshift(rx);
        localStorage.setItem('esh_prescriptions_cache', JSON.stringify(all));
        return rx;
      },

      discontinue: async function (id) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor']);
        try {
          await withPromiseTimeout(
            ESH_Firebase.db.collection('prescriptions').doc(id).update({ status: 'Discontinued' }),
            12000,
            'Updating prescription in Firestore timed out.'
          );
          ESH_Firebase._markOnline();
          await ESH_Firebase.logAudit(
            'DISCONTINUE_PRESCRIPTION',
            'Prescriptions',
            `Discontinued prescription ${id}`
          );
        } catch (e) {
          console.error('[Prescriptions] Firestore update error:', e);
          throw e;
        }

        const all = readArrayCache('esh_prescriptions_cache', []);
        const item = all.find((r) => r.id === id);
        if (item) {
          item.status = 'Discontinued';
          localStorage.setItem('esh_prescriptions_cache', JSON.stringify(all));
        }
        return true;
      },

      delete: async function (id) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor']);
        if (!id) throw new Error('Prescription ID is required.');
        await withPromiseTimeout(
          ESH_Firebase.db.collection('prescriptions').doc(id).delete(),
          12000,
          'Deleting prescription from Firestore timed out.'
        );
        ESH_Firebase._markOnline();
        await ESH_Firebase.logAudit(
          'DELETE_PRESCRIPTION',
          'Prescriptions',
          `Deleted prescription ${id}.`
        ).catch(() => {});
        const all = readArrayCache('esh_prescriptions_cache', []);
        localStorage.setItem(
          'esh_prescriptions_cache',
          JSON.stringify(all.filter((r) => r.id !== id && r._docId !== id))
        );
        return true;
      }
    },

    /**
     * Diagnoses Operations
     */
    Diagnoses: {
      getAll: async function () {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor']);
        try {
          const snap = await withPromiseTimeout(
            ESH_Firebase.db.collection('diagnoses').get(),
            12000,
            'Loading diagnoses from Firestore timed out.'
          );
          const list = [];
          snap.forEach((doc) => list.push(Object.assign({ _docId: doc.id }, doc.data())));
          list.sort((a, b) =>
            String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || ''))
          );
          ESH_Firebase._markOnline();
          localStorage.setItem('esh_diagnoses_cache', JSON.stringify(list));
          return list;
        } catch (e) {
          console.error('[Diagnoses] Firestore read failed:', e);
          throw e;
        }
      },

      create: async function (diag) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor']);
        if (!diag.patientName || !diag.condition) throw new Error('Patient and condition are required.');
        diag.id = diag.id || 'DIA-' + Math.floor(300 + Math.random() * 700);
        diag.patientId = diag.patientId || diag.mrn;
        diag.mrn = diag.mrn || diag.patientId;
        diag.date = diag.date || new Date().toISOString().split('T')[0];

        try {
          await withPromiseTimeout(
            ESH_Firebase.db.collection('diagnoses').doc(diag.id).set(diag),
            12000,
            'Saving diagnosis to Firestore timed out.'
          );
          ESH_Firebase._markOnline();
          await ESH_Firebase.logAudit(
            'RECORD_DIAGNOSIS',
            'Clinical Diagnosis',
            `Recorded ${diag.condition} (${diag.icdCode || 'ICD'}) for ${diag.patientName}`,
            diag.mrn
          );
        } catch (e) {
          console.error('[Diagnoses] Firestore save error:', e);
          throw e;
        }

        const all = readArrayCache('esh_diagnoses_cache', []);
        all.unshift(diag);
        localStorage.setItem('esh_diagnoses_cache', JSON.stringify(all));
        return diag;
      },

      delete: async function (id) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor']);
        if (!id) throw new Error('Diagnosis ID is required.');
        await withPromiseTimeout(
          ESH_Firebase.db.collection('diagnoses').doc(id).delete(),
          12000,
          'Deleting diagnosis from Firestore timed out.'
        );
        ESH_Firebase._markOnline();
        await ESH_Firebase.logAudit(
          'DELETE_DIAGNOSIS',
          'Clinical Diagnosis',
          `Deleted diagnosis ${id}.`
        ).catch(() => {});
        const all = readArrayCache('esh_diagnoses_cache', []);
        localStorage.setItem(
          'esh_diagnoses_cache',
          JSON.stringify(all.filter((d) => d.id !== id && d._docId !== id))
        );
        return true;
      }
    },

    /**
     * Lab Requests Operations
     */
    LabRequests: {
      getAll: async function () {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor', 'labtech']);
        try {
          const snap = await withPromiseTimeout(
            ESH_Firebase.db.collection('lab_requests').get(),
            12000,
            'Loading lab requests from Firestore timed out.'
          );
          const list = [];
          snap.forEach((doc) => list.push(Object.assign({ _docId: doc.id }, doc.data())));
          list.sort((a, b) =>
            String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || ''))
          );
          ESH_Firebase._markOnline();
          localStorage.setItem('esh_lab_requests_cache', JSON.stringify(list));
          return list;
        } catch (e) {
          console.error('[Lab Requests] Firestore read failed:', e);
          throw e;
        }
      },

      create: async function (req) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor']);
        if (!req.patientName || !req.testName) throw new Error('Patient and test name are required.');
        req.id = req.id || 'LAB-' + Math.floor(700 + Math.random() * 300);
        req.patientId = req.patientId || req.mrn;
        req.mrn = req.mrn || req.patientId;
        req.date = req.date || new Date().toISOString().split('T')[0];
        req.status = req.status || 'Ordered';

        try {
          await withPromiseTimeout(
            ESH_Firebase.db.collection('lab_requests').doc(req.id).set(req),
            12000,
            'Submitting lab requisition to Firestore timed out.'
          );
          ESH_Firebase._markOnline();
          await ESH_Firebase.logAudit(
            'ORDER_LAB_TEST',
            'Lab Requests',
            `Ordered test ${req.testName} (${req.urgency || 'Routine'}) for ${req.patientName}`,
            req.mrn
          );
        } catch (e) {
          console.error('[Lab Requests] Firestore save error:', e);
          throw e;
        }

        const all = readArrayCache('esh_lab_requests_cache', []);
        all.unshift(req);
        localStorage.setItem('esh_lab_requests_cache', JSON.stringify(all));
        return req;
      },

      updateStatus: async function (id, status, extra) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor', 'labtech']);
        try {
          const patch = Object.assign({ status }, extra || {});
          await withPromiseTimeout(
            ESH_Firebase.db.collection('lab_requests').doc(id).set(patch, { merge: true }),
            12000,
            'Updating lab request status in Firestore timed out.'
          );
          ESH_Firebase._markOnline();
          await ESH_Firebase.logAudit(
            'UPDATE_LAB_STATUS',
            'Lab Requests',
            `Updated lab request ${id} to ${status}`
          );
        } catch (e) {
          console.error('[Lab Requests] Firestore update error:', e);
          throw e;
        }

        const all = readArrayCache('esh_lab_requests_cache', []);
        const item = all.find((r) => r.id === id);
        if (item) {
          item.status = status;
          localStorage.setItem('esh_lab_requests_cache', JSON.stringify(all));
        }
        return true;
      },

      delete: async function (id) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor']);
        if (!id) throw new Error('Lab request ID is required.');
        await withPromiseTimeout(
          ESH_Firebase.db.collection('lab_requests').doc(id).delete(),
          12000,
          'Deleting lab request from Firestore timed out.'
        );
        ESH_Firebase._markOnline();
        await ESH_Firebase.logAudit('DELETE_LAB_REQUEST', 'Lab Requests', `Deleted lab request ${id}.`).catch(
          () => {}
        );
        const all = readArrayCache('esh_lab_requests_cache', []);
        localStorage.setItem(
          'esh_lab_requests_cache',
          JSON.stringify(all.filter((r) => r.id !== id && r._docId !== id))
        );
        return true;
      }
    },

    /**
     * Medical Reports Operations
     */
    Reports: {
      getAll: async function () {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor']);
        try {
          const [primarySnap, legacySnap] = await withPromiseTimeout(
            Promise.all([
              ESH_Firebase.db.collection('reports').get(),
              ESH_Firebase.db.collection('medical_reports').get()
            ]),
            12000,
            'Loading clinical reports from Firestore timed out.'
          );
          const byId = new Map();
          const normalize = (doc) => {
            const data = doc.data() || {};
            const id = data.id || doc.id;
            const summary = data.summary || data.findings || '';
            return Object.assign({ _docId: doc.id }, data, {
              id,
              title: data.title || data.type || 'Clinical Report',
              summary,
              findings: data.findings || summary
            });
          };
          legacySnap.forEach((doc) => {
            const item = normalize(doc);
            byId.set(item.id, item);
          });
          primarySnap.forEach((doc) => {
            const item = normalize(doc);
            byId.set(item.id, item);
          });
          const list = Array.from(byId.values()).sort((a, b) =>
            String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || ''))
          );
          ESH_Firebase._markOnline();
          localStorage.setItem('esh_reports_cache', JSON.stringify(list));
          return list;
        } catch (e) {
          console.error('[Reports] Firestore read failed:', e);
          throw e;
        }
      },

      create: async function (rep) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor']);
        if (!rep.patientName || !(rep.title || rep.type))
          throw new Error('Patient and report details are required.');
        rep.id = rep.id || 'REP-' + Math.floor(200 + Math.random() * 800);
        rep.patientId = rep.patientId || rep.mrn;
        rep.mrn = rep.mrn || rep.patientId;
        rep.title = rep.title || rep.type;
        rep.summary = rep.summary || rep.findings || '';
        rep.findings = rep.findings || rep.summary || '';
        rep.date = rep.date || new Date().toISOString().split('T')[0];
        rep.status = rep.status || 'Finalized';

        try {
          await withPromiseTimeout(
            Promise.all([
              ESH_Firebase.db.collection('reports').doc(rep.id).set(rep),
              ESH_Firebase.db.collection('medical_reports').doc(rep.id).set(rep)
            ]),
            12000,
            'Saving medical report to Firestore timed out.'
          );
          ESH_Firebase._markOnline();
          await ESH_Firebase.logAudit(
            'GENERATE_REPORT',
            'Medical Reports',
            `Generated report ${rep.title} for ${rep.patientName} (${rep.id})`,
            rep.mrn
          );
        } catch (e) {
          console.error('[Reports] Firestore save error:', e);
          throw e;
        }

        const all = readArrayCache('esh_reports_cache', []);
        all.unshift(rep);
        localStorage.setItem('esh_reports_cache', JSON.stringify(all));
        return rep;
      },

      delete: async function (id) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor']);
        if (!id) throw new Error('Report ID is required.');
        await withPromiseTimeout(
          Promise.all([
            ESH_Firebase.db.collection('reports').doc(id).delete(),
            ESH_Firebase.db.collection('medical_reports').doc(id).delete()
          ]),
          12000,
          'Deleting medical report from Firestore timed out.'
        );
        ESH_Firebase._markOnline();
        await ESH_Firebase.logAudit('DELETE_REPORT', 'Medical Reports', `Deleted report ${id}.`).catch(
          () => {}
        );
        const all = readArrayCache('esh_reports_cache', []);
        localStorage.setItem(
          'esh_reports_cache',
          JSON.stringify(all.filter((r) => r.id !== id && r._docId !== id))
        );
        return true;
      }
    },

    /**
     * Encounter Notes Operations (Medical History Timeline)
     */
    EncounterNotes: {
      getByPatient: async function (mrn) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor']);
        if (!mrn) return [];
        const snap = await withPromiseTimeout(
          ESH_Firebase.db.collection('encounter_notes').where('mrn', '==', mrn).get(),
          12000,
          'Loading encounter notes from Firestore timed out.'
        );
        const list = [];
        snap.forEach((doc) => list.push(Object.assign({ id: doc.id }, doc.data())));
        list.sort((a, b) =>
          String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || ''))
        );
        ESH_Firebase._markOnline();
        return list;
      },

      create: async function (note) {
        await ESH_Firebase.assertStaffAccess(['admin', 'doctor']);
        if (!note.mrn || !note.title || !note.content)
          throw new Error('Patient, title, and clinical note are required.');
        const id = note.id || `NOTE-${Date.now()}`;
        const record = Object.assign({}, note, {
          id,
          patientId: note.mrn,
          createdAt: new Date().toISOString(),
          actorUid: ESH_Firebase.auth.currentUser.uid
        });
        await withPromiseTimeout(
          ESH_Firebase.db.collection('encounter_notes').doc(id).set(record),
          12000,
          'Saving encounter note to Firestore timed out.'
        );
        ESH_Firebase._markOnline();
        await ESH_Firebase.logAudit(
          'ADD_ENCOUNTER_NOTE',
          'Medical History',
          `Added encounter note "${record.title}" for ${record.mrn}`,
          record.mrn
        );
        return record;
      }
    },

    /**
     * Per-user AI Search History Operations
     */
    AIHistory: {
      getAll: async function () {
        await ESH_Firebase.assertStaffAccess();
        const uid = ESH_Firebase.auth.currentUser.uid;
        const snap = await withPromiseTimeout(
          ESH_Firebase.db.collection('ai_search_history').where('uid', '==', uid).get(),
          12000,
          'Loading lookup history from Firestore timed out.'
        );
        const list = [];
        snap.forEach((doc) => list.push(Object.assign({ id: doc.id }, doc.data())));
        list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        return list.slice(0, 8);
      },

      add: async function (entry) {
        await ESH_Firebase.assertStaffAccess();
        const uid = ESH_Firebase.auth.currentUser.uid;
        const id = `AIH-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const record = Object.assign({}, entry, {
          id,
          uid,
          createdAt: new Date().toISOString()
        });
        await ESH_Firebase.db.collection('ai_search_history').doc(id).set(record);
        return record;
      },

      clear: async function () {
        await ESH_Firebase.assertStaffAccess();
        const uid = ESH_Firebase.auth.currentUser.uid;
        const snap = await ESH_Firebase.db.collection('ai_search_history').where('uid', '==', uid).get();
        const batch = ESH_Firebase.db.batch();
        snap.forEach((doc) => batch.delete(doc.ref));
        if (!snap.empty) await batch.commit();
      }
    },

    AuditLogs: {
      getRecent: async function (limitCount = 50) {
        await ESH_Firebase.assertStaffAccess('admin');
        try {
          const snap = await withPromiseTimeout(
            ESH_Firebase.db
              .collection('audit_logs')
              .orderBy('timestamp', 'desc')
              .limit(Number(limitCount) || 50)
              .get(),
            12000,
            'Audit trail query timed out. Confirm your network connection and deployed Firestore rules.'
          );
          const logs = [];
          snap.forEach((doc) => logs.push(doc.data()));
          ESH_Firebase._markOnline();
          localStorage.setItem('esh_audit_logs', JSON.stringify(logs));
          return logs;
        } catch (e) {
          console.error('[AuditLogs] Firestore read failed:', e);
          throw e;
        }
      }
    },

    /**
     * Audit Log writer (Create / Update / Delete / Record View)
     */
    _recentViewLogs: new Map(),

    logAudit: async function (action, module, details, targetMrn) {
      await this.assertStaffAccess();
      const user = this.auth.currentUser;
      const token = await user.getIdTokenResult();
      const logEntry = {
        action: String(action || 'ACTIVITY').slice(0, 64),
        module: String(module || 'System').slice(0, 120),
        details: String(details || '').slice(0, 2000),
        actorUid: user.uid,
        actorName: user.displayName || 'Staff member',
        actorRole: token.claims.role,
        timestamp: new Date().toISOString()
      };
      if (targetMrn && typeof targetMrn === 'string' && targetMrn.trim()) {
        logEntry.targetMrn = targetMrn.trim().slice(0, 64);
      }

      try {
        await withPromiseTimeout(
          this.db.collection('audit_logs').add(logEntry),
          10000,
          'Audit write timed out.'
        );
      } catch (e) {
        console.error('[Audit] Failed to write audit record:', e);
      }

      // Also append to local recent logs cache
      try {
        const arr = readArrayCache('esh_audit_logs', []);
        arr.unshift(logEntry);
        if (arr.length > 50) arr.pop();
        localStorage.setItem('esh_audit_logs', JSON.stringify(arr));
      } catch (e) {
        console.error('[Audit] Could not update local audit cache:', e);
      }
    },

    logRecordView: async function (module, targetMrn, details) {
      const key = `${module || ''}:${targetMrn || 'list'}`;
      const now = Date.now();
      const lastLogged = this._recentViewLogs.get(key) || 0;
      if (now - lastLogged < 10000) return;
      this._recentViewLogs.set(key, now);
      const action = `VIEW_${String(module || 'RECORD')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .slice(0, 48)}`;
      return this.logAudit(
        action,
        module || 'Patient Records',
        details || `Viewed record ${targetMrn || ''}`.trim(),
        targetMrn
      );
    },

    /**
     * One-Click Database Seeder for Firebase Firestore.
     * Populates all collections: patients, appointments, departments,
     * prescriptions, diagnoses, lab requests, and reports.
     */
    seedDatabase: async function (onProgress) {
      await this.assertStaffAccess('admin');
      const report = (step, total, msg) => {
        if (typeof onProgress === 'function') onProgress(step, total, msg);
      };

      const totalSteps = 5;
      report(1, totalSteps, 'Preparing Cloud Firestore database seeding…');

      const helperTimeout = (promise, ms = 15000) => {
        return Promise.race([
          promise,
          new Promise((_, reject) =>
            setTimeout(
              () =>
                reject(
                  new Error('Cloud Firestore write timed out. Check security rules in Firebase Console.')
                ),
              ms
            )
          )
        ]);
      };

      let firestoreSuccess = false;
      let cloudError = null;

      try {
        // Step 2: Seed Patients to Firestore
        report(2, totalSteps, 'Writing patient records to Cloud Firestore…');
        const batch1 = this.db.batch();
        SEED_PATIENTS_DATA.forEach((pat) => {
          batch1.set(this.db.collection('patients').doc(pat.mrn), pat, { merge: true });
        });
        await helperTimeout(batch1.commit());

        // Step 3: Seed Appointments & Departments
        report(3, totalSteps, 'Writing appointments and hospital departments…');
        const batch2 = this.db.batch();
        SEED_APPOINTMENTS_DATA.forEach((apt) => {
          batch2.set(this.db.collection('appointments').doc(apt.id), apt, { merge: true });
        });
        SEED_DEPARTMENTS_DATA.forEach((dept) => {
          batch2.set(this.db.collection('departments').doc(dept.id), dept, { merge: true });
        });
        await helperTimeout(batch2.commit());

        // Step 4: Seed Prescriptions, Diagnoses, Lab Requests & Reports
        report(4, totalSteps, 'Writing clinical prescriptions, diagnoses, lab requisitions, and reports…');
        const batch3 = this.db.batch();
        SEED_PRESCRIPTIONS_DATA.forEach((rx) => {
          batch3.set(this.db.collection('prescriptions').doc(rx.id), rx, { merge: true });
        });
        SEED_DIAGNOSES_DATA.forEach((d) => {
          batch3.set(this.db.collection('diagnoses').doc(d.id), d, { merge: true });
        });
        SEED_LAB_REQUESTS_DATA.forEach((lr) => {
          batch3.set(this.db.collection('lab_requests').doc(lr.id), lr, { merge: true });
        });
        SEED_REPORTS_DATA.forEach((rep) => {
          const fullRep = Object.assign({ summary: rep.findings || '' }, rep);
          batch3.set(this.db.collection('reports').doc(rep.id), fullRep, { merge: true });
          batch3.set(this.db.collection('medical_reports').doc(rep.id), fullRep, { merge: true });
        });
        await helperTimeout(batch3.commit());

        // Step 5: System Health doc
        report(5, totalSteps, 'Finalizing system health and initial audit trail…');
        await helperTimeout(
          this.db
            .collection('_system')
            .doc('health_check')
            .set(
              {
                seededAt: new Date().toISOString(),
                version: '1.0.0',
                projectId:
                  (window.ESH_FIREBASE_CONFIG ? window.ESH_FIREBASE_CONFIG.get().projectId : '') || '',
                app: 'MedIndex ES Hospital',
                status: 'online'
              },
              { merge: true }
            )
        );

        localStorage.setItem('esh_patients_cache', JSON.stringify(SEED_PATIENTS_DATA));
        localStorage.setItem('esh_appointments_cache', JSON.stringify(SEED_APPOINTMENTS_DATA));
        localStorage.setItem('esh_departments_cache', JSON.stringify(SEED_DEPARTMENTS_DATA));
        localStorage.setItem('esh_prescriptions_cache', JSON.stringify(SEED_PRESCRIPTIONS_DATA));
        localStorage.setItem('esh_diagnoses_cache', JSON.stringify(SEED_DIAGNOSES_DATA));
        localStorage.setItem('esh_lab_requests_cache', JSON.stringify(SEED_LAB_REQUESTS_DATA));
        localStorage.setItem('esh_reports_cache', JSON.stringify(SEED_REPORTS_DATA));

        firestoreSuccess = true;
        this.state.connected = true;
        this.state.errorMessage = null;
      } catch (err) {
        console.warn('[Seeder] Firestore cloud sync notice:', err.message);
        cloudError = err.message;
      }

      await this.logAudit(
        'DATABASE_SEEDED',
        'System Setup',
        'Hospital database seeded with clinical records.'
      );

      if (firestoreSuccess) {
        report(5, totalSteps, 'Seeding completed successfully in Cloud Firestore!');
      } else {
        report(5, totalSteps, `Cloud Firestore seeding failed${cloudError ? `: ${cloudError}` : '.'}`);
      }

      window.dispatchEvent(new CustomEvent('esh-firebase-state-changed', { detail: this.state }));

      if (!firestoreSuccess) {
        throw new Error(cloudError || 'Firestore seeding failed.');
      }

      return {
        staffCount: 0,
        patientsCount: SEED_PATIENTS_DATA.length,
        appointmentsCount: SEED_APPOINTMENTS_DATA.length,
        departmentsCount: SEED_DEPARTMENTS_DATA.length,
        prescriptionsCount: SEED_PRESCRIPTIONS_DATA.length,
        diagnosesCount: SEED_DIAGNOSES_DATA.length,
        labRequestsCount: SEED_LAB_REQUESTS_DATA.length,
        reportsCount: SEED_REPORTS_DATA.length,
        firestoreSuccess,
        cloudError
      };
    }
  };

  // Expose to window
  window.ESH_Firebase = ESH_Firebase;

  // Auto-init on script load
  ESH_Firebase._initPromise =
    document.readyState === 'loading'
      ? new Promise((resolve) => {
          document.addEventListener('DOMContentLoaded', () => resolve(ESH_Firebase.init()));
        })
      : ESH_Firebase.init();
})();
