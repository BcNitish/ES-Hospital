/* ==========================================================================
   MedIndex — dashboard.html role-aware content (js/dashboard.js)
   Builds the KPI strip and module shortcut cards for the signed-in role,
   using the same NAV_CONFIG defined in app.js so the dashboard shortcuts
   always match the sidebar. Loaded after app.js and charts.js.
   ========================================================================== */

/* exported buildDashboardModuleCards, initDashboard */
const CARD_COLORS = ['blue', 'amber', 'mint', 'coral'];

// Initial loading KPI definitions per role — hydrated immediately from Cloud Firestore.
const ROLE_KPIS = {
  admin: [
    { key: 'totalStaff', label: 'Staff Directory', value: '--', icon: ICONS.users, color: 'blue' },
    { key: 'totalPatients', label: 'Patient Records', value: '--', icon: ICONS.user, color: 'mint' },
    { key: 'totalDepts', label: 'Departments', value: '--', icon: ICONS.building, color: 'amber' },
    { key: 'totalApts', label: 'Appointments', value: '--', icon: ICONS.calendar, color: 'coral' }
  ],
  doctor: [
    { key: 'totalPatients', label: 'Patient Records', value: '--', icon: ICONS.user, color: 'blue' },
    { key: 'pendingLabs', label: 'Pending Lab Orders', value: '--', icon: ICONS.flask, color: 'amber' },
    { key: 'totalDiags', label: 'Diagnoses Recorded', value: '--', icon: ICONS.stethoscope, color: 'mint' },
    { key: 'totalRx', label: 'Prescriptions Issued', value: '--', icon: ICONS.pill, color: 'coral' }
  ],
  receptionist: [
    { key: 'totalApts', label: 'Total Appointments', value: '--', icon: ICONS.calendar, color: 'blue' },
    { key: 'checkedInApts', label: 'Checked-In', value: '--', icon: ICONS.checkIn, color: 'mint' },
    { key: 'totalPatients', label: 'Patient Records', value: '--', icon: ICONS.userPlus, color: 'amber' },
    { key: 'scheduledApts', label: 'Scheduled / Waiting', value: '--', icon: ICONS.user, color: 'coral' }
  ],
  labtech: [
    { key: 'pendingTests', label: 'Pending Tests', value: '--', icon: ICONS.clock, color: 'blue' },
    { key: 'samplesCount', label: 'Samples Registered', value: '--', icon: ICONS.vial, color: 'amber' },
    { key: 'resultsCount', label: 'Results Finalized', value: '--', icon: ICONS.edit, color: 'mint' },
    { key: 'reportsCount', label: 'Reports Uploaded', value: '--', icon: ICONS.upload, color: 'coral' }
  ]
};

const ROLE_MODULE_SUBTITLES = {
  admin: {
    'staff.html': 'Accounts, roles & access',
    'departments.html': 'Wards, staff & capacity',
    'system-settings.html': 'Configure the system',
    'audit-logs.html': 'Who changed what, when',
    'index-analyzer.html': 'Query plans & index health'
  },
  doctor: {
    'patients.html': 'View & manage patient records',
    'medical-history.html': 'Full patient timelines',
    'diagnosis.html': 'Record & review diagnoses',
    'prescriptions.html': 'Write & track prescriptions',
    'lab-requests.html': 'Order & follow up on labs',
    'reports.html': 'Generate & review reports'
  },
  receptionist: {
    'patient-registration.html': 'Register a new patient',
    'search.html': 'Find any patient fast',
    'appointments.html': "Today's schedule",
    'check-in.html': 'Check patients in on arrival',
    'patients.html': 'Look up patient details'
  },
  labtech: {
    'pending-tests.html': 'Tests awaiting processing',
    'sample-management.html': 'Track samples end-to-end',
    'enter-results.html': 'Record test results',
    'upload-reports.html': 'Attach finished lab reports',
    'lab-history.html': 'Past tests & results'
  }
};

function setKpiValue(key, val, labelOverride) {
  const el = document.querySelector(`[data-kpi-key="${key}"]`);
  if (!el) return;
  const valEl = el.querySelector('.value');
  if (valEl) valEl.textContent = String(val);
  if (labelOverride) {
    const lblEl = el.querySelector('.label');
    if (lblEl) lblEl.textContent = labelOverride;
  }
}

