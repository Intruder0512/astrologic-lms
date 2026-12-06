// Turns the logged-in pages into a Moodle-style app: left sidebar + slim top bar.
// Public visitors never see it. Pages work unchanged without it.
(function () {
  if (typeof API === 'undefined' || !API.isLoggedIn()) return;
  const user = API.getUser();
  if (!user) return;

  const I = {
    home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    book: '<path d="M4 4h12a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3zM4 17a3 3 0 0 1 3-3h12"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2.5.6 4 2.4 4 6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/>',
    chart: '<path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-7"/>',
    mega: '<path d="M3 10v4l11 5V5zM14 9a4 4 0 0 1 0 6M6 14l1 5h3l-1-4"/>',
    cap: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  };

  const MENUS = {
    admin: [
      ['Dashboard', '/admin-dashboard.html', 'home'],
      ['Users', '/manage-users.html', 'users'],
      ['Course content', '/manage-content.html', 'edit'],
      ['Progress & grading', '/manage-reports.html', 'chart'],
      ['Announcements', '/manage-reports.html#announce', 'mega'],
      ['Verify certificate', '/verify.html', 'shield'],
    ],
    instructor: [
      ['Dashboard', '/teacher-dashboard.html', 'home'],
      ['Course content', '/manage-content.html', 'edit'],
      ['Progress & grading', '/manage-reports.html', 'chart'],
      ['Announcements', '/manage-reports.html#announce', 'mega'],
    ],
    student: [
      ['My courses', '/learn.html', 'book'],
      ['Admission & documents', '/dashboard.html', 'home'],
      ['Class calendar', '/calendar.html', 'cal'],
      ['Verify certificate', '/verify.html', 'shield'],
    ],
  };
  const items = MENUS[user.role] || MENUS.student;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (k) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;

  const here = location.pathname.replace(/\/$/, '');
  const isActive = (href) => {
    const [p, h] = href.split('#');
    if (p !== here) return false;
    return h ? location.hash === '#' + h : !(here === '/manage-reports.html' && location.hash === '#announce');
  };

  const roleLabel = { admin: 'Administrator', instructor: 'Instructor', student: 'Student' }[user.role] || '';
  const nav = document.createElement('div');
  nav.innerHTML = `
    <button type="button" class="app-burger" id="app-burger" aria-label="Open menu" aria-expanded="false">${icon('home').replace('<path', '<path').replace(I.home, '<path d="M4 6h16M4 12h16M4 18h16"/>')}</button>
    <aside class="app-side" id="app-side" aria-label="Main menu">
      <a class="app-brand" href="${user.role === 'admin' ? '/admin-dashboard.html' : user.role === 'instructor' ? '/teacher-dashboard.html' : '/learn.html'}">
        <img src="/assets/logo.png" alt="" width="38" height="38"><span>ICAS Lucknow<small>Learning portal</small></span></a>
      <nav class="app-nav">${items.map(([t, h, k]) => `<a href="${h}" class="${isActive(h) ? 'on' : ''}">${icon(k)}<span>${esc(t)}</span></a>`).join('')}</nav>
      <div class="app-foot">
        <a class="app-site" href="/">${icon('globe')}<span>Public website</span></a>
        <div class="app-user"><div class="app-avatar" aria-hidden="true">${esc((user.name || '?').trim().charAt(0).toUpperCase())}</div>
          <div class="app-who"><strong>${esc(user.name)}</strong><small>${esc(roleLabel)}</small></div></div>
        <button type="button" class="btn btn-outline-light btn-sm" id="app-logout">Log out</button>
      </div>
    </aside>
    <div class="app-scrim" id="app-scrim"></div>`;
  document.body.classList.add('app-shell');
  while (nav.firstChild) document.body.insertBefore(nav.firstChild, document.body.firstChild);

  const side = document.getElementById('app-side');
  const burger = document.getElementById('app-burger');
  const scrim = document.getElementById('app-scrim');
  const toggle = (open) => { side.classList.toggle('open', open); scrim.classList.toggle('open', open); burger.setAttribute('aria-expanded', String(open)); };
  burger.addEventListener('click', () => toggle(!side.classList.contains('open')));
  scrim.addEventListener('click', () => toggle(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
  document.getElementById('app-logout').addEventListener('click', () => { API.clearToken(); location.href = '/login.html'; });
  window.addEventListener('hashchange', () => {
    side.querySelectorAll('.app-nav a').forEach((a, i) => a.classList.toggle('on', isActive(items[i][1])));
  });
})();
