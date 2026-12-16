/* ==========================================================================
   MedIndex — shared app shell (js/app.js)
   Loaded on every page. Handles: auth guard, session/user helpers,
   theme toggle, sidebar collapse/mobile nav, role-based nav visibility,
   toasts, and generic modal open/close.
   ========================================================================== */

/* exported renderSidebar, initSidebarBehavior */
const ROLE_LABELS = {
  admin: 'Administrator',
  doctor: 'Doctor',
  receptionist: 'Receptionist',
  labtech: 'Lab Technician',
  patient: 'Patient'
};

/* ---------------- Sidebar nav config (role-based) ----------------
   One source of truth for "who sees what" in the left nav. Each role
   gets its own module group (matching the module diagram); the Tools
   group (Smart Search / Analytics / AI Recommendation) is shared by
   everyone, though the pages themselves may further tailor content
   per role (see the data-role-only panels on those pages). */

const ICONS = {
  users:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  userPlus:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="17" y1="11" x2="23" y2="11"/></svg>',
  building:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 22V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v18"/><path d="M2 22h20"/><path d="M9 8h1M9 12h1M9 16h1M14 8h1M14 12h1M14 16h1"/></svg>',
  settings:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  logs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="15" y2="17"/><line x1="9" y1="9" x2="10" y2="9"/></svg>',
  db: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>',
  history:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  stethoscope:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4.8 2.3A.3.3 0 1 0 4.2 2.3.3.3 0 1 0 4.8 2.3M8 2v3a4 4 0 0 0 8 0V2"/><path d="M8 15a6 6 0 0 0 12 0v-3"/><circle cx="20" cy="10" r="2"/></svg>',
  pill: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>',
  flask:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 3h6M10 3v6l-6 10a1 1 0 0 0 1 1.5h14a1 1 0 0 0 1-1.5L14 9V3"/></svg>',
  file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/></svg>',
  search:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  calendar:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  checkIn:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h11"/></svg>',
  vial: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8.5 2h7M9 2v7.5L4 19a2 2 0 0 0 1.8 3h12.4a2 2 0 0 0 1.8-3l-5-9.5V2"/><path d="M8 14h8"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4Z"/></svg>',
  upload:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  clock:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  chart:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/></svg>',
  sparkle:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z"/></svg>'
};

const NAV_CONFIG = {
  admin: {
    groupLabel: 'Admin',
    items: [
      { label: 'User Management', href: 'staff.html', icon: ICONS.users },
      { label: 'Departments', href: 'departments.html', icon: ICONS.building },
      { label: 'System Settings', href: 'system-settings.html', icon: ICONS.settings },
      { label: 'Audit Logs', href: 'audit-logs.html', icon: ICONS.logs },
      { label: 'Database Performance', href: 'index-analyzer.html', icon: ICONS.db }
    ]
  },
  doctor: {
    groupLabel: 'Doctor',
    items: [
      { label: 'My Patients', href: 'patients.html', icon: ICONS.user },
      { label: 'Medical History', href: 'medical-history.html', icon: ICONS.history },
      { label: 'Diagnosis', href: 'diagnosis.html', icon: ICONS.stethoscope },
      { label: 'Prescriptions', href: 'prescriptions.html', icon: ICONS.pill },
      { label: 'Lab Requests', href: 'lab-requests.html', icon: ICONS.flask },
      { label: 'Medical Reports', href: 'reports.html', icon: ICONS.file }
    ]
  },
  receptionist: {
    groupLabel: 'Receptionist',
    items: [
      { label: 'Patient Registration', href: 'patient-registration.html', icon: ICONS.userPlus },
      { label: 'Patient Search', href: 'search.html', icon: ICONS.search },
      { label: 'Appointments', href: 'appointments.html', icon: ICONS.calendar },
      { label: 'Check-In', href: 'check-in.html', icon: ICONS.checkIn },
      { label: 'Patient Information', href: 'patients.html', icon: ICONS.user }
    ]
  },
  labtech: {
    groupLabel: 'Lab Technician',
    items: [
      { label: 'Pending Tests', href: 'pending-tests.html', icon: ICONS.clock },
      { label: 'Sample Management', href: 'sample-management.html', icon: ICONS.vial },
      { label: 'Enter Results', href: 'enter-results.html', icon: ICONS.edit },
      { label: 'Upload Reports', href: 'upload-reports.html', icon: ICONS.upload },
      { label: 'Lab History', href: 'lab-history.html', icon: ICONS.history }
    ]
  }
};

// Shared across every role — visible to all, though each page may tailor
// its content (or restrict a sub-feature) per role internally.
const SHARED_NAV_ITEMS = [
  { label: 'Smart Search', href: 'search.html', icon: ICONS.search },
  { label: 'Analytics', href: 'analytics.html', icon: ICONS.chart },
  { label: 'Clinical Lookup', href: 'ai-search.html', icon: ICONS.sparkle, badge: 'Ref' }
];

const PAGE_ROLE_ACCESS = {
  'staff.html': ['admin'],
  'departments.html': ['admin'],
  'system-settings.html': ['admin'],
  'audit-logs.html': ['admin'],
  'index-analyzer.html': ['admin'],
  'patients.html': ['admin', 'doctor', 'receptionist'],
  'medical-history.html': ['admin', 'doctor'],
  'diagnosis.html': ['admin', 'doctor'],
  'prescriptions.html': ['admin', 'doctor'],
  'lab-requests.html': ['admin', 'doctor'],
  'reports.html': ['admin', 'doctor'],
  'patient-registration.html': ['admin', 'receptionist'],
  'appointments.html': ['admin', 'receptionist'],
  'check-in.html': ['admin', 'receptionist'],
  'pending-tests.html': ['admin', 'labtech'],
  'sample-management.html': ['admin', 'labtech'],
  'enter-results.html': ['admin', 'labtech'],
  'upload-reports.html': ['admin', 'labtech'],
  'lab-history.html': ['admin', 'doctor', 'labtech'],
  'search.html': ['admin', 'doctor', 'receptionist', 'labtech'],
  'analytics.html': ['admin', 'doctor', 'receptionist', 'labtech'],
  'ai-search.html': ['admin', 'doctor', 'receptionist', 'labtech']
};

