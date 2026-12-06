(function () {
  const esc = LMS.esc;
  const $ = (id) => document.getElementById(id);
  const msg = (t, k) => LMS.msg($('l-message'), t, k);
  const courseId = new URLSearchParams(location.search).get('course');
  let data = null, lessons = [], current = null, courseTitle = 'My course';

  const TYPE_LABEL = { video: 'Video', pdf: 'PDF', text: 'Reading', link: 'Link', quiz: 'Quiz', assignment: 'Assignment', live_class: 'Live class' };

  async function showPicker() {
    $('l-wrap').style.display = 'none';
    $('l-title').textContent = 'My courses';
    const d = await API.authed('/students/me/courses');
    if (!d.courses.length) {
      // Not admitted/enrolled yet: the admission page is the useful place to be
      if (!location.search.includes('stay')) { location.replace('/dashboard.html'); return; }
      $('l-picker').innerHTML = '<div class="lms-card"><p>Your course will appear here once your admission is approved and you are enrolled. Check your <a href="/dashboard.html">admission page</a> for your status.</p></div>';
      return;
    }
    $('l-picker').innerHTML = `<div style="display:grid;gap:var(--space-2);grid-template-columns:repeat(auto-fit,minmax(280px,1fr));">${d.courses.map((c) => `
      <div class="lms-card" style="margin:0;display:flex;flex-direction:column;gap:.6rem;">
        <span class="eyebrow" style="margin:0;">${c.batch ? esc(c.batch) : 'Course'}</span>
        <h3 style="margin:0;">${esc(c.title)}</h3>
        <div class="bar" aria-hidden="true"><i style="width:${c.percent}%"></i></div>
        <div class="u-sub">${c.done} of ${c.total} lessons · ${c.percent}%</div>
        <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:auto;">
          <a class="btn btn-primary btn-sm" href="/learn.html?course=${encodeURIComponent(c.courseId)}">${c.done ? 'Continue' : 'Start'}</a>
          ${c.complete ? `<a class="btn btn-outline-light btn-sm" href="/certificate.html?course=${encodeURIComponent(c.courseId)}">Certificate</a>` : ''}
        </div></div>`).join('')}</div>`;
  }

  async function load(keep) {
    const [content, dash] = await Promise.all([
      API.authed(`/students/me/courses/${encodeURIComponent(courseId)}/content`),
      courseTitle === 'My course' ? API.myDashboard().catch(() => null) : null,
    ]);
    data = content;
    if (dash) {
      const e = (dash.enrollments || []).find((x) => x.course && String(x.course._id) === courseId);
      if (e) courseTitle = e.course.title;
    }
    $('l-title').textContent = courseTitle;
    lessons = data.modules.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleTitle: m.title })));
    const hash = location.hash.replace('#lesson-', '');
    const want = keep || hash;
    current = lessons.find((l) => l._id === want && !l.locked) || lessons.find((l) => !l.completed && !l.locked) || lessons.find((l) => !l.locked) || null;
    renderProgress(); renderSide(); renderViewer();
  }

  function renderProgress() {
    const p = data.progress;
    $('l-progress').innerHTML = `<div style="display:flex;gap:1rem;align-items:center;flex-wrap:wrap;">
      <div style="flex:1 1 260px;max-width:420px;"><div class="bar" aria-hidden="true"><i style="width:${p.percent}%"></i></div></div>
      <span class="chip gold">${p.done} of ${p.total} lessons · ${p.percent}%</span>
      ${p.complete ? `<a class="btn btn-primary btn-sm" href="/certificate.html?course=${encodeURIComponent(courseId)}">Get your certificate</a>` : ''}</div>`;
  }

  function renderSide() {
    if (!data.modules.length) { $('l-side').innerHTML = '<p class="form-note">No content has been published for this course yet. Please check back soon.</p>'; return; }
    $('l-side').innerHTML = data.modules.map((m) => `<div class="m-title">${esc(m.title)}</div>` +
      (m.lessons.map((l) => `<button type="button" class="l-item ${current && current._id === l._id ? 'on' : ''}" data-id="${esc(l._id)}" ${l.locked ? 'disabled' : ''}>
        <span class="tick ${l.completed ? 'done' : ''}" aria-hidden="true">${l.completed ? '✓' : l.locked ? '🔒' : ''}</span>
        <span style="flex:1;">${esc(l.title)}<br><small style="color:var(--ink-faint)">${esc(TYPE_LABEL[l.type] || l.type)}${l.locked ? ' · opens ' + LMS.fmtDate(l.releaseDate) : ''}</small></span></button>`).join('') || '<p class="form-note">No lessons yet.</p>')).join('');
    $('l-wrap').style.display = 'grid';
  }

  function nextLesson() {
    const i = lessons.findIndex((l) => l._id === current._id);
    return lessons.slice(i + 1).find((l) => !l.locked);
  }

  function renderViewer() {
    const v = $('l-viewer');
    if (!current) { v.innerHTML = '<p>Nothing to show yet. New lessons will appear here when they are published.</p>'; return; }
    const l = current;
    let body = '';
    if (l.type === 'video') {
      const embed = LMS.embedUrl(l.videoUrl);
      if (l.hasUploadedVideo) body = '<video id="lesson-video" class="lesson-video" controls controlsList="nodownload" playsinline preload="metadata"></video><p class="form-note" id="video-note">Loading video…</p>';
      else if (embed) body = `<div class="video-frame"><iframe src="${esc(embed)}" title="${esc(l.title)}" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
      else if (LMS.safeHttp(l.videoUrl)) body = `<p><a class="btn btn-primary" href="${esc(l.videoUrl)}" target="_blank" rel="noopener noreferrer">Watch the video</a></p>`;
      else body = '<p class="form-note">The video link for this lesson is not available.</p>';
    } else if (l.type === 'pdf') {
      if (l.hasUploadedFile) body = '<p><button type="button" class="btn btn-primary" data-act="open-pdf">Open the PDF</button></p>';
      else if (LMS.safeHttp(l.pdfUrl)) body = `<p><a class="btn btn-primary" href="${esc(l.pdfUrl)}" target="_blank" rel="noopener noreferrer">Open the PDF</a></p>`;
      else body = '<p class="form-note">The file for this lesson is not available.</p>';
    } else if (l.type === 'text') {
      body = `<div class="text-body">${LMS.paragraphs(l.textContent)}</div>`;
    } else if (l.type === 'link') {
      body = LMS.safeHttp(l.externalUrl) ? `<p><a class="btn btn-primary" href="${esc(l.externalUrl)}" target="_blank" rel="noopener noreferrer">Open the link</a></p>` : '<p class="form-note">No link set.</p>';
    } else if (l.type === 'live_class') {
      const lc = l.liveClass;
      body = lc ? `<p><strong>${esc(lc.title || 'Live class')}</strong><br>${LMS.fmtDateTime(lc.scheduledStart)}</p>${LMS.safeHttp(lc.teamsJoinUrl) && lc.status !== 'cancelled' ? `<p><a class="btn btn-primary" href="${esc(lc.teamsJoinUrl)}" target="_blank" rel="noopener noreferrer">Join the class</a></p>` : ''}` : '<p class="form-note">Class details will be shared soon.</p>';
    } else if (l.type === 'quiz') {
      body = quizHtml(l);
    } else if (l.type === 'assignment') {
      body = assignmentHtml(l);
    }

    const canMark = !['quiz', 'assignment', 'live_class'].includes(l.type);
    const nxt = nextLesson();
    v.innerHTML = `<div class="u-sub">${esc(l.moduleTitle)}</div><h2>${esc(l.title)}</h2>${body}
      <div style="display:flex;gap:.6rem;flex-wrap:wrap;margin-top:var(--space-3);align-items:center;">
        ${canMark ? (l.completed ? '<span class="chip good">Completed</span>' : '<button type="button" class="btn btn-primary" data-act="complete">Mark as complete</button>') : (l.completed ? '<span class="chip good">Completed</span>' : '')}
        ${nxt ? '<button type="button" class="btn btn-outline-light" data-act="next">Next lesson</button>' : ''}</div>`;
    if (l.type === 'video' && l.hasUploadedVideo) loadUploadedVideo(l._id);
  }

  async function loadUploadedVideo(id) {
    const note = $('video-note');
    try {
      const { url } = await API.authed(`/students/me/lessons/${id}/video-url`);
      const el = $('lesson-video');
      if (!el || !current || current._id !== id) return;
      el.src = url;
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      if (note) note.remove();
    } catch (err) { if (note) note.textContent = err.message; }
  }

  function quizHtml(l) {
    const qs = l.quizQuestions || [];
    const best = l.quizScorePercentage;
    return `<p class="form-note" style="margin-top:0;">Pass mark ${esc(l.passingPercentage ?? 60)}%.${best != null ? ` Your best score: ${best}%.` : ''}${l.quizAttempts ? ` Attempts: ${l.quizAttempts}.` : ''}</p>
      <form id="quiz-form">${qs.map((q, i) => `<fieldset class="q-learn" data-i="${i}" style="border:0;padding:0;margin:0 0 var(--space-3);"><legend style="font-weight:600;margin-bottom:.4em;">${i + 1}. ${esc(q.question)}</legend>
        ${(q.options && q.options.length ? q.options : ['True', 'False']).map((o, oi) => `<label><input type="radio" name="q${i}" value="${oi}"> <span>${esc(o)}</span></label>`).join('')}</fieldset>`).join('')}
      <button class="btn btn-primary" type="submit">Submit answers</button></form><div id="quiz-result" style="margin-top:var(--space-2);"></div>`;
  }

  function assignmentHtml(l) {
    const s = l.submission;
    const due = l.assignmentDueDate ? `<p class="form-note">Due ${LMS.fmtDateTime(l.assignmentDueDate)}</p>` : '';
    const instr = `<div class="text-body">${LMS.paragraphs(l.assignmentInstructions)}</div>${due}`;
    if (s && s.status === 'graded') {
      return `${instr}<div class="lms-card" style="background:var(--cream);"><span class="chip good">Graded: ${esc(s.grade)}%</span>${s.late ? ' <span class="chip warn">Late</span>' : ''}
        ${s.feedback ? `<p style="margin-top:.8em;"><strong>Feedback from your teacher</strong><br>${esc(s.feedback)}</p>` : ''}
        ${s.text ? `<p class="form-note">Your answer</p><pre style="white-space:pre-wrap;font-family:inherit;">${esc(s.text)}</pre>` : ''}
        ${s.hasFile ? '<button type="button" class="btn btn-outline-light btn-sm" data-act="my-file">Open your file</button>' : ''}</div>`;
    }
    return `${instr}${s ? `<p><span class="chip gold">Submitted ${LMS.fmtDateTime(s.submittedAt)}</span> <span class="form-note">You can replace your answer until it is graded.</span></p>` : ''}
      <form id="asg-form"><div class="field"><label for="asg-text">Your answer</label><textarea id="asg-text" rows="8" maxlength="10000">${esc(s?.text || '')}</textarea></div>
      <div class="field"><label for="asg-file">Attach a file (PDF, image or Word, max 8 MB)</label><input id="asg-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx">${s?.hasFile ? `<p class="form-note">Current file: ${esc(s.originalName || 'attached')}. Choosing a new file replaces it.</p>` : ''}</div>
      <button class="btn btn-primary" type="submit">${s ? 'Resubmit' : 'Submit assignment'}</button></form>`;
  }

  // ---- events ----
  $('l-side').addEventListener('click', (ev) => {
    const b = ev.target.closest('button.l-item'); if (!b || b.disabled) return;
    current = lessons.find((l) => l._id === b.dataset.id);
    history.replaceState(null, '', '#lesson-' + current._id);
    renderSide(); renderViewer(); $('l-viewer').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('l-viewer').addEventListener('click', async (ev) => {
    const btn = ev.target.closest('[data-act]'); if (!btn || !current) return;
    try {
      if (btn.dataset.act === 'complete') { await API.authed(`/students/me/lessons/${current._id}/complete`, { method: 'POST' }); await load(current._id); }
      else if (btn.dataset.act === 'next') { current = nextLesson(); history.replaceState(null, '', '#lesson-' + current._id); renderSide(); renderViewer(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      else if (btn.dataset.act === 'open-pdf') await API.openFile(`/students/me/lessons/${current._id}/file`);
      else if (btn.dataset.act === 'my-file') await API.openFile(`/students/me/lessons/${current._id}/my-submission-file`);
    } catch (err) { msg(err.message, 'error'); }
  });

  $('l-viewer').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const form = ev.target;
    try {
      if (form.id === 'quiz-form') {
        const qs = current.quizQuestions || [];
        const answers = qs.map((_, i) => { const c = form.querySelector(`input[name="q${i}"]:checked`); return c ? Number(c.value) : null; });
        if (answers.some((a) => a === null) && !confirm('Some questions are unanswered and will count as wrong. Submit anyway?')) return;
        const r = await API.authed(`/students/me/lessons/${current._id}/quiz`, { method: 'POST', body: { answers } });
        form.querySelectorAll('.q-learn').forEach((f, i) => { f.classList.remove('right', 'wrong'); f.classList.add(r.results[i] ? 'right' : 'wrong'); const c = f.querySelector('input:checked'); if (c) c.closest('label').classList.add('chosen'); });
        $('quiz-result').innerHTML = `<div class="lms-card" style="background:var(--cream);"><strong>${r.correct} of ${r.total} correct (${r.scorePercentage}%)</strong><br>${r.passed ? '<span class="chip good">Passed</span> Well done.' : `<span class="chip warn">Not passed</span> You need ${r.passingPercentage}%. Review the lessons and try again.`}
          <div style="margin-top:.6em;"><button type="button" class="btn btn-outline-light btn-sm" data-act="retry">Try again</button></div></div>`;
        $('quiz-result').querySelector('[data-act="retry"]').addEventListener('click', () => load(current._id));
        if (r.passed) { const keep = current._id; const res = await API.authed(`/students/me/courses/${encodeURIComponent(courseId)}/content`); data = res; lessons = data.modules.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleTitle: m.title }))); current = lessons.find((l) => l._id === keep); renderProgress(); renderSide(); }
      } else if (form.id === 'asg-form') {
        const fd = new FormData();
        fd.append('text', $('asg-text').value);
        if ($('asg-file').files[0]) fd.append('file', $('asg-file').files[0]);
        await API.authed(`/students/me/lessons/${current._id}/assignment`, { method: 'POST', body: fd, isForm: true });
        msg('Assignment submitted. Your teacher will grade it soon.'); await load(current._id);
      }
    } catch (err) { msg(err.message, 'error'); }
  });

  LMS.gate(['student'], async () => {
    if (!courseId) return showPicker();
    $('l-picker').innerHTML = '';
    try { await load(); } catch (err) { msg(err.message, 'error'); await showPicker().catch(() => {}); }
  });
})();
