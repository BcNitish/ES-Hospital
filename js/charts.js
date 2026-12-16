/* ==========================================================================
   MedIndex — dashboard charts (js/charts.js)
   Role-specific charts populated exclusively from live Cloud Firestore
   aggregations. Zero static/mock trend datasets.
   Requires Chart.js (loaded via CDN in dashboard.html).
   ========================================================================== */

(function () {
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  let chartInstances = [];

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

  function destroyAllCharts() {
    chartInstances.forEach((c) => {
      if (c) c.destroy();
    });
    chartInstances = [];
  }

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
          boxPadding: 4
        },
        ...extras.plugins
      },
      ...extras
    };
  }

  // Maps Date.getDay() (0=Sun..6=Sat) -> index in DAYS (0=Mon..6=Sun)
  function weekdayIndex(record, fields) {
    for (const f of fields) {
      const raw = record && record[f];
      if (!raw) continue;
      const ms = Date.parse(String(raw));
      if (!Number.isNaN(ms)) {
        const d = new Date(ms).getDay();
        return d === 0 ? 6 : d - 1;
      }
    }
    return null;
  }

  function aggregateByWeekday(records, dateFields, predicate) {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    (records || []).forEach((rec) => {
      if (predicate && !predicate(rec)) return;
      const idx = weekdayIndex(rec, dateFields);
      if (idx !== null) counts[idx] += 1;
    });
    return counts;
  }

  function buildAdminCharts() {
    const section = document.getElementById('section-analytics');
    if (!section) return;

    section.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>System Activity Overview</h3>
            <span class="tag">Live Firestore · grouped by weekday</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="adminActivityChart"></canvas></div>
        <div class="legend-row">
          <div class="legend-item"><span class="legend-dot" style="background:#6366F1"></span>Audit Actions</div>
          <div class="legend-item"><span class="legend-dot" style="background:#22D3EE"></span>Patients Registered</div>
          <div class="legend-item"><span class="legend-dot" style="background:#F59E0B"></span>Appointments</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Department Workload</h3>
            <span class="tag">Live Firestore · patient & ward load</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="adminDeptChart"></canvas></div>
      </div>
    `;

    const actCanvas = document.getElementById('adminActivityChart');
    const ch1 = new Chart(actCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: DAYS,
        datasets: [
          {
            label: 'Audit Actions',
            data: [0, 0, 0, 0, 0, 0, 0],
            backgroundColor: 'rgba(99,102,241,.7)',
            borderRadius: 6,
            barPercentage: 0.5,
            order: 2
          },
          {
            label: 'Patients Registered',
            data: [0, 0, 0, 0, 0, 0, 0],
            type: 'line',
            borderColor: '#22D3EE',
            backgroundColor: 'rgba(34,211,238,.1)',
            fill: true,
            tension: 0.35,
            pointRadius: 4,
            pointBackgroundColor: '#22D3EE',
            borderWidth: 2.5,
            order: 1
          },
          {
            label: 'Appointments',
            data: [0, 0, 0, 0, 0, 0, 0],
            backgroundColor: 'rgba(245,158,11,.65)',
            borderRadius: 6,
            barPercentage: 0.5,
            order: 2
          }
        ]
      },
      options: baseOptions({
        scales: {
          x: { grid: { display: false }, ticks: { color: tickColor() } },
          y: { grid: { color: gridColor() }, ticks: { color: tickColor(), precision: 0 }, beginAtZero: true }
        }
      })
    });
    chartInstances.push(ch1);

    const deptCanvas = document.getElementById('adminDeptChart');
    const ch2 = new Chart(deptCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: [],
        datasets: [
          {
            label: 'Active Patients',
            data: [],
            backgroundColor: ['#6366F1', '#EC4899', '#22D3EE', '#F59E0B', '#10B981', '#8B5CF6', '#F43F5E'],
            borderRadius: 6,
            barPercentage: 0.6
          }
        ]
      },
      options: baseOptions({
        indexAxis: 'y',
        scales: {
          x: { grid: { color: gridColor() }, ticks: { color: tickColor(), precision: 0 }, beginAtZero: true },
          y: { grid: { display: false }, ticks: { color: tickColor(), font: { size: 11 } } }
        }
      })
    });
    chartInstances.push(ch2);
  }

  function buildDoctorCharts() {
    const section = document.getElementById('section-analytics');
    if (!section) return;

    section.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Clinical Workload by Day</h3>
            <span class="tag">Live Firestore · visits, Rx & urgent labs</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="doctorVisitsChart"></canvas></div>
        <div class="legend-row">
          <div class="legend-item"><span class="legend-dot" style="background:#10B981"></span>Appointments</div>
          <div class="legend-item"><span class="legend-dot" style="background:#3B82F6"></span>Prescriptions</div>
          <div class="legend-item"><span class="legend-dot" style="background:#F59E0B"></span>Urgent / STAT Labs</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Diagnosis Breakdown</h3>
            <span class="tag">Live Firestore · recorded categories</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="doctorDiagChart"></canvas></div>
      </div>
    `;

    const visitCanvas = document.getElementById('doctorVisitsChart');
    const ch1 = new Chart(visitCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: DAYS,
        datasets: [
          {
            label: 'Appointments',
            data: [0, 0, 0, 0, 0, 0, 0],
            backgroundColor: '#10B981',
            borderRadius: { topLeft: 0, topRight: 0, bottomLeft: 6, bottomRight: 6 },
            barPercentage: 0.55
          },
          {
            label: 'Prescriptions',
            data: [0, 0, 0, 0, 0, 0, 0],
            backgroundColor: '#3B82F6',
            barPercentage: 0.55
          },
          {
            label: 'Urgent / STAT Labs',
            data: [0, 0, 0, 0, 0, 0, 0],
            backgroundColor: '#F59E0B',
            borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 0, bottomRight: 0 },
            barPercentage: 0.55
          }
        ]
      },
      options: baseOptions({
        scales: {
          x: { stacked: true, grid: { display: false }, ticks: { color: tickColor() } },
          y: {
            stacked: true,
            grid: { color: gridColor() },
            ticks: { color: tickColor(), precision: 0 },
            beginAtZero: true
          }
        }
      })
    });
    chartInstances.push(ch1);

    const diagCanvas = document.getElementById('doctorDiagChart');
    const ch2 = new Chart(diagCanvas.getContext('2d'), {
      type: 'polarArea',
      data: {
        labels: [],
        datasets: [
          {
            data: [],
            backgroundColor: [
              'rgba(59,130,246,.7)',
              'rgba(239,68,68,.7)',
              'rgba(245,158,11,.7)',
              'rgba(16,185,129,.7)',
              'rgba(139,92,246,.7)',
              'rgba(236,72,153,.7)'
            ],
            borderWidth: 0
          }
        ]
      },
      options: baseOptions({
        scales: { r: { grid: { color: gridColor() }, ticks: { display: false } } },
        plugins: {
          legend: {
            display: true,
            position: 'bottom',
            labels: { color: tickColor(), boxWidth: 10, padding: 12, font: { size: 11 } }
          }
        }
      })
    });
    chartInstances.push(ch2);
  }

  function buildReceptionistCharts() {
    const section = document.getElementById('section-analytics');
    if (!section) return;

    section.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Appointments & Intakes by Day</h3>
            <span class="tag">Live Firestore · grouped by weekday</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="recepApptChart"></canvas></div>
        <div class="legend-row">
          <div class="legend-item"><span class="legend-dot" style="background:#8B5CF6"></span>Appointments</div>
          <div class="legend-item"><span class="legend-dot" style="background:#F43F5E"></span>Patient Registrations</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Appointment Status Breakdown</h3>
            <span class="tag">Live Firestore · current workflow counts</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="recepFlowChart"></canvas></div>
      </div>
    `;

    const apptCanvas = document.getElementById('recepApptChart');
    const ch1 = new Chart(apptCanvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: DAYS,
        datasets: [
          {
            label: 'Appointments',
            data: [0, 0, 0, 0, 0, 0, 0],
            borderColor: '#8B5CF6',
            backgroundColor: 'rgba(139,92,246,.15)',
            fill: true,
            tension: 0.35,
            pointRadius: 4,
            pointBackgroundColor: '#8B5CF6',
            borderWidth: 2.5
          },
          {
            label: 'Patient Registrations',
            data: [0, 0, 0, 0, 0, 0, 0],
            borderColor: '#F43F5E',
            backgroundColor: 'rgba(244,63,94,.12)',
            fill: true,
            tension: 0.35,
            pointRadius: 4,
            pointBackgroundColor: '#F43F5E',
            borderWidth: 2.5
          }
        ]
      },
      options: baseOptions({
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { grid: { display: false }, ticks: { color: tickColor() } },
          y: { grid: { color: gridColor() }, ticks: { color: tickColor(), precision: 0 }, beginAtZero: true }
        }
      })
    });
    chartInstances.push(ch1);

    const flowCanvas = document.getElementById('recepFlowChart');
    const ch2 = new Chart(flowCanvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: ['Checked-In', 'Scheduled', 'In Consultation', 'Completed', 'Cancelled / No-Show'],
        datasets: [
          {
            data: [0, 0, 0, 0, 0],
            backgroundColor: ['#10B981', '#F59E0B', '#3B82F6', '#6366F1', '#EF4444'],
            borderWidth: 0,
            hoverOffset: 8
          }
        ]
      },
      options: baseOptions({
        cutout: '65%',
        plugins: {
          legend: {
            display: true,
            position: 'bottom',
            labels: { color: tickColor(), boxWidth: 10, padding: 12, font: { size: 11 } }
          }
        }
      })
    });
    chartInstances.push(ch2);
  }

  function buildLabTechCharts() {
    const section = document.getElementById('section-analytics');
    if (!section) return;

    section.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>Lab Orders by Day & Status</h3>
            <span class="tag">Live Firestore · completed, pending & in progress</span>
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
            <h3>Specimen & Sample Distribution</h3>
            <span class="tag">Live Firestore · by category</span>
          </div>
        </div>
        <div style="position:relative;height:220px"><canvas id="labSampleChart"></canvas></div>
      </div>
    `;

    const compCanvas = document.getElementById('labCompletionChart');
    const ch1 = new Chart(compCanvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: DAYS,
        datasets: [
          {
            label: 'Completed',
            data: [0, 0, 0, 0, 0, 0, 0],
            borderColor: '#10B981',
            backgroundColor: 'rgba(16,185,129,.18)',
            fill: true,
            tension: 0.35,
            pointRadius: 4,
            pointBackgroundColor: '#10B981',
            borderWidth: 2.5
          },
          {
            label: 'Pending',
            data: [0, 0, 0, 0, 0, 0, 0],
            borderColor: '#EF4444',
            backgroundColor: 'rgba(239,68,68,.12)',
            fill: true,
            tension: 0.35,
            pointRadius: 4,
            pointBackgroundColor: '#EF4444',
            borderWidth: 2.5
          },
          {
            label: 'In Progress',
            data: [0, 0, 0, 0, 0, 0, 0],
            borderColor: '#F59E0B',
            backgroundColor: 'rgba(245,158,11,.12)',
            fill: true,
            tension: 0.35,
            pointRadius: 4,
            pointBackgroundColor: '#F59E0B',
            borderWidth: 2.5
          }
        ]
      },
      options: baseOptions({
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { grid: { display: false }, ticks: { color: tickColor() } },
          y: { grid: { color: gridColor() }, ticks: { color: tickColor(), precision: 0 }, beginAtZero: true }
        }
      })
    });
    chartInstances.push(ch1);

    const sampleCanvas = document.getElementById('labSampleChart');
    const ch2 = new Chart(sampleCanvas.getContext('2d'), {
      type: 'radar',
      data: {
        labels: ['Blood', 'Urine', 'Imaging', 'Ultrasound', 'Serum', 'Other'],
        datasets: [
          {
            label: 'Orders & Samples',
            data: [0, 0, 0, 0, 0, 0],
            borderColor: '#8B5CF6',
            backgroundColor: 'rgba(139,92,246,.2)',
            pointBackgroundColor: '#8B5CF6',
            pointRadius: 4,
            borderWidth: 2.5
          }
        ]
      },
      options: baseOptions({
        scales: {
          r: {
            beginAtZero: true,
            grid: { color: gridColor() },
            angleLines: { color: gridColor() },
            ticks: { display: false, precision: 0 },
            pointLabels: { color: tickColor(), font: { size: 11 } }
          }
        },
        plugins: { legend: { display: false } }
      })
    });
    chartInstances.push(ch2);
  }

  const CHART_BUILDERS = {
    admin: buildAdminCharts,
    doctor: buildDoctorCharts,
    receptionist: buildReceptionistCharts,
    labtech: buildLabTechCharts
  };

  async function hydrateLiveCharts(role, charts) {
    try {
      if (!window.ESH_Firebase?.ensureReady) return;
      await window.ESH_Firebase.ensureReady();
      if (!window.ESH_Firebase.auth?.currentUser || !window.ESH_Firebase.db) return;

      const db = window.ESH_Firebase.db;

      if (role === 'admin') {
        const [pts, depts, apts, audits] = await Promise.allSettled([
          window.ESH_Firebase.Patients.getAll(),
          window.ESH_Firebase.Departments.getAll(),
          window.ESH_Firebase.Appointments.getAll(),
          window.ESH_Firebase.withTimeout(
            db.collection('audit_logs').orderBy('timestamp', 'desc').limit(100).get(),
            12000,
            'Audit logs chart query timed out.'
          )
        ]);
        const patients = pts.status === 'fulfilled' ? pts.value : [];
        const departments = depts.status === 'fulfilled' ? depts.value : [];
        const appointments = apts.status === 'fulfilled' ? apts.value : [];
        const auditLogs = [];
        if (audits.status === 'fulfilled') {
          audits.value.forEach((doc) => auditLogs.push(doc.data()));
        }

        if (charts[0]) {
          charts[0].data.datasets[0].data = aggregateByWeekday(auditLogs, ['timestamp']);
          charts[0].data.datasets[1].data = aggregateByWeekday(patients, ['admissionDate', 'createdAt']);
          charts[0].data.datasets[2].data = aggregateByWeekday(appointments, ['date', 'createdAt']);
          charts[0].update();
        }
        if (charts[1]) {
          charts[1].data.labels = departments.length
            ? departments.map((d) => d.name || d.id)
            : ['No Departments'];
          charts[1].data.datasets[0].data = departments.length
            ? departments.map((d) => {
                const prefix = (d.name || '').toLowerCase().split(' ')[0];
                const deptPatients = patients.filter((p) =>
                  (p.department || '').toLowerCase().includes(prefix)
                ).length;
                return deptPatients || Number(d.occupied) || 0;
              })
            : [0];
          charts[1].update();
        }
        renderLiveActivity(role, { auditLogs, patients, appointments });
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

        if (charts[0]) {
          charts[0].data.datasets[0].data = aggregateByWeekday(apts, ['date', 'createdAt']);
          charts[0].data.datasets[1].data = aggregateByWeekday(rxs, ['date', 'createdAt']);
          charts[0].data.datasets[2].data = aggregateByWeekday(labs, ['date', 'createdAt'], (l) =>
            /stat|urgent/i.test(l.urgency || '')
          );
          charts[0].update();
        }
        if (charts[1]) {
          const counts = {};
          diags.forEach((d) => {
            const cat = d.category || 'General';
            counts[cat] = (counts[cat] || 0) + 1;
          });
          const keys = Object.keys(counts);
          charts[1].data.labels = keys.length ? keys : ['No Diagnoses'];
          charts[1].data.datasets[0].data = keys.length ? Object.values(counts) : [0];
          charts[1].update();
        }
        renderLiveActivity(role, { diags, rxs, labs, apts });
      } else if (role === 'receptionist') {
        const [aptRes, patRes] = await Promise.allSettled([
          window.ESH_Firebase.Appointments.getAll(),
          window.ESH_Firebase.Patients.getAll()
        ]);
        const apts = aptRes.status === 'fulfilled' ? aptRes.value : [];
        const patients = patRes.status === 'fulfilled' ? patRes.value : [];

        if (charts[0]) {
          charts[0].data.datasets[0].data = aggregateByWeekday(apts, ['date', 'createdAt']);
          charts[0].data.datasets[1].data = aggregateByWeekday(patients, ['admissionDate', 'createdAt']);
          charts[0].update();
        }
        if (charts[1]) {
          const checkedIn = apts.filter((a) => a.status === 'Checked-In').length;
          const scheduled = apts.filter((a) => a.status === 'Scheduled').length;
          const inConsult = apts.filter((a) => a.status === 'In Consultation').length;
          const completed = apts.filter((a) => a.status === 'Completed').length;
          const cancelled = apts.filter((a) => /cancel|no-show/i.test(a.status || '')).length;
          charts[1].data.datasets[0].data = [checkedIn, scheduled, inConsult, completed, cancelled];
          charts[1].update();
        }
        renderLiveActivity(role, { apts, patients });
      } else if (role === 'labtech') {
        const withTimeout = window.ESH_Firebase.withTimeout || ((p) => p);
        const [reqSnap, smpSnap, resSnap] = await Promise.all([
          withTimeout(db.collection('lab_requests').get(), 12000, 'Lab requests chart query timed out.'),
          withTimeout(db.collection('lab_samples').get(), 12000, 'Lab samples chart query timed out.'),
          withTimeout(db.collection('lab_results').get(), 12000, 'Lab results chart query timed out.')
        ]);
        const reqs = [];
        reqSnap.forEach((d) => reqs.push(d.data()));
        const samples = [];
        smpSnap.forEach((d) => samples.push(d.data()));
        const results = [];
        resSnap.forEach((d) => results.push(d.data()));

        if (charts[0]) {
          charts[0].data.datasets[0].data = aggregateByWeekday(reqs, ['date', 'createdAt'], (r) =>
            /completed|ready/i.test(r.status || '')
          );
          charts[0].data.datasets[1].data = aggregateByWeekday(reqs, ['date', 'createdAt'], (r) =>
            /ordered|pending/i.test(r.status || '')
          );
          charts[0].data.datasets[2].data = aggregateByWeekday(reqs, ['date', 'createdAt'], (r) =>
            /sample|analysis|processing/i.test(r.status || '')
          );
          charts[0].update();
        }
        if (charts[1]) {
          const cats = ['Blood', 'Urine', 'Imaging', 'Ultrasound', 'Serum', 'Other'];
          const vals = cats.map((cat) => {
            if (cat === 'Other') {
              return reqs.filter((r) => {
                const s = (r.specimen || r.testName || '').toLowerCase();
                return !['blood', 'urine', 'imaging', 'ultrasound', 'serum'].some((k) => s.includes(k));
              }).length;
            }
            return (
              reqs.filter((r) => (r.specimen || r.testName || '').toLowerCase().includes(cat.toLowerCase()))
                .length +
              samples.filter((s) => (s.testName || '').toLowerCase().includes(cat.toLowerCase())).length
            );
          });
          charts[1].data.labels = cats;
          charts[1].data.datasets[0].data = vals;
          charts[1].update();
        }
        renderLiveActivity(role, { reqs, samples, results });
      }
    } catch (e) {
      console.warn('[Charts] Live Firestore aggregation warning:', e.message || e);
    }
  }

  const ACTIVITY_ICON = {
    success: {
      bg: 'var(--color-mint-100)',
      fg: 'var(--color-mint-500)',
      svg: '<polyline points="20 6 9 17 4 12"/>'
    },
    warning: {
      bg: 'var(--color-amber-100)',
      fg: '#A5760F',
      svg: '<path d="M12 9v4M12 17h.01"/><circle cx="12" cy="12" r="10"/>'
    },
    info: {
      bg: 'var(--color-blue-100)',
      fg: 'var(--color-blue-500)',
      svg: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>'
    }
  };

  function formatActivityTime(ts) {
    if (!ts) return 'Recent';
    const ms = Date.parse(String(ts));
    if (Number.isNaN(ms)) return String(ts);
    return new Date(ms).toLocaleDateString();
  }

  function renderActivityItems(items) {
    const list = document.getElementById('activityList');
    if (!list) return;
    if (!items || !items.length) {
      list.innerHTML = `<div class="activity-item"><div class="dot-icon" style="background:var(--color-blue-100);color:var(--color-blue-500)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${ACTIVITY_ICON.info.svg}</svg></div><div><div class="text">No recent Firestore activity recorded yet.</div><div class="time">Live feed</div></div></div>`;
      return;
    }
    list.innerHTML = items
      .slice(0, 4)
      .map((item) => {
        const icon = ACTIVITY_ICON[item.type] || ACTIVITY_ICON.info;
        return `
        <div class="activity-item">
          <div class="dot-icon" style="background:${icon.bg};color:${icon.fg}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${icon.svg}</svg>
          </div>
          <div>
            <div class="text">${item.html}</div>
            <div class="time">${escapeHtml(item.time)}</div>
          </div>
        </div>`;
      })
      .join('');
  }

  function renderLiveActivity(role, data) {
    const items = [];
    if (role === 'admin' && Array.isArray(data.auditLogs)) {
      data.auditLogs.slice(0, 4).forEach((log) => {
        items.push({
          type: /DELETE|REJECT|REVOKE/i.test(log.action || '') ? 'warning' : 'success',
          html: `<b>${escapeHtml(log.actorName || 'Staff')}</b> — ${escapeHtml(log.details || log.action || 'Activity')}`,
          time: formatActivityTime(log.timestamp)
        });
      });
    } else if (role === 'doctor') {
      (data.labs || []).slice(0, 2).forEach((l) =>
        items.push({
          type: /stat|urgent/i.test(l.urgency || '') ? 'warning' : 'info',
          html: `Lab order <b>${escapeHtml(l.testName)}</b> (${escapeHtml(l.status)}) for <b>${escapeHtml(l.patientName)}</b>`,
          time: formatActivityTime(l.date)
        })
      );
      (data.diags || []).slice(0, 2).forEach((d) =>
        items.push({
          type: 'success',
          html: `Diagnosis <b>${escapeHtml(d.condition)}</b> recorded for <b>${escapeHtml(d.patientName)}</b>`,
          time: formatActivityTime(d.date)
        })
      );
    } else if (role === 'receptionist') {
      (data.apts || []).slice(0, 2).forEach((a) =>
        items.push({
          type: a.status === 'Checked-In' ? 'success' : 'info',
          html: `<b>${escapeHtml(a.patientName)}</b> — ${escapeHtml(a.status)} (${escapeHtml(a.dept || 'OPD')})`,
          time: formatActivityTime(a.date || a.time)
        })
      );
      (data.patients || []).slice(0, 2).forEach((p) =>
        items.push({
          type: 'success',
          html: `Patient <b>${escapeHtml(p.name)}</b> (${escapeHtml(p.mrn)})`,
          time: formatActivityTime(p.admissionDate || p.createdAt)
        })
      );
    } else if (role === 'labtech') {
      (data.reqs || []).slice(0, 2).forEach((r) =>
        items.push({
          type: /stat|urgent/i.test(r.urgency || '') ? 'warning' : 'info',
          html: `Order <b>${escapeHtml(r.testName)}</b> — ${escapeHtml(r.status || 'Ordered')}`,
          time: formatActivityTime(r.date || r.createdAt)
        })
      );
      (data.results || []).slice(0, 2).forEach((res) =>
        items.push({
          type: /critical|abnormal/i.test(res.flag || '') ? 'warning' : 'success',
          html: `Result <b>${escapeHtml(res.value)}</b> (${escapeHtml(res.flag || 'Normal')})`,
          time: formatActivityTime(res.createdAt)
        })
      );
    }
    renderActivityItems(items);
  }

  window.buildDashboardCharts = function (role) {
    destroyAllCharts();
    const builder = CHART_BUILDERS[role];
    if (builder) {
      builder();
      hydrateLiveCharts(role, chartInstances);
    }
  };

  function rebuildForTheme() {
    const user = window.getCurrentUser ? window.getCurrentUser() : null;
    const role = user ? user.role : 'doctor';
    if (chartInstances.length) {
      window.buildDashboardCharts(role);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderActivityItems([]);
    document.querySelectorAll('.theme-toggle').forEach((btn) => {
      btn.addEventListener('click', () => setTimeout(rebuildForTheme, 50));
    });
  });
})();