async function hydrateLiveKPIs(role) {
  try {
    if (!window.ESH_Firebase?.ensureReady) return;
    await window.ESH_Firebase.ensureReady();
    if (!window.ESH_Firebase.auth?.currentUser || !window.ESH_Firebase.db) return;

    if (role === 'admin') {
      const [staffRes, patRes, deptRes, aptRes] = await Promise.allSettled([
        window.ESH_Firebase.Staff.getAll(),
        window.ESH_Firebase.Patients.getAll(),
        window.ESH_Firebase.Departments.getAll(),
        window.ESH_Firebase.Appointments.getAll()
      ]);
      const staffList = staffRes.status === 'fulfilled' ? staffRes.value : [];
      const activeStaff = staffList.filter((s) => s.status === 'active').length;
      const patients = patRes.status === 'fulfilled' ? patRes.value : [];
      const depts = deptRes.status === 'fulfilled' ? deptRes.value : [];
      const apts = aptRes.status === 'fulfilled' ? aptRes.value : [];
      setKpiValue('totalStaff', staffList.length, `Staff Directory (${activeStaff} active)`);
      setKpiValue('totalPatients', patients.length);
      setKpiValue('totalDepts', depts.length);
      setKpiValue('totalApts', apts.length);
    } else if (role === 'doctor') {
      const [patRes, labRes, diagRes, rxRes] = await Promise.allSettled([
        window.ESH_Firebase.Patients.getAll(),
        window.ESH_Firebase.LabRequests.getAll(),
        window.ESH_Firebase.Diagnoses.getAll(),
        window.ESH_Firebase.Prescriptions.getAll()
      ]);
      const patients = patRes.status === 'fulfilled' ? patRes.value : [];
      const labs = labRes.status === 'fulfilled' ? labRes.value : [];
      const diags = diagRes.status === 'fulfilled' ? diagRes.value : [];
      const rxs = rxRes.status === 'fulfilled' ? rxRes.value : [];
      const pendingLabs = labs.filter((l) => !/completed/i.test(l.status || '')).length;
      setKpiValue('totalPatients', patients.length);
      setKpiValue('pendingLabs', pendingLabs);
      setKpiValue('totalDiags', diags.length);
      setKpiValue('totalRx', rxs.length);
    } else if (role === 'receptionist') {
      const [aptRes, patRes] = await Promise.allSettled([
        window.ESH_Firebase.Appointments.getAll(),
        window.ESH_Firebase.Patients.getAll()
      ]);
      const apts = aptRes.status === 'fulfilled' ? aptRes.value : [];
      const patients = patRes.status === 'fulfilled' ? patRes.value : [];
      setKpiValue('totalApts', apts.length);
      setKpiValue('checkedInApts', apts.filter((a) => a.status === 'Checked-In').length);
      setKpiValue('totalPatients', patients.length);
      setKpiValue('scheduledApts', apts.filter((a) => a.status === 'Scheduled').length);
    } else if (role === 'labtech') {
      const db = window.ESH_Firebase.db;
      const withTimeout = window.ESH_Firebase.withTimeout || ((p) => p);
      const [reqSnap, smpSnap, resSnap, repSnap] = await Promise.allSettled([
        withTimeout(db.collection('lab_requests').get(), 12000, 'Lab requests read timed out.'),
        withTimeout(db.collection('lab_samples').get(), 12000, 'Lab samples read timed out.'),
        withTimeout(db.collection('lab_results').get(), 12000, 'Lab results read timed out.'),
        withTimeout(db.collection('lab_reports').get(), 12000, 'Lab reports read timed out.')
      ]);
      let pendingTests = 0;
      if (reqSnap.status === 'fulfilled') {
        reqSnap.value.forEach((d) => {
          if (!/completed/i.test(d.data()?.status || '')) pendingTests++;
        });
      }
      setKpiValue('pendingTests', pendingTests);
      setKpiValue('samplesCount', smpSnap.status === 'fulfilled' ? smpSnap.value.size : 0);
      setKpiValue('resultsCount', resSnap.status === 'fulfilled' ? resSnap.value.size : 0);
      setKpiValue('reportsCount', repSnap.status === 'fulfilled' ? repSnap.value.size : 0);
    }
  } catch (e) {
    console.warn('[Dashboard KPI] Live count sync warning:', e.message || e);
  }
}

function buildDashboardKPIs(role) {
  const strip = document.getElementById('kpiStrip');
  if (!strip) return;
  const kpis = ROLE_KPIS[role] || [];
  strip.innerHTML = kpis
    .map(
      (k, i) => `
    <div class="stat-card" data-kpi-key="${k.key || ''}" style="animation-delay:${(i * 0.06).toFixed(2)}s">
      <div class="row-top">
        <div class="icon-box ${k.color}">${k.icon}</div>
      </div>
      <div class="value">${k.value}</div>
      <div class="label">${k.label}</div>
    </div>
  `
    )
    .join('');
  hydrateLiveKPIs(role);
}

