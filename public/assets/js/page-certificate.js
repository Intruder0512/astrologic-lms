(function () {
  const esc = LMS.esc;
  const $ = (id) => document.getElementById(id);
  const courseId = new URLSearchParams(location.search).get('course');

  LMS.gate(['student'], async () => {
    if (!courseId) { LMS.msg($('cert-message'), 'Open your certificate from the course page once every lesson is complete.', 'error'); return; }
    try {
      const { certificate: c } = await API.authed(`/students/me/courses/${encodeURIComponent(courseId)}/certificate`);
      document.title = `Certificate ${c.certificateId} — ICAS`;
      $('cert-slot').innerHTML = `<div class="cert" role="img" aria-label="Certificate of completion for ${esc(c.studentName)}">
        <img class="logo" src="/assets/logo.png" alt="" width="84" height="84">
        <div class="org">Indian Council of Astrological Sciences · Lucknow Chapter</div>
        <h1>Certificate of Course Completion</h1>
        <div>This certifies that</div>
        <div><span class="name">${esc(c.studentName)}</span></div>
        <div>has completed all lessons of the course</div>
        <div class="course">${esc(c.courseTitle)}</div>
        <div class="fine">Issued by the ICAS Lucknow Chapter, Purushottamanand Ashram, Chowk, Lucknow, on completion of the chapter's course lessons. ICAS examinations are conducted separately, as per the ICAS syllabus.</div>
        <div class="meta"><span>Issued ${LMS.fmtDate(c.issuedAt)}</span><span>Certificate ID ${esc(c.certificateId)}</span><span>Verify at icaslucknow.com/verify.html</span></div>
      </div>`;
      $('print-btn').style.display = 'inline-flex';
      $('print-btn').addEventListener('click', () => window.print());
    } catch (err) { LMS.msg($('cert-message'), err.message, 'error'); }
  });
})();
