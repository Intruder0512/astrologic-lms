(function () {
  const esc = LMS.esc;
  const $ = (id) => document.getElementById(id);
  const msg = (t, k) => LMS.msg($('r-message'), t, k);
  let courseId = '', tab = 'progress', report = null, subs = [];
  let subStatus = '';

  const pct = (v) => (v == null ? '–' : v + '%');

  async function loadBatches() {
    $('r-batch').innerHTML = '<option value="">All batches</option>';
    if (!courseId) return;
    const { batches } = await API.authed(`/content/courses/${courseId}/batches`);
    $('r-batch').innerHTML += batches.map((b) => `<option value="${esc(b._id)}">${esc(b.batchName)}</option>`).join('');
  }

  async function showProgress() {
    const el = $('tab-progress');
    el.innerHTML = '<p class="form-note">Loading…</p>';
    try {
      const q = $('r-batch').value ? `?batch=${$('r-batch').value}` : '';
      report = await API.authed(`/content/courses/${courseId}/report${q}`);
      const rows = report.rows;
      const avg = rows.length ? Math.round(rows.reduce((a, r) => a + r.progressPercent, 0) / rows.length) : 0;
      el.innerHTML = `<div style="display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;align-items:center;">
          <div class="chips"><span class="chip gold">${rows.length} students</span><span class="chip">Average progress ${avg}%</span><span class="chip good">${rows.filter((r) => r.certificateId).length} certificates</span></div>
          <button class="btn btn-outline-light btn-sm" id="csv-btn" ${rows.length ? '' : 'disabled'}>Export CSV</button></div>
        ${rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Student</th><th>Batch</th><th>Progress</th><th>Lessons</th><th>Quiz avg</th><th>Assignments</th><th>Attendance</th><th>Certificate</th></tr></thead><tbody>
        ${rows.map((r) => `<tr><td><strong>${esc(r.name)}</strong><div class="u-sub">${esc(r.email)}${r.phone ? ' · ' + esc(r.phone) : ''}</div></td>
          <td>${esc(r.batch || '–')}</td>
          <td><div class="bar" title="${r.progressPercent}%"><i style="width:${r.progressPercent}%"></i></div>${r.progressPercent}%</td>
          <td>${r.lessonsDone}/${r.lessonsTotal}</td><td>${pct(r.quizAverage)}</td>
          <td>${r.assignmentsSubmitted} sent, ${r.assignmentsGraded} graded${r.assignmentAverage != null ? ' (avg ' + r.assignmentAverage + '%)' : ''}</td>
          <td>${r.attendancePercent != null ? r.attendancePercent + '% (' + r.classesPresent + '/' + r.classesHeld + ')' : 'No classes yet'}</td>
          <td>${r.certificateId ? esc(r.certificateId) : '–'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="form-note">No active students in this course yet.</p>'}`;
      const b = $('csv-btn');
      if (b) b.addEventListener('click', () => LMS.csv(`progress-${report.course.title.replace(/\W+/g, '-')}.csv`,
        ['Name', 'Email', 'Phone', 'Batch', 'Progress %', 'Lessons done', 'Lessons total', 'Quiz average %', 'Assignments submitted', 'Assignments graded', 'Assignment average %', 'Classes held', 'Classes present', 'Attendance %', 'Certificate'],
        rows.map((r) => [r.name, r.email, r.phone, r.batch, r.progressPercent, r.lessonsDone, r.lessonsTotal, r.quizAverage, r.assignmentsSubmitted, r.assignmentsGraded, r.assignmentAverage, r.classesHeld, r.classesPresent, r.attendancePercent, r.certificateId])));
    } catch (err) { el.innerHTML = `<p class="form-note">${esc(err.message)}</p>`; }
  }

  async function showAssignments() {
    const el = $('tab-assignments');
    el.innerHTML = '<p class="form-note">Loading…</p>';
    try {
      subs = (await API.authed(`/content/courses/${courseId}/submissions${subStatus ? '?status=' + subStatus : ''}`)).submissions;
      el.innerHTML = `<div class="lms-bar"><div class="field"><label for="s-status">Show</label><select id="s-status">
          <option value="" ${subStatus === '' ? 'selected' : ''}>All submissions</option><option value="submitted" ${subStatus === 'submitted' ? 'selected' : ''}>Waiting for grading</option><option value="graded" ${subStatus === 'graded' ? 'selected' : ''}>Graded</option></select></div></div>
        ${subs.length ? subs.map(subHtml).join('') : '<p class="form-note">No submissions here.</p>'}`;
      $('s-status').addEventListener('change', () => { subStatus = $('s-status').value; showAssignments(); });
    } catch (err) { el.innerHTML = `<p class="form-note">${esc(err.message)}</p>`; }
  }

  function subHtml(s) {
    return `<div class="sub" data-sub="${esc(s.id)}">
      <div style="display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;"><div><strong>${esc(s.studentName)}</strong> <span class="u-sub">${esc(s.studentEmail || '')}</span>
        <div class="u-sub">${esc(s.lessonTitle || 'Assignment')} · submitted ${LMS.fmtDateTime(s.submittedAt)} ${s.late ? '<span class="chip warn">Late</span>' : ''}</div></div>
        <span class="chip ${s.status === 'graded' ? 'good' : 'gold'}">${s.status === 'graded' ? 'Graded ' + s.grade + '%' : 'Waiting'}</span></div>
      ${s.text ? `<pre>${esc(s.text)}</pre>` : ''}
      ${s.hasFile ? `<button class="btn btn-outline-light btn-sm" data-act="open-file">Open attachment${s.originalName ? ' (' + esc(s.originalName) + ')' : ''}</button>` : ''}
      <form class="grade-form" style="margin-top:.8em;display:grid;grid-template-columns:110px 1fr auto;gap:.6rem;align-items:end;">
        <div class="field" style="margin:0"><label>Grade (0-100)</label><input name="grade" type="number" min="0" max="100" required value="${s.grade ?? ''}"></div>
        <div class="field" style="margin:0"><label>Feedback</label><input name="feedback" maxlength="4000" value="${esc(s.feedback || '')}"></div>
        <button class="btn btn-primary btn-sm" type="submit">${s.status === 'graded' ? 'Update grade' : 'Save grade'}</button>
      </form></div>`;
  }

  function showAnnounce() {
    const el = $('tab-announce');
    const batchSel = $('r-batch');
    el.innerHTML = `<h3>Post an announcement</h3>
      <p class="form-note" style="margin-top:0;">Goes to ${batchSel.value ? 'the selected batch' : 'every active student in the course'} on their dashboard, and is emailed to them. Change the audience with the Batch picker above.</p>
      <form id="a-form"><div class="field"><label for="a-title">Title</label><input id="a-title" required maxlength="150"></div>
      <div class="field"><label for="a-msg">Message</label><textarea id="a-msg" rows="5" required maxlength="4000"></textarea></div>
      <button class="btn btn-primary" type="submit">Post and email</button></form>
      <h3 style="margin-top:var(--space-3);">Recent announcements</h3><div id="a-list"><p class="form-note">Loading…</p></div>`;
    $('a-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!confirm(`Send this announcement to ${batchSel.value ? 'the selected batch' : 'all students in this course'} by email?`)) return;
      try {
        const d = await API.authed('/content/announcements', { method: 'POST', body: { courseId, batchId: batchSel.value || undefined, title: $('a-title').value, message: $('a-msg').value } });
        msg(`Posted. ${d.notifiedStudents} student${d.notifiedStudents === 1 ? '' : 's'} emailed.`);
        ev.target.reset(); listAnnouncements();
      } catch (err) { msg(err.message, 'error'); }
    });
    listAnnouncements();
  }

  async function listAnnouncements() {
    try {
      const { announcements } = await API.authed(`/content/courses/${courseId}/announcements`);
      $('a-list').innerHTML = announcements.length ? announcements.map((a) => `<div class="list-row" style="align-items:flex-start;"><div><strong>${esc(a.title)}</strong><div class="u-sub">${esc(a.message).slice(0, 160)}</div></div>
        <div class="u-sub" style="text-align:right;white-space:nowrap;">${LMS.fmtDate(a.createdAt)}<br>${a.batch ? esc(a.batch.batchName) : 'All batches'}</div></div>`).join('') : '<p class="form-note">Nothing posted yet.</p>';
    } catch (err) { $('a-list').innerHTML = `<p class="form-note">${esc(err.message)}</p>`; }
  }

  function show(t) {
    tab = t;
    ['progress', 'assignments', 'announce'].forEach((k) => { $('tab-' + k).style.display = k === t ? 'block' : 'none'; });
    document.querySelectorAll('#r-tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === t));
    if (!courseId) return;
    if (t === 'progress') showProgress(); else if (t === 'assignments') showAssignments(); else showAnnounce();
  }

  $('r-tabs').addEventListener('click', (ev) => { const a = ev.target.closest('a[data-tab]'); if (!a) return; ev.preventDefault(); show(a.dataset.tab); });
  $('r-course').addEventListener('change', async () => { courseId = $('r-course').value; await loadBatches(); show(tab); });
  $('r-batch').addEventListener('change', () => { if (tab !== 'assignments') show(tab); });

  $('tab-assignments').addEventListener('click', async (ev) => {
    const btn = ev.target.closest('[data-act="open-file"]');
    if (!btn) return;
    try { await API.openFile(`/content/submissions/${btn.closest('.sub').dataset.sub}/file`); } catch (err) { msg(err.message, 'error'); }
  });
  $('tab-assignments').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const form = ev.target; const id = form.closest('.sub').dataset.sub;
    try {
      await API.authed(`/content/submissions/${id}/grade`, { method: 'PUT', body: { grade: form.grade.value, feedback: form.feedback.value } });
      msg('Grade saved.'); showAssignments();
    } catch (err) { msg(err.message, 'error'); }
  });

  LMS.gate(['admin', 'instructor'], async (user) => {
    LMS.renderNav(user, 'reports');
    const { courses } = await API.authed('/content/courses');
    if (!courses.length) { $('r-course').innerHTML = '<option value="">No courses assigned to you yet</option>'; $('tab-progress').innerHTML = '<p class="form-note">Ask the admin to assign you to a course.</p>'; return; }
    $('r-course').innerHTML = courses.map((c) => `<option value="${esc(c._id)}">${esc(c.title)}</option>`).join('');
    courseId = courses[0]._id;
    await loadBatches();
    const h = location.hash.replace('#', '');
    show(['progress', 'assignments', 'announce'].includes(h) ? h : 'progress');
  });
})();