// Renders the left sidebar for the signed-in user's role. Must run before
// initSidebarBehavior() so the collapse/drawer wiring has nav-items to bind.
function renderSidebar() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;

  const user = getCurrentUser();
  if (!user) return;

  const roleNav = NAV_CONFIG[user.role];
  const currentPage = location.pathname.split('/').pop() || 'dashboard.html';

  const navItemHTML = (item) => `
    <a href="${item.href}" class="nav-item${currentPage === item.href ? ' active' : ''}">
      ${item.icon}
      <span>${item.label}</span>
      ${item.badge ? `<span class="badge">${item.badge}</span>` : ''}
    </a>`;

  sidebar.innerHTML = `
    <div class="sidebar-brand">
      <div class="mark">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2"><circle cx="12" cy="12" r="10" fill="#343a40"/><path d="M12 8v8M8 12h8" stroke="white" stroke-width="2.5" stroke-linecap="round"/></svg>
      </div>
      <div>
        <div class="name">MedIndex</div>
        <div class="sub">ES Hospital</div>
      </div>
    </div>
    <nav class="sidebar-nav">
      <div class="nav-group">
        <div class="nav-group-label">${roleNav ? roleNav.groupLabel : 'Menu'}</div>
        <a href="dashboard.html" class="nav-item${currentPage === 'dashboard.html' ? ' active' : ''}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/></svg>
          <span>Dashboard</span>
        </a>
        ${roleNav ? roleNav.items.map(navItemHTML).join('') : ''}
      </div>
      <div class="nav-group">
        <div class="nav-group-label">Tools</div>
        ${SHARED_NAV_ITEMS.map(navItemHTML).join('')}
      </div>
    </nav>
    <button class="btn-icon collapse-btn" aria-label="Collapse sidebar" title="Collapse sidebar">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
    </button>
  `;
}

/* ---------------- Session helpers ---------------- */

function isAuthed() {
  const sessionAuth = sessionStorage.getItem('hps-auth') === '1';
  const persistentAuth = localStorage.getItem('hps-auth') === '1';
  const hasSessionUser = !!(sessionStorage.getItem('hps-user') || localStorage.getItem('hps-user'));
  return (sessionAuth || persistentAuth) && hasSessionUser;
}

function getCurrentUser() {
  try {
    const raw = sessionStorage.getItem('hps-user') || localStorage.getItem('hps-user');
    const user = raw ? JSON.parse(raw) : null;
    if (user) {
      if (/^PENDING-/i.test(String(user.staffId || user.id || ''))) {
        if (user.role === 'admin') {
          delete user.staffId;
          delete user.id;
        } else {
          user.staffId = '';
          user.id = '';
        }
      }
      if (sessionStorage.getItem('hps-auth') !== '1') {
        sessionStorage.setItem('hps-auth', '1');
        sessionStorage.setItem('hps-user', raw);
      }
    }
    return user;
  } catch (e) {
    return null;
  }
}

// Redirect to the sign-in page if there's no active session. Safe to call
// on any protected page; index.html itself never calls this.
function requireAuth() {
  const currentPage = (location.pathname.split('/').pop() || '').toLowerCase();
  if (
    currentPage === '' ||
    currentPage === 'index.html' ||
    currentPage === 'patient-portal.html' ||
    currentPage === 'admin-register.html'
  ) {
    return;
  }

  const user = getCurrentUser();
  if (!isAuthed() || !user) {
    sessionStorage.removeItem('hps-auth');
    sessionStorage.removeItem('hps-user');
    localStorage.removeItem('hps-auth');
    localStorage.removeItem('hps-user');
    location.replace('index.html');
    return;
  }
  if (sessionStorage.getItem('hps-auth') !== '1') {
    sessionStorage.setItem('hps-auth', '1');
  }
}

async function signOut() {
  sessionStorage.removeItem('hps-auth');
  sessionStorage.removeItem('hps-user');
  localStorage.removeItem('hps-auth');
  localStorage.removeItem('hps-user');
  [
    'hps-staff',
    'esh_patients_cache',
    'esh_appointments_cache',
    'esh_departments_cache',
    'esh_prescriptions_cache',
    'esh_diagnoses_cache',
    'esh_lab_requests_cache',
    'esh_reports_cache',
    'esh_audit_logs',
    'esh_notifications'
  ].forEach((key) => localStorage.removeItem(key));

  try {
    const firebaseSignOut = window.ESH_Firebase?.signOut?.();
    if (firebaseSignOut && typeof firebaseSignOut.then === 'function') {
      await Promise.race([
        firebaseSignOut.catch((err) => console.error('[Auth] Firebase sign-out failed:', err)),
        new Promise((resolve) => setTimeout(resolve, 1500))
      ]);
    }
  } catch (err) {
    console.error('[Auth] Firebase sign-out failed:', err);
  }
  location.href = 'index.html';
}

function escapeHtml(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[char]
  );
}

function isSafeLocalPageLink(link) {
  return typeof link === 'string' && /^[a-z0-9][a-z0-9-]*\.html$/i.test(link.trim());
}

/* ---------------- Toasts ---------------- */

const TOAST_ICONS = {
  success:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>',
  error:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
};

function showToast(message, type = 'info', duration = 3200) {
  const stack = document.querySelector('.toast-stack');
  if (!stack) return;

  const safeType = Object.hasOwn(TOAST_ICONS, type) ? type : 'info';
  const toast = document.createElement('div');
  toast.className = `toast ${safeType}`;
  const icon = document.createElement('div');
  icon.className = 'dot-icon';
  icon.innerHTML = TOAST_ICONS[safeType];
  const text = document.createElement('span');
  text.textContent = message;
  toast.append(icon, text);
  stack.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('hide');
    setTimeout(() => toast.remove(), 200);
  }, duration);
}

/* ---------------- Modals ---------------- */

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('show');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('show');
}

/* ---------------- Theme (light / dark) ---------------- */

const THEME_ICONS = {
  // Shown when in dark mode -> click to switch to light
  sun: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`,
  // Shown when in light mode -> click to switch to dark
  moon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`
};

function applyTheme(theme) {
  const current = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', current);
  localStorage.setItem('hps-theme', current);

  // Update icons and labels on all theme toggle buttons across DOM
  document.querySelectorAll('.theme-toggle').forEach((btn) => {
    btn.innerHTML = current === 'dark' ? THEME_ICONS.sun : THEME_ICONS.moon;
    const label = current === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
  });

  window.dispatchEvent(new CustomEvent('esh-theme-changed', { detail: { theme: current } }));
}

function initTheme() {
  const saved =
    localStorage.getItem('hps-theme') ||
    (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  applyTheme(saved);

  document.querySelectorAll('.theme-toggle').forEach((btn) => {
    if (btn._hasThemeListener) return;
    btn._hasThemeListener = true;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const current = document.documentElement.getAttribute('data-theme') || 'dark';
      const next = current === 'dark' ? 'light' : 'dark';
      applyTheme(next);
    });
  });
}

/* ---------------- Sidebar: collapse (desktop) + drawer (mobile) ---------------- */

function initSidebarBehavior() {
  const shell = document.querySelector('.app-shell');
  if (!shell) return;

  // Desktop collapse, persisted across pages
  const collapseBtn = document.querySelector('.collapse-btn');
  if (collapseBtn) {
    if (localStorage.getItem('hps-sidebar-collapsed') === '1') {
      shell.classList.add('sidebar-collapsed');
    }
    collapseBtn.addEventListener('click', () => {
      shell.classList.toggle('sidebar-collapsed');
      localStorage.setItem(
        'hps-sidebar-collapsed',
        shell.classList.contains('sidebar-collapsed') ? '1' : '0'
      );
    });
  }

  // Mobile drawer
  const menuBtn = document.querySelector('.mobile-menu-btn');
  const overlay = document.querySelector('.sidebar-overlay');
  const closeDrawer = () => shell.classList.remove('mobile-nav-open');
  if (menuBtn) menuBtn.addEventListener('click', () => shell.classList.add('mobile-nav-open'));
  if (overlay) overlay.addEventListener('click', closeDrawer);
  document.querySelectorAll('.nav-item').forEach((a) => a.addEventListener('click', closeDrawer));
}

