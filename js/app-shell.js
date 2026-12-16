/* ==========================================================================
   MedIndex · ES Hospital — Reusable App Shell Component (js/app-shell.js)
   Renders the shared sidebar placeholder, topbar header, and footer across
   all authenticated application pages from declarative .app-shell attributes.
   ========================================================================== */

(function () {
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

  function buildTopbarHtml(title, crumb, isDashboard) {
    const safeTitle = escapeHtml(title || 'Dashboard');
    const safeCrumb = escapeHtml(crumb || '');

    if (isDashboard) {
      return `
      <header class="topbar" data-topbar-reorganized="true">
        <div class="topbar-left">
          <div class="topbar-brand">
            <div class="mark">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="#343a40" stroke="white" stroke-width="2"><circle cx="12" cy="12" r="10" fill="#343a40"/><path d="M12 8v8M8 12h8" stroke="white" stroke-width="2.5" stroke-linecap="round"/></svg>
            </div>
            <span>MedIndex</span>
          </div>
          <div class="avatar" id="sbAvatar">--</div>
          <div class="topbar-user-block">
            <div class="topbar-doctor-header">
              <h1 class="topbar-doctor-name" id="sbUserName">—</h1>
              <span class="topbar-doctor-role" id="sbUserRole">—</span>
            </div>
            <div class="crumb topbar-page-crumb" id="headerCrumbDate">
              <span class="topbar-page-tag">${safeTitle}</span>
              <span class="crumb-separator">·</span>
              <span class="crumb-sub">Overview / Today · <span id="topbarLiveDate">Loading…</span></span>
            </div>
          </div>
        </div>
        <div class="topbar-right">
          <button class="btn-icon theme-toggle" type="button" aria-label="Toggle dark mode">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
          </button>
          <button class="btn btn-outline btn-sm" type="button" id="logoutBtn">Sign out</button>
        </div>
      </header>`;
    }

    return `
    <header class="topbar" data-topbar-reorganized="true">
      <div class="topbar-left">
        <button class="btn-icon mobile-menu-btn" type="button" aria-label="Open menu">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
        <div class="avatar" id="sbAvatar">--</div>
        <div class="topbar-user-block">
          <div class="topbar-doctor-header">
            <h1 class="topbar-doctor-name" id="sbUserName">—</h1>
            <span class="topbar-doctor-role" id="sbUserRole">—</span>
          </div>
          <div class="crumb topbar-page-crumb" id="topbarPageCrumb">
            <span class="topbar-page-tag">${safeTitle}</span>${safeCrumb && safeCrumb !== safeTitle ? ` <span class="crumb-separator">·</span> <span class="crumb-sub">${safeCrumb}</span>` : ''}
          </div>
        </div>
      </div>
      <div class="topbar-right">
        <button class="btn-icon theme-toggle" type="button" aria-label="Toggle dark mode">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
        </button>
        <button class="btn btn-outline btn-sm" type="button" id="logoutBtn">Sign out</button>
      </div>
    </header>`;
  }

  function buildFooterHtml() {
    return `
    <footer class="app-footer">
      <span>MedIndex · ES Hospital — Role-Based Patient Record System</span>
      <span>Demo build — do not store real patient data without HIPAA / India DPDP compliance, encryption &amp; backups.</span>
    </footer>`;
  }

  function mountSharedShell() {
    const shell = document.querySelector('.app-shell');
    if (!shell) return;
    const mainCol = shell.querySelector('.main-col');
    if (!mainCol) return;

    if (!shell.querySelector('#sidebar')) {
      shell.insertAdjacentHTML(
        'afterbegin',
        '<aside class="sidebar" id="sidebar"></aside><div class="sidebar-overlay"></div>'
      );
    }

    if (!mainCol.querySelector('header.topbar')) {
      const title = shell.getAttribute('data-page-title') || document.title.split('·')[0].trim();
      const crumb = shell.getAttribute('data-page-crumb') || '';
      const isDashboard = shell.getAttribute('data-shell-dashboard') === 'true';
      mainCol.insertAdjacentHTML('afterbegin', buildTopbarHtml(title, crumb, isDashboard));
    }

    if (!mainCol.querySelector('footer.app-footer')) {
      mainCol.insertAdjacentHTML('beforeend', buildFooterHtml());
    }
  }

  window.ESH_Shell = {
    mount: mountSharedShell,
    buildTopbarHtml,
    buildFooterHtml
  };

  // Mount synchronously when loaded right before js/app.js at bottom of body
  mountSharedShell();
})();
