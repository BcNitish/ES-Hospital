/* ==========================================================================
   MedIndex · ES Hospital — Strong Password Policy & Live Meter
   Shared client validator + real-time rule checklist across all account
   creation and password update forms.
   ========================================================================== */

(function () {
  const RULES = [
    {
      key: 'length',
      short: '8+ chars',
      label: 'at least 8 characters',
      test: (p) => p.length >= 8 && p.length <= 128
    },
    { key: 'lower', short: 'a-z small', label: 'a small letter (a-z)', test: (p) => /[a-z]/.test(p) },
    { key: 'upper', short: 'A-Z capital', label: 'a capital letter (A-Z)', test: (p) => /[A-Z]/.test(p) },
    { key: 'number', short: '0-9 number', label: 'a number (0-9)', test: (p) => /[0-9]/.test(p) },
    {
      key: 'special',
      short: '@#$ symbol',
      label: 'a special character (!@#$...)',
      test: (p) => /[^A-Za-z0-9\s]/.test(p)
    }
  ];

  function checkPassword(password) {
    const pwd = String(password || '');
    const results = {};
    const missing = [];
    let score = 0;

    for (const rule of RULES) {
      const ok = rule.test(pwd);
      results[rule.key] = ok;
      if (ok) score++;
      else missing.push(rule.label);
    }

    const noSpaces = !/\s/.test(pwd);
    const valid = score === RULES.length && noSpaces;

    let strength = 'Empty';
    let level = 0;
    if (pwd.length > 0) {
      if (score <= 2) {
        strength = 'Weak';
        level = 1;
      } else if (score === 3) {
        strength = 'Fair';
        level = 2;
      } else if (score === 4) {
        strength = 'Almost strong';
        level = 3;
      } else {
        strength = noSpaces ? 'Strong' : 'Remove spaces';
        level = noSpaces ? 4 : 2;
      }
    }

    let message = '';
    if (!pwd) {
      message = 'Password is required.';
    } else if (!noSpaces) {
      message = 'Password cannot contain spaces.';
    } else if (missing.length > 0) {
      message = `Password is too weak. Must include ${missing.join(', ')}.`;
    }

    return { valid, score, total: RULES.length, level, strength, results, missing, noSpaces, message };
  }

  function attachMeter(inputOrId, options) {
    const input = typeof inputOrId === 'string' ? document.getElementById(inputOrId) : inputOrId;
    if (!input || input.dataset.pwdMeterBound === 'true') return null;
    input.dataset.pwdMeterBound = 'true';

    const opts = options || {};
    input.setAttribute('minlength', '8');
    input.setAttribute('maxlength', '128');

    const anchor = input.closest('.input-wrap') || input;
    const container = document.createElement('div');
    container.className = 'pwd-meter';
    container.innerHTML = `
      <div class="pwd-meter-top">
        <div class="pwd-meter-track"><div class="pwd-meter-fill"></div></div>
        <span class="pwd-meter-label">Min 8 chars · strong</span>
      </div>
      <div class="pwd-rule-chips">
        ${RULES.map((r) => `<span class="pwd-rule-chip" data-rule="${r.key}"><span class="pwd-dot"></span>${r.short}</span>`).join('')}
      </div>
    `;
    anchor.insertAdjacentElement('afterend', container);

    const fill = container.querySelector('.pwd-meter-fill');
    const label = container.querySelector('.pwd-meter-label');
    const chips = {};
    RULES.forEach((r) => {
      chips[r.key] = container.querySelector(`[data-rule="${r.key}"]`);
    });

    function refresh() {
      const value = input.value || '';
      const info = checkPassword(value);
      container.dataset.level = String(info.level);

      const pct = value ? Math.max(12, Math.round((info.score / info.total) * 100)) : 0;
      fill.style.width = `${pct}%`;

      if (!value) {
        label.textContent = opts.optional ? 'Optional when editing' : 'Password rules';
      } else {
        label.textContent = info.strength;
      }

      RULES.forEach((r) => {
        const chip = chips[r.key];
        if (!chip) return;
        chip.classList.toggle('met', Boolean(info.results[r.key]));
      });
    }

    input.addEventListener('input', refresh);
    input.form?.addEventListener('reset', () => setTimeout(refresh, 0));
    refresh();
    return { refresh, container };
  }

  window.ESH_PasswordPolicy = {
    RULES,
    check: checkPassword,
    attachMeter
  };
})();
