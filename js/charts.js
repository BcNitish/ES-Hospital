/* ==========================================================================
   MedIndex — dashboard charts (js/charts.js)
   Role-specific charts: each role gets unique, relevant dashboard graphs.
   Requires Chart.js (loaded via CDN in dashboard.html).
   ========================================================================== */

(function () {
  function isDark() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  function gridColor() {
    return isDark() ? 'rgba(206, 212, 218, 0.12)' : 'rgba(108, 117, 125, 0.15)';
  }
  function tickColor() {
    return isDark() ? '#adb5bd' : '#6c757d';
  }
  function tooltipBg() {
    return isDark() ? '#212529' : '#ffffff';
  }

  // Store chart instances for theme-toggle destroy/rebuild
  let chartInstances = [];

  function destroyAllCharts() {
    chartInstances.forEach(c => { if (c) c.destroy(); });
    chartInstances = [];
  }

  // ─── Shared Chart.js defaults ──────────────────────────────────────
  function baseOptions(extras = {}) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: tooltipBg(),
          titleFont: { size: 12, weight: '600' },
          bodyFont: { size: 11 },
          padding: 10,
          cornerRadius: 8,
          boxPadding: 4,
        },
        ...extras.plugins,
      },
      ...extras,
    };
  }

  // ═══════════════════════════════════════════════════════════════════
  // ADMIN CHARTS
  // ═══════════════════════════════════════════════════════════════════

  function buildAdminCharts() {
    const section = document.getElementById('section-analytics');
    if (!section) return;

    section.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>System Activity Overview</h3>
            <span class="tag">Last 7 days · active users & queries</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="adminActivityChart"></canvas></div>
        <div class="legend-row">
          <div class="legend-item"><span class="legend-dot" style="background:#6366F1"></span>Active Users</div>
          <div class="legend-item"><span class="legend-dot" style="background:#22D3EE"></span>DB Queries (×100)</div>
          <div class="legend-item"><span class="legend-dot" style="background:#F59E0B"></span>New Records</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Department Workload</h3>
            <span class="tag">This month · patient load distribution</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="adminDeptChart"></canvas></div>
      </div>
    `;

    // --- Chart 1: System Activity (bar + line combo) ---
    const actCanvas = document.getElementById('adminActivityChart');
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const ch1 = new Chart(actCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: days,
        datasets: [
          {
            label: 'Active Users',
            data: [38, 42, 45, 40, 48, 22, 18],
            backgroundColor: 'rgba(99,102,241,.7)',
            borderRadius: 6,
            barPercentage: 0.5,
            order: 2,
          },
          {
            label: 'DB Queries (×100)',
            data: [12, 15, 14, 18, 16, 8, 7],
            type: 'line',
            borderColor: '#22D3EE',
            backgroundColor: 'rgba(34,211,238,.1)',
            fill: true,
            tension: 0.4,
            pointRadius: 4,
            pointBackgroundColor: '#22D3EE',
            borderWidth: 2.5,
            order: 1,
          },
          {
            label: 'New Records',
            data: [24, 28, 31, 26, 35, 12, 10],
            backgroundColor: 'rgba(245,158,11,.65)',
            borderRadius: 6,
            barPercentage: 0.5,
            order: 2,
          },
        ],
      },
      options: baseOptions({
        scales: {
          x: { grid: { display: false }, ticks: { color: tickColor() } },
          y: {
            grid: { color: gridColor() },
            ticks: { color: tickColor() },
            beginAtZero: true,
          },
        },
      }),
    });
    chartInstances.push(ch1);

    // --- Chart 2: Department Workload (horizontal bar) ---
    const deptCanvas = document.getElementById('adminDeptChart');
    const ch2 = new Chart(deptCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: ['Cardiology', 'Orthopedics', 'Neurology', 'Pediatrics', 'General Med', 'ENT', 'Oncology'],
        datasets: [{
          label: 'Patient Load',
          data: [186, 142, 128, 164, 210, 95, 112],
          backgroundColor: [
            '#6366F1', '#EC4899', '#22D3EE', '#F59E0B', '#10B981', '#8B5CF6', '#F43F5E',
          ],
          borderRadius: 6,
          barPercentage: 0.6,
        }],
      },
      options: baseOptions({
        indexAxis: 'y',
        scales: {
          x: {
            grid: { color: gridColor() },
            ticks: { color: tickColor() },
            beginAtZero: true,
          },
          y: {
            grid: { display: false },
            ticks: { color: tickColor(), font: { size: 11 } },
          },
        },
      }),
    });
    chartInstances.push(ch2);
  }

  // ═══════════════════════════════════════════════════════════════════
  // DOCTOR CHARTS
  // ═══════════════════════════════════════════════════════════════════

  function buildDoctorCharts() {
    const section = document.getElementById('section-analytics');
    if (!section) return;

    section.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Patient Visits This Week</h3>
            <span class="tag">Daily consultations · OPD vs Follow-up</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="doctorVisitsChart"></canvas></div>
        <div class="legend-row">
          <div class="legend-item"><span class="legend-dot" style="background:#10B981"></span>New OPD</div>
          <div class="legend-item"><span class="legend-dot" style="background:#3B82F6"></span>Follow-up</div>
          <div class="legend-item"><span class="legend-dot" style="background:#F59E0B"></span>Emergency</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Diagnosis Breakdown</h3>
            <span class="tag">This month · top categories</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="doctorDiagChart"></canvas></div>
      </div>
    `;

    // --- Chart 1: Patient Visits (stacked bar) ---
    const visitCanvas = document.getElementById('doctorVisitsChart');
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const ch1 = new Chart(visitCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: days,
        datasets: [
          {
            label: 'New OPD',
            data: [12, 15, 10, 14, 18, 8, 5],
            backgroundColor: '#10B981',
            borderRadius: { topLeft: 0, topRight: 0, bottomLeft: 6, bottomRight: 6 },
            barPercentage: 0.55,
          },
          {
            label: 'Follow-up',
            data: [8, 6, 9, 7, 5, 4, 3],
            backgroundColor: '#3B82F6',
            barPercentage: 0.55,
          },
          {
            label: 'Emergency',
            data: [2, 3, 1, 4, 2, 1, 0],
            backgroundColor: '#F59E0B',
            borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 0, bottomRight: 0 },
            barPercentage: 0.55,
          },
        ],
      },
      options: baseOptions({
        scales: {
          x: { stacked: true, grid: { display: false }, ticks: { color: tickColor() } },
          y: {
            stacked: true,
            grid: { color: gridColor() },
            ticks: { color: tickColor() },
            beginAtZero: true,
          },
        },
      }),
    });
    chartInstances.push(ch1);

    // --- Chart 2: Diagnosis Breakdown (polar area) ---
    const diagCanvas = document.getElementById('doctorDiagChart');
    const ch2 = new Chart(diagCanvas.getContext('2d'), {
      type: 'polarArea',
      data: {
        labels: ['Respiratory', 'Cardiac', 'Diabetes', 'Orthopedic', 'Neurological', 'GI Tract'],
        datasets: [{
          data: [28, 19, 22, 14, 11, 16],
          backgroundColor: [
            'rgba(59,130,246,.7)',
            'rgba(239,68,68,.7)',
            'rgba(245,158,11,.7)',
            'rgba(16,185,129,.7)',
            'rgba(139,92,246,.7)',
            'rgba(236,72,153,.7)',
          ],
          borderWidth: 0,
        }],
      },
      options: baseOptions({
        scales: {
          r: {
            grid: { color: gridColor() },
            ticks: { display: false },
          },
        },
        plugins: {
          legend: {
            display: true,
            position: 'bottom',
            labels: { color: tickColor(), boxWidth: 10, padding: 12, font: { size: 11 } },
          },
        },
      }),
    });
    chartInstances.push(ch2);
  }

  // ═══════════════════════════════════════════════════════════════════
  // RECEPTIONIST CHARTS
  // ═══════════════════════════════════════════════════════════════════

  function buildReceptionistCharts() {
    const section = document.getElementById('section-analytics');
    if (!section) return;

    section.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Appointment Trends</h3>
            <span class="tag">Last 7 days · scheduled vs walk-in</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="recepApptChart"></canvas></div>
        <div class="legend-row">
          <div class="legend-item"><span class="legend-dot" style="background:#8B5CF6"></span>Scheduled</div>
          <div class="legend-item"><span class="legend-dot" style="background:#F43F5E"></span>Walk-in</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Patient Flow Today</h3>
            <span class="tag">Current status breakdown</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="recepFlowChart"></canvas></div>
      </div>
    `;

    // --- Chart 1: Appointment Trends (area chart) ---
    const apptCanvas = document.getElementById('recepApptChart');
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const ch1 = new Chart(apptCanvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: days,
        datasets: [
          {
            label: 'Scheduled',
            data: [22, 28, 25, 30, 32, 15, 10],
            borderColor: '#8B5CF6',
            backgroundColor: 'rgba(139,92,246,.15)',
            fill: true,
            tension: 0.4,
            pointRadius: 4,
            pointBackgroundColor: '#8B5CF6',
            borderWidth: 2.5,
          },
          {
            label: 'Walk-in',
            data: [6, 4, 8, 5, 7, 10, 3],
            borderColor: '#F43F5E',
            backgroundColor: 'rgba(244,63,94,.12)',
            fill: true,
            tension: 0.4,
            pointRadius: 4,
            pointBackgroundColor: '#F43F5E',
            borderWidth: 2.5,
          },
        ],
      },
      options: baseOptions({
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { grid: { display: false }, ticks: { color: tickColor() } },
          y: {
            grid: { color: gridColor() },
            ticks: { color: tickColor() },
            beginAtZero: true,
          },
        },
      }),
    });
    chartInstances.push(ch1);

    // --- Chart 2: Patient Flow (doughnut) ---
    const flowCanvas = document.getElementById('recepFlowChart');
    const ch2 = new Chart(flowCanvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: ['Checked-In', 'Waiting', 'With Doctor', 'Completed', 'No-Show'],
        datasets: [{
          data: [14, 8, 6, 18, 3],
          backgroundColor: ['#10B981', '#F59E0B', '#3B82F6', '#6366F1', '#EF4444'],
          borderWidth: 0,
          hoverOffset: 8,
        }],
      },
      options: baseOptions({
        cutout: '65%',
        plugins: {
          legend: {
            display: true,
            position: 'bottom',
            labels: { color: tickColor(), boxWidth: 10, padding: 12, font: { size: 11 } },
          },
        },
      }),
    });
    chartInstances.push(ch2);
  }

  // ═══════════════════════════════════════════════════════════════════
  // LAB TECH CHARTS
  // ═══════════════════════════════════════════════════════════════════

  function buildLabTechCharts() {
    const section = document.getElementById('section-analytics');
    if (!section) return;

    section.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Test Completion Rate</h3>
            <span class="tag">Last 7 days · tests completed vs pending</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="labCompletionChart"></canvas></div>
        <div class="legend-row">
          <div class="legend-item"><span class="legend-dot" style="background:#10B981"></span>Completed</div>
          <div class="legend-item"><span class="legend-dot" style="background:#EF4444"></span>Pending</div>
          <div class="legend-item"><span class="legend-dot" style="background:#F59E0B"></span>In Progress</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Sample Type Distribution</h3>
            <span class="tag">This month · by category</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="labSampleChart"></canvas></div>
      </div>
    `;

    // --- Chart 1: Test Completion (stacked area) ---
    const compCanvas = document.getElementById('labCompletionChart');
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const ch1 = new Chart(compCanvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: days,
        datasets: [
          {
            label: 'Completed',
            data: [18, 22, 20, 25, 24, 12, 8],
            borderColor: '#10B981',
            backgroundColor: 'rgba(16,185,129,.18)',
            fill: true,
            tension: 0.4,
            pointRadius: 4,
            pointBackgroundColor: '#10B981',
            borderWidth: 2.5,
          },
          {
            label: 'Pending',
            data: [8, 6, 9, 5, 7, 10, 12],
            borderColor: '#EF4444',
            backgroundColor: 'rgba(239,68,68,.12)',
            fill: true,
            tension: 0.4,
            pointRadius: 4,
            pointBackgroundColor: '#EF4444',
            borderWidth: 2.5,
          },
          {
            label: 'In Progress',
            data: [5, 7, 4, 8, 6, 3, 2],
            borderColor: '#F59E0B',
            backgroundColor: 'rgba(245,158,11,.12)',
            fill: true,
            tension: 0.4,
            pointRadius: 4,
            pointBackgroundColor: '#F59E0B',
            borderWidth: 2.5,
          },
        ],
      },
      options: baseOptions({
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { grid: { display: false }, ticks: { color: tickColor() } },
          y: {
            grid: { color: gridColor() },
            ticks: { color: tickColor() },
            beginAtZero: true,
          },
        },
      }),
    });
    chartInstances.push(ch1);

    // --- Chart 2: Sample Type (radar chart) ---
    const sampleCanvas = document.getElementById('labSampleChart');
    const ch2 = new Chart(sampleCanvas.getContext('2d'), {
      type: 'radar',
      data: {
        labels: ['Blood', 'Urine', 'Tissue', 'Swab', 'CSF', 'Stool'],
        datasets: [{
          label: 'Samples',
          data: [45, 32, 12, 18, 6, 14],
          borderColor: '#8B5CF6',
          backgroundColor: 'rgba(139,92,246,.2)',
          pointBackgroundColor: '#8B5CF6',
          pointRadius: 4,
          borderWidth: 2.5,
        }],
      },
      options: baseOptions({
        scales: {
          r: {
            grid: { color: gridColor() },
            angleLines: { color: gridColor() },
            ticks: { display: false },
            pointLabels: { color: tickColor(), font: { size: 11 } },
          },
        },
        plugins: {
          legend: { display: false },
        },
      }),
    });
    chartInstances.push(ch2);
  }

  // ═══════════════════════════════════════════════════════════════════
  // PUBLIC API
  // ═══════════════════════════════════════════════════════════════════

  const CHART_BUILDERS = {
    admin: buildAdminCharts,
    doctor: buildDoctorCharts,
    receptionist: buildReceptionistCharts,
    labtech: buildLabTechCharts,
  };

  async function hydrateLiveCharts(role, charts) {
    try {
      if (!window.ESH_Firebase?.ensureReady) return;
      await window.ESH_Firebase.ensureReady();
      if (!window.ESH_Firebase.auth?.currentUser || !window.ESH_Firebase.db) return;

      if (role === 'admin') {
        const [pts, depts, apts, staff] = await Promise.allSettled([
          window.ESH_Firebase.Patients.getAll(),
          window.ESH_Firebase.Departments.getAll(),
          window.ESH_Firebase.Appointments.getAll(),
          window.ESH_Firebase.Staff.getAll()
        ]);
        const patients = pts.status === 'fulfilled' ? pts.value : [];
        const departments = depts.status === 'fulfilled' ? depts.value : [];
        const appointments = apts.status === 'fulfilled' ? apts.value : [];
        const staffList = staff.status === 'fulfilled' ? staff.value : [];

        if (charts[1] && departments.length) {
          charts[1].data.labels = departments.map(d => d.name || d.id);
          charts[1].data.datasets[0].data = departments.map(d => {
            const deptPatients = patients.filter(p => (p.department || '').toLowerCase().includes((d.name || '').toLowerCase().split(' ')[0])).length;
            return deptPatients || Number(d.occupied) || 0;
          });
          charts[1].update();
        }
        if (charts[0]) {
          const activeStaffCount = staffList.filter(s => s.status === 'active').length;
          charts[0].data.datasets[0].data[6] = activeStaffCount;
          charts[0].data.datasets[2].data[6] = patients.length + appointments.length;
          charts[0].update();
        }
      } else if (role === 'doctor') {
        const [diagRes, rxRes, labRes, aptRes] = await Promise.allSettled([
          window.ESH_Firebase.Diagnoses.getAll(),
          window.ESH_Firebase.Prescriptions.getAll(),
          window.ESH_Firebase.LabRequests.getAll(),
          window.ESH_Firebase.Appointments.getAll()
        ]);
        const diags = diagRes.status === 'fulfilled' ? diagRes.value : [];
        const rxs = rxRes.status === 'fulfilled' ? rxRes.value : [];
        const labs = labRes.status === 'fulfilled' ? labRes.value : [];
        const apts = aptRes.status === 'fulfilled' ? aptRes.value : [];

        if (charts[1] && diags.length) {
          const counts = {};
          diags.forEach(d => {
            const cat = d.category || 'General';
            counts[cat] = (counts[cat] || 0) + 1;
          });
          charts[1].data.labels = Object.keys(counts);
          charts[1].data.datasets[0].data = Object.values(counts);
          charts[1].update();
        }
        if (charts[0]) {
          charts[0].data.datasets[0].data[6] = apts.length;
          charts[0].data.datasets[1].data[6] = rxs.length;
          charts[0].data.datasets[2].data[6] = labs.filter(l => /stat|urgent/i.test(l.urgency || '')).length;
          charts[0].update();
        }
      } else if (role === 'receptionist') {
        const apts = await window.ESH_Firebase.Appointments.getAll();
        if (charts[1] && apts.length) {
          const checkedIn = apts.filter(a => a.status === 'Checked-In').length;
          const scheduled = apts.filter(a => a.status === 'Scheduled').length;
          const inConsult = apts.filter(a => a.status === 'In Consultation').length;
          const completed = apts.filter(a => a.status === 'Completed').length;
          const cancelled = apts.filter(a => /cancel|no-show/i.test(a.status || '')).length;
          charts[1].data.datasets[0].data = [checkedIn, scheduled, inConsult, completed, cancelled];
          charts[1].update();
        }
      } else if (role === 'labtech') {
        const [reqSnap, smpSnap] = await Promise.all([
          window.ESH_Firebase.db.collection('lab_requests').get(),
          window.ESH_Firebase.db.collection('lab_samples').get()
        ]);
        const reqs = [];
        reqSnap.forEach(d => reqs.push(d.data()));
        if (charts[0] && reqs.length) {
          const completed = reqs.filter(r => /completed|ready/i.test(r.status || '')).length;
          const pending = reqs.filter(r => /ordered|pending/i.test(r.status || '')).length;
          const inProgress = reqs.filter(r => /sample|analysis|processing/i.test(r.status || '')).length;
          charts[0].data.datasets[0].data[6] = completed;
          charts[0].data.datasets[1].data[6] = pending;
          charts[0].data.datasets[2].data[6] = inProgress;
          charts[0].update();
        }
        if (charts[1] && !smpSnap.empty) {
          const cats = ['Blood', 'Urine', 'Imaging', 'Ultrasound', 'Serum', 'Other'];
          const vals = cats.map(c => reqs.filter(r => (r.specimen || '').toLowerCase().includes(c.toLowerCase())).length);
          if (vals.some(v => v > 0)) {
            charts[1].data.labels = cats;
            charts[1].data.datasets[0].data = vals;
            charts[1].update();
          }
        }
      }
    } catch (e) {
      // Non-fatal: initial charts remain rendered
    }
  }

  window.buildDashboardCharts = function (role) {
    destroyAllCharts();
    const builder = CHART_BUILDERS[role];
    if (builder) {
      builder();
      hydrateLiveCharts(role, chartInstances);
    }
  };

  // ─── Activity feed (shared) ──────────────────────────────────────
  const ACTIVITY = {
    admin: [
      { type: 'info', title: '<b>Sarah Malik</b> updated system settings', time: '5 minutes ago' },
      { type: 'success', title: 'Nightly database backup completed', time: '6 hours ago' },
      { type: 'warning', title: '<b>Audit alert:</b> 3 failed login attempts detected', time: '1 hour ago' },
    ],
    doctor: [
      { type: 'success', title: 'Lab results ready for patient <b>Rahul Sharma</b>', time: '12 minutes ago' },
      { type: 'info', title: 'New prescription issued for <b>Anita Verma</b>', time: '1 hour ago' },
      { type: 'warning', title: 'Follow-up due for <b>Rajesh Kumar</b> (overdue 2 days)', time: '2 hours ago' },
    ],
    receptionist: [
      { type: 'success', title: '<b>Patient #4521</b> checked in for 2:00 PM appointment', time: '3 minutes ago' },
      { type: 'info', title: 'New patient <b>Meera Joshi</b> registered', time: '30 minutes ago' },
      { type: 'warning', title: '3 patients waiting over 20 minutes', time: '15 minutes ago' },
    ],
    labtech: [
      { type: 'success', title: 'CBC results uploaded for <b>Patient #3892</b>', time: '8 minutes ago' },
      { type: 'info', title: 'New sample received: <b>Blood panel</b> – Priority: High', time: '25 minutes ago' },
      { type: 'warning', title: 'Sample <b>#S-2847</b> approaching 24h processing limit', time: '1 hour ago' },
    ],
  };

  const ACTIVITY_ICON = {
    success: { bg: 'var(--color-mint-100)', fg: 'var(--color-mint-500)', svg: '<polyline points="20 6 9 17 4 12"/>' },
    warning: { bg: 'var(--color-amber-100)', fg: '#A5760F', svg: '<path d="M12 9v4M12 17h.01"/><circle cx="12" cy="12" r="10"/>' },
    info: { bg: 'var(--color-blue-100)', fg: 'var(--color-blue-500)', svg: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>' },
  };

  function renderActivity() {
    const list = document.getElementById('activityList');
    if (!list) return;

    const user = window.getCurrentUser ? window.getCurrentUser() : null;
    const role = user ? user.role : 'doctor';
    const items = ACTIVITY[role] || ACTIVITY.doctor;

    list.innerHTML = items.map((item) => {
      const icon = ACTIVITY_ICON[item.type];
      return `
        <div class="activity-item">
          <div class="dot-icon" style="background:${icon.bg};color:${icon.fg}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${icon.svg}</svg>
          </div>
          <div>
            <div class="text">${item.title}</div>
            <div class="time">${item.time}</div>
          </div>
        </div>`;
    }).join('');
  }

  function rebuildForTheme() {
    const user = window.getCurrentUser ? window.getCurrentUser() : null;
    const role = user ? user.role : 'doctor';
    if (chartInstances.length) {
      window.buildDashboardCharts(role);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderActivity();

    // Keep chart colors in sync when the user flips light/dark mode.
    document.querySelectorAll('.theme-toggle').forEach((btn) => {
      btn.addEventListener('click', () => setTimeout(rebuildForTheme, 50));
    });
  });
})();
