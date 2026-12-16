(function () {
  const errBox = document.getElementById('adminRegError');
  const errText = document.getElementById('adminRegErrorText');
  const okBox = document.getElementById('adminRegSuccess');
  const okText = document.getElementById('adminRegSuccessText');
  const banner = document.getElementById('adminModeBanner');
  const submitTxt = document.getElementById('txtAdminRegisterSubmit');
  const inviteInput = document.getElementById('adminInviteCode');

  const urlParams = new URLSearchParams(location.search);
  const urlInvite = (urlParams.get('adminInvite') || '').trim();
  if (urlInvite && inviteInput) {
    inviteInput.value = urlInvite;
  }

  function clearMessages() {
    errBox?.classList.remove('show');
    okBox?.classList.remove('show');
  }

  function showError(msg) {
    okBox?.classList.remove('show');
    if (errText) errText.textContent = msg || 'Registration failed.';
    errBox?.classList.add('show');
  }

  function showSuccess(msg) {
    errBox?.classList.remove('show');
    if (okText) okText.textContent = msg || 'Success.';
    okBox?.classList.add('show');
  }

  function nameToHandle(name) {
    return String(name || '')
      .trim()
      .toLowerCase()
      .replace(/['"]/g, '')
      .replace(/^(dr\.|dr|mr\.|mr|mrs\.|mrs|ms\.|ms|prof\.|prof)\s+/i, '')
      .trim()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '');
  }

  function normalizeEmail(raw) {
    if (!raw) return '';
    const val = raw.trim().toLowerCase();
    const atIndex = val.lastIndexOf('@');
    if (atIndex === -1) {
      const handle = val.replace(/\.+$/, '');
      return handle ? handle + '@gmail.com' : '';
    }
    const domain = val.slice(atIndex + 1);
    if ('gmail.com'.startsWith(domain)) {
      return val.slice(0, atIndex + 1) + 'gmail.com';
    }
    return val;
  }

  document.querySelectorAll('[data-toggle-pwd]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.togglePwd);
      if (!input) return;
      input.type = input.type === 'password' ? 'text' : 'password';
    });
  });

  const nameEl = document.getElementById('adminName');
  const emailEl = document.getElementById('adminEmail');
  const pillBtn = document.getElementById('btnAdminDomainPill');
  let manualEmailEdit = false;

  function updatePill() {
    if (!emailEl || !pillBtn) return;
    const val = emailEl.value.trim();
    const atIndex = val.lastIndexOf('@');
    const domain = atIndex >= 0 ? val.slice(atIndex + 1).toLowerCase() : '';
    if (val && (atIndex === -1 || (domain !== 'gmail.com' && 'gmail.com'.startsWith(domain)))) {
      pillBtn.style.display = 'inline-flex';
      pillBtn.textContent = val.endsWith('@') ? 'gmail.com' : '+ @gmail.com';
    } else {
      pillBtn.style.display = 'none';
    }
  }

  nameEl?.addEventListener('input', () => {
    if (!manualEmailEdit && emailEl) {
      const handle = nameToHandle(nameEl.value);
      emailEl.value = handle ? `${handle}@gmail.com` : '';
      updatePill();
    }
  });

  emailEl?.addEventListener('input', () => {
    const val = emailEl.value.trim();
    if (!val) {
      manualEmailEdit = false;
    } else {
      manualEmailEdit = val !== `${nameToHandle(nameEl?.value)}@gmail.com`;
    }
    updatePill();
  });

  emailEl?.addEventListener('blur', () => {
    if (emailEl.value.trim()) {
      emailEl.value = normalizeEmail(emailEl.value);
      updatePill();
    }
  });

  pillBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    if (emailEl) {
      emailEl.value = normalizeEmail(emailEl.value);
      updatePill();
      emailEl.focus();
    }
  });

  async function loadBootstrapStatus() {
    if (!banner) return;
    if (urlInvite) {
      banner.classList.add('ready');
      banner.innerHTML =
        '<b>Admin Invite Link Detected:</b> Your single-use invitation is ready. Submit below to activate your Administrator account immediately.';
      if (submitTxt) submitTxt.textContent = 'Activate Administrator Account';
      return;
    }

    try {
      const resp = await fetch('/api/auth/bootstrap-status', { cache: 'no-store' });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        banner.classList.remove('ready');
        banner.innerHTML =
          '<b>Server Restart Required:</b> The running server does not have the latest admin endpoints yet. Restart <code>npm start</code> and refresh this page.';
        return;
      }
      if (data.allowAdminBootstrap) {
        banner.classList.add('ready');
        banner.innerHTML =
          '<b>Initial Admin Setup:</b> No active Hospital Administrator exists yet. Submitting this form will create and activate your Administrator account immediately.';
        if (submitTxt) submitTxt.textContent = 'Create Primary Administrator';
      } else {
        banner.classList.remove('ready');
        banner.innerHTML =
          '<b>Admin Authorization:</b> An administrator already exists. Enter an <b>Admin Invite Code</b> to activate immediately, or leave it blank to send an admin approval request to Staff Management.';
        if (submitTxt) submitTxt.textContent = 'Register Administrator';
      }
    } catch {
      banner.textContent = 'Connect through the server (npm start) to register an Administrator account.';
    }
  }

  document.getElementById('formAdminRegister')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearMessages();

    const name = (nameEl?.value || '').trim();
    let rawEmail = (emailEl?.value || '').trim();
    if (!rawEmail && name) rawEmail = nameToHandle(name);
    const email = normalizeEmail(rawEmail);
    if (email && emailEl) emailEl.value = email;

    let inviteToken = (inviteInput?.value || '').trim();
    if (/^https?:\/\//i.test(inviteToken) || inviteToken.includes('adminInvite=')) {
      try {
        const parsed = new URL(inviteToken, location.origin);
        inviteToken = (parsed.searchParams.get('adminInvite') || inviteToken).trim();
      } catch (_) {}
    }
    const password = document.getElementById('adminPassword')?.value || '';
    const confirm = document.getElementById('adminConfirmPassword')?.value || '';

    const btn = document.getElementById('btnAdminRegisterSubmit');
    const spinner = document.getElementById('spinnerAdminRegister');
    const defaultLabel = submitTxt?.textContent || 'Create Administrator Account';

    if (name.length < 2) {
      showError('Please enter your full name.');
      return;
    }
    if (!email || !email.includes('@')) {
      showError('Please enter a valid email address.');
      return;
    }
    const pwdCheck = window.ESH_PasswordPolicy?.check(password);
    if (pwdCheck && !pwdCheck.valid) {
      showError(pwdCheck.message);
      return;
    }
    if (!pwdCheck && password.length < 8) {
      showError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirm) {
      showError('Passwords do not match.');
      return;
    }

    btn.disabled = true;
    if (spinner) spinner.style.display = 'inline-block';
    if (submitTxt) submitTxt.textContent = 'Creating Admin Account…';

    try {
      if (!window.ESH_Firebase?.adminRegister) {
        throw new Error('Firebase service is still initializing. Please try again.');
      }
      const res = await window.ESH_Firebase.adminRegister({ name, email, password, inviteToken });
      if (res.status === 'active') {
        showSuccess('Administrator account activated in Firebase! Redirecting to dashboard…');
        setTimeout(() => location.replace('dashboard.html'), 700);
        return;
      }

      e.target.reset();
      manualEmailEdit = false;
      showSuccess(
        'Admin registration request submitted to Firebase! Verify your email and ask an existing Administrator to approve it in Staff Management.'
      );
    } catch (err) {
      showError(err.message || 'Could not register administrator account.');
    } finally {
      btn.disabled = false;
      if (spinner) spinner.style.display = 'none';
      if (submitTxt) submitTxt.textContent = defaultLabel;
    }
  });

  window.ESH_PasswordPolicy?.attachMeter('adminPassword');
  loadBootstrapStatus();
})();
