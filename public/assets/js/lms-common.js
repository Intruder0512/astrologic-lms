// Shared helpers for the LMS pages (manage-*, learn, certificate)
const LMS = {
  esc(s) {
    const d = document.createElement('div');
    d.textContent = s ?? '';
    return d.innerHTML.replace(/"/g, '&quot;');
  },

  // Show the page only for the allowed roles; otherwise show the login gate.
  gate(roles, onReady) {
    document.addEventListener('DOMContentLoaded', async () => {
      const gate = document.getElementById('gate-message');
      const content = document.getElementById('lms-content');
      const user = API.getUser();
      if (!API.isLoggedIn() || !user || !roles.includes(user.role)) {
        if (gate) gate.style.display = 'block';
        return;
      }
      content.style.display = 'block';
      try {
        await onReady(user);
      } catch (err) {
        if (err.status === 401) {
          API.clearToken();
          location.href = '/login.html';
        }
      }
    });
  },

  msg(el, text, kind) {
    if (!el) return;
    el.textContent = text || '';
    el.className = 'form-message' + (text ? ' ' + (kind || 'success') : '');
    if (text) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  },

  fmtDate(d) {
    if (!d) return '';
    return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  },
  fmtDateTime(d) {
    if (!d) return '';
    return new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  },
  toLocalInput(d) {
    if (!d) return '';
    const x = new Date(d);
    const p = (n) => String(n).padStart(2, '0');
    return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`;
  },

  csv(filename, headers, rows) {
    const q = (v) => {
      let t = v == null ? '' : String(v);
      if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; // stop spreadsheet formula injection
      return '"' + t.replace(/"/g, '""') + '"';
    };
    const body = [headers, ...rows].map((r) => r.map(q).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },

  // Turn a YouTube / Vimeo link into a safe embed URL (or null)
  embedUrl(raw) {
    try {
      const u = new URL(raw);
      const host = u.hostname.replace(/^www\./, '');
      let id = null;
      if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
      else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
        if (u.pathname === '/watch') id = u.searchParams.get('v');
        else {
          const m = u.pathname.match(/^\/(embed|shorts|live)\/([\w-]{6,})/);
          if (m) id = m[2];
        }
      }
      if (id && /^[\w-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}?rel=0`;
      if (host === 'vimeo.com' || host === 'player.vimeo.com') {
        const m = u.pathname.match(/(\d{5,})/);
        const h = u.searchParams.get('h');
        if (m) return `https://player.vimeo.com/video/${m[1]}${h ? '?h=' + encodeURIComponent(h) : ''}`;
      }
    } catch {}
    return null;
  },

  safeHttp(url) {
    return /^https?:\/\/[^\s]+$/i.test(url || '') ? url : null;
  },

  // Plain text -> paragraphs (escaped, so lesson text can never inject HTML)
  paragraphs(text) {
    return String(text || '')
      .split(/\n{2,}/)
      .map((p) => `<p>${LMS.esc(p).replace(/\n/g, '<br>')}</p>`)
      .join('');
  },

  renderNav(user, active) {
    const el = document.getElementById('lms-nav');
    if (!el) return;
    const home = user.role === 'admin' ? '/admin-dashboard.html' : '/teacher-dashboard.html';
    const links = [[home, 'Dashboard', 'home']];
    if (user.role === 'admin') links.push(['/manage-users.html', 'Users', 'users']);
    links.push(['/manage-content.html', 'Course content', 'content'], ['/manage-reports.html', 'Reports & grading', 'reports']);
    el.innerHTML = links.map(([h, t, k]) => `<a href="${h}" class="${k === active ? 'on' : ''}">${t}</a>`).join('');
  },
};
