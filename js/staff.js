/* ==========================================================================
   MedIndex — staff management (js/staff.js)
   Client-side mock data store (persisted in localStorage) powering the
   staff directory table, role summary cards, filters, and the add/edit modal.
   ========================================================================== */

(function () {
  const STORAGE_KEY = 'hps-staff';
  const PAGE_SIZE = 8;

  const ROLE_LABEL = {
    admin: 'Admin',
    doctor: 'Doctor',
    receptionist: 'Receptionist',
    labtech: 'Lab Technician'
  };
  const APPROVABLE_ROLES = ['admin', 'doctor', 'receptionist', 'labtech'];
  const escapeHtml = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (character) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;'
        })[character]
    );

  function saveStaff(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  let staff = [];
  let currentPage = 1;

  async function syncStaffWithFirestore() {
    if (window.ESH_Firebase && window.ESH_Firebase.Staff) {
      try {
        const liveList = await window.ESH_Firebase.Staff.getAll();
        staff = Array.isArray(liveList) ? liveList : [];
        saveStaff(staff);
        refreshAll();
      } catch (err) {
        console.warn('[Staff Sync] Firestore fetch error:', err);
        showToast(`Staff directory could not be loaded: ${err.message}`, 'error');
      }
    }
  }

  /* ---------------- Role summary cards ---------------- */

  function renderRoleSummary() {
    const el = document.getElementById('roleSummary');
    if (!el) return;

    const counts = { admin: 0, doctor: 0, receptionist: 0, labtech: 0 };
    const inactiveCounts = { admin: 0, doctor: 0, receptionist: 0, labtech: 0 };
    staff.forEach((s) => {
      const status = String(s.status || 'active').toLowerCase();
      if (status === 'pending' || status === 'rejected') return;
      if (counts[s.role] !== undefined) {
        counts[s.role]++;
        if (status === 'inactive') inactiveCounts[s.role]++;
      }
    });

    const cards = [
      {
        key: 'admin',
        label: 'Admins',
        icon: 'coral',
        svg: '<path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z"/>'
      },
      {
        key: 'doctor',
        label: 'Doctors',
        icon: 'blue',
        svg: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'
      },
      {
        key: 'receptionist',
        label: 'Receptionists',
        icon: 'amber',
        svg: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a4 4 0 0 1 8 0v2"/>'
      },
      {
        key: 'labtech',
        label: 'Lab Technicians',
        icon: 'mint',
        svg: '<path d="M9 2v6l-6 10a2 2 0 0 0 2 3h14a2 2 0 0 0 2-3l-6-10V2"/><line x1="8" y1="2" x2="16" y2="2"/>'
      }
    ];

    el.innerHTML = cards
      .map(
        (c, i) => `
      <div class="stat-card" style="animation-delay:${(i * 0.06).toFixed(2)}s">
        <div class="row-top">
          <div class="icon-box ${c.icon}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${c.svg}</svg>
          </div>
        </div>
        <div class="value">${counts[c.key]}</div>
        <div class="label">${c.label}${inactiveCounts[c.key] ? ` · ${inactiveCounts[c.key]} inactive` : ''}</div>
      </div>
    `
      )
      .join('');
  }

  /* ---------------- Table ---------------- */

  function initials(name) {
    return name
      .replace(/^Dr\.\s*/i, '')
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }

  function getFiltered() {
    const role = document.getElementById('filterRole')?.value || '';
    const status = document.getElementById('filterStatus')?.value || '';
    const q = (document.getElementById('filterSearch')?.value || '').trim().toLowerCase();

    return staff.filter((s) => {
      const name = String(s.name || '').toLowerCase();
      const id = String(s.id || s.staffId || '').toLowerCase();
      if (role && s.role !== role) return false;
      if (status && s.status !== status) return false;
      if (q && !(name.includes(q) || id.includes(q))) return false;
      return true;
    });
  }

  function renderTable() {
    const body = document.getElementById('staffTableBody');
    if (!body) return;

    const filtered = getFiltered();
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    currentPage = Math.min(currentPage, totalPages);
    const start = (currentPage - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(start, start + PAGE_SIZE);

    if (!pageItems.length) {
      body.innerHTML = `<tr class="empty-row"><td colspan="7">No staff members match these filters.</td></tr>`;
    } else {
      body.innerHTML = pageItems
        .map((s) => {
          const id = String(s.id || s.staffId || s._docId || '');
          const role = Object.hasOwn(ROLE_LABEL, s.role) ? s.role : '';
          const status = ['active', 'inactive', 'pending'].includes(s.status) ? s.status : 'inactive';
          return `
        <tr>
          <td class="staff-id">${escapeHtml(id)}</td>
          <td>
            <div class="staff-name-cell">
              <div class="mini-avatar">${escapeHtml(initials(String(s.name || '')))}</div>
              <span>${escapeHtml(s.name)}</span>
            </div>
          </td>
          <td><span class="role-pill ${role}">${escapeHtml(ROLE_LABEL[role] || 'Unknown')}</span></td>
          <td>${escapeHtml(s.dept)}</td>
          <td>${escapeHtml(s.email)}</td>
          <td><span class="status-pill ${status}">${escapeHtml(status[0].toUpperCase() + status.slice(1))}</span></td>
          <td>
            <div class="row-actions">
              <button class="edit-btn" data-id="${escapeHtml(id)}" title="Edit">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/></svg>
              </button>
              <button class="danger delete-btn" data-id="${escapeHtml(id)}" title="Delete Staff Member">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>
              </button>
            </div>
          </td>
        </tr>
      `;
        })
        .join('');
    }

    const infoEl = document.getElementById('staffPageInfo');
    if (infoEl) {
      const shownFrom = filtered.length ? start + 1 : 0;
      const shownTo = Math.min(start + PAGE_SIZE, filtered.length);
      infoEl.textContent = `Showing ${shownFrom}–${shownTo} of ${filtered.length} staff members`;
    }

    const pagesEl = document.getElementById('staffPages');
    if (pagesEl) {
      let html = '';
      for (let p = 1; p <= totalPages; p++) {
        html += `<button class="${p === currentPage ? 'current' : ''}" data-page="${p}">${p}</button>`;
      }
      pagesEl.innerHTML = html;
      pagesEl.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          currentPage = Number(btn.dataset.page);
          renderTable();
        });
      });
    }

    body
      .querySelectorAll('.edit-btn')
      .forEach((btn) => btn.addEventListener('click', () => openEdit(btn.dataset.id)));
    body
      .querySelectorAll('.delete-btn')
      .forEach((btn) => btn.addEventListener('click', () => removeStaff(btn.dataset.id, btn)));
  }

  function refreshAll() {
    renderRoleSummary();
    renderTable();
  }

  async function loadPendingStaff() {
    const body = document.getElementById('pendingStaffBody');
    const message = document.getElementById('pendingStaffMessage');
    if (!body || !window.ESH_Firebase?.getPendingStaff) return;

    body.innerHTML = '<tr><td colspan="5">Loading…</td></tr>';
    try {
      const result = await window.ESH_Firebase.getPendingStaff();
      const requests = Array.isArray(result.requests) ? result.requests : [];
      if (!requests.length) {
        body.innerHTML = '<tr><td colspan="5">No pending registration requests.</td></tr>';
        message.textContent = '';
        return;
      }
      body.innerHTML = requests
        .map(
          (request) => `
        <tr>
          <td>${escapeHtml(request.name)}</td>
          <td>${escapeHtml(request.email)}</td>
          <td>${escapeHtml(ROLE_LABEL[request.requestedRole] || 'Unknown')}</td>
          <td>
            <span class="badge" style="font-size:0.75rem; font-weight:600; padding:0.2rem 0.55rem; border-radius:4px; ${request.emailVerified ? 'background:rgba(16,185,129,0.15); color:var(--color-mint-500);' : 'background:rgba(245,158,11,0.15); color:var(--color-amber-500);'}">
              ${request.emailVerified ? 'Verified' : 'Pending Verification'}
            </span>
          </td>
          <td class="pending-actions">
            <select class="pending-role" aria-label="Approved role" data-uid="${escapeHtml(request.uid)}">
              ${APPROVABLE_ROLES.map((role) => `<option value="${role}" ${request.requestedRole === role ? 'selected' : ''}>${ROLE_LABEL[role]}</option>`).join('')}
            </select>
            <button class="btn btn-primary btn-sm approve-staff-btn" data-uid="${escapeHtml(request.uid)}">Approve</button>
            <button class="btn btn-outline btn-sm reject-staff-btn" data-uid="${escapeHtml(request.uid)}">Reject</button>
          </td>
        </tr>
      `
        )
        .join('');
      message.textContent = requests.length
        ? 'Admin approval will activate the account, assign a staff ID, and grant hospital access.'
        : '';
      body.querySelectorAll('.approve-staff-btn').forEach((button) => {
        button.addEventListener('click', async () => {
          const roleSelect = body.querySelector(
            `.pending-role[data-uid="${CSS.escape(button.dataset.uid)}"]`
          );
          const selectedRole = roleSelect ? roleSelect.value : 'doctor';
          button.disabled = true;
          button.textContent = 'Approving…';
          try {
            await window.ESH_Firebase.approveStaff(button.dataset.uid, selectedRole);
            await loadPendingStaff();
            await syncStaffWithFirestore();
            showToast(
              `Staff registration approved as ${ROLE_LABEL[selectedRole] || selectedRole}.`,
              'success'
            );
          } catch (err) {
            message.textContent = err.message || 'Could not approve this registration.';
            button.disabled = false;
            button.textContent = 'Approve';
            showToast(err.message || 'Approval failed.', 'error');
          }
        });
      });
      body.querySelectorAll('.reject-staff-btn').forEach((button) => {
        button.addEventListener('click', async () => {
          if (!confirm('Reject this staff registration? The account will be disabled.')) return;
          button.disabled = true;
          button.textContent = 'Rejecting…';
          try {
            await window.ESH_Firebase.rejectStaff(button.dataset.uid);
            await loadPendingStaff();
            showToast('Staff registration rejected.', 'info');
          } catch (err) {
            message.textContent = err.message || 'Could not reject this registration.';
            button.disabled = false;
            button.textContent = 'Reject';
            showToast(err.message || 'Rejection failed.', 'error');
          }
        });
      });
    } catch (err) {
      body.innerHTML = '<tr><td colspan="5">Registration requests could not be loaded.</td></tr>';
      message.textContent = err.message || 'Could not load pending staff registrations.';
    }
  }

  /* ---------------- Modal: add / edit ---------------- */

  function openAdd() {
    document.getElementById('staffModalTitle').textContent = 'Add Staff Member';
    document.getElementById('staffEditId').value = '';
    document.getElementById('staffForm').reset();
    const pwdInput = document.getElementById('staffPassword');
    const pwdHint = document.getElementById('staffPasswordHint');
    if (pwdInput) {
      pwdInput.required = true;
      pwdInput.value = '';
      pwdInput.placeholder = '8+ chars, a-z, A-Z, 0-9, symbol';
    }
    staffPwdMeter?.refresh();
    if (pwdHint) pwdHint.textContent = '(required for new login)';
    openModal('staffModal');
  }

  function openEdit(id) {
    const s = staff.find((x) => x.id === id || x.staffId === id || x._docId === id);
    if (!s) return;
    document.getElementById('staffModalTitle').textContent = 'Edit Staff Member';
    document.getElementById('staffEditId').value = s.id || s.staffId || s._docId || '';
    document.getElementById('staffName').value = s.name;
    document.getElementById('staffRole').value = s.role;
    document.getElementById('staffDept').value = s.dept;
    document.getElementById('staffStatus').value = s.status;
    document.getElementById('staffEmail').value = s.email;
    const pwdInput = document.getElementById('staffPassword');
    const pwdHint = document.getElementById('staffPasswordHint');
    if (pwdInput) {
      pwdInput.required = false;
      pwdInput.value = '';
      pwdInput.placeholder = 'Leave blank to keep existing password';
    }
    staffPwdMeter?.refresh();
    if (pwdHint) pwdHint.textContent = '(optional when editing)';
    openModal('staffModal');
  }

  function nextIdFor(role) {
    const prefix = { admin: 'ADM', doctor: 'DR', receptionist: 'RC', labtech: 'LT' }[role];
    const nums = staff
      .filter((s) => s.id.startsWith(prefix + '-'))
      .map((s) => Number(s.id.split('-')[1]) || 0);
    const next = (nums.length ? Math.max(...nums) : 1000) + 1;
    return `${prefix}-${next}`;
  }

  async function saveStaffMember() {
    const form = document.getElementById('staffForm');
    if (!form.reportValidity()) return;

    const editId = document.getElementById('staffEditId').value;
    const role = document.getElementById('staffRole').value;
    const existing = staff.find(
      (member) => member.id === editId || member.staffId === editId || member._docId === editId
    );
    const password = document.getElementById('staffPassword')?.value || '';
    if ((!existing || password.length > 0) && window.ESH_PasswordPolicy?.check) {
      const pwdCheck = window.ESH_PasswordPolicy.check(password);
      if (!pwdCheck.valid) {
        showToast(pwdCheck.message, 'error');
        return;
      }
    }
    const record = {
      id: editId || nextIdFor(role),
      name: document.getElementById('staffName').value.trim(),
      role,
      dept: document.getElementById('staffDept').value.trim(),
      email: document.getElementById('staffEmail').value.trim(),
      status: document.getElementById('staffStatus').value
    };
    if (password) record.password = password;
    if (existing?.uid) record.uid = existing.uid;
    if (existing?._docId) record._docId = existing._docId;

    const saveButton = document.getElementById('saveStaffBtn');
    saveButton.disabled = true;
    try {
      if (!window.ESH_Firebase?.Staff) throw new Error('Staff service is unavailable.');
      await window.ESH_Firebase.Staff.save(record);
      closeModal('staffModal');
      await syncStaffWithFirestore();
      showToast(
        editId ? 'Staff member updated in Firebase.' : 'Staff account created in Firebase.',
        'success'
      );
    } catch (err) {
      showToast(err.message || 'Could not save the staff member.', 'error');
    } finally {
      saveButton.disabled = false;
    }
  }

  async function removeStaff(id, triggerBtn) {
    const s = staff.find((x) => x.id === id || x.staffId === id || x._docId === id);
    if (!s) return;
    if (!confirm(`Delete ${s.name}? Their staff account and directory access will be permanently revoked.`))
      return;
    if (triggerBtn) triggerBtn.disabled = true;
    try {
      if (!window.ESH_Firebase?.Staff) throw new Error('Staff service is unavailable.');
      await window.ESH_Firebase.Staff.delete(id, s);
      staff = staff.filter(
        (member) => member.id !== id && member.staffId !== id && member._docId !== s._docId
      );
      saveStaff(staff);
      refreshAll();
      await syncStaffWithFirestore();
      showToast(`${s.name} deleted.`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not remove the staff member.', 'error');
    } finally {
      if (triggerBtn && triggerBtn.isConnected) triggerBtn.disabled = false;
    }
  }

  /* ---------------- Boot ---------------- */

  let staffPwdMeter = null;

  document.addEventListener('DOMContentLoaded', () => {
    if (!document.getElementById('staffTableBody')) return; // not on staff page
    staffPwdMeter = window.ESH_PasswordPolicy?.attachMeter('staffPassword', { optional: true }) || null;

    refreshAll();
    const loadAuthorizedDirectory = () => {
      syncStaffWithFirestore();
      loadPendingStaff();
    };
    (async () => {
      try {
        if (window.ESH_Firebase?.ensureReady) {
          await window.ESH_Firebase.ensureReady();
        }
        if (window.ESH_Firebase?.auth?.currentUser) {
          loadAuthorizedDirectory();
        }
      } catch (_) {}
    })();
    window.addEventListener('esh-firebase-auth-changed', (event) => {
      if (event.detail && event.detail.user) loadAuthorizedDirectory();
    });

    document.getElementById('addStaffBtn')?.addEventListener('click', openAdd);
    document.getElementById('inviteAdminBtn')?.addEventListener('click', async () => {
      const btn = document.getElementById('inviteAdminBtn');
      if (btn) btn.disabled = true;
      try {
        const res = await window.ESH_Firebase.createAdminInvitation();
        const inviteUrl = new URL('admin-register.html', location.origin);
        inviteUrl.searchParams.set('adminInvite', res.token);
        try {
          await navigator.clipboard.writeText(inviteUrl.href);
          showToast(`Admin invite link copied! Code: ${res.token}`, 'success', 5500);
        } catch {
          prompt('Copy this 24-hour Admin Invite Link (or code after adminInvite=):', inviteUrl.href);
        }
      } catch (err) {
        showToast(err.message || 'Could not generate admin invite link.', 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    });
    document.getElementById('saveStaffBtn')?.addEventListener('click', saveStaffMember);
    document.getElementById('filterRole')?.addEventListener('change', () => {
      currentPage = 1;
      renderTable();
    });
    document.getElementById('filterStatus')?.addEventListener('change', () => {
      currentPage = 1;
      renderTable();
    });
    document.getElementById('filterSearch')?.addEventListener('input', () => {
      currentPage = 1;
      renderTable();
    });
  });
})();