function buildDashboardModuleCards(role) {
  const grid = document.getElementById('moduleCards');
  if (!grid) return;
  const roleNav = NAV_CONFIG[role];
  if (!roleNav) return;

  // Top 4 role modules, plus the Clinical Lookup shortcut so every role
  // sees at least one shared tool alongside their own module list.
  const cards = roleNav.items.slice(0, 4).map((item, i) => ({
    href: item.href,
    icon: item.icon,
    title: item.label,
    subtitle: (ROLE_MODULE_SUBTITLES[role] && ROLE_MODULE_SUBTITLES[role][item.href]) || 'Open module',
    color: CARD_COLORS[i % CARD_COLORS.length]
  }));

  grid.innerHTML = cards
    .map(
      (c, i) => `
    <div class="stat-card nav-card" data-href="${c.href}" role="button" tabindex="0" style="animation-delay:${(0.02 + i * 0.06).toFixed(2)}s">
      <div class="row-top">
        <div class="icon-box ${c.color}">${c.icon}</div>
        <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
      </div>
      <div class="value">${c.title}</div>
      <div class="label">${c.subtitle}</div>
    </div>
  `
    )
    .join('');

  // Nav cards are added dynamically, so wire clicks here (delegated to be
  // safe even if this runs more than once).
  grid.querySelectorAll('.nav-card[data-href]').forEach((card) => {
    function openCard() {
      location.href = card.dataset.href;
    }
    card.addEventListener('click', openCard);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openCard();
      }
    });
  });
}

function buildDashboardNav(role) {
  const navMenu = document.getElementById('dashboardNav');
  if (!navMenu) return;

  const roleNav = NAV_CONFIG[role];
  const currentPage = location.pathname.split('/').pop() || 'dashboard.html';

  const navItemHTML = (item) => `
    <a href="${item.href}" class="dashboard-nav-item${currentPage === item.href ? ' active' : ''}">
      <div class="dashboard-nav-icon">${item.icon}</div>
      <div class="dashboard-nav-content">
        <div class="dashboard-nav-label">${item.label}</div>
        ${item.badge ? `<span class="dashboard-nav-badge">${item.badge}</span>` : ''}
      </div>
    </a>`;

  let html = `
    <div class="dashboard-nav-section">
      <h3 class="dashboard-nav-title">${roleNav ? roleNav.groupLabel : 'Menu'}</h3>
      <div class="dashboard-nav-grid">
        <a href="dashboard.html" class="dashboard-nav-item${currentPage === 'dashboard.html' ? ' active' : ''}">
          <div class="dashboard-nav-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/></svg></div>
          <div class="dashboard-nav-content">
            <div class="dashboard-nav-label">Dashboard</div>
          </div>
        </a>
        ${roleNav ? roleNav.items.map(navItemHTML).join('') : ''}
      </div>
    </div>
  `;

  navMenu.innerHTML = html;
}

function buildDashboardSearchTools() {
  const searchToolsSection = document.getElementById('dashboardSearchTools');
  if (!searchToolsSection) return;

  const currentPage = location.pathname.split('/').pop() || 'dashboard.html';

  // Get Smart Search and Clinical Lookup items
  const searchItems = SHARED_NAV_ITEMS.filter(
    (item) => item.href === 'search.html' || item.href === 'ai-search.html'
  );

  const navItemHTML = (item) => `
    <a href="${item.href}" class="dashboard-nav-item${currentPage === item.href ? ' active' : ''}">
      <div class="dashboard-nav-icon">${item.icon}</div>
      <div class="dashboard-nav-content">
        <div class="dashboard-nav-label">${item.label}</div>
        ${item.badge ? `<span class="dashboard-nav-badge">${item.badge}</span>` : ''}
      </div>
    </a>`;

  const html = `
    <div class="dashboard-nav-grid">
      ${searchItems.map(navItemHTML).join('')}
    </div>
  `;

  searchToolsSection.innerHTML = html;
}

function initDashboard() {
  const user = getCurrentUser();
  const role = user ? user.role : 'doctor';

  if (user && user.name) {
    const greetingEl = document.querySelector('.page-header h2');
    if (greetingEl) {
      const hr = new Date().getHours();
      const timeGreet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
      greetingEl.textContent = `${timeGreet}, ${user.name}`;
    }
  }

  buildDashboardKPIs(role);
  buildDashboardSearchTools();
  buildDashboardNav(role);

  // Build role-specific charts
  if (window.buildDashboardCharts) {
    window.buildDashboardCharts(role);
  }
}

window.buildDashboardModuleCards = buildDashboardModuleCards;
window.initDashboard = initDashboard;
