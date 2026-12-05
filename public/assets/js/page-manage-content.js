(function () {
  const esc = LMS.esc;
  const $ = (id) => document.getElementById(id);
  const msg = (t, k) => LMS.msg($('c-message'), t, k);
  let courseId = '', modules = [], videoStorage = false;
  const TYPES = { video: 'Video', pdf: 'PDF', text: 'Reading', link: 'Link', quiz: 'Quiz', assignment: 'Assignment', live_class: 'Live class' };

  async function loadOutline() {
    if (!courseId) { $('c-outline').innerHTML = '<p class="form-note">Choose a course.</p>'; return; }
    $('c-outline').innerHTML = '<p class="form-note">Loading…</p>';
    try {
      modules = (await API.authed(`/content/courses/${courseId}/outline`)).modules;
      render();
    } catch (err) { $('c-outline').innerHTML = `<p class="form-note">${esc(err.message)}</p>`; }
  }

  function lessonChips(l) {
    const c = [];
    if (l.published === false) c.push('<span class="chip warn">Hidden</span>');
    if (l.releaseDate && new Date(l.releaseDate) > new Date()) c.push(`<span class="chip gold">Opens ${LMS.fmtDate(l.releaseDate)}</span>`);
    if (l.type === 'quiz') c.push(`<span class="chip">${(l.quizQuestions || []).length} questions</span>`);
    if (l.videoKey) c.push('<span class="chip good">Video uploaded</span>');
    if (l.type === 'pdf' && String(l.pdfUrl || '').startsWith('private:')) c.push('<span class="chip good">File uploaded</span>');
    return c.join(' ');
  }

  function render() {
    if (!modules.length) { $('c-outline').innerHTML = '<div class="lms-card"><p>No modules yet. Click <strong>Add module</strong> to start, for example "Module 1: Introduction".</p></div>'; return; }
    $('c-outline').innerHTML = modules.map((m, mi) => `
      <div class="mod ${m.published === false ? 'hidden-item' : ''}" data-mod="${esc(m._id)}">
        <div class="mod-head">
          <h4>${esc(m.title)} ${m.published === false ? '<span class="chip warn">Hidden</span>' : ''}</h4>
          <div class="u-actions">
            <button class="btn btn-outline-light btn-sm" data-act="mod-up" ${mi === 0 ? 'disabled' : ''} aria-label="Move module up">↑</button>
            <button class="btn btn-outline-light btn-sm" data-act="mod-down" ${mi === modules.length - 1 ? 'disabled' : ''} aria-label="Move module down">↓</button>
            <button class="btn btn-outline-light btn-sm" data-act="mod-edit">Rename</button>
            <button class="btn btn-outline-light btn-sm" data-act="mod-toggle">${m.published === false ? 'Publish' : 'Hide'}</button>
            <button class="btn btn-primary btn-sm" data-act="les-new">Add lesson</button>
            <button class="btn btn-danger btn-sm" data-act="mod-del">Delete</button>
          </div>
        </div>
        ${m.description ? `<div class="u-sub" style="padding:.4em 1em;">${esc(m.description)}</div>` : ''}
        ${(m.lessons || []).map((l, li) => `
          <div class="les ${l.published === false ? 'hidden-item' : ''}" data-les="${esc(l._id)}">
            <div class="les-title"><span class="type-tag">${esc(TYPES[l.type] || l.type)}</span><span class="t">${esc(l.title)}</span> ${lessonChips(l)}</div>
            <div class="u-actions">
              <button class="btn btn-outline-light btn-sm" data-act="les-up" ${li === 0 ? 'disabled' : ''} aria-label="Move lesson up">↑</button>
              <button class="btn btn-outline-light btn-sm" data-act="les-down" ${li === m.lessons.length - 1 ? 'disabled' : ''} aria-label="Move lesson down">↓</button>
              <button class="btn btn-outline-light btn-sm" data-act="les-edit">Edit</button>
              <button class="btn btn-outline-light btn-sm" data-act="les-toggle">${l.published === false ? 'Publish' : 'Hide'}</button>
              <button class="btn btn-danger btn-sm" data-act="les-del">Delete</button>
            </div>
          </div>`).join('') || '<div class="les"><span class="form-note" style="margin:0;">No lessons in this module yet.</span></div>'}
      </div>`).join('');
  }

  async function saveOrder() {
    const lessons = {};
    modules.forEach((m) => { lessons[m._id] = (m.lessons || []).map((l) => l._id); });
    await API.authed(`/content/courses/${courseId}/reorder`, { method: 'PUT', body: { modules: modules.map((m) => m._id), lessons } });
  }
  const swap = (arr, i, j) => { [arr[i], arr[j]] = [arr[j], arr[i]]; };

  // ---------- Module editor ----------
  function openModuleEditor(m) {
    $('editor-slot').innerHTML = `<form class="lms-card editor" id="mod-form">
      <h3>${m ? 'Rename module' : 'New module'}</h3>
      <div class="field"><label for="m-title">Title</label><input id="m-title" required maxlength="120" value="${esc(m?.title || '')}"></div>
      <div class="field"><label for="m-desc">Short description (optional)</label><input id="m-desc" maxlength="300" value="${esc(m?.description || '')}"></div>
      <button class="btn btn-primary" type="submit">Save module</button> <button class="btn btn-outline-light" type="button" data-act="close-editor">Cancel</button>
    </form>`;
    $('mod-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const body = { title: $('m-title').value, description: $('m-desc').value };
        if (m) await API.authed(`/content/modules/${m._id}`, { method: 'PUT', body });
        else await API.authed(`/content/courses/${courseId}/modules`, { method: 'POST', body });
        $('editor-slot').innerHTML = ''; msg('Module saved.'); loadOutline();
      } catch (err) { msg(err.message, 'error'); }
    });
    $('mod-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
    $('m-title').focus();
  }

  // ---------- Lesson editor ----------
  function qHtml(q, i) {
    const opts = q.type === 'true_false' ? ['True', 'False'] : (q.options && q.options.length ? q.options : ['', '']);
    return `<div class="q-block" data-q="${i}">
      <div class="field"><label>Question ${i + 1}</label><input class="q-text" value="${esc(q.question || '')}" maxlength="400"></div>
      <div class="field"><label>Type</label><select class="q-type"><option value="mcq" ${q.type !== 'true_false' ? 'selected' : ''}>Multiple choice</option><option value="true_false" ${q.type === 'true_false' ? 'selected' : ''}>True / False</option></select></div>
      <div class="q-opts">${opts.map((o, oi) => `<div class="q-opt"><input type="radio" name="correct-${i}" value="${oi}" ${Number(q.correctAnswerIndex ?? 0) === oi ? 'checked' : ''} aria-label="Correct answer"><input type="text" class="q-o" value="${esc(o)}" ${q.type === 'true_false' ? 'readonly' : ''} placeholder="Option ${oi + 1}" maxlength="200"></div>`).join('')}</div>
      ${q.type === 'true_false' ? '' : '<button type="button" class="btn btn-outline-light btn-sm" data-act="q-addopt">Add option</button>'}
      <button type="button" class="btn btn-danger btn-sm" data-act="q-del">Remove question</button>
    </div>`;
  }

  function collectQuiz() {
    return [...document.querySelectorAll('#q-list .q-block')].map((b) => {
      const type = b.querySelector('.q-type').value;
      const options = [...b.querySelectorAll('.q-o')].map((i) => i.value.trim());
      const checked = b.querySelector('input[type=radio]:checked');
      let idx = checked ? Number(checked.value) : 0;
      if (type === 'mcq') {
        // drop empty options but keep the right answer pointing at the same option
        const keep = [];
        options.forEach((o, oi) => { if (o) keep.push(oi); });
        idx = keep.indexOf(idx);
        return { question: b.querySelector('.q-text').value, type, options: keep.map((k) => options[k]), correctAnswerIndex: idx < 0 ? 0 : idx };
      }
      return { question: b.querySelector('.q-text').value, type, options: ['True', 'False'], correctAnswerIndex: idx };
    });
  }

  function openLessonEditor(m, l) {
    const isNew = !l;
    const t = l?.type || 'video';
    const typeOptions = Object.entries(TYPES).filter(([k]) => k !== 'live_class' || t === 'live_class');
    $('editor-slot').innerHTML = `<form class="lms-card editor" id="les-form" data-mod="${esc(m._id)}" data-les="${esc(l?._id || '')}">
      <h3>${isNew ? 'New lesson in' : 'Edit lesson in'} “${esc(m.title)}”</h3>
      <div class="field-row">
        <div class="field"><label for="l-title">Title</label><input id="l-title" required maxlength="150" value="${esc(l?.title || '')}"></div>
        <div class="field"><label for="l-type">Type</label><select id="l-type" ${t === 'live_class' ? 'disabled' : ''}>${typeOptions.map(([k, v]) => `<option value="${k}" ${k === t ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      </div>
      <div class="t-block" data-for="video"><div class="field"><label for="l-video">Video link</label><input id="l-video" type="url" placeholder="https://www.youtube.com/watch?v=…" value="${esc(l?.videoUrl || '')}">
        <p class="form-note">Paste a YouTube or Vimeo link. Use <strong>Unlisted</strong> on YouTube so it does not appear in search. Anyone with the link can still watch it, so for private classes upload the file below instead.</p></div>
        <div class="field"><label for="l-video-file">Or upload a video file (MP4, WebM or MOV, up to 2 GB)</label>
          <input id="l-video-file" type="file" accept="video/mp4,video/webm,video/quicktime" ${videoStorage ? '' : 'disabled'}>
          <progress id="l-video-prog" max="100" value="0" style="display:none;width:100%;margin-top:.4em;"></progress>
          <p class="form-note" id="l-video-note">${!videoStorage ? 'Video uploads are not set up yet on the server.' : l?.videoKey ? 'A video is already uploaded' + (l.videoName ? ' (' + esc(l.videoName) + ')' : '') + '. Choosing a new file replaces it.' : 'Uploaded videos are private: only students enrolled in this course can watch them. Keep this page open until the upload finishes.'}</p></div></div>
      <div class="t-block" data-for="pdf"><div class="field"><label for="l-pdf">PDF link (optional)</label><input id="l-pdf" type="url" placeholder="https://…" value="${esc(String(l?.pdfUrl || '').startsWith('private:') ? '' : l?.pdfUrl || '')}"></div>
        <div class="field"><label for="l-pdf-file">Or upload a PDF (max 15 MB)</label><input id="l-pdf-file" type="file" accept="application/pdf,.pdf">
        <p class="form-note">${String(l?.pdfUrl || '').startsWith('private:') ? 'A file is already uploaded. Choosing a new one replaces it.' : 'Uploaded PDFs are visible only to enrolled students.'}</p></div></div>
      <div class="t-block" data-for="text"><div class="field"><label for="l-text">Reading content</label><textarea id="l-text" rows="10">${esc(l?.textContent || '')}</textarea><p class="form-note">Plain text. Leave a blank line between paragraphs.</p></div></div>
      <div class="t-block" data-for="link"><div class="field"><label for="l-link">Link</label><input id="l-link" type="url" placeholder="https://…" value="${esc(l?.externalUrl || '')}"></div></div>
      <div class="t-block" data-for="quiz">
        <div class="field"><label for="l-pass">Pass mark (%)</label><input id="l-pass" type="number" min="0" max="100" value="${esc(l?.passingPercentage ?? 60)}"></div>
        <div id="q-list">${(l?.quizQuestions || []).map(qHtml).join('')}</div>
        <button type="button" class="btn btn-outline-light btn-sm" data-act="q-add">Add question</button>
        <p class="form-note">Tick the round button beside the correct answer. Students never see the answers, only which of their answers were right.</p>
      </div>
      <div class="t-block" data-for="assignment">
        <div class="field"><label for="l-instr">Instructions</label><textarea id="l-instr" rows="5">${esc(l?.assignmentInstructions || '')}</textarea></div>
        <div class="field"><label for="l-due">Due date (optional)</label><input id="l-due" type="datetime-local" value="${LMS.toLocalInput(l?.assignmentDueDate)}"></div>
      </div>
      <div class="field-row">
        <div class="field"><label for="l-release">Opens on (optional)</label><input id="l-release" type="datetime-local" value="${LMS.toLocalInput(l?.releaseDate)}"><p class="form-note">Leave empty to open straight away.</p></div>
        <div class="field"><label for="l-pub">Visibility</label><select id="l-pub"><option value="true" ${l?.published === false ? '' : 'selected'}>Published</option><option value="false" ${l?.published === false ? 'selected' : ''}>Hidden draft</option></select></div>
      </div>
      <button class="btn btn-primary" type="submit">${isNew ? 'Add lesson' : 'Save changes'}</button> <button class="btn btn-outline-light" type="button" data-act="close-editor">Cancel</button>
    </form>`;
    syncType();
    $('l-type').addEventListener('change', syncType);
    $('les-form').addEventListener('submit', saveLesson);
    $('les-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('l-title').focus();
  }

  function syncType() {
    const t = $('l-type').value;
    document.querySelectorAll('#les-form .t-block').forEach((b) => { b.style.display = b.dataset.for === t ? 'block' : 'none'; });
  }

  function putWithProgress(url, file, contentType, onProgress) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('PUT', url);
      x.setRequestHeader('Content-Type', contentType);
      x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
      x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error(`Upload was refused (${x.status}). Check the bucket CORS settings.`)));
      x.onerror = () => reject(new Error('Upload failed. Check your connection and the bucket CORS settings, then try again.'));
      x.send(file);
    });
  }

  async function uploadVideo(lessonId, file) {
    const prog = $('l-video-prog'), note = $('l-video-note');
    prog.style.display = 'block'; prog.value = 0;
    const ct = file.type || 'video/mp4';
    const { uploadUrl, key } = await API.authed(`/content/lessons/${lessonId}/video-upload`, { method: 'POST', body: { contentType: ct, size: file.size, name: file.name } });
    note.textContent = 'Uploading… keep this page open.';
    await putWithProgress(uploadUrl, file, ct, (p) => { prog.value = p; note.textContent = `Uploading… ${p}%`; });
    await API.authed(`/content/lessons/${lessonId}/video-complete`, { method: 'POST', body: { key, name: file.name } });
  }

  async function saveLesson(ev) {
    ev.preventDefault();
    const f = $('les-form');
    const t = $('l-type').value;
    const body = {
      title: $('l-title').value,
      published: $('l-pub').value === 'true',
      releaseDate: $('l-release').value ? new Date($('l-release').value).toISOString() : null,
    };
    if (t !== 'live_class') body.type = t;
    if (t === 'video') body.videoUrl = $('l-video').value;
    if (t === 'pdf' && $('l-pdf').value) body.pdfUrl = $('l-pdf').value;
    if (t === 'text') body.textContent = $('l-text').value;
    if (t === 'link') body.externalUrl = $('l-link').value;
    if (t === 'quiz') { body.passingPercentage = $('l-pass').value; body.quizQuestions = collectQuiz(); }
    if (t === 'assignment') { body.assignmentInstructions = $('l-instr').value; body.assignmentDueDate = $('l-due').value ? new Date($('l-due').value).toISOString() : null; }
    try {
      let lesson;
      if (f.dataset.les) lesson = (await API.authed(`/content/lessons/${f.dataset.les}`, { method: 'PUT', body })).lesson;
      else lesson = (await API.authed(`/content/modules/${f.dataset.mod}/lessons`, { method: 'POST', body })).lesson;
      const file = t === 'pdf' && $('l-pdf-file').files[0];
      const vfile = t === 'video' && $('l-video-file') && $('l-video-file').files[0];
      if (vfile) {
        $('les-form').querySelector('button[type=submit]').disabled = true;
        try { await uploadVideo(lesson._id, vfile); } catch (e) { msg(`The lesson was saved, but the video did not upload: ${e.message}`, 'error'); loadOutline(); $('les-form').querySelector('button[type=submit]').disabled = false; return; }
      }
      if (file) {
        const fd = new FormData();
        fd.append('file', file);
        await API.authed(`/content/lessons/${lesson._id}/pdf`, { method: 'POST', body: fd, isForm: true });
      }
      $('editor-slot').innerHTML = ''; msg('Lesson saved.'); loadOutline();
    } catch (err) { msg(err.message, 'error'); }
  }

  // ---------- Click handling ----------
  document.addEventListener('click', async (ev) => {
    const btn = ev.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const modEl = btn.closest('[data-mod]');
    const lesEl = btn.closest('[data-les]');
    const mi = modEl ? modules.findIndex((m) => m._id === modEl.dataset.mod) : -1;
    const m = modules[mi];
    const li = lesEl && m ? m.lessons.findIndex((x) => x._id === lesEl.dataset.les) : -1;
    try {
      if (act === 'close-editor') $('editor-slot').innerHTML = '';
      else if (act === 'mod-edit') openModuleEditor(m);
      else if (act === 'les-new') openLessonEditor(m, null);
      else if (act === 'les-edit') openLessonEditor(m, m.lessons[li]);
      else if (act === 'mod-up' || act === 'mod-down') { swap(modules, mi, act === 'mod-up' ? mi - 1 : mi + 1); render(); await saveOrder(); }
      else if (act === 'les-up' || act === 'les-down') { swap(m.lessons, li, act === 'les-up' ? li - 1 : li + 1); render(); await saveOrder(); }
      else if (act === 'mod-toggle') { await API.authed(`/content/modules/${m._id}`, { method: 'PUT', body: { published: m.published === false } }); loadOutline(); }
      else if (act === 'les-toggle') { const l = m.lessons[li]; await API.authed(`/content/lessons/${l._id}`, { method: 'PUT', body: { published: l.published === false } }); loadOutline(); }
      else if (act === 'mod-del') {
        if (!confirm(`Delete the module “${m.title}” and all ${m.lessons.length} lesson(s) in it? Student progress on them is deleted too.`)) return;
        await API.authed(`/content/modules/${m._id}`, { method: 'DELETE' }); msg('Module deleted.'); loadOutline();
      } else if (act === 'les-del') {
        const l = m.lessons[li];
        if (!confirm(`Delete the lesson “${l.title}”? This cannot be undone.`)) return;
        await API.authed(`/content/lessons/${l._id}`, { method: 'DELETE' }); msg('Lesson deleted.'); loadOutline();
      } else if (act === 'q-add') {
        const list = $('q-list'); const i = list.children.length;
        list.insertAdjacentHTML('beforeend', qHtml({ type: 'mcq', options: ['', ''], correctAnswerIndex: 0 }, i));
      } else if (act === 'q-del') btn.closest('.q-block').remove();
      else if (act === 'q-addopt') {
        const blk = btn.closest('.q-block'); const i = blk.dataset.q; const n = blk.querySelectorAll('.q-opt').length;
        blk.querySelector('.q-opts').insertAdjacentHTML('beforeend', `<div class="q-opt"><input type="radio" name="correct-${i}" value="${n}" aria-label="Correct answer"><input type="text" class="q-o" placeholder="Option ${n + 1}" maxlength="200"></div>`);
      }
    } catch (err) { msg(err.message, 'error'); loadOutline(); }
  });

  document.addEventListener('change', (ev) => {
    if (!ev.target.classList.contains('q-type')) return;
    const blk = ev.target.closest('.q-block');
    const i = Number(blk.dataset.q);
    const q = { question: blk.querySelector('.q-text').value, type: ev.target.value, options: ev.target.value === 'mcq' ? ['', ''] : [], correctAnswerIndex: 0 };
    blk.outerHTML = qHtml(q, i);
  });

  $('c-add-module').addEventListener('click', () => { if (!courseId) return msg('Choose a course first.', 'error'); openModuleEditor(null); });
  $('c-course').addEventListener('change', () => { courseId = $('c-course').value; $('editor-slot').innerHTML = ''; try { localStorage.setItem('icas_content_course', courseId); } catch {} loadOutline(); });

  LMS.gate(['admin', 'instructor'], async (user) => {
    LMS.renderNav(user, 'content');
    try { videoStorage = (await API.authed('/content/storage-status')).videoUploads; } catch {}
    const { courses } = await API.authed('/content/courses');
    if (!courses.length) { $('c-course').innerHTML = '<option value="">No courses assigned to you yet</option>'; $('c-outline').innerHTML = '<p class="form-note">Ask the admin to assign you to a course.</p>'; return; }
    $('c-course').innerHTML = courses.map((c) => `<option value="${esc(c._id)}">${esc(c.title)}</option>`).join('');
    let saved = ''; try { saved = localStorage.getItem('icas_content_course') || ''; } catch {}
    courseId = courses.some((c) => c._id === saved) ? saved : courses[0]._id;
    $('c-course').value = courseId;
    loadOutline();
  });
})();
