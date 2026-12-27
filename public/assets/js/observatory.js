/* Graha mandala + twelve houses (3D). Needs three.r128.min.js loaded first. */
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Data ---------- */
  var GRAHAS = [
    { id: 'surya', deva: 'सूर्य', name: 'Surya', en: 'Sun', day: 'Sunday · Ravivar', gov: 'Soul, vitality, authority, father', rules: 'Simha (Leo)', text: 'The centre of the chart and the source of light. A strong Surya gives clarity and standing.', color: 0xffc04d, size: 1.15, r: 0 },
    { id: 'chandra', deva: 'चंद्र', name: 'Chandra', en: 'Moon', day: 'Monday · Somvar', gov: 'Mind, emotions, mother, nourishment', rules: 'Karka (Cancer)', text: 'Moves fastest, about 27 days around the zodiac. It sets the nakshatra and the rhythm of the mind.', color: 0xe8eefc, size: 0.34, r: 2.5, p: 27.3 },
    { id: 'budh', deva: 'बुध', name: 'Budh', en: 'Mercury', day: 'Wednesday · Budhvar', gov: 'Intellect, speech, trade, learning', rules: 'Mithuna (Gemini), Kanya (Virgo)', text: 'The student planet. It shapes how you reason, write, calculate and communicate.', color: 0x7fd6a0, size: 0.3, r: 3.4, p: 88 },
    { id: 'shukra', deva: 'शुक्र', name: 'Shukra', en: 'Venus', day: 'Friday · Shukravar', gov: 'Love, comfort, art, marriage', rules: 'Vrishabha (Taurus), Tula (Libra)', text: 'Pleasure and refinement. Central to relationships and to matching in marriage.', color: 0xf5d5e8, size: 0.38, r: 4.3, p: 225 },
    { id: 'mangal', deva: 'मंगल', name: 'Mangal', en: 'Mars', day: 'Tuesday · Mangalvar', gov: 'Energy, courage, land, siblings', rules: 'Mesha (Aries), Vrishchika (Scorpio)', text: 'Drive and action. Its placement is checked first in Kuja Dosha for marriage.', color: 0xe0583f, size: 0.36, r: 5.2, p: 687 },
    { id: 'guru', deva: 'गुरु', name: 'Guru', en: 'Jupiter', day: 'Thursday · Guruvar', gov: 'Wisdom, teachers, children, fortune', rules: 'Dhanu (Sagittarius), Meena (Pisces)', text: 'The great benefic. It spends about a year in each rashi and expands whatever it touches.', color: 0xf0c27a, size: 0.62, r: 6.1, p: 4333 },
    { id: 'shani', deva: 'शनि', name: 'Shani', en: 'Saturn', day: 'Saturday · Shanivar', gov: 'Discipline, delay, service, longevity', rules: 'Makara (Capricorn), Kumbha (Aquarius)', text: 'The slowest visible graha, about 29 years for a full circuit. It rewards patience and effort.', color: 0xb9a98a, size: 0.55, r: 7.0, p: 10759, ring: true },
    { id: 'rahu', deva: 'राहु', name: 'Rahu', en: 'North lunar node', day: 'Shadow graha', gov: 'Ambition, foreign things, sudden change', rules: 'Not a body. A point where the Moon’s path crosses the Sun’s', text: 'Always retrograde, about 18.6 years round. Drawn here as a dark node.', color: 0x8a7bd6, size: 0.3, r: 7.9, p: -6793, phase: 0.6 },
    { id: 'ketu', deva: 'केतु', name: 'Ketu', en: 'South lunar node', day: 'Shadow graha', gov: 'Detachment, moksha, past-life skills', rules: 'Always opposite Rahu', text: 'Sits exactly 180 degrees from Rahu and travels with it. Points inward, toward release.', color: 0xc78a5a, size: 0.28, r: 7.9, p: -6793, phase: 0.6 + Math.PI }
  ];
  var RASHIS = ['मेष','वृषभ','मिथुन','कर्क','सिंह','कन्या','तुला','वृश्चिक','धनु','मकर','कुंभ','मीन'];
  var BHAVAS = [
    ['Tanu','Self, body, personality'], ['Dhana','Wealth, speech, family'], ['Sahaja','Courage, siblings, effort'],
    ['Sukha','Home, mother, peace'], ['Putra','Children, intellect, creativity'], ['Ripu','Debts, illness, rivals'],
    ['Kalatra','Marriage and partnerships'], ['Ayu','Longevity, change, hidden matters'], ['Dharma','Fortune, father, higher learning'],
    ['Karma','Career and public standing'], ['Labha','Gains, networks, aspirations'], ['Vyaya','Expenses, foreign lands, moksha']
  ];

  /* ---------- Bhava tiles ---------- */
  var bg = document.getElementById('bhava-grid');
  BHAVAS.forEach(function (b, i) {
    var w = document.createElement('div'); w.className = 'tilt-wrap';
    w.innerHTML = '<article class="tilt bh"><div class="num">' + (i + 1) + '</div><h3>' + b[0] + '</h3><p>' + b[1] + '</p></article>';
    bg.appendChild(w);
  });

  /* ---------- Tilt behaviour ---------- */
  if (!reduce) {
    document.querySelectorAll('.tilt-wrap').forEach(function (w) {
      var t = w.firstElementChild, max = t.classList.contains('bh') ? 9 : 7;
      w.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        var r = w.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        t.classList.add('live');
        t.style.setProperty('--ry', ((x - .5) * 2 * max).toFixed(2) + 'deg');
        t.style.setProperty('--rx', ((.5 - y) * 2 * max).toFixed(2) + 'deg');
        t.style.setProperty('--gx', (x * 100) + '%'); t.style.setProperty('--gy', (y * 100) + '%');
      });
      w.addEventListener('pointerleave', function () {
        t.classList.remove('live'); t.style.setProperty('--rx', '0deg'); t.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* ---------- Panel ---------- */
  var tagsEl = document.getElementById('tags'), tagEls = {}, selected = null, meshes = {};
  function show(g) {
    selected = g.id;
    document.getElementById('p-deva').textContent = g.deva;
    document.getElementById('p-name').textContent = g.name + ' · ' + g.en;
    document.getElementById('p-day').textContent = g.day;
    document.getElementById('p-text').textContent = g.text;
    document.getElementById('p-gov').textContent = g.gov;
    document.getElementById('p-rules').textContent = g.rules;
    Object.keys(tagEls).forEach(function (k) { tagEls[k].classList.toggle('on', k === g.id); });
  }
  GRAHAS.forEach(function (g) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'tag'; b.textContent = g.deva;
    b.setAttribute('aria-label', g.name + ', ' + g.en);
    b.addEventListener('click', function () { show(g); });
    tagsEl.appendChild(b); tagEls[g.id] = b;
  });
  show(GRAHAS[0]);

  /* ---------- 3D scene ---------- */
  if (!window.THREE) { document.querySelector('.hint').textContent = '3D view could not load. The graha list still works.'; return; }
  var canvas = document.getElementById('gl'), box = document.getElementById('box');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  var sys = new THREE.Group(); scene.add(sys);

  scene.add(new THREE.AmbientLight(0x6a6a9a, 0.55));
  var sunLight = new THREE.PointLight(0xffd59a, 2.2, 0, 1.2); sys.add(sunLight);

  function glowTex() {
    var c = document.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d');
    var gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,214,130,.95)'); gr.addColorStop(.25, 'rgba(255,170,70,.35)'); gr.addColorStop(1, 'rgba(255,150,50,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c);
  }
  var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.set(6.2, 6.2, 1); sys.add(glow);

  var orbits = {}, bodies = [];
  GRAHAS.forEach(function (g) {
    var geo = new THREE.SphereGeometry(g.size, 32, 24);
    var mat = g.r === 0 ? new THREE.MeshBasicMaterial({ color: g.color }) : new THREE.MeshStandardMaterial({ color: g.color, roughness: .7, metalness: .05, emissive: g.color, emissiveIntensity: .12 });
    var m = new THREE.Mesh(geo, mat);
    if (g.ring) {
      var rg = new THREE.Mesh(new THREE.RingGeometry(g.size * 1.45, g.size * 2.1, 64), new THREE.MeshBasicMaterial({ color: 0xd8c9a0, side: THREE.DoubleSide, transparent: true, opacity: .6 }));
      rg.rotation.x = Math.PI / 2 - .35; m.add(rg);
    }
    sys.add(m); meshes[g.id] = m;
    if (g.r > 0) {
      if (!orbits[g.r]) {
        var pts = []; for (var i = 0; i <= 128; i++) { var a = i / 128 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * g.r, 0, Math.sin(a) * g.r)); }
        var line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x62b9b6, transparent: true, opacity: .22 }));
        sys.add(line); orbits[g.r] = line;
      }
      var phase = g.phase !== undefined ? g.phase : (GRAHAS.indexOf(g) * 2.1) % (Math.PI * 2);
      bodies.push({ g: g, m: m, a: phase, w: (Math.PI * 2 / 14) * (5.22 / Math.sqrt(Math.abs(g.p))) * (g.p < 0 ? -1 : 1) });
    }
  });

  /* Zodiac ring drawn on a canvas, mapped to a flat ring */
  var ringMesh;
  function buildRing() {
    var S = 1536, c = document.createElement('canvas'); c.width = c.height = S; var x = c.getContext('2d'), R = S / 2;
    x.translate(R, R);
    var rin = R * 0.80;
    var grad = x.createRadialGradient(0, 0, rin, 0, 0, R);
    grad.addColorStop(0, 'rgba(36,32,84,.85)'); grad.addColorStop(1, 'rgba(22,20,56,.85)');
    x.beginPath(); x.arc(0, 0, R - 2, 0, Math.PI * 2); x.arc(0, 0, rin, 0, Math.PI * 2, true); x.fillStyle = grad; x.fill();
    x.strokeStyle = 'rgba(220,168,69,.85)'; x.lineWidth = 5;
    x.beginPath(); x.arc(0, 0, R - 4, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.arc(0, 0, rin, 0, Math.PI * 2); x.stroke();
    x.lineWidth = 3; x.strokeStyle = 'rgba(220,168,69,.5)';
    for (var i = 0; i < 12; i++) {
      var a = i * Math.PI / 6;
      x.beginPath(); x.moveTo(Math.cos(a) * rin, Math.sin(a) * rin); x.lineTo(Math.cos(a) * (R - 4), Math.sin(a) * (R - 4)); x.stroke();
    }
    x.fillStyle = '#f1dba5'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '600 ' + Math.round(S * 0.034) + 'px Hind, "Noto Sans Devanagari", sans-serif';
    var rm = (R + rin) / 2;
    for (var j = 0; j < 12; j++) {
      var am = (j + .5) * Math.PI / 6;
      x.save(); x.translate(Math.cos(am) * rm, Math.sin(am) * rm); x.rotate(am + Math.PI / 2);
      x.fillText(RASHIS[j], 0, 0); x.restore();
    }
    var tex = new THREE.CanvasTexture(c); tex.anisotropy = 8;
    if (ringMesh) { ringMesh.material.map.dispose(); ringMesh.material.map = tex; ringMesh.material.needsUpdate = true; return; }
    ringMesh = new THREE.Mesh(new THREE.RingGeometry(9.0, 11.2, 128, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    /* RingGeometry UVs are planar from the outer radius, so scale the canvas to match: inner/outer = 0.80 */
    ringMesh.geometry = new THREE.RingGeometry(11.2 * 0.80, 11.2, 128, 1);
    ringMesh.rotation.x = -Math.PI / 2; sys.add(ringMesh);
  }
  buildRing();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(buildRing);

  /* Stars */
  var sp = [], k; for (k = 0; k < 900; k++) {
    var u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, rr = 50 + Math.random() * 30, s = Math.sqrt(1 - u * u);
    sp.push(rr * s * Math.cos(t), rr * u, rr * s * Math.sin(t));
  }
  var sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  var stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfd0ff, size: 0.18, transparent: true, opacity: .8 })); scene.add(stars);

  /* Camera + drag */
  var yaw = 0.5, pitch = 0.62, dist = 27, dragging = false, moved = 0, lx = 0, ly = 0, vel = 0;
  function placeCamera() { camera.position.set(0, Math.sin(pitch) * dist, Math.cos(pitch) * dist); camera.lookAt(0, 0, 0); }
  canvas.addEventListener('pointerdown', function (e) { dragging = true; moved = 0; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    yaw += dx * 0.006; vel = dx * 0.006;
    if (e.pointerType !== 'touch') pitch = Math.max(0.15, Math.min(1.35, pitch + dy * 0.004));
  });
  function endDrag() { dragging = false; }
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('keydown', function () {});

  /* Controls */
  var paused = false, speed = 1, pauseBtn = document.getElementById('pause'), speedEl = document.getElementById('speed');
  pauseBtn.addEventListener('click', function () { paused = !paused; pauseBtn.textContent = paused ? 'Play' : 'Pause'; pauseBtn.setAttribute('aria-pressed', String(paused)); });
  speedEl.addEventListener('input', function () { speed = parseFloat(speedEl.value); });
  if (reduce) { paused = true; pauseBtn.textContent = 'Play'; pauseBtn.setAttribute('aria-pressed', 'true'); }

  function resize() {
    var w = box.clientWidth, h = box.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    dist = w < 520 ? 42 : 33; camera.updateProjectionMatrix(); placeCamera();
  }
  new ResizeObserver(resize).observe(box); resize();

  var v = new THREE.Vector3(), last = performance.now(), visible = true;
  new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }, { threshold: 0 }).observe(box);

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible) return;
    if (!dragging) { if (!reduce) yaw += 0.04 * dt + vel; vel *= 0.94; }
    sys.rotation.y = yaw; stars.rotation.y = yaw * 0.25;
    placeCamera();
    bodies.forEach(function (b) {
      if (!paused) b.a += b.w * speed * dt;
      b.m.position.set(Math.cos(b.a) * b.g.r, 0, Math.sin(b.a) * b.g.r);
      b.m.rotation.y += dt * 0.6;
      var s = selected === b.g.id ? 1.5 : 1; b.m.scale.setScalar(b.m.scale.x + (s - b.m.scale.x) * 0.15);
    });
    var sun = meshes.surya; sun.scale.setScalar(selected === 'surya' ? 1.12 : 1);
    renderer.render(scene, camera);
    var w = box.clientWidth, h = box.clientHeight;
    GRAHAS.forEach(function (g) {
      var m = meshes[g.id]; m.getWorldPosition(v); v.project(camera);
      var px = (v.x * 0.5 + 0.5) * w, py = (-v.y * 0.5 + 0.5) * h;
      tagEls[g.id].style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px) translate(-50%,-140%)';
    });
  }
  /* tags are positioned from the top-left corner, so neutralise the CSS default translate */
  document.querySelectorAll('.tag').forEach(function (t) { t.style.transform = 'translate(-999px,-999px)'; });
  requestAnimationFrame(frame);
})();
