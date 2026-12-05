(function () {
  const esc = LMS.esc;
  let page = 1, pages = 1, timer = null, courses = null, lastUsers = new Map();
  const $ = (id) => document.getElementById(id);
  const msg = (t, k) => LMS.msg($('user-message'), t, k);

  const params = (p = page, limit = 25) => {
    const q = new URLSearchParams({ page: p, limit });
    if ($('u-q').value.trim()) q.set('q', $('u-q').value.trim());
    if ($('u-role').value) q.set('role', $('u-role').value);
    if ($('u-status').value) q.set('status', $('u-status').value);
    return q.toString();
  };

  async function load() {
    $('u-list').innerHTML = '<p class="form-note">Loading users…</p>';
    try {
      const d = await API.authed('/admin/users?' + params());
      page = d.page; pages = Math.max(d.pages, 1);
      lastUsers = new Map(d.users.map((u) => [String(u.id), u]));
      $('u-counts').innerHTML =
        `<span class="chip gold">${d.counts.student} students</span><span class="chip">${d.counts.instructor} instructors</span><span class="chip">${d.counts.admin} admins</span><span class="chip">${d.total} match${d.total === 1 ? '' : 'es'}</span>`;
      $('u-page').textContent = `Page ${page} of ${pages}`;
      $('u-prev').disabled = page <= 1;
      $('u-next').disabled = page >= pages;
      $('u-list').innerHTML = d.users.length ? d.users.map(row).join('') : '<p class="form-note">No users match these filters.</p>';
    } catch (err) {
      $('u-list').innerHTML = `<p class="form-note">${esc(err.message)}</p>`;
    }
  }

  function row(u) {
    const enr = (u.student?.enrollments || [])
      .map((e) => `<span class="chip ${e.status === 'active' ? 'good' : 'warn'}">${esc(e.course || 'Course')}${e.batch ? ' · ' + esc(e.batch) : ''} (${esc(e.status)})</span>`)
      .join(' ');
    return `<div class="u-row" data-id="${esc(u.id)}">
      <div class="u-top">
        <div><div class="u-name">${esc(u.name)} ${u.isActive ? '' : '<span class="chip warn">Deactivated</span>'}</div>
          <div class="u-sub">${esc(u.email)}${u.phone ? ' · ' + esc(u.phone) : ''}</div></div>
        <div><span class="chip ${u.role === 'student' ? 'gold' : ''}">${esc(u.role)}</span>
          ${u.student ? `<span class="chip">${esc(String(u.student.admissionStatus).replace(/_/g, ' '))}</span>` : ''}
          <div class="u-sub" style="margin-top:.3em;">Joined ${LMS.fmtDate(u.createdAt)}${u.lastLoginAt ? ' · last login ' + LMS.fmtDate(u.lastLoginAt) : ''}</div>
          ${enr ? `<div style="margin-top:.4em;display:flex;gap:.3rem;flex-wrap:wrap;">${enr}</div>` : ''}</div>
        <div class="u-actions">
          <button type="button" class="btn btn-outline-light btn-sm" data-act="edit">Edit</button>
          ${u.role === 'student' ? '<button type="button" class="btn btn-outline-light btn-sm" data-act="enroll">Enroll</button>' : ''}
          <button type="button" class="btn btn-outline-light btn-sm" data-act="reset">Reset password</button>
        </div>
      </div>
      <div class="u-panel-slot"></div>
    </div>`;
  }

  function slot(rowEl) { return rowEl.querySelector('.u-panel-slot'); }

  async function loadCourses() {
    if (!courses) courses = (await API.authed('/content/courses')).courses;
    return courses;
  }

  async function openEdit(rowEl, u) {
    slot(rowEl).innerHTML = `<div class="u-panel"><form data-form="edit">
      <div class="field-row"><div class="field"><label>Name</label><input name="name" value="${esc(u.name)}" required></div>
      <div class="field"><label>Phone</label><input name="phone" value="${esc(u.phone || '')}"></div></div>
      <div class="field-row"><div class="field"><label>Role</label><select name="role">
        ${['student', 'instructor', 'admin'].map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
      <div class="field"><label>Account</label><select name="isActive"><option value="true" ${u.isActive ? 'selected' : ''}>Active</option><option value="false" ${u.isActive ? '' : 'selected'}>Deactivated (cannot log in)</option></select></div></div>
      <button class="btn btn-primary btn-sm" type="submit">Save</button> <button type="button" class="btn btn-outline-light btn-sm" data-act="close">Cancel</button>
    </form></div>`;
  }

  async function openEnroll(rowEl, u) {
    const list = await loadCourses();
    slot(rowEl).innerHTML = `<div class="u-panel"><form data-form="enroll">
      <div class="field-row"><div class="field"><label>Course</label><select name="courseId" required><option value="">Choose a course</option>
        ${list.map((c) => `<option value="${esc(c._id)}">${esc(c.title)}</option>`).join('')}</select></div>
      <div class="field"><label>Batch (optional)</label><select name="batchId"><option value="">No batch yet</option></select></div></div>
      <p class="form-note" style="margin-top:0;">Enrolling approves the student and gives access to the course content straight away.</p>
      <button class="btn btn-primary btn-sm" type="submit">Enroll</button> <button type="button" class="btn btn-outline-light btn-sm" data-act="close">Cancel</button>
      ${(u.student?.enrollments || []).length ? '<hr><strong>Existing enrollments</strong>' + u.student.enrollments.map((e) => `<div class="list-row"><span>${esc(e.course)} <span class="chip">${esc(e.status)}</span></span><span>${['active', 'suspended', 'completed', 'dropped'].filter((s) => s !== e.status).map((s) => `<button type="button" class="btn btn-outline-light btn-sm" data-act="status" data-course="${esc(e.courseId)}" data-status="${s}">${s === 'active' ? 'Resume' : s}</button>`).join(' ')}</span></div>`).join('') : ''}
    </form></div>`;
    const form = slot(rowEl).querySelector('form');
    form.courseId.addEventListener('change', async () => {
      form.batchId.innerHTML = '<option value="">No batch yet</option>';
      if (!form.courseId.value) return;
      const b = await API.authed(`/content/courses/${form.courseId.value}/batches`);
      form.batchId.innerHTML += b.batches.map((x) => `<option value="${esc(x._id)}">${esc(x.batchName)} (${x.enrolledCount} enrolled)</option>`).join('');
    });
  }

  $('u-list').addEventListener('click', async (ev) => {
    const btn = ev.target.closest('button[data-act]');
    if (!btn) return;
    const rowEl = btn.closest('.u-row');
    const id = rowEl.dataset.id;
    const u = lastUsers.get(id);
    const act = btn.dataset.act;
    try {
      if (act === 'close') slot(rowEl).innerHTML = '';
      else if (act === 'edit') await openEdit(rowEl, u);
      else if (act === 'enroll') await openEnroll(rowEl, u);
      else if (act === 'status') {
        await API.authed(`/admin/users/${id}/enrollment`, { method: 'PUT', body: { courseId: btn.dataset.course, status: btn.dataset.status } });
        msg('Enrollment updated.'); load();
      } else if (act === 'reset') {
        if (!confirm(`Reset the password for ${u.name}? Their current password will stop working.`)) return;
        const d = await API.authed(`/admin/users/${id}/reset-password`, { method: 'POST' });
        slot(rowEl).innerHTML = `<div class="u-panel"><p>New temporary password for <strong>${esc(u.name)}</strong>. Share it now; it is not shown again.</p>
          <span class="temp-pw">${esc(d.temporaryPassword)}</span> <button type="button" class="btn btn-outline-light btn-sm" data-act="copy" data-v="${esc(d.temporaryPassword)}">Copy</button> <button type="button" class="btn btn-outline-light btn-sm" data-act="close">Done</button></div>`;
      } else if (act === 'copy') {
        try { await navigator.clipboard.writeText(btn.dataset.v); btn.textContent = 'Copied'; } catch { btn.textContent = 'Select and copy'; }
      }
    } catch (err) { msg(err.message, 'error'); }
  });

  $('u-list').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const form = ev.target;
    const id = form.closest('.u-row').dataset.id;
    const f = Object.fromEntries(new FormData(form).entries());
    try {
      if (form.dataset.form === 'edit') {
        await API.authed(`/admin/users/${id}`, { method: 'PUT', body: { name: f.name, phone: f.phone, role: f.role, isActive: f.isActive === 'true' } });
        msg('User updated.');
      } else {
        await API.authed(`/admin/users/${id}/enroll`, { method: 'POST', body: { courseId: f.courseId, batchId: f.batchId || undefined } });
        msg('Student enrolled.');
      }
      load();
    } catch (err) { msg(err.message, 'error'); }
  });

  ['u-role', 'u-status'].forEach((id) => $(id).addEventListener('change', () => { page = 1; load(); }));
  $('u-q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { page = 1; load(); }, 300); });
  $('u-prev').addEventListener('click', () => { if (page > 1) { page--; load(); } });
  $('u-next').addEventListener('click', () => { if (page < pages) { page++; load(); } });
  $('u-add-toggle').addEventListener('click', () => { const el = $('u-add'); el.style.display = el.style.display === 'none' ? 'block' : 'none'; });

  $('u-add-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      await API.authed('/admin/users', { method: 'POST', body: { name: $('n-name').value, email: $('n-email').value, phone: $('n-phone').value, role: $('n-role').value, password: $('n-pass').value } });
      msg('Account created. Share the temporary password with the user.');
      ev.target.reset(); $('u-add').style.display = 'none'; load();
    } catch (err) { msg(err.message, 'error'); }
  });

  $('u-export').addEventListener('click', async () => {
    try {
      const out = [];
      for (let p = 1; p <= 40; p++) {
        const d = await API.authed('/admin/users?' + params(p, 100));
        out.push(...d.users);
        if (p >= d.pages) break;
      }
      LMS.csv('icas-users.csv', ['Name', 'Email', 'Phone', 'Role', 'Active', 'Admission status', 'Courses', 'Joined', 'Last login'],
        out.map((u) => [u.name, u.email, u.phone, u.role, u.isActive ? 'yes' : 'no', u.student?.admissionStatus, (u.student?.enrollments || []).map((e) => e.course).join('; '), LMS.fmtDate(u.createdAt), LMS.fmtDate(u.lastLoginAt)]));
    } catch (err) { msg(err.message, 'error'); }
  });

  LMS.gate(['admin'], (user) => { LMS.renderNav(user, 'users'); return load(); });
})();
