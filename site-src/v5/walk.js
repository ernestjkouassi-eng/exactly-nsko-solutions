// NSKO Solutions v5: the warehouse walk (BRIEF s10).
// One value drives everything: the page's scroll position. It picks the film frame (walking), fades each
// stop's words in and out, lights the plan, wakes and pauses the live globe. Scroll back and you walk back.
// Film frames and their stop timing come from /media/v5/walk.json (scripts/v5_frames.py).
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const film = $('.film'), canvas = $('.film canvas'), ctx = canvas && canvas.getContext('2d');
  const stops = $$('.stop[data-stop]');
  const planBtn = $('.planbtn'), plan = $('#plan'), num = $('.planbtn .num');

  // ---------- scroll -> frame map, rebuilt from the page layout on every resize ----------
  let M = null, set = null, keys = [], vh = innerHeight, total = 480;
  const stopRange = [];   // per stop: [startY, endY] of its hold
  function layout() {
    vh = innerHeight;
    keys = []; stopRange.length = 0;
    stops.forEach((el, i) => {
      const top = el.getBoundingClientRect().top + scrollY, h = el.offsetHeight;
      const room = el.classList.contains('room');
      let a = room ? top - vh * 0.35 : top, b = room ? top + h - vh * 0.65 : top + h - vh;
      if (i === 0) a = 0;
      if (b < a + 1) b = a + 1;
      stopRange.push([a, b]);
      if (M) { const s = M.stops[i] || M.stops[M.stops.length - 1]; keys.push([a, s.arrive], [b, s.leave]); }
    });
  }
  function frameAtY(y) {
    if (!keys.length) return 1;
    if (y <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (y <= keys[i][0]) { const [y0, f0] = keys[i - 1], [y1, f1] = keys[i]; return f0 + (f1 - f0) * (y1 > y0 ? (y - y0) / (y1 - y0) : 1); }
    }
    return keys[keys.length - 1][1];
  }
  function stopAtY(y) {   // the stop you are in or walking towards
    let k = 0;
    for (let i = 0; i < stopRange.length; i++) if (y >= stopRange[i][0] - vh * 0.5) k = i;
    return k;
  }

  // ---------- frames ----------
  // file state: undefined = not wanted yet, 'q' = queued, 'l' = loading, Image = ready
  const imgs = new Map(); let queue = [], inflight = 0, progressive = false;
  // a frame is a file index, or [a, b, t, za, zb]: file a at zoom za, file b on top at opacity t and zoom zb (stills push in)
  const fileOf = (f) => { const e = set.frames[clamp(Math.round(f), 1, total) - 1]; return Array.isArray(e) ? [e[0], e[1], e[2], e[3] || 1, e[4] || 1] : [e, -1, 0, 1, 1]; };
  const ready = (i) => { const v = imgs.get(i); return v && typeof v === 'object' ? v : null; };
  function want(i) { if (i >= 0 && !imgs.has(i)) { imgs.set(i, 'q'); queue.push(i); pump(); } }
  function pump() {
    if (inflight >= 4 || !queue.length) return;
    // frames near where you stand jump the queue
    const here = Math.round(cur), near = [];
    for (let d = 13; d >= 0; d--) for (const f of [here + d, here - d]) {
      if (f >= 1 && f <= total) for (const i of fileOf(f).slice(0, 2)) if (i >= 0 && (imgs.get(i) === undefined || imgs.get(i) === 'q')) near.push(i);
    }
    if (near.length) { const s = new Set(near); queue = queue.filter((i) => !s.has(i)); near.forEach((i) => { imgs.set(i, 'q'); queue.unshift(i); }); }
    while (inflight < 4 && queue.length) {
      const i = queue.shift(); if (imgs.get(i) !== 'q') continue;
      imgs.set(i, 'l'); inflight++;
      const im = new Image(); im.decoding = 'async'; im.src = set.dir + set.files[i];
      const mine = set;
      im.decode().then(() => { if (mine === set) { imgs.set(i, im); dirty = true; } }).catch(() => imgs.delete(i)).finally(() => { inflight--; pump(); });
    }
  }
  function startProgressive() {
    if (progressive || reduced || !set) return; progressive = true;
    for (let stride = 32; stride >= 1; stride >>= 1) for (let f = 1; f <= total; f += stride) for (const i of fileOf(f).slice(0, 2)) if (i >= 0) want(i);
  }
  function nearestLoaded(f) {
    for (let d = 0; d < total; d++) for (const g of [f - d, f + d]) {
      if (g < 1 || g > total) continue;
      const [a] = fileOf(g); if (ready(a)) return ready(a);
    }
    return null;
  }

  // ---------- drawing ----------
  let cur = 1, shown = -1, dirty = true, cw = 0, ch = 0;
  function resize() {
    if (!canvas) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    cw = Math.round(innerWidth * dpr); ch = Math.round(innerHeight * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; dirty = true; }
  }
  function cover(im, alpha, z = 1) {
    const sw = im.naturalWidth, sh = im.naturalHeight, s = Math.max(cw / sw, ch / sh) * (reduced ? 1 : z);
    const dw = sw * s, dh = sh * s;
    ctx.globalAlpha = alpha; ctx.drawImage(im, (cw - dw) / 2, (ch - dh) / 2, dw, dh); ctx.globalAlpha = 1;
  }
  function draw(f) {
    const [a, b, t, za, zb] = fileOf(f);
    const A = ready(a) || nearestLoaded(f);
    if (!A) return false;
    ctx.fillStyle = '#0B0B0D'; ctx.fillRect(0, 0, cw, ch);
    cover(A, 1, ready(a) ? za : 1);
    const B = b >= 0 && ready(b);
    if (B && t > 0) cover(B, t, zb);
    if (!film.classList.contains('ready')) film.classList.add('ready');
    return !!ready(a) && (b < 0 || !!B);
  }

  // ---------- the one value ----------
  let lastStop = -1, globe = null;
  function update(dt) {
    const y = scrollY;
    // words: each stop fades in at the start of its hold and out at the end
    stops.forEach((el, i) => {
      const cap = el.querySelector('.cap'); if (!cap) return;
      const [a, b] = stopRange[i] || [0, 1], p = (y - a) / (b - a);
      let o = reduced ? (p > -0.05 && p < 1.05 ? 1 : 0) : clamp(Math.min((p + 0.04) / 0.16, (1.04 - p) / 0.16), 0, 1);
      if (i === 0 && p < 0.5) o = 1;   // the door is already lit when you arrive
      o = Math.round(o * 100) / 100;
      if (cap._o !== o) { cap.style.setProperty('--o', o); cap.classList.toggle('on', o > 0.05); cap._o = o; }
    });
    const k = stopAtY(y);
    if (k !== lastStop) {
      lastStop = k;
      num && (num.textContent = String(k + 1).padStart(2, '0') + ' / ' + String(stops.length).padStart(2, '0'));
      document.body.classList.toggle('at-table', stops[k] && stops[k].id === 'start');
      $$('#plan .plan-map a').forEach((a, i) => (i === k ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
      $$('#plan svg .d').forEach((d, i) => { d.classList.toggle('here', i === k); d.classList.toggle('seen', i < k); });
    }
    if (globe) globe.near(y);
    if (!M || !ctx) return;
    // film: ease toward the scroll target (wheel steps become walking); big jumps (the plan) cut straight there
    let target = frameAtY(y);
    if (reduced) { const s = M.stops[k] || M.stops[0]; target = s.arrive; }
    const d = target - cur;
    if (reduced || Math.abs(d) > total / 8) cur = target;
    else cur += d * (1 - Math.pow(1 - 0.16, dt * 60));
    if (Math.abs(target - cur) < 0.02) cur = target;
    const f = Math.round(cur);
    if (f !== shown || dirty) { if (draw(f)) shown = f; else shown = -1; dirty = false; }
  }
  let last = 0;
  function tick(now) {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60; last = now;
    update(dt);
    requestAnimationFrame(tick);
  }

  // ---------- bay one: the live Vigie globe ----------
  // Big screens load it when you get close; phones show the poster until you tap (it is a 1.3 MB app), and it is
  // paused whenever bay one is off screen. "Turn the globe" lets the globe take your finger; "Done" gives scrolling back.
  const screen = $('.screen[data-vigie]');
  if (screen) {
    const btn = $('.turn', screen.parentNode) || $('.turn', screen), i3 = stops.findIndex((s) => s.contains(screen));
    let frame = null, playing = false, live = false;
    const saveData = navigator.connection && navigator.connection.saveData;
    const autoload = () => innerWidth >= 900 && !saveData;
    const load = () => {
      if (frame) return;
      frame = document.createElement('iframe');
      frame.title = 'NSKO Vigie: a live globe you can turn (simulated data)';
      frame.loading = 'eager'; frame.src = screen.dataset.vigie; frame.tabIndex = -1;
      frame.addEventListener('load', () => { screen.classList.add('loaded'); playing = true; });
      screen.appendChild(frame);
    };
    const post = (m) => { try { frame && frame.contentWindow && frame.contentWindow.postMessage({vigie: m}, location.origin); } catch (e) {} };
    const setLive = (on) => {
      live = on; screen.classList.toggle('live', on);
      btn.textContent = on ? 'Done' : 'Turn the globe';
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (frame) frame.tabIndex = on ? 0 : -1;
    };
    const toggle = () => { load(); if (!playing && frame) { post('play'); playing = true; } setLive(!live); };
    btn.addEventListener('click', toggle);
    screen.addEventListener('click', (e) => { if (!live && e.target !== btn) toggle(); });   // tap the picture too
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && live) { setLive(false); btn.focus(); } });
    globe = {
      near(y) {
        const r = stopRange[i3]; if (!r) return;
        const close = y > r[0] - vh * 1.2 && y < r[1] + vh * 0.6;
        if (close && autoload()) load();
        if (!frame) return;
        if (close && !playing && (live || autoload())) { post('play'); playing = true; }
        if (!close && playing) { post('pause'); playing = false; if (live) setLive(false); }
      },
    };
  }

  // ---------- bay three: tap Nightjar (the button or the picture) and it breaks apart ----------
  $$('[data-apart]').forEach((b) => {
    const box = document.getElementById(b.getAttribute('aria-controls'));
    const flip = () => {
      const on = !box.classList.contains('is-apart');
      box.classList.toggle('is-apart', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.textContent = on ? 'Put it back together' : 'Tap to break it apart';
    };
    b.addEventListener('click', flip);
    box.addEventListener('click', flip);   // the picture is a pointer target too; the button stays the keyboard control
  });

  // ---------- the plan (menu) ----------
  function openPlan() {
    plan.hidden = false; planBtn.setAttribute('aria-expanded', 'true');
    document.documentElement.style.overflow = 'hidden';
    ($('a[aria-current]', plan) || $('a', plan)).focus();
  }
  function closePlan(back = true) {
    plan.hidden = true; planBtn.setAttribute('aria-expanded', 'false');
    document.documentElement.style.overflow = '';
    if (back) planBtn.focus();
  }
  if (plan && planBtn) {
    planBtn.addEventListener('click', () => (plan.hidden ? openPlan() : closePlan()));
    $('.plan-close', plan).addEventListener('click', () => closePlan());
    plan.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); closePlan(); }
      if (e.key === 'Tab') {   // keep focus inside the open plan
        const f = $$('a,button', plan), first = f[0], lastEl = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
      }
    });
    $$('a[href^="#"]', plan).forEach((a) => a.addEventListener('click', (e) => {
      const t = document.getElementById(a.getAttribute('href').slice(1)); if (!t) return;
      e.preventDefault(); closePlan(false); jump(t); history.replaceState(null, '', a.getAttribute('href'));
    }));
  }
  function jump(el) {
    const i = stops.indexOf(el);
    const y = i >= 0 && stopRange[i] ? (el.classList.contains('room') ? el.getBoundingClientRect().top + scrollY - 72 : stopRange[i][0] + (stopRange[i][1] - stopRange[i][0]) * 0.35) : el.getBoundingClientRect().top + scrollY;
    scrollTo({top: Math.max(0, y), behavior: 'auto'});
    const focusable = el.querySelector('h1,h2'); if (focusable) { focusable.setAttribute('tabindex', '-1'); focusable.focus({preventScroll: true}); }
    startProgressive();
  }
  // in-page links outside the plan (skip links, footer) use the same jump
  $$('a[href^="#"]:not(#plan a)').forEach((a) => a.addEventListener('click', (e) => {
    const t = document.getElementById(a.getAttribute('href').slice(1)); if (!t || !t.classList.contains('stop')) return;
    e.preventDefault(); jump(t); history.replaceState(null, '', a.getAttribute('href'));
  }));

  // ---------- start ----------
  const OLD = {s1: 'door', s2: 'build', s3: 'lab', s4: 'vigie', s5: 'lab', s6: 'build', s7: 'build', s8: 'start', s9: 'start'};   // v4.2 links
  function arriveFromHash() {
    const h = location.hash.slice(1); if (!h) return;
    const el = document.getElementById(OLD[h] || h);
    if (el && el.classList.contains('stop')) requestAnimationFrame(() => jump(el));
  }
  layout(); resize();
  addEventListener('resize', () => { layout(); resize(); const nv = M && pick(); if (M && nv !== set) { set = nv; imgs.clear(); queue = []; eager(); progressive = false; startProgressive(); } });
  addEventListener('load', layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  ['scroll', 'pointerdown', 'keydown', 'touchstart'].forEach((ev) => addEventListener(ev, startProgressive, {once: true, passive: true}));
  requestAnimationFrame(tick);

  function pick() { return innerWidth / innerHeight < 0.8 ? M.sets.v : M.sets.h; }
  function eager() {
    const n = innerWidth < 760 ? 24 : 40;
    for (let f = 1; f <= n; f++) for (const i of fileOf(f).slice(0, 2)) if (i >= 0) want(i);
    M.stops.forEach((s) => fileOf(s.arrive).slice(0, 2).forEach((i) => i >= 0 && want(i)));   // a picture for every stop, early
  }
  if (canvas) fetch(film.dataset.manifest).then((r) => r.json()).then((m) => {
    M = m; total = m.total; set = pick(); layout();
    cur = frameAtY(scrollY);
    eager();
    arriveFromHash();
  }).catch(() => { /* the poster frame stays: the page still works without the film */ });
  else arriveFromHash();
})();