/* ---------------- Topbar Layout Reorganization (Doctor Name on Left, Page Indicator) ---------------- */

function setupTopbarLayout() {
  const topbar = document.querySelector('.topbar');
  if (!topbar) return;

  const topbarLeft = topbar.querySelector('.topbar-left');
  const topbarRight = topbar.querySelector('.topbar-right');
  if (!topbarLeft || !topbarRight) return;

  // Prevent duplicate reorganization if already done in HTML or JS
  if (topbar.dataset.topbarReorganized === 'true' || topbarLeft.querySelector('.topbar-doctor-header')) {
    topbar.dataset.topbarReorganized = 'true';
    return;
  }
  topbar.dataset.topbarReorganized = 'true';

  // 1. Capture existing page title & crumb info from topbar-left
  const oldTitleEl = topbarLeft.querySelector('h1');
  const oldCrumbEl = topbarLeft.querySelector('.crumb');
  const pageTitle = oldTitleEl ? oldTitleEl.textContent.trim() : '';
  const rawCrumb = oldCrumbEl ? oldCrumbEl.textContent.trim() : '';

  // 2. Locate avatar and identity elements
  const avatar = document.getElementById('sbAvatar');
  const nameEl = document.getElementById('sbUserName');
  const roleEl = document.getElementById('sbUserRole');
  const oldIdentity = topbarRight.querySelector('.topbar-identity');

  // Remove the old title block from topbar-left
  if (oldTitleEl && oldTitleEl.parentElement && oldTitleEl.parentElement !== topbarLeft) {
    oldTitleEl.parentElement.remove();
  } else if (oldTitleEl) {
    oldTitleEl.remove();
    if (oldCrumbEl) oldCrumbEl.remove();
  }

  // 3. Move avatar into topbar-left (after back-button/brand)
  if (avatar) {
    topbarLeft.appendChild(avatar);
  }

  // 4. Create user block with Doctor name ("little big") and current page breadcrumb
  const userBlock = document.createElement('div');
  userBlock.className = 'topbar-user-block';

  // Doctor Name row
  const headerRow = document.createElement('div');
  headerRow.className = 'topbar-doctor-header';

  if (nameEl) {
    nameEl.classList.add('topbar-doctor-name');
    headerRow.appendChild(nameEl);
  } else {
    const newName = document.createElement('h1');
    newName.id = 'sbUserName';
    newName.className = 'topbar-doctor-name';
    newName.textContent = '—';
    headerRow.appendChild(newName);
  }

  if (roleEl) {
    roleEl.classList.add('topbar-doctor-role');
    headerRow.appendChild(roleEl);
  } else {
    const newRole = document.createElement('span');
    newRole.id = 'sbUserRole';
    newRole.className = 'topbar-doctor-role';
    newRole.textContent = '—';
    headerRow.appendChild(newRole);
  }

  userBlock.appendChild(headerRow);

  // Page crumb row ("then add i am on which page like that")
  const crumbDiv = document.createElement('div');
  crumbDiv.className = 'crumb topbar-page-crumb';
  crumbDiv.id = 'topbarPageCrumb';

  let displayPage = pageTitle;
  if (!displayPage) {
    const filename = (location.pathname.split('/').pop() || 'dashboard.html').replace('.html', '');
    displayPage = filename.charAt(0).toUpperCase() + filename.slice(1).replace(/-/g, ' ');
  }

  let cleanedCrumb = rawCrumb;
  if (displayPage && cleanedCrumb) {
    cleanedCrumb = cleanedCrumb.replace(new RegExp(`^${displayPage}\\s*[/·\\-\\s]*`, 'i'), '').trim();
  }

  if (cleanedCrumb && cleanedCrumb !== displayPage) {
    crumbDiv.innerHTML = `<span class="topbar-page-tag">${escapeHtml(displayPage)}</span> <span class="crumb-separator">·</span> <span class="crumb-sub">${escapeHtml(cleanedCrumb)}</span>`;
  } else {
    crumbDiv.innerHTML = `<span class="topbar-page-tag">${escapeHtml(displayPage)}</span>`;
  }

  userBlock.appendChild(crumbDiv);
  topbarLeft.appendChild(userBlock);

  // 5. Remove old identity container from topbar-right if still present
  if (oldIdentity && oldIdentity.parentElement === topbarRight) {
    oldIdentity.remove();
  }
}

/* ---------------- Role-based nav + sidebar identity ---------------- */

function initSidebarIdentity() {
  const user = getCurrentUser();
  if (!user) return;

  const nameEl = document.getElementById('sbUserName');
  const roleEl = document.getElementById('sbUserRole');
  const avatarEl = document.getElementById('sbAvatar');

  if (nameEl) nameEl.textContent = user.name;
  if (roleEl) {
    const roleTxt = user.roleLabel || ROLE_LABELS[user.role] || user.role || '';
    const idTxt = user.staffId || user.id;
    const cleanId = idTxt && !/^PENDING-/i.test(String(idTxt)) ? String(idTxt) : '';
    roleEl.textContent = cleanId ? `${roleTxt} (${cleanId})` : roleTxt;
  }
  if (avatarEl) {
    avatarEl.textContent = user.name
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }

  // Hide nav sections restricted to a role the current user doesn't have.
  document.querySelectorAll('[data-role-only]').forEach((group) => {
    const allowed = group
      .getAttribute('data-role-only')
      .split(',')
      .map((r) => r.trim());
    if (!allowed.includes(user.role)) group.style.display = 'none';
  });
}

function wireLogoutButtons() {
  document.querySelectorAll('#logoutBtn').forEach((btn) => {
    btn.addEventListener('click', signOut);
  });
}

function addBackButton() {
  const currentPage = location.pathname.split('/').pop() || 'dashboard.html';

  // Only add back button on non-dashboard pages
  if (currentPage === 'dashboard.html' || currentPage === 'index.html' || currentPage === '') {
    return;
  }

  const mobileMenuBtn = document.querySelector('.mobile-menu-btn');
  if (mobileMenuBtn) {
    mobileMenuBtn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>';
    mobileMenuBtn.setAttribute('aria-label', 'Back to dashboard');
    mobileMenuBtn.setAttribute('title', 'Back to dashboard');
  }

  const topbarLeft = document.querySelector('.topbar-left');
  if (!topbarLeft || topbarLeft.querySelector('.dashboard-back-button')) return;

  const backButton = document.createElement('button');
  backButton.type = 'button';
  backButton.className = 'dashboard-back-button';
  backButton.setAttribute('aria-label', 'Back to dashboard');
  backButton.title = 'Back to dashboard';
  backButton.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg><span>Dashboard</span>';
  backButton.addEventListener('click', () => {
    location.assign('dashboard.html');
  });

  const firstExistingControl = topbarLeft.querySelector('.mobile-menu-btn');
  if (firstExistingControl) {
    topbarLeft.insertBefore(backButton, firstExistingControl.nextSibling);
  } else {
    topbarLeft.prepend(backButton);
  }
}

