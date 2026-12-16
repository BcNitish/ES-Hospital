(function () {
  const invitationToken = new URLSearchParams(location.search).get('invite') || '';
  const loginPanel = document.getElementById('portalLoginPanel');
  const createPanel = document.getElementById('portalCreatePanel');
  const dashboard = document.getElementById('portalDashboard');
  const errorPanel = document.getElementById('portalError');
  const successPanel = document.getElementById('portalSuccess');
  let auth;
  let authFlowInProgress = false;
  let validatedUid = null;

  const themeIcons = {
    sun: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>',
    moon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
  };

  function applyTheme(theme) {
    const current = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', current);
    localStorage.setItem('hps-theme', current);
    document.querySelectorAll('.theme-toggle').forEach((button) => {
      const label = current === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
      button.innerHTML = current === 'dark' ? themeIcons.sun : themeIcons.moon;
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
    });
  }

  const savedTheme =
    localStorage.getItem('hps-theme') ||
    (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  applyTheme(savedTheme);
  document.querySelectorAll('.theme-toggle').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      const current = document.documentElement.getAttribute('data-theme') || 'dark';
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });
  });

  const resendVerifyBtn = document.getElementById('portalResendVerify');

  function showError(message) {
    successPanel.classList.remove('show');
    document.getElementById('portalErrorText').textContent = message;
    if (resendVerifyBtn) {
      resendVerifyBtn.hidden = !/verif/i.test(message || '');
    }
    errorPanel.classList.add('show');
  }

  function showSuccess(message) {
    errorPanel.classList.remove('show');
    if (resendVerifyBtn) resendVerifyBtn.hidden = true;
    document.getElementById('portalSuccessText').textContent = message;
    successPanel.classList.add('show');
  }

  function clearMessages() {
    errorPanel.classList.remove('show');
    successPanel.classList.remove('show');
    if (resendVerifyBtn) resendVerifyBtn.hidden = true;
  }

  function describeError(error, fallback) {
    if (error && error.code === 'auth/configuration-not-found') {
      return 'Firebase Authentication is not initialized for this project. In Firebase Console, open Build > Authentication and select Get started, then enable Email/Password under Sign-in method.';
    }
    if (error && error.code === 'auth/operation-not-allowed') {
      return 'Email/Password sign-in is not enabled. In Firebase Console, open Authentication > Sign-in method, enable Email/Password, and save.';
    }
    return error && error.message ? error.message : fallback;
  }

  async function apiRequest(path, user, method, body) {
    const token = await user.getIdToken();
    const response = await fetch(path, {
      method: method || 'GET',
      headers: Object.assign(
        { Authorization: `Bearer ${token}` },
        body ? { 'Content-Type': 'application/json' } : {}
      ),
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      credentials: 'same-origin'
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error('The patient service returned an invalid response.');
    }
    if (!response.ok) throw new Error(result.error || 'Patient access was denied.');
    return result;
  }

  function setBusy(button, busy, label) {
    button.disabled = busy;
    button.textContent = busy ? 'Please wait…' : label;
  }

  document.querySelectorAll('[data-password-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.passwordToggle);
      if (!input) return;
      input.type = input.type === 'password' ? 'text' : 'password';
      button.setAttribute('aria-label', input.type === 'password' ? 'Show password' : 'Hide password');
    });
  });

  function appendField(container, label, value) {
    if (value === undefined || value === null || value === '') return;
    const row = document.createElement('p');
    row.className = 'portal-record-field';
    const name = document.createElement('span');
    name.textContent = label;
    const text = document.createElement('b');
    text.textContent = String(value);
    row.append(name, text);
    container.append(row);
  }

  function renderSection(container, title, records, fields) {
    const section = document.createElement('section');
    section.className = 'portal-record-section';
    const heading = document.createElement('h3');
    heading.className = 'portal-record-section-title';
    heading.textContent = title;
    section.append(heading);

    if (!records.length) {
      const empty = document.createElement('p');
      empty.className = 'portal-empty';
      empty.textContent = 'No records available.';
      section.append(empty);
    } else {
      const grid = document.createElement('div');
      grid.className = 'portal-record-grid';
      records.forEach((record) => {
        const card = document.createElement('article');
        card.className = 'portal-record-card';
        fields.forEach(([key, label]) => appendField(card, label, record[key]));
        grid.append(card);
      });
      section.append(grid);
    }
    container.append(section);
  }

  function renderPortal(data) {
    const profile = data.patient || {};
    document.getElementById('portalWelcome').textContent = `Welcome, ${profile.name || 'Patient'}`;
    document.getElementById('portalMrn').textContent = profile.mrn ? `Patient ID: ${profile.mrn}` : '';
    document.getElementById('portalSummary').innerHTML = [
      ['Appointments', (data.appointments || []).length],
      ['Diagnoses', (data.diagnoses || []).length],
      ['Prescriptions', (data.prescriptions || []).length],
      ['Lab requests', (data.labRequests || []).length]
    ]
      .map(
        ([label, value]) =>
          `<div class="portal-summary-card"><span>${label}</span><strong>${value}</strong></div>`
      )
      .join('');

    const sections = document.getElementById('portalRecordSections');
    sections.replaceChildren();
    renderSection(
      sections,
      'Patient information',
      [profile],
      [
        ['age', 'Age'],
        ['gender', 'Gender'],
        ['bloodGroup', 'Blood group'],
        ['phone', 'Phone'],
        ['email', 'Email'],
        ['department', 'Department'],
        ['doctor', 'Care provider'],
        ['condition', 'Condition'],
        ['status', 'Status'],
        ['admissionDate', 'Admission date']
      ]
    );
    renderSection(sections, 'Appointments', data.appointments || [], [
      ['date', 'Date'],
      ['time', 'Time'],
      ['type', 'Appointment'],
      ['doctorName', 'Care provider'],
      ['dept', 'Department'],
      ['status', 'Status']
    ]);
    renderSection(sections, 'Diagnoses', data.diagnoses || [], [
      ['date', 'Date'],
      ['condition', 'Diagnosis'],
      ['category', 'Category'],
      ['icdCode', 'Code'],
      ['severity', 'Severity'],
      ['doctor', 'Care provider'],
      ['notes', 'Notes']
    ]);
    renderSection(sections, 'Prescriptions', data.prescriptions || [], [
      ['date', 'Date'],
      ['medication', 'Medication'],
      ['dosage', 'Dosage'],
      ['frequency', 'Frequency'],
      ['duration', 'Duration'],
      ['doctor', 'Prescriber'],
      ['status', 'Status'],
      ['notes', 'Instructions']
    ]);
    renderSection(sections, 'Lab requests', data.labRequests || [], [
      ['date', 'Date'],
      ['testName', 'Test'],
      ['urgency', 'Priority'],
      ['status', 'Status'],
      ['department', 'Department'],
      ['result', 'Result'],
      ['resultNotes', 'Result notes'],
      ['notes', 'Notes']
    ]);
    renderSection(sections, 'Medical reports', data.reports || [], [
      ['date', 'Date'],
      ['title', 'Report'],
      ['type', 'Type'],
      ['status', 'Status'],
      ['doctor', 'Care provider'],
      ['findings', 'Findings'],
      ['summary', 'Summary'],
      ['plan', 'Plan']
    ]);
    loginPanel.hidden = true;
    createPanel.hidden = true;
    dashboard.hidden = false;
  }

  document.getElementById('showCreateAccount').addEventListener('click', () => {
    clearMessages();
    loginPanel.hidden = true;
    createPanel.hidden = false;
    const focusEl = invitationToken
      ? document.getElementById('newPortalEmail')
      : document.getElementById('newPortalName');
    focusEl?.focus();
  });

  document.getElementById('backToPortalLogin').addEventListener('click', () => {
    clearMessages();
    createPanel.hidden = true;
    loginPanel.hidden = false;
  });

  document.getElementById('portalForgotPassword')?.addEventListener('click', async () => {
    clearMessages();
    const email = document.getElementById('portalEmail').value.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      showError('Enter your registered email address above, then click Forgot password.');
      return;
    }
    try {
      await auth.sendPasswordResetEmail(email);
      showSuccess(`Password reset link sent to ${email}. Check your inbox.`);
    } catch (error) {
      showError(describeError(error, 'Could not send password reset email.'));
    }
  });

  resendVerifyBtn?.addEventListener('click', async () => {
    const email = document.getElementById('portalEmail').value.trim().toLowerCase();
    const password = document.getElementById('portalPassword').value;
    if (!email || !password) {
      showError('Enter your email and password, then click Resend verification email.');
      return;
    }
    authFlowInProgress = true;
    try {
      const cred = await auth.signInWithEmailAndPassword(email, password);
      if (cred.user.emailVerified) {
        showSuccess('Your email is already verified! Signing you in…');
        const data = await apiRequest('/api/patient/records', cred.user);
        renderPortal(data);
        validatedUid = cred.user.uid;
      } else {
        const verificationUrl = new URL('patient-portal.html', location.origin);
        if (invitationToken) verificationUrl.searchParams.set('invite', invitationToken);
        await cred.user.sendEmailVerification({ url: verificationUrl.href });
        await auth.signOut();
        showSuccess(`Verification email sent to ${email}. Check your inbox, then sign in.`);
      }
    } catch (error) {
      await auth.signOut().catch(() => {});
      showError(describeError(error, 'Could not resend verification email.'));
    } finally {
      authFlowInProgress = false;
    }
  });

  document.getElementById('portalCreateForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    clearMessages();

    const name = (document.getElementById('newPortalName')?.value || '').trim();
    const phone = (document.getElementById('newPortalPhone')?.value || '').trim();
    const mrn = (document.getElementById('newPortalMrn')?.value || '').trim().toUpperCase();
    const email = document.getElementById('newPortalEmail').value.trim().toLowerCase();
    const password = document.getElementById('newPortalPassword').value;
    const confirmation = document.getElementById('confirmPortalPassword').value;
    const button = document.getElementById('portalCreateButton');

    if (!invitationToken && name.length < 2) {
      showError('Enter your full name (at least 2 characters).');
      return;
    }
    const pwdCheck = window.ESH_PasswordPolicy?.check(password);
    if (pwdCheck && !pwdCheck.valid) {
      showError(pwdCheck.message);
      return;
    }
    if ((!pwdCheck && password.length < 8) || password !== confirmation) {
      showError(
        password.length < 8 ? 'Choose a password with at least 8 characters.' : 'The passwords do not match.'
      );
      return;
    }

    setBusy(button, true, 'Create account and verify email');
    authFlowInProgress = true;
    let credential = null;
    try {
      await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
      credential = await auth.createUserWithEmailAndPassword(email, password);
      if (name) {
        await credential.user.updateProfile({ displayName: name });
      }
      const verificationUrl = new URL('patient-portal.html', location.origin);
      if (invitationToken) {
        verificationUrl.searchParams.set('invite', invitationToken);
      } else {
        await apiRequest('/api/patient/signup', credential.user, 'POST', { name, phone, mrn });
      }
      try {
        await credential.user.sendEmailVerification({ url: verificationUrl.href });
      } catch (verificationError) {
        if (invitationToken) {
          try {
            await credential.user.delete();
          } catch (cleanupError) {
            console.error(
              '[Patient Portal] Could not remove an account without a verification email:',
              cleanupError
            );
            await auth.signOut();
            throw new Error(
              'The verification email could not be sent and the incomplete account could not be removed. Contact hospital support.'
            );
          }
          throw new Error(`Could not send the verification email: ${verificationError.message}`);
        }
      }
      await auth.signOut();
      event.target.reset();
      createPanel.hidden = true;
      loginPanel.hidden = false;
      document.getElementById('portalEmail').value = email;
      showSuccess(
        invitationToken
          ? 'Check your invited email and verify your address. Then return here and sign in to activate your portal account.'
          : 'Account created! Check your email and verify your address, then sign in to view your Patient Portal.'
      );
    } catch (error) {
      if (credential?.user) {
        await credential.user.delete().catch(() => auth.signOut().catch(() => {}));
      }
      showError(describeError(error, 'Could not create the patient portal account.'));
    } finally {
      authFlowInProgress = false;
      setBusy(button, false, 'Create account and verify email');
    }
  });

  document.getElementById('portalLoginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    clearMessages();
    const email = document.getElementById('portalEmail').value.trim().toLowerCase();
    const password = document.getElementById('portalPassword').value;
    const button = document.getElementById('portalLoginButton');
    setBusy(button, true, 'Sign in');
    authFlowInProgress = true;
    try {
      await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
      const credential = await auth.signInWithEmailAndPassword(email, password);
      if (invitationToken) {
        await apiRequest('/api/patient/invitation/claim', credential.user, 'POST', {
          token: invitationToken
        });
        const cleanUrl = new URL(location.href);
        cleanUrl.searchParams.delete('invite');
        history.replaceState(null, '', cleanUrl);
      }
      const data = await apiRequest('/api/patient/records', credential.user);
      renderPortal(data);
      validatedUid = credential.user.uid;
    } catch (error) {
      if (auth.currentUser) await auth.signOut();
      validatedUid = null;
      showError(describeError(error, 'Could not sign in to the Patient Portal.'));
    } finally {
      authFlowInProgress = false;
      setBusy(button, false, 'Sign in');
    }
  });

  document.getElementById('portalSignOut').addEventListener('click', async () => {
    authFlowInProgress = true;
    try {
      await auth.signOut();
      validatedUid = null;
      dashboard.hidden = true;
      loginPanel.hidden = false;
      document.getElementById('portalLoginForm').reset();
      clearMessages();
    } catch (error) {
      showError(describeError(error, 'Could not sign out.'));
    } finally {
      authFlowInProgress = false;
    }
  });

  async function initializePortal() {
    const selfSignupFields = document.getElementById('portalSelfSignupFields');
    const createTitle = document.getElementById('portalCreateTitle');
    const createSub = document.getElementById('portalCreateSubtitle');
    const prompt = document.getElementById('invitationPrompt');
    const showBtn = document.getElementById('showCreateAccount');
    if (invitationToken) {
      if (selfSignupFields) selfSignupFields.hidden = true;
      if (createTitle) createTitle.textContent = 'Activate your account';
      if (createSub)
        createSub.textContent =
          'Use the email address the hospital sent the invitation to. Email verification is required.';
      if (prompt)
        prompt.textContent =
          'Have a new one-time invitation? Create your portal account using the invited email.';
      if (showBtn) showBtn.textContent = 'Activate invitation';
    } else {
      if (selfSignupFields) selfSignupFields.hidden = false;
    }
    await window.ESH_FIREBASE_CONFIG.fetchFromServer();
    const config = window.ESH_FIREBASE_CONFIG.get();
    if (!config.apiKey || !config.projectId) {
      throw new Error(
        'Patient sign-in is unavailable. Configure Firebase and the trusted server before using the portal.'
      );
    }
    const app =
      firebase.apps.find((item) => item.name === 'patient-portal') ||
      firebase.initializeApp(config, 'patient-portal');
    auth = app.auth();
    auth.onAuthStateChanged(async (user) => {
      if (!user || authFlowInProgress || validatedUid === user.uid) return;
      authFlowInProgress = true;
      try {
        const data = await apiRequest('/api/patient/records', user);
        renderPortal(data);
        validatedUid = user.uid;
      } catch (error) {
        showError(describeError(error, 'Could not restore patient portal access.'));
        await auth.signOut();
      } finally {
        authFlowInProgress = false;
      }
    });
  }

  window.ESH_PasswordPolicy?.attachMeter('newPortalPassword');
  initializePortal().catch((error) => showError(error.message));
})();
