// Shared behavior loaded on every page: mobile nav toggle, header auth
// state, and footer year. Kept as an external file (not inline <script>
// blocks) so it works under a strict script-src 'self' CSP - see server.js.
document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.querySelector('.nav-toggle');
  const links = document.querySelector('.nav-links');
  const actions = document.querySelector('.nav-actions');
  if (toggle) {
    toggle.addEventListener('click', () => {
      links?.classList.toggle('open');
      actions?.classList.toggle('open');
    });
  }

  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  renderAuthState();
});

function renderAuthState() {
  const slot = document.querySelector('[data-auth-slot]');
  if (!slot) return;

  if (API.isLoggedIn()) {
    const user = API.getUser();
    const dashboardUrls = { instructor: '/teacher-dashboard.html', admin: '/admin-dashboard.html', student: '/learn.html' };
    const dashboardUrl = dashboardUrls[user?.role] || '/dashboard.html';
    slot.innerHTML = `
      <a href="${dashboardUrl}" class="btn btn-outline-light">${escapeHtml(user?.name?.split(' ')[0] || 'My Account')}</a>
      <button class="btn btn-primary" id="logout-btn" type="button">Log Out</button>
    `;
    document.getElementById('logout-btn')?.addEventListener('click', () => {
      API.clearToken();
      window.location.href = '/index.html';
    });
  } else {
    slot.innerHTML = `
      <a href="/login.html" class="btn btn-outline-red">Log In</a>
      <a href="/register.html" class="btn btn-primary">Register</a>
    `;
  }
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

// ---- Course rendering (shared by index.html and courses.html) ----
function courseBadgeImage(course) {
  if (course.image) return course.image;
  const slug = (course.slug || course.title || '').toLowerCase();
  if (slug.includes('visharada')) return '/assets/courses/badge-jyotish-visharada.jpg';
  if (slug.includes('praveena')) return '/assets/courses/badge-jyotish-praveena.jpg';
  return null;
}

function formatDuration(weeks) {
  if (!weeks) return '';
  if (weeks >= 52) {
    const years = Math.round(weeks / 52);
    return years === 1 ? '1 Year' : `${years} Years`;
  }
  return `${weeks} weeks`;
}

function courseCardHtml(course) {
  const badgeImg = courseBadgeImage(course);
  return `
    <div class="course-card">
      ${badgeImg ? `<img src="${badgeImg}" alt="${escapeHtml(course.title)} badge" width="600" height="600" class="course-card-badge">` : ''}
      <div class="course-card-top">
        <span class="badge-diamond">${escapeHtml(course.level)}</span>
        ${course.certificateOffered ? '<span class="badge-diamond" style="background:transparent;border:1px solid var(--marigold-soft);color:var(--ink-soft);">Certified</span>' : ''}
      </div>
      <h3>${escapeHtml(course.title)}</h3>
      <p>${escapeHtml(course.shortDescription || '')}</p>
      <div class="course-meta">
        <span>${escapeHtml(course.mode)}</span>
        ${course.durationWeeks ? `<span>${formatDuration(course.durationWeeks)}</span>` : ''}
        <span>${escapeHtml(course.language || 'English')}</span>
      </div>
      <div class="course-fee course-fee-contact"><a href="/contact.html">Contact for Pricing &rarr;</a></div>
      <div class="course-card-footer">
        <a class="view-link" href="/course.html?slug=${encodeURIComponent(course.slug)}">View Course &rarr;</a>
      </div>
    </div>
  `;
}

// ---- Faculty rendering (shared by index.html and faculty.html) ----
function facultyCardHtml(f) {
  const initial = (f.name || '?').trim().charAt(0).toUpperCase();
  const photo = f.photoUrl
    ? `<img src="${f.photoUrl}" alt="${escapeHtml(f.name)}" class="faculty-photo">`
    : `<div class="faculty-photo-placeholder">${escapeHtml(initial)}</div>`;

  const tags = [...(f.specializations || [])].slice(0, 4);

  return `
    <div class="faculty-card">
      ${photo}
      <h3 style="margin-bottom:0.2em;">${escapeHtml(f.name)}</h3>
      ${f.designation ? `<div class="faculty-designation">${escapeHtml(f.designation)}</div>` : ''}
      ${f.experienceYears ? `<p style="font-size:0.85rem;margin-bottom:0.5em;">${escapeHtml(String(f.experienceYears))}+ years experience</p>` : ''}
      <p style="font-size:0.9rem;">${escapeHtml(f.bio || '')}</p>
      ${tags.length ? `<div class="faculty-tags">${tags.map((t) => `<span class="faculty-tag">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
    </div>
  `;
}

async function loadFacultyInto(targetSelector, limit) {
  const target = document.querySelector(targetSelector);
  if (!target) return;

  try {
    const data = await API.getFaculty();
    let faculty = data.faculty || [];
    if (limit) faculty = faculty.slice(0, limit);

    if (!faculty.length) {
      target.innerHTML = `<div class="course-empty">Faculty profiles are being added — check back soon.</div>`;
      return;
    }
    target.innerHTML = faculty.map(facultyCardHtml).join('');
  } catch (err) {
    target.innerHTML = `<div class="course-empty">Faculty profiles are temporarily unavailable. Please refresh in a moment.</div>`;
  }
}

async function loadCoursesInto(targetSelector, params = {}, limit) {
  const target = document.querySelector(targetSelector);
  if (!target) return;

  try {
    const data = await API.getCourses(params);
    let courses = data.courses || [];
    if (limit) courses = courses.slice(0, limit);

    if (!courses.length) {
      target.innerHTML = `<div class="course-empty">No courses match right now. New batches are announced regularly — check back soon, or <a href="/contact.html" style="color: var(--accent-text);border-bottom:1px solid var(--vermillion);">send us an enquiry</a>.</div>`;
      return;
    }
    target.innerHTML = courses.map(courseCardHtml).join('');
  } catch (err) {
    target.innerHTML = `<div class="course-empty">Courses are temporarily unavailable. Please refresh in a moment, or <a href="/contact.html" style="color: var(--accent-text);border-bottom:1px solid var(--vermillion);">reach out directly</a>.</div>`;
  }
}

/* ---------- Shared 3D depth: gentle pointer tilt on cards, site-wide ----------
   Works on cards that are rendered later by page scripts too (event delegation). */
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (document.body && document.body.classList.contains('app-shell')) return;
  var SEL = '[data-tilt], .course-card, .concept-card, .faculty-card, .ladder-step';
  var MAX = 6, cur = null;
  function reset(el) { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); el.classList.remove('tilt-live'); }
  document.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    var el = e.target.closest && e.target.closest(SEL);
    if (cur && cur !== el) { reset(cur); cur = null; }
    if (!el) return;
    cur = el; el.classList.add('tilt3d', 'tilt-live');
    var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--ry', ((x - .5) * 2 * MAX).toFixed(2) + 'deg');
    el.style.setProperty('--rx', ((.5 - y) * 2 * MAX).toFixed(2) + 'deg');
  }, { passive: true });
  document.addEventListener('pointerleave', function () { if (cur) { reset(cur); cur = null; } }, true);
})();