/* ---------------- Firebase UI Integration (Status Badge & Manager Modal) ---------------- */

function updateFirebaseStatusBadge(state) {
  const badge = document.getElementById('fbStatusBadge');
  const text = document.getElementById('fbStatusText');
  if (!badge) return;

  badge.classList.remove('connected', 'error', 'warning');

  const isReal = state.isReal || (window.ESH_FIREBASE_CONFIG && window.ESH_FIREBASE_CONFIG.isReal());
  const activeProjectId = (window.ESH_FIREBASE_CONFIG && window.ESH_FIREBASE_CONFIG.get().projectId) || 'N/A';

  let statusMsg = 'Firebase: Demo Mode';
  if (state.connected) {
    badge.classList.add('connected');
    const lat = state.latencyMs ? `${state.latencyMs}ms` : 'OK';
    statusMsg = `Firebase: Live (${lat}) · ${activeProjectId}`;
    if (text) text.textContent = `Firebase: Live (${lat})`;
  } else if (isReal) {
    if (
      state.errorMessage &&
      (state.errorMessage.includes('rules') || state.errorMessage.includes('permission'))
    ) {
      badge.classList.add('warning');
      statusMsg = `Firebase: Secure Rules Required · ${activeProjectId}`;
      if (text) text.textContent = 'Firebase: Secure Rules Required';
    } else if (state.errorMessage) {
      badge.classList.add('warning');
      statusMsg = `Firebase: Connecting… · ${activeProjectId}`;
      if (text) text.textContent = `Firebase: ${activeProjectId}`;
    } else {
      statusMsg = `Firebase: ${activeProjectId}`;
      if (text) text.textContent = `Firebase: ${activeProjectId}`;
    }
  } else {
    badge.classList.add('warning');
    if (text) text.textContent = 'Firebase: Demo Mode';
  }

  badge.setAttribute('title', `${statusMsg} (Click to manage)`);
  badge.setAttribute('aria-label', statusMsg);
}

