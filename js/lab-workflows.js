(function () {
  const ALLOWED_REPORT_MIME_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg']);
  const ALLOWED_REPORT_EXTS = new Set(['.pdf', '.png', '.jpg', '.jpeg']);
  const MAX_REPORT_SIZE_BYTES = 10 * 1024 * 1024;

  const db = () => window.ESH_Firebase && ESH_Firebase.db;
  const storage = () => window.ESH_Firebase && ESH_Firebase.storage;
  const escapeHtml = (value) =>
    String(value ?? '').replace(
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

  async function ensureOnline() {
    if (!window.ESH_Firebase?.ensureReady) throw new Error('Firebase Service is not loaded.');
    await window.ESH_Firebase.ensureReady();
    if (!window.ESH_Firebase.auth?.currentUser || !db()) {
      throw new Error('Sign in with an active lab or admin account to access Cloud Firestore.');
    }
  }

  const withTimeout = (promise, ms = 12000, message = 'Cloud Firestore lab request timed out.') =>
    window.ESH_Firebase?.withTimeout ? window.ESH_Firebase.withTimeout(promise, ms, message) : promise;

  async function records(collection) {
    await ensureOnline();
    const snap = await withTimeout(
      db().collection(collection).get(),
      12000,
      `Loading ${collection} from Firestore timed out.`
    );
    const result = [];
    snap.forEach((doc) => result.push({ uid: doc.id, ...doc.data() }));
    result.sort((a, b) =>
      String(b.createdAt || b.date || '').localeCompare(String(a.createdAt || a.date || ''))
    );
    return result;
  }

  async function save(collection, id, data) {
    await ensureOnline();
    await withTimeout(
      db().collection(collection).doc(id).set(data, { merge: true }),
      12000,
      `Saving record in ${collection} timed out.`
    );
  }

  async function remove(collection, id) {
    await ensureOnline();
    await withTimeout(
      db().collection(collection).doc(id).delete(),
      12000,
      `Deleting record in ${collection} timed out.`
    );
  }

  function sanitizeFileName(name) {
    return (
      String(name || 'report.pdf')
        .replace(/[^A-Za-z0-9._-]/g, '_')
        .slice(0, 120) || 'report.pdf'
    );
  }

  function validateReportFile(file) {
    if (!file) throw new Error('Select a report file (PDF, PNG, or JPG).');
    const nameLower = String(file.name || '').toLowerCase();
    const dotIndex = nameLower.lastIndexOf('.');
    const ext = dotIndex >= 0 ? nameLower.slice(dotIndex) : '';
    const mime = String(file.type || '').toLowerCase();
    if (!ALLOWED_REPORT_EXTS.has(ext) || (mime && !ALLOWED_REPORT_MIME_TYPES.has(mime))) {
      throw new Error('Only PDF, PNG, and JPG report files are allowed.');
    }
    if (!file.size || file.size > MAX_REPORT_SIZE_BYTES) {
      throw new Error('Report file size must be between 1 byte and 10 MB.');
    }
    return mime || (ext === '.pdf' ? 'application/pdf' : ext === '.png' ? 'image/png' : 'image/jpeg');
  }

  function dataUrlToBlob(dataUrl) {
    const match = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
    if (!match) throw new Error('Invalid legacy base64 report format.');
    const mime = match[1].toLowerCase();
    if (!ALLOWED_REPORT_MIME_TYPES.has(mime)) {
      throw new Error(`Legacy file type (${mime}) is not an allowed PDF, PNG, or JPG report.`);
    }
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { blob: new Blob([bytes], { type: mime }), contentType: mime };
  }

  async function uploadToStorage(reportId, fileOrBlob, fileName, contentType, metadata = {}) {
    await ensureOnline();
    const st = storage();
    if (!st) {
      throw new Error(
        'Firebase Storage is not initialized. Check FIREBASE_STORAGE_BUCKET in .env and enable Storage in Firebase Console.'
      );
    }
    const safeName = sanitizeFileName(fileName);
    const storagePath = `lab-reports/${reportId}/${safeName}`;
    const ref = st.ref(storagePath);
    const snapshot = await withTimeout(
      ref.put(fileOrBlob, {
        contentType,
        customMetadata: Object.fromEntries(
          Object.entries(metadata)
            .filter(([, v]) => v !== undefined && v !== null && v !== '')
            .map(([k, v]) => [k, String(v).slice(0, 200)])
        )
      }),
      25000,
      'Firebase Storage upload timed out. Confirm Storage is enabled and storage.rules are deployed.'
    );
    const fileUrl = await withTimeout(
      snapshot.ref.getDownloadURL(),
      12000,
      'Could not retrieve uploaded report URL from Firebase Storage.'
    );
    return { storagePath, fileUrl, safeName };
  }

  function panel(title, subtitle, summary, body) {
    return `<section class="lab-workspace">
      <div class="lab-workspace-header"><div><h3 class="lab-workspace-title">${title}</h3><p class="lab-workspace-subtitle">${subtitle}</p></div></div>
      <div class="lab-summary-grid">${summary}</div>
      ${body}
    </section>`;
  }

  function summary(cards) {
    return cards
      .map(
        ([label, value]) =>
          `<div class="lab-summary-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`
      )
      .join('');
  }

  async function pendingTests() {
    const rows = await records('lab_requests');
    const urgent = rows.filter((row) => /stat|urgent|high/i.test(row.urgency || '')).length;
    const completed = rows.filter((row) => /completed|ready/i.test(row.status || '')).length;
    return panel(
      'Active Test Queue',
      'Review and process outstanding laboratory requests.',
      summary([
        ['Active orders', rows.length],
        ['Urgent tests', urgent],
        ['Ready for sample', rows.filter((r) => /ordered|sample|pending/i.test(r.status || '')).length],
        ['Completed', completed]
      ]),
      `<div class="lab-card"><div class="lab-card-title"><b>Pending laboratory tests</b></div><div class="lab-table-wrap"><table class="lab-table">
      <thead><tr><th>Patient</th><th>Test</th><th>Urgency</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>${rows.map((row) => `<tr><td><b>${escapeHtml(row.patientName || row.mrn || '-')}</b></td><td>${escapeHtml(row.testName || row.test || '-')}</td><td><span class="lab-status ${/stat|urgent|high/i.test(row.urgency || '') ? 'urgent' : ''}">${escapeHtml(row.urgency || 'Routine')}</span></td><td>${escapeHtml(row.status || 'Ordered')}</td><td><button class="btn btn-outline btn-sm lab-send" data-id="${escapeHtml(row.uid || row.id)}">Send to samples</button></td></tr>`).join('') || '<tr><td colspan="5" class="lab-table-empty">No pending laboratory tests.</td></tr>'}</tbody></table></div></div>`
    );
  }

  async function samples() {
    const list = await records('lab_samples');
    return panel(
      'Sample Management',
      'Record collection details and track samples through processing.',
      summary([
        ['Total samples', list.length],
        ['Collected', list.filter((r) => r.status !== 'Rejected').length],
        ['Processing', list.filter((r) => /processing/i.test(r.status || '')).length],
        ['Rejected', list.filter((r) => /reject/i.test(r.status || '')).length]
      ]),
      `<div class="lab-section-grid">
      <div class="lab-card"><h3 class="lab-card-title">Register sample</h3><form id="sampleForm" class="lab-form">
      <label>Sample ID / Barcode<input class="form-control" name="sampleId" required placeholder="SMP-2026-001"></label>
      <label>Patient name / MRN<input class="form-control" name="patient" required placeholder="Patient name or MRN"></label>
      <label>Test name<input class="form-control" name="testName" required placeholder="Test name"></label>
      <label>Storage location<input class="form-control" name="location" required placeholder="Refrigerator A"></label>
      <label class="full">Collection notes<textarea class="form-control" name="notes" rows="3" placeholder="Condition, volume, or handling notes"></textarea></label>
      <div class="lab-form-actions"><button class="btn btn-primary" type="submit">Save sample</button></div></form></div>
      <div class="lab-card"><h3 class="lab-card-title">Sample register</h3><div class="lab-table-wrap"><table class="lab-table"><thead><tr><th>Sample</th><th>Patient</th><th>Test</th><th>Status</th><th>Actions</th></tr></thead><tbody>${list.map((row) => `<tr><td><b>${escapeHtml(row.sampleId)}</b></td><td>${escapeHtml(row.patient)}</td><td>${escapeHtml(row.testName)}</td><td><span class="lab-status ${/reject/i.test(row.status || '') ? 'urgent' : ''}">${escapeHtml(row.status || 'Collected')}</span></td><td style="white-space:nowrap;">${row.status === 'Collected' ? `<button type="button" class="btn btn-outline btn-sm lab-sample-status" data-id="${escapeHtml(row.uid)}" data-status="Processing">Process</button> ` : ''}${row.status !== 'Rejected' ? `<button type="button" class="btn btn-outline btn-sm lab-sample-status" data-id="${escapeHtml(row.uid)}" data-status="Rejected">Reject</button> ` : ''}<button type="button" class="btn btn-outline btn-sm lab-del" data-col="lab_samples" data-id="${escapeHtml(row.uid)}" style="color:var(--color-coral-500);">Delete</button></td></tr>`).join('') || '<tr><td colspan="5" class="lab-table-empty">No samples recorded yet.</td></tr>'}</tbody></table></div></div>
    </div>`
    );
  }

  async function results() {
    const requests = await records('lab_requests');
    const saved = await records('lab_results');
    return panel(
      'Enter Lab Results',
      'Record and finalize verified test outcomes.',
      summary([
        ['Available orders', requests.length],
        ['Saved results', saved.length],
        ['Finalized', saved.filter((r) => !/draft/i.test(r.status || '')).length],
        ['Needs review', saved.filter((r) => /critical|abnormal/i.test(r.flag || '')).length]
      ]),
      `<div class="lab-section-grid">
      <div class="lab-card"><h3 class="lab-card-title">Result entry</h3><form id="resultForm" class="lab-form">
      <label>Test order<select class="form-control" name="requestId" required><option value="">Select test</option>${requests.map((row) => `<option value="${escapeHtml(row.uid || row.id)}">${escapeHtml(row.patientName || row.mrn)} — ${escapeHtml(row.testName || row.test)}</option>`).join('')}</select></label>
      <label>Result value<input class="form-control" name="value" required placeholder="Value and unit"></label>
      <label>Reference range<input class="form-control" name="reference" placeholder="Example: 4.5–11.0"></label>
      <label>Result flag<select class="form-control" name="flag"><option>Normal</option><option>Abnormal</option><option>Critical</option></select></label>
      <label class="full">Clinical notes<textarea class="form-control" name="notes" rows="3" placeholder="Interpretation or observations"></textarea></label>
      <div class="lab-form-actions"><button class="btn btn-primary" type="submit">Finalize result</button></div></form></div>
      <div class="lab-card"><h3 class="lab-card-title">Saved results</h3><div class="lab-table-wrap"><table class="lab-table"><thead><tr><th>Result</th><th>Reference</th><th>Flag</th><th>Status</th><th>Action</th></tr></thead><tbody>${saved.map((row) => `<tr><td><b>${escapeHtml(row.value)}</b></td><td>${escapeHtml(row.reference || '-')}</td><td><span class="lab-status ${/critical|abnormal/i.test(row.flag || '') ? 'urgent' : ''}">${escapeHtml(row.flag || 'Normal')}</span></td><td><span class="lab-status final">${escapeHtml(row.status || 'Finalized')}</span></td><td><button type="button" class="btn btn-outline btn-sm lab-del" data-col="lab_results" data-id="${escapeHtml(row.uid)}" style="color:var(--color-coral-500);">Delete</button></td></tr>`).join('') || '<tr><td colspan="5" class="lab-table-empty">No saved results yet.</td></tr>'}</tbody></table></div></div>
    </div>`
    );
  }

  function renderReportFileCell(row) {
    if (row.fileUrl) {
      return `<a href="${escapeHtml(row.fileUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--color-blue-500);">${escapeHtml(row.fileName || 'View File')}</a>`;
    }
    if (row.fileDataUrl) {
      return `<a href="${escapeHtml(row.fileDataUrl)}" download="${escapeHtml(row.fileName || 'report')}" style="color:var(--color-blue-500);">${escapeHtml(row.fileName || 'Download Legacy')}</a> <span style="font-size:.7rem; color:var(--color-amber-500);">(Legacy Base64)</span>`;
    }
    return escapeHtml(row.fileName || 'Metadata only');
  }

  async function reports() {
    const list = await records('lab_reports');
    return panel(
      'Upload Reports',
      'Attach final PDF, PNG, or JPG reports (up to 10 MB) to Firebase Storage.',
      summary([
        ['Reports', list.length],
        [
          'Uploaded today',
          list.filter((r) => String(r.createdAt || '').startsWith(new Date().toISOString().slice(0, 10)))
            .length
        ],
        ['In Storage', list.filter((r) => Boolean(r.fileUrl)).length],
        ['Legacy Base64', list.filter((r) => !r.fileUrl && Boolean(r.fileDataUrl)).length]
      ]),
      `<div class="lab-section-grid">
      <div class="lab-card"><h3 class="lab-card-title">Attach report</h3><form id="reportForm" class="lab-form">
      <input class="form-control" name="patient" required placeholder="Patient name">
      <input class="form-control" name="mrn" placeholder="Patient MRN (optional, e.g. MRN-10492)">
      <input class="form-control full" name="testName" required placeholder="Test / report name">
      <label class="full">Report file (PDF, PNG, JPG · max 10 MB)<div class="lab-dropzone"><input class="form-control" type="file" name="reportFile" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" required></div></label>
      <label>Version<input class="form-control" name="version" type="number" min="1" value="1"></label>
      <div class="lab-form-actions"><button class="btn btn-primary" type="submit">Upload to Storage</button></div></form></div>
      <div class="lab-card"><h3 class="lab-card-title">Uploaded reports</h3><div class="lab-table-wrap"><table class="lab-table"><thead><tr><th>Patient</th><th>Report</th><th>File</th><th>Version</th><th>Status</th><th>Action</th></tr></thead><tbody>${list.map((row) => `<tr><td><b>${escapeHtml(row.patient)}</b>${row.mrn ? `<div style="font-size:.72rem;color:var(--text-muted);font-family:var(--font-mono);">${escapeHtml(row.mrn)}</div>` : ''}</td><td>${escapeHtml(row.testName)}</td><td>${renderReportFileCell(row)}</td><td>v${escapeHtml(row.version || 1)}</td><td><span class="lab-status final">${escapeHtml(row.status || 'Uploaded')}</span></td><td style="white-space:nowrap;">${!row.fileUrl && row.fileDataUrl ? `<button type="button" class="btn btn-outline btn-sm lab-migrate-storage" data-id="${escapeHtml(row.uid)}" style="margin-right:.35rem;">Migrate to Storage</button>` : ''}<button type="button" class="btn btn-outline btn-sm lab-del" data-col="lab_reports" data-id="${escapeHtml(row.uid)}" data-storage-path="${escapeHtml(row.storagePath || '')}" style="color:var(--color-coral-500);">Delete</button></td></tr>`).join('') || '<tr><td colspan="6" class="lab-table-empty">No reports uploaded yet.</td></tr>'}</tbody></table></div></div>
    </div>`
    );
  }

  async function history() {
    const [requests, samplesList, resultsList, reportsList] = await Promise.all([
      records('lab_requests'),
      records('lab_samples'),
      records('lab_results'),
      records('lab_reports')
    ]);
    window.ESH_Firebase?.logRecordView?.(
      'Lab History',
      '',
      `Viewed laboratory history (${resultsList.length} results, ${reportsList.length} reports).`
    ).catch(() => {});
    const rows = [
      ...resultsList.map((row) => ({
        patient: row.patient || row.patientName || '-',
        test: row.testName || row.requestId || 'Laboratory test',
        value: row.value || '-',
        status: row.status || 'Finalized',
        kind: 'Result'
      })),
      ...reportsList.map((row) => ({
        patient: row.patient || '-',
        test: row.testName || '-',
        value: row.fileName || 'Report attached',
        fileUrl: row.fileUrl || row.fileDataUrl || '',
        status: row.status || 'Uploaded',
        kind: 'Report'
      }))
    ];
    return panel(
      'Lab History',
      'Search finalized results, reports, and sample records.',
      summary([
        ['Test orders', requests.length],
        ['Samples', samplesList.length],
        ['Results', resultsList.length],
        ['Reports', reportsList.length]
      ]),
      `<div class="lab-card">
      <div class="lab-filter"><input id="historySearch" class="form-control" placeholder="Search patient or test"><select id="historyType" class="form-control"><option value="">All records</option><option>Result</option><option>Report</option></select><select id="historyStatus" class="form-control"><option value="">All statuses</option><option>Finalized</option><option>Uploaded</option></select><button id="historyClear" class="btn btn-outline" type="button">Clear</button></div>
      <div class="lab-table-wrap"><table class="lab-table"><thead><tr><th>Patient</th><th>Test / Report</th><th>Value</th><th>Type</th><th>Status</th></tr></thead><tbody id="historyRows">${rows.map((row) => `<tr data-kind="${escapeHtml(row.kind)}" data-status="${escapeHtml(row.status)}"><td><b>${escapeHtml(row.patient)}</b></td><td>${escapeHtml(row.test)}</td><td>${row.fileUrl ? `<a href="${escapeHtml(row.fileUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--color-blue-500);">${escapeHtml(row.value)}</a>` : escapeHtml(row.value)}</td><td><span class="lab-status">${escapeHtml(row.kind)}</span></td><td><span class="lab-status final">${escapeHtml(row.status)}</span></td></tr>`).join('') || '<tr><td colspan="5" class="lab-table-empty">No laboratory history found.</td></tr>'}</tbody></table></div>
    </div>`
    );
  }

  function notify(message, type = 'success') {
    if (typeof showToast === 'function') showToast(message, type);
    else alert(message);
  }

  async function init() {
    const page = document.body.dataset.labPage;
    const host = document.querySelector('.role-panel[data-role-only]');
    if (!host) return;
    host.classList.add('lab-host');
    try {
      host.innerHTML =
        page === 'pending'
          ? await pendingTests()
          : page === 'samples'
            ? await samples()
            : page === 'results'
              ? await results()
              : page === 'reports'
                ? await reports()
                : await history();
    } catch (error) {
      host.innerHTML = `<div class="lab-card"><div class="lab-table-empty">Could not load Cloud Firestore lab records: ${escapeHtml(error.message)}</div></div>`;
      return;
    }

    document.querySelectorAll('.lab-send').forEach((button) =>
      button.addEventListener('click', async () => {
        try {
          await save('lab_requests', button.dataset.id, { status: 'Sample Collected' });
          await window.ESH_Firebase.logAudit(
            'LAB_SAMPLE_READY',
            'Laboratory',
            `Moved lab order ${button.dataset.id} to sample workflow.`
          );
          notify('Test moved to Sample Management.');
          init();
        } catch (err) {
          notify(err.message || 'Could not update test status.', 'error');
        }
      })
    );

    document.querySelectorAll('.lab-sample-status').forEach((button) =>
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          await save('lab_samples', button.dataset.id, { status: button.dataset.status });
          await window.ESH_Firebase.logAudit(
            'UPDATE_LAB_SAMPLE',
            'Laboratory',
            `Sample ${button.dataset.id} marked ${button.dataset.status}.`
          );
          notify(`Sample updated to ${button.dataset.status}.`);
          init();
        } catch (err) {
          button.disabled = false;
          notify(err.message || 'Could not update sample status.', 'error');
        }
      })
    );

    document.querySelectorAll('.lab-migrate-storage').forEach((button) =>
      button.addEventListener('click', async () => {
        const id = button.dataset.id;
        button.disabled = true;
        button.textContent = 'Migrating…';
        try {
          await ensureOnline();
          const docSnap = await db().collection('lab_reports').doc(id).get();
          if (!docSnap.exists) throw new Error('Report record not found.');
          const data = docSnap.data() || {};
          if (!data.fileDataUrl) throw new Error('No legacy base64 attachment found.');
          const { blob, contentType } = dataUrlToBlob(data.fileDataUrl);
          if (blob.size > MAX_REPORT_SIZE_BYTES) {
            throw new Error('Attachment exceeds the 10 MB Firebase Storage limit.');
          }
          const { storagePath, fileUrl } = await uploadToStorage(
            id,
            blob,
            data.fileName || `${id}.pdf`,
            contentType,
            { mrn: data.mrn || '', patient: data.patient || '', migratedFromBase64: 'true' }
          );
          await db().collection('lab_reports').doc(id).update({
            fileUrl,
            storagePath,
            migratedFromBase64: true,
            fileDataUrl: firebase.firestore.FieldValue.delete()
          });
          await window.ESH_Firebase.logAudit(
            'MIGRATE_LAB_REPORT',
            'Laboratory',
            `Migrated legacy report ${id} to Firebase Storage.`
          );
          notify('Migrated report to Firebase Storage.');
          init();
        } catch (err) {
          button.disabled = false;
          button.textContent = 'Migrate to Storage';
          notify(err.message || 'Migration failed.', 'error');
        }
      })
    );

    document.querySelectorAll('.lab-del').forEach((button) =>
      button.addEventListener('click', async () => {
        if (!confirm('Delete this laboratory record?')) return;
        button.disabled = true;
        try {
          const storagePath = button.dataset.storagePath;
          if (storagePath && storage()) {
            await storage()
              .ref(storagePath)
              .delete()
              .catch(() => {});
          }
          await remove(button.dataset.col, button.dataset.id);
          await window.ESH_Firebase.logAudit(
            'DELETE_LAB_RECORD',
            'Laboratory',
            `Deleted record ${button.dataset.id} from ${button.dataset.col}.`
          );
          notify('Record deleted.');
          init();
        } catch (err) {
          button.disabled = false;
          notify(err.message || 'Could not delete record.', 'error');
        }
      })
    );

    document.getElementById('sampleForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const btn = event.currentTarget.querySelector('[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(event.currentTarget));
        const id = `sample-${Date.now()}`;
        const mrnMatch = String(data.patient || '')
          .trim()
          .match(/MRN-[A-Z0-9-]+/i);
        const payload = { ...data, id, status: 'Collected', createdAt: new Date().toISOString() };
        if (mrnMatch) payload.mrn = mrnMatch[0].toUpperCase();
        await save('lab_samples', id, payload);
        await window.ESH_Firebase.logAudit(
          'REGISTER_SAMPLE',
          'Laboratory',
          `Registered lab sample ${data.sampleId} for ${data.patient}.`
        );
        notify('Sample saved to Cloud Firestore.');
        init();
      } catch (err) {
        notify(err.message || 'Could not save sample.', 'error');
        if (btn) btn.disabled = false;
      }
    });

    document.getElementById('resultForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const btn = form.querySelector('[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(form));
        const selectedOption = form.elements.requestId?.selectedOptions?.[0]?.textContent || '';
        const [patientPart, testPart] = selectedOption.split(' — ');
        const id = `result-${Date.now()}`;
        await save('lab_results', id, {
          ...data,
          id,
          patientName: (patientPart || '').trim(),
          testName: (testPart || '').trim(),
          status: 'Finalized',
          createdAt: new Date().toISOString()
        });
        await save('lab_requests', data.requestId, {
          status: 'Completed',
          result: data.value,
          resultFlag: data.flag || 'Normal',
          resultNotes: data.notes || ''
        });
        await window.ESH_Firebase.logAudit(
          'FINALIZE_LAB_RESULT',
          'Laboratory',
          `Finalized result for lab request ${data.requestId}.`
        );
        notify('Lab result saved to Cloud Firestore.');
        form.reset();
        init();
      } catch (err) {
        notify(err.message || 'Could not save lab result.', 'error');
        if (btn) btn.disabled = false;
      }
    });

    document.getElementById('reportForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const btn = form.querySelector('[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        const formData = new FormData(form);
        const file = form.elements.reportFile.files[0];
        const contentType = validateReportFile(file);
        const reportId = `report-${Date.now()}`;
        const patientName = String(formData.get('patient') || '').trim();
        const explicitMrn = String(formData.get('mrn') || '')
          .trim()
          .toUpperCase();
        const testName = String(formData.get('testName') || '').trim();
        const { storagePath, fileUrl, safeName } = await uploadToStorage(
          reportId,
          file,
          file.name,
          contentType,
          { mrn: explicitMrn, patient: patientName, testName }
        );
        const payload = {
          id: reportId,
          patient: patientName,
          testName,
          version: Number(formData.get('version')) || 1,
          fileName: safeName,
          fileType: contentType,
          fileSize: file.size,
          fileUrl,
          storagePath,
          migratedFromBase64: false,
          status: 'Uploaded',
          createdAt: new Date().toISOString()
        };
        if (explicitMrn) payload.mrn = explicitMrn;
        await save('lab_reports', payload.id, payload);
        await window.ESH_Firebase.logAudit(
          'UPLOAD_LAB_REPORT',
          'Laboratory',
          `Uploaded ${safeName} (${testName}) to Firebase Storage for ${patientName}.`
        );
        notify('Lab report uploaded to Firebase Storage.');
        form.reset();
        init();
      } catch (err) {
        notify(err.message || 'Could not upload report.', 'error');
        if (btn) btn.disabled = false;
      }
    });

    const filterHistory = () => {
      const search = (document.getElementById('historySearch')?.value || '').toLowerCase();
      const type = document.getElementById('historyType')?.value || '';
      const status = document.getElementById('historyStatus')?.value || '';
      document.querySelectorAll('#historyRows tr[data-kind]').forEach((row) => {
        const matchesSearch = row.textContent.toLowerCase().includes(search);
        const matchesType = !type || row.dataset.kind === type;
        const matchesStatus = !status || row.dataset.status === status;
        row.hidden = !(matchesSearch && matchesType && matchesStatus);
      });
    };
    ['historySearch', 'historyType', 'historyStatus'].forEach((id) =>
      document.getElementById(id)?.addEventListener('input', filterHistory)
    );
    document.getElementById('historySearch')?.addEventListener('keyup', filterHistory);
    document.getElementById('historyClear')?.addEventListener('click', () => {
      ['historySearch', 'historyType', 'historyStatus'].forEach((id) => {
        const element = document.getElementById(id);
        if (element) element.value = '';
      });
      filterHistory();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
