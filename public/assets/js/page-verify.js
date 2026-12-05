(function () {
  const $ = (id) => document.getElementById(id);
  async function check(id) {
    const out = $('v-result');
    out.innerHTML = '<p class="form-note">Checking…</p>';
    try {
      const d = await API.request(`/certificates/${encodeURIComponent(id.trim())}`);
      const c = d.certificate;
      out.innerHTML = `<div class="cert-box"><span class="chip good">Valid certificate</span>
        <h2 style="margin:.4em 0 .1em;">${LMS.esc(c.studentName)}</h2>
        <p style="margin:0;">completed <strong>${LMS.esc(c.courseTitle)}</strong></p>
        <p class="form-note">Issued ${LMS.fmtDate(c.issuedAt)} · ${LMS.esc(c.certificateId)}</p></div>`;
    } catch (err) {
      out.innerHTML = `<div class="form-message error" style="display:block;">${LMS.esc(err.status === 404 ? 'No certificate found with that ID. Check the ID and try again.' : err.message)}</div>`;
    }
  }
  $('v-form').addEventListener('submit', (ev) => { ev.preventDefault(); check($('v-id').value); });
  const pre = new URLSearchParams(location.search).get('id');
  if (pre) { $('v-id').value = pre.slice(0, 40); check(pre); }
})();