function renderFirebaseModal() {
  if (document.getElementById('firebaseModal')) return;

  const modalHtml = `
    <div class="modal-overlay" id="firebaseModal">
      <div class="modal-card firebase-modal-card">
        <div class="modal-head">
          <div style="display:flex;align-items:center;gap:.6rem;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--color-amber-500)"><path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z"/></svg>
            <h3>Firebase Backend Manager</h3>
          </div>
          <button class="btn-icon" type="button" data-close-modal="firebaseModal" aria-label="Close Firebase Backend Manager">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div class="modal-body">
          <!-- Live Status -->
          <div class="fb-health-card">
            <div class="fb-health-info">
              <div class="fb-health-icon" id="fbModalHealthIcon">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
              </div>
              <div>
                <div class="fb-health-title" id="fbModalStatusTitle">Checking Firebase connection…</div>
                <div class="fb-health-desc" id="fbModalStatusDesc">Connecting to Cloud Firestore backend…</div>
              </div>
            </div>
            <button class="btn btn-outline btn-sm" id="fbTestPingBtn">Test Ping</button>
          </div>

          <!-- Quick Seed -->
          <div style="background:var(--ink-100); border:1px solid var(--border); border-radius:var(--radius-md); padding:1.1rem 1.25rem; margin-bottom:1.25rem;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:.6rem;">
              <div>
                <h4 style="font-size:.9rem; font-weight:600; margin-bottom:.2rem;">Firestore Database Seeder</h4>
                <p style="font-size:.78rem; color:var(--text-muted); margin:0;">Populate Firestore with initial Staff, Patients, Appointments, and Departments.</p>
              </div>
              <button class="btn btn-primary btn-sm" id="fbSeedBtn">Seed Database</button>
            </div>
            <div id="fbSeedProgress" style="display:none;">
              <div class="fb-progress-bar"><div class="fb-progress-fill" id="fbSeedProgressFill"></div></div>
              <div style="font-size:.75rem; color:var(--color-blue-500); font-family:var(--font-mono);" id="fbSeedMsg">Seeding…</div>
            </div>
          </div>

          <!-- Configuration Form -->
          <details style="margin-bottom:1rem; cursor:pointer;" id="fbConfigDetails">
            <summary style="font-size:.85rem; font-weight:600; color:var(--text); padding:.4rem 0;">Edit Firebase Project Credentials</summary>
            <div style="padding-top:.8rem;">
              <div class="field" style="margin-bottom:.8rem;">
                <label style="font-size:.75rem; font-weight:600; color:var(--text-muted);">Firebase Project ID</label>
                <input type="text" id="fbCfgProjectId" class="input-wrap input" style="width:100%; padding:.55rem .8rem; font-size:.82rem; font-family:var(--font-mono); background:var(--paper); border:1px solid var(--border); border-radius:var(--radius-sm); color:var(--text);" placeholder="e.g. es-hospital-production">
              </div>
              <div class="field" style="margin-bottom:.8rem;">
                <label style="font-size:.75rem; font-weight:600; color:var(--text-muted);">Web API Key</label>
                <input type="text" id="fbCfgApiKey" class="input-wrap input" style="width:100%; padding:.55rem .8rem; font-size:.82rem; font-family:var(--font-mono); background:var(--paper); border:1px solid var(--border); border-radius:var(--radius-sm); color:var(--text);" placeholder="AIzaSy...">
              </div>
              <div class="form-grid-2" style="margin-bottom:.8rem;">
                <div class="field">
                  <label style="font-size:.75rem; font-weight:600; color:var(--text-muted);">Auth Domain</label>
                  <input type="text" id="fbCfgAuthDomain" style="width:100%; padding:.55rem .8rem; font-size:.82rem; font-family:var(--font-mono); background:var(--paper); border:1px solid var(--border); border-radius:var(--radius-sm); color:var(--text);" placeholder="app.firebaseapp.com">
                </div>
                <div class="field">
                  <label style="font-size:.75rem; font-weight:600; color:var(--text-muted);">Storage Bucket</label>
                  <input type="text" id="fbCfgStorage" style="width:100%; padding:.55rem .8rem; font-size:.82rem; font-family:var(--font-mono); background:var(--paper); border:1px solid var(--border); border-radius:var(--radius-sm); color:var(--text);" placeholder="app.appspot.com">
                </div>
              </div>
              <div style="display:flex; justify-content:flex-end; gap:.6rem; margin-top:.8rem;">
                <button class="btn btn-outline btn-sm" id="fbCfgResetBtn">Reset to Default</button>
                <button class="btn btn-primary btn-sm" id="fbCfgSaveBtn">Save & Reconnect</button>
              </div>
            </div>
          </details>

          <!-- Firestore Security Rules Helper -->
          <details style="cursor:pointer;">
            <summary style="font-size:.85rem; font-weight:600; color:var(--text); padding:.4rem 0;">Firestore Security Rules (Copy-Paste)</summary>
            <div style="padding-top:.6rem;">
              <p style="font-size:.76rem; color:var(--text-muted); margin-bottom:.4rem;">Copy this into Firebase Console > Cloud Firestore > Rules tab:</p>
              <div class="fb-code-box" id="fbSecurityRulesBox">Loading secure Firestore rules…</div>
              <button class="btn btn-outline btn-sm" id="fbCopyRulesBtn">Copy Security Rules</button>
            </div>
          </details>
        </div>
        <div class="modal-foot">
          <button class="btn btn-outline btn-sm" type="button" data-close-modal="firebaseModal">Close</button>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', modalHtml);
  wireFirebaseModalEvents();
}

function wireFirebaseModalEvents() {
  const modal = document.getElementById('firebaseModal');
  if (modal && !modal._hasBackdropClose) {
    modal._hasBackdropClose = true;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal('firebaseModal');
    });
    modal.querySelectorAll('[data-close-modal="firebaseModal"]').forEach((closeBtn) => {
      closeBtn.addEventListener('click', () => closeModal('firebaseModal'));
    });
  }

  // Test ping button
  const pingBtn = document.getElementById('fbTestPingBtn');
  if (pingBtn) {
    pingBtn.addEventListener('click', async () => {
      pingBtn.disabled = true;
      pingBtn.textContent = 'Testing…';
      try {
        if (!window.ESH_Firebase) throw new Error('Firebase Service not loaded');
        const res = await window.ESH_Firebase.testConnection();
        showToast(`Firebase Online! Latency: ${res.latencyMs}ms`, 'success');
      } catch (err) {
        showToast(`Ping failed: ${err.message}`, 'error');
      } finally {
        pingBtn.disabled = false;
        pingBtn.textContent = 'Test Ping';
      }
    });
  }

  // Seed button
  const seedBtn = document.getElementById('fbSeedBtn');
  const prog = document.getElementById('fbSeedProgress');
  const fill = document.getElementById('fbSeedProgressFill');
  const msg = document.getElementById('fbSeedMsg');

  if (seedBtn) {
    seedBtn.addEventListener('click', async () => {
      if (!confirm('This will seed sample clinical records and departments into Firestore. Continue?')) {
        return;
      }
      seedBtn.disabled = true;
      prog.style.display = 'block';
      try {
        if (!window.ESH_Firebase) throw new Error('Firebase Service not initialized.');
        await window.ESH_Firebase.seedDatabase((step, total, message) => {
          fill.style.width = `${Math.round((step / total) * 100)}%`;
          msg.textContent = message;
        });
        showToast('Database seeded with initial hospital records!', 'success');
        setTimeout(() => {
          if (location.pathname.includes('staff.html') || location.pathname.includes('patients.html')) {
            location.reload();
          }
        }, 1200);
      } catch (err) {
        msg.textContent = 'Seeding error: ' + err.message;
        showToast('Seed failed: ' + err.message, 'error');
      } finally {
        seedBtn.disabled = false;
      }
    });
  }

  // Config save button
  const saveBtn = document.getElementById('fbCfgSaveBtn');
  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      const pid = document.getElementById('fbCfgProjectId').value.trim();
      const key = document.getElementById('fbCfgApiKey').value.trim();
      const domain = document.getElementById('fbCfgAuthDomain').value.trim();
      const storage = document.getElementById('fbCfgStorage').value.trim();

      if (!pid || !key) {
        showToast('Project ID and Web API Key are required.', 'error');
        return;
      }

      const cfg = {
        projectId: pid,
        apiKey: key,
        authDomain: domain || `${pid}.firebaseapp.com`,
        storageBucket: storage || `${pid}.appspot.com`,
        messagingSenderId: '109876543210',
        appId: '1:109876543210:web:eshospital'
      };

      try {
        window.ESH_FIREBASE_CONFIG.save(cfg);
        showToast('Firebase configuration saved! Reconnecting…', 'success');
        setTimeout(() => location.reload(), 800);
      } catch (e) {
        showToast(e.message, 'error');
      }
    });
  }

  // Reset button
  const resetBtn = document.getElementById('fbCfgResetBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      if (confirm('Reset to default demo configuration?')) {
        window.ESH_FIREBASE_CONFIG.reset();
        showToast('Restored default demo configuration.', 'info');
        setTimeout(() => location.reload(), 600);
      }
    });
  }

  // Copy rules button
  const copyBtn = document.getElementById('fbCopyRulesBtn');
  if (copyBtn) {
    fetch('/firestore.rules', { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error('Could not load firestore.rules from the server.');
        return response.text();
      })
      .then((rules) => {
        document.getElementById('fbSecurityRulesBox').textContent = rules;
        copyBtn.disabled = false;
      })
      .catch((error) => {
        document.getElementById('fbSecurityRulesBox').textContent = error.message;
        copyBtn.disabled = true;
      });
    copyBtn.disabled = true;
    copyBtn.addEventListener('click', () => {
      const text = document.getElementById('fbSecurityRulesBox').innerText;
      navigator.clipboard
        .writeText(text)
        .then(() => {
          showToast('Firestore rules copied to clipboard!', 'success');
        })
        .catch((error) => {
          showToast('Could not copy Firestore rules: ' + error.message, 'error');
        });
    });
  }

  // Populate config fields
  if (window.ESH_FIREBASE_CONFIG) {
    const active = window.ESH_FIREBASE_CONFIG.get();
    if (active) {
      if (document.getElementById('fbCfgProjectId'))
        document.getElementById('fbCfgProjectId').value = active.projectId || '';
      if (document.getElementById('fbCfgApiKey'))
        document.getElementById('fbCfgApiKey').value = active.apiKey || '';
      if (document.getElementById('fbCfgAuthDomain'))
        document.getElementById('fbCfgAuthDomain').value = active.authDomain || '';
      if (document.getElementById('fbCfgStorage'))
        document.getElementById('fbCfgStorage').value = active.storageBucket || '';
    }
  }
}

function updateFirebaseModalState(state) {
  const title = document.getElementById('fbModalStatusTitle');
  const desc = document.getElementById('fbModalStatusDesc');
  const icon = document.getElementById('fbModalHealthIcon');
  if (!title || !desc || !icon) return;

  icon.classList.remove('amber', 'coral', 'connected');

  const isReal = state.isReal || (window.ESH_FIREBASE_CONFIG && window.ESH_FIREBASE_CONFIG.isReal());
  const activeProjectId = (window.ESH_FIREBASE_CONFIG && window.ESH_FIREBASE_CONFIG.get().projectId) || 'N/A';

  if (state.connected) {
    icon.classList.add('connected');
    title.textContent = `Connected to Cloud Firestore (${state.latencyMs ? state.latencyMs + 'ms' : 'Live'})`;
    desc.textContent = `Project: ${activeProjectId} · Realtime Cloud Firestore sync is online.`;
  } else if (isReal) {
    if (
      state.errorMessage &&
      (state.errorMessage.includes('rules') || state.errorMessage.includes('permission'))
    ) {
      icon.classList.add('amber');
      title.textContent = `Firebase Linked: ${activeProjectId} (Rules Required)`;
      desc.textContent = `Firestore access is denied. Deploy the secure rules shown below and verify the staff account is approved.`;
    } else if (state.errorMessage) {
      icon.classList.add('amber');
      title.textContent = `Firebase Project Linked: ${activeProjectId}`;
      desc.textContent = state.errorMessage;
    } else {
      icon.classList.add('amber');
      title.textContent = `Firebase Project Linked: ${activeProjectId}`;
      desc.textContent = `Checking Cloud Firestore connection… Local database is active and ready.`;
    }
  } else {
    icon.classList.add('amber');
    title.textContent = 'Demo Mode (Local)';
    desc.textContent = 'Using local fallback mock store. Click Edit Credentials to link your live Firebase.';
  }
}

function initFirebaseUI() {
  // Never expose Firebase Backend Manager or credential/seeder UI on auth pages or to non-admin roles
  const onLoginPage = !!document.getElementById('loginForm') || !!document.getElementById('formStaffLogin');
  const activeRole = getCurrentUser()?.role;
  if (onLoginPage || activeRole !== 'admin') return;

  const topbarRight = document.querySelector('.topbar-right');
  let badgeBtn = document.getElementById('fbStatusBadge');
  if (topbarRight && !badgeBtn) {
    badgeBtn = document.createElement('button');
    badgeBtn.className = 'btn-icon firebase-icon-btn';
    badgeBtn.id = 'fbStatusBadge';
    badgeBtn.setAttribute('aria-label', 'Firebase Backend Status');
    badgeBtn.title = 'Firebase Connection Status (Click to manage)';
    badgeBtn.innerHTML = `
      <svg class="firebase-fire-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 3z"/>
      </svg>
      <span class="firebase-dot"></span>
      <span id="fbStatusText" style="display:none;">Firebase</span>
    `;

    // Insert before theme toggle or at the beginning of topbar-right
    const themeToggle = topbarRight.querySelector('.theme-toggle');
    if (themeToggle) {
      topbarRight.insertBefore(badgeBtn, themeToggle);
    } else {
      topbarRight.insertBefore(badgeBtn, topbarRight.firstChild);
    }
  }

  if (badgeBtn && !badgeBtn._fbBound) {
    badgeBtn._fbBound = true;
    badgeBtn.addEventListener('click', () => openModal('firebaseModal'));
  }

  renderFirebaseModal();

  // Listen to state changes
  window.addEventListener('esh-firebase-state-changed', (e) => {
    updateFirebaseStatusBadge(e.detail);
    updateFirebaseModalState(e.detail);
  });

  if (window.ESH_Firebase && window.ESH_Firebase.state) {
    updateFirebaseStatusBadge(window.ESH_Firebase.state);
    updateFirebaseModalState(window.ESH_Firebase.state);
  }
}

/* ==========================================================================
   Clinical Notifications System & Liquid Glass Popover
   ========================================================================== */

const ESH_DEFAULT_NOTIFICATIONS = [
  {
    id: 'notif-1',
    category: 'critical',
    title: 'Critical Lab Value Flagged',
    desc: 'STAT Potassium: 5.8 mmol/L reported for Eleanor Vance (MRN-10492). Clinical review required immediately.',
    time: '8m ago',
    read: false,
    link: 'patients.html'
  },
  {
    id: 'notif-2',
    category: 'checkin',
    title: 'Patient Checked In',
    desc: 'Marcus Thorne (MRN-10493) checked in at Reception Desk for Cardiology Follow-up.',
    time: '22m ago',
    read: false,
    link: 'check-in.html'
  },
  {
    id: 'notif-3',
    category: 'appointment',
    title: 'Upcoming Consultation',
    desc: 'Consultation scheduled at 02:30 PM with Dr. Aisha Rao in Examination Room 302.',
    time: '45m ago',
    read: false,
    link: 'appointments.html'
  },
  {
    id: 'notif-4',
    category: 'prescription',
    title: 'Pharmacy Refill Authorization',
    desc: 'Refill verification requested for Amoxicillin 500mg (Patient #10488).',
    time: '2h ago',
    read: true,
    link: 'prescriptions.html'
  },
  {
    id: 'notif-5',
    category: 'system',
    title: 'Cloud Firestore Synchronization',
    desc: 'Hospital database synchronized with live Firestore cluster (14ms latency).',
    time: '3h ago',
    read: true,
    link: 'audit-logs.html'
  }
];

function formatNotificationTime(isoOrText) {
  if (!isoOrText) return 'Just now';
  const parsed = Date.parse(isoOrText);
  if (Number.isNaN(parsed)) return String(isoOrText);
  const diffMin = Math.max(0, Math.round((Date.now() - parsed) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(parsed).toLocaleDateString();
}

function getNotifications() {
  try {
    const raw = localStorage.getItem('esh_notifications');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveNotifications(notifs) {
  try {
    localStorage.setItem('esh_notifications', JSON.stringify(notifs));
  } catch (e) {
    console.error('Failed to save notifications', e);
  }
}

async function syncNotificationsFromFirestore() {
  try {
    if (!window.ESH_Firebase?.ensureReady) return;
    await window.ESH_Firebase.ensureReady();
    const uid = window.ESH_Firebase.auth?.currentUser?.uid;
    if (!uid || !window.ESH_Firebase.db) return;

    const withTimeout = window.ESH_Firebase.withTimeout || ((p) => p);
    const snap = await withTimeout(
      window.ESH_Firebase.db.collection('notifications').get(),
      10000,
      'Notifications sync timed out.'
    );
    if (snap.empty) {
      const seedBatch = window.ESH_Firebase.db.batch();
      const now = Date.now();
      ESH_DEFAULT_NOTIFICATIONS.forEach((n, idx) => {
        const ref = window.ESH_Firebase.db.collection('notifications').doc(n.id);
        seedBatch.set(
          ref,
          {
            id: n.id,
            category: n.category,
            title: n.title,
            desc: n.desc,
            link: n.link || '',
            createdAt: new Date(now - (idx + 1) * 900000).toISOString(),
            readBy: n.read ? [uid] : [],
            dismissedBy: []
          },
          { merge: true }
        );
      });
      await seedBatch.commit().catch(() => {});
    }

    const latest = await withTimeout(
      window.ESH_Firebase.db.collection('notifications').get(),
      10000,
      'Notifications fetch timed out.'
    );
    const items = [];
    latest.forEach((doc) => {
      const d = doc.data() || {};
      const dismissedBy = Array.isArray(d.dismissedBy) ? d.dismissedBy : [];
      if (dismissedBy.includes(uid)) return;
      const readBy = Array.isArray(d.readBy) ? d.readBy : [];
      items.push({
        id: doc.id,
        category: d.category || 'system',
        title: d.title || 'Hospital Alert',
        desc: d.desc || '',
        time: formatNotificationTime(d.createdAt || d.time),
        createdAt: d.createdAt || '',
        read: readBy.includes(uid) || Boolean(d.read),
        link: d.link || ''
      });
    });
    items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    saveNotifications(items.slice(0, 30));
    renderNotificationItems();
  } catch (e) {
    // Non-fatal: notifications UI will still render cached entries
  }
}

function updateNotificationBadgeState(notifs) {
  const dot = document.getElementById('notifBadgeDot') || document.querySelector('#notificationBtn .dot');
  const btn = document.getElementById('notificationBtn');
  const unreadCount = notifs.filter((n) => !n.read).length;

  if (dot) {
    if (unreadCount > 0) {
      dot.classList.add('show');
    } else {
      dot.classList.remove('show');
    }
  }

  if (btn) {
    const titleText =
      unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications (All caught up)';
    btn.setAttribute('title', titleText);
    btn.setAttribute('aria-label', titleText);
  }

  const countPill = document.getElementById('notifCountPill');
  if (countPill) {
    countPill.textContent = unreadCount > 0 ? `${unreadCount} unread` : 'All read';
  }
}

function getNotificationCategoryIcon(category) {
  switch (category) {
    case 'critical':
      return `<div class="notif-icon-box critical" title="Critical Alert">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      </div>`;
    case 'checkin':
      return `<div class="notif-icon-box checkin" title="Patient Check-in">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/></svg>
      </div>`;
    case 'appointment':
      return `<div class="notif-icon-box appointment" title="Appointment">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><circle cx="12" cy="14" r="2"/></svg>
      </div>`;
    case 'prescription':
      return `<div class="notif-icon-box prescription" title="Pharmacy">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>
      </div>`;
    case 'system':
    default:
      return `<div class="notif-icon-box system" title="System Notice">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>
      </div>`;
  }
}

function renderNotificationItems() {
  const listEl = document.getElementById('notifList');
  if (!listEl) return;

  const notifs = getNotifications();
  updateNotificationBadgeState(notifs);

  if (notifs.length === 0) {
    listEl.innerHTML = `
      <div class="notif-empty">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/><line x1="2" y1="2" x2="22" y2="22"/></svg>
        <div class="notif-empty-text">No active notifications</div>
        <button class="notif-action-btn" id="notifRestoreBtn" style="margin-top:0.35rem; color:var(--platinum); text-decoration:underline;">Restore sample alerts</button>
      </div>
    `;
    const restoreBtn = document.getElementById('notifRestoreBtn');
    if (restoreBtn) {
      restoreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        syncNotificationsFromFirestore();
        showToast('Refreshing live alerts from Firestore', 'info');
      });
    }
    return;
  }

  listEl.innerHTML = notifs
    .map(
      (item) => `
    <div class="notif-item${item.read ? '' : ' unread'}" data-id="${escapeHtml(item.id)}" data-link="${escapeHtml(isSafeLocalPageLink(item.link) ? item.link.trim() : '')}">
      ${getNotificationCategoryIcon(item.category)}
      <div class="notif-body">
        <div class="notif-title-row">
          <div class="notif-title">${escapeHtml(item.title)}</div>
          <div class="notif-time">${escapeHtml(item.time)}</div>
        </div>
        <p class="notif-desc">${escapeHtml(item.desc)}</p>
      </div>
      <div class="notif-item-actions">
        <span class="notif-unread-dot" title="Unread"></span>
        <button class="notif-dismiss-btn" title="Dismiss" data-dismiss="${escapeHtml(item.id)}">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
    </div>
  `
    )
    .join('');

  // Wire item clicks
  listEl.querySelectorAll('.notif-item').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('.notif-dismiss-btn')) return;
      const id = el.getAttribute('data-id');
      const link = el.getAttribute('data-link');
      markNotificationAsRead(id);
      if (isSafeLocalPageLink(link) && !location.pathname.includes(link)) {
        location.href = link;
      }
    });
  });

  // Wire dismiss buttons
  listEl.querySelectorAll('.notif-dismiss-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-dismiss');
      dismissNotification(id);
    });
  });
}

function markNotificationAsRead(id) {
  const notifs = getNotifications();
  const target = notifs.find((n) => n.id === id);
  if (target && !target.read) {
    target.read = true;
    saveNotifications(notifs);
    renderNotificationItems();
    const uid = window.ESH_Firebase?.auth?.currentUser?.uid;
    if (uid && window.ESH_Firebase?.db && typeof firebase !== 'undefined') {
      window.ESH_Firebase.db
        .collection('notifications')
        .doc(id)
        .update({
          readBy: firebase.firestore.FieldValue.arrayUnion(uid)
        })
        .catch(() => {});
    }
  }
}

function dismissNotification(id) {
  let notifs = getNotifications();
  notifs = notifs.filter((n) => n.id !== id);
  saveNotifications(notifs);
  renderNotificationItems();
  const uid = window.ESH_Firebase?.auth?.currentUser?.uid;
  if (uid && window.ESH_Firebase?.db && typeof firebase !== 'undefined') {
    window.ESH_Firebase.db
      .collection('notifications')
      .doc(id)
      .update({
        dismissedBy: firebase.firestore.FieldValue.arrayUnion(uid)
      })
      .catch(() => {});
  }
}

function markAllNotificationsAsRead() {
  const notifs = getNotifications();
  const uid = window.ESH_Firebase?.auth?.currentUser?.uid;
  let changed = false;
  notifs.forEach((n) => {
    if (!n.read) {
      n.read = true;
      changed = true;
      if (uid && window.ESH_Firebase?.db && typeof firebase !== 'undefined') {
        window.ESH_Firebase.db
          .collection('notifications')
          .doc(n.id)
          .update({
            readBy: firebase.firestore.FieldValue.arrayUnion(uid)
          })
          .catch(() => {});
      }
    }
  });
  if (changed) {
    saveNotifications(notifs);
    renderNotificationItems();
    showToast('All notifications marked as read', 'info');
  }
}

function clearAllNotifications() {
  const notifs = getNotifications();
  const uid = window.ESH_Firebase?.auth?.currentUser?.uid;
  if (uid && window.ESH_Firebase?.db && typeof firebase !== 'undefined') {
    notifs.forEach((n) => {
      window.ESH_Firebase.db
        .collection('notifications')
        .doc(n.id)
        .update({
          dismissedBy: firebase.firestore.FieldValue.arrayUnion(uid)
        })
        .catch(() => {});
    });
  }
  saveNotifications([]);
  renderNotificationItems();
  showToast('Notification history cleared', 'info');
}

function toggleNotificationPopover() {
  const popover = document.getElementById('notificationPopover');
  if (!popover) return;
  const isShown = popover.classList.contains('show');
  if (isShown) {
    popover.classList.remove('show');
  } else {
    renderNotificationItems();
    popover.classList.add('show');
  }
}

function initNotificationsUI() {
  const page = (location.pathname.split('/').pop() || '').toLowerCase();
  const onLoginPage =
    page === '' ||
    page === 'index.html' ||
    page === 'admin-register.html' ||
    page === 'patient-portal.html' ||
    !!document.querySelector('.login-shell') ||
    !!document.getElementById('loginForm') ||
    !!document.getElementById('formStaffLogin');
  if (onLoginPage) return;

  const topbarRight = document.querySelector('.topbar-right');
  if (!topbarRight) return;

  // 1. Locate or create notification button and wrapper
  let wrapper = document.getElementById('notifWrapper');
  let btn = document.getElementById('notificationBtn');

  if (!btn) {
    const existingIconBtn = topbarRight.querySelector('.icon-btn[aria-label="Notifications"]');
    if (existingIconBtn) {
      btn = existingIconBtn;
      btn.id = 'notificationBtn';
    }
  }

  if (btn && !wrapper) {
    if (btn.parentElement && btn.parentElement.classList.contains('notification-wrapper')) {
      wrapper = btn.parentElement;
      wrapper.id = 'notifWrapper';
    } else {
      wrapper = document.createElement('div');
      wrapper.className = 'notification-wrapper';
      wrapper.id = 'notifWrapper';
      btn.parentElement.insertBefore(wrapper, btn);
      wrapper.appendChild(btn);
    }
  }

  if (!btn && !wrapper) {
    wrapper = document.createElement('div');
    wrapper.className = 'notification-wrapper';
    wrapper.id = 'notifWrapper';

    btn = document.createElement('button');
    btn.className = 'icon-btn';
    btn.id = 'notificationBtn';
    btn.setAttribute('aria-label', 'Notifications');
    btn.title = 'Notifications';
    btn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
      <span class="dot" id="notifBadgeDot"></span>
    `;

    const logoutBtn = topbarRight.querySelector('#logoutBtn');
    if (logoutBtn) {
      topbarRight.insertBefore(wrapper, logoutBtn);
    } else {
      topbarRight.appendChild(wrapper);
    }
    wrapper.appendChild(btn);
  }

  // Ensure dot exists inside button
  if (!btn.querySelector('.dot')) {
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.id = 'notifBadgeDot';
    btn.appendChild(dot);
  }

  // 2. Inject Popover inside wrapper if not present
  if (!document.getElementById('notificationPopover') && wrapper) {
    const popoverHtml = `
      <div class="notification-popover" id="notificationPopover" role="region" aria-label="Notifications Popover">
        <div class="notif-header">
          <div class="notif-header-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            <span>Alerts & Activity</span>
            <span class="notif-count-pill" id="notifCountPill">3 unread</span>
          </div>
          <div class="notif-header-actions">
            <button class="notif-action-btn" id="notifMarkAllBtn" title="Mark all alerts as read">Mark all read</button>
          </div>
        </div>
        <div class="notif-list" id="notifList"></div>
        <div class="notif-footer">
          <a href="audit-logs.html" title="Open hospital audit logs">System Logs</a>
          <button id="notifClearBtn" title="Clear all notification history">Clear All</button>
        </div>
      </div>
    `;
    wrapper.insertAdjacentHTML('beforeend', popoverHtml);
  }

  // 3. Attach button toggle listener
  btn.onclick = (e) => {
    e.stopPropagation();
    toggleNotificationPopover();
  };

  // 4. Attach Mark All & Clear All listeners
  const markAllBtn = document.getElementById('notifMarkAllBtn');
  if (markAllBtn) {
    markAllBtn.onclick = (e) => {
      e.stopPropagation();
      markAllNotificationsAsRead();
    };
  }

  const clearBtn = document.getElementById('notifClearBtn');
  if (clearBtn) {
    clearBtn.onclick = (e) => {
      e.stopPropagation();
      clearAllNotifications();
    };
  }

  // 5. Close on outside click
  if (!window._notifClickBound) {
    window._notifClickBound = true;
    document.addEventListener('click', (e) => {
      const popover = document.getElementById('notificationPopover');
      const targetWrapper = document.getElementById('notifWrapper');
      if (popover && popover.classList.contains('show')) {
        if (!targetWrapper || !targetWrapper.contains(e.target)) {
          popover.classList.remove('show');
        }
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const popover = document.getElementById('notificationPopover');
        if (popover && popover.classList.contains('show')) {
          popover.classList.remove('show');
        }
      }
    });
  }

  // 6. Initial render and Firestore sync
  renderNotificationItems();
  syncNotificationsFromFirestore();
  window.addEventListener('esh-firebase-auth-changed', (e) => {
    if (e.detail && e.detail.user) syncNotificationsFromFirestore();
  });
}

// Global notify helper
window.ESH_Notify = function (title, desc, category = 'system', link = '') {
  const id = 'notif-' + Date.now();
  const createdAt = new Date().toISOString();
  const notifs = getNotifications();
  const newNotif = {
    id,
    category,
    title,
    desc,
    time: 'Just now',
    createdAt,
    read: false,
    link
  };
  notifs.unshift(newNotif);
  if (notifs.length > 30) notifs.pop();
  saveNotifications(notifs);
  renderNotificationItems();
  showToast(title, category === 'critical' ? 'error' : 'info');

  const uid = window.ESH_Firebase?.auth?.currentUser?.uid;
  if (uid && window.ESH_Firebase?.db) {
    window.ESH_Firebase.db
      .collection('notifications')
      .doc(id)
      .set({
        id,
        category,
        title,
        desc,
        link,
        createdAt,
        actorUid: uid,
        readBy: [],
        dismissedBy: []
      })
      .catch(() => {});
  }
};

/* ---------------- Boot ---------------- */

function bootApp() {
  initTheme();

  // Every page except the sign-in page lives inside the protected app shell.
  const page = (location.pathname.split('/').pop() || '').toLowerCase();
  const onLoginPage =
    page === '' ||
    page === 'index.html' ||
    page === 'admin-register.html' ||
    page === 'patient-portal.html' ||
    !!document.querySelector('.login-shell') ||
    !!document.getElementById('loginForm') ||
    !!document.getElementById('formStaffLogin') ||
    !!document.getElementById('formAdminRegister');
  if (!onLoginPage) {
    requireAuth();
    const currentUser = getCurrentUser();
    const allowedRoles = PAGE_ROLE_ACCESS[page];
    if (allowedRoles && currentUser && !allowedRoles.includes(currentUser.role)) {
      location.replace('dashboard.html');
      return;
    }

    // Ensure shared shell component is mounted cleanly
    window.ESH_Shell?.mount?.();
    // Don't render sidebar anywhere - just add back button on non-dashboard pages
    document.querySelector('.app-shell')?.classList.add('no-sidebar');
    addBackButton();
    setupTopbarLayout();
    initSidebarIdentity();

    wireLogoutButtons();
    initNotificationsUI();
  }

  // Initialize Firebase UI badge and modal on all pages
  initFirebaseUI();
}

window.renderSidebar = renderSidebar;
window.initSidebarBehavior = initSidebarBehavior;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootApp);
} else {
  bootApp();
}
