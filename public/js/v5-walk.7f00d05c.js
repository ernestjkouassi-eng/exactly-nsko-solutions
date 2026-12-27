// NSKO Solutions v5: the warehouse walk (BRIEF s10).
// One value drives everything: the page's scroll position. It picks the film frame (walking), fades each
// stop's words in and out, lights the plan, wakes and pauses the live globe. Scroll back and you walk back.
// Film frames and their stop timing come from /media/v5/walk.json (scripts/v5_frames.py).
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const film = $('.film'), canvas = $('.film canvas'), ctx = canvas && canvas.getContext('2d', {alpha: false});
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
  // Loading is a moving window, not the whole walk: a few hundred small WebP frames exist (about 8 MB per shape),
  // but a phone should never hold them all decoded. Priority: the frames just ahead of you (in the direction you
  // walk), then one picture per stop, then a coarse skeleton of the whole walk (so a fast fling or a plan jump always
  // has a near frame to show). Decoded frames beyond a budget are dropped, farthest first; the browser cache keeps
  // the files, so walking back re-decodes rather than re-downloads.
  // file state: 'l' = loading, Image = ready; absent = not loaded
  const imgs = new Map(); let inflight = 0, progressive = false, wantList = [], planned = -999, plannedDir = 0, dir = 1;
  const phone = () => innerWidth < 760;
  let fileFrame = [];   // file index -> first frame that uses it (distance for eviction)
  // a frame is a file index, or [a, b, t, za, zb]: file a at zoom za, file b on top at opacity t and zoom zb (stills push in)
  const fileOf = (f) => { const e = set.frames[clamp(Math.round(f), 1, total) - 1]; return Array.isArray(e) ? [e[0], e[1], e[2], e[3] || 1, e[4] || 1] : [e, -1, 0, 1, 1]; };
  const ready = (i) => { const v = imgs.get(i); return v && typeof v === 'object' ? v : null; };
  const repOf = (s) => s.rep || s.arrive;
  function indexFiles() {
    fileFrame = new Array(set.files.length).fill(1e9);
    for (let f = 1; f <= total; f++) for (const i of fileOf(f).slice(0, 2)) if (i >= 0 && fileFrame[i] > f) fileFrame[i] = f;
  }
  function planLoads(force) {
    const here = Math.round(cur);
    if (!force && Math.abs(here - planned) < 3 && dir === plannedDir) return;
    planned = here; plannedDir = dir;
    const out = [], seen = new Set();
    const add = (f) => { if (f < 1 || f > total) return; for (const i of fileOf(f).slice(0, 2)) if (i >= 0 && !seen.has(i)) { seen.add(i); out.push(i); } };
    add(here);
    if (reduced) { M.stops.forEach((s) => add(repOf(s))); }
    else if (!progressive) {   // before the first scroll or tap: the door opening (every other frame), one picture per stop
      for (let f = 1; f <= 33; f += 2) add(f);
      M.stops.forEach((s) => add(repOf(s)));
    } else {
      const ahead = phone() ? 44 : 72, behind = phone() ? 14 : 24;
      for (let d = 1; d <= ahead; d++) { add(here + d * dir); if (d <= behind) add(here - d * dir); }
      M.stops.forEach((s) => add(repOf(s)));
      for (const stride of phone() ? [64, 24] : [48, 16]) for (let f = 1; f <= total; f += stride) add(f);
    }
    wantList = out;
    pump();
  }
  function pump() {
    const max = phone() ? 4 : 6;
    for (const i of wantList) { if (inflight >= max) break; if (!imgs.has(i)) load(i); }
  }
  function load(i) {
    imgs.set(i, 'l'); inflight++;
    const im = new Image(); im.decoding = 'async'; im.src = set.dir + set.files[i] + (set.v ? '?v=' + set.v : '');
    const mine = set;
    im.decode().then(() => { if (mine === set) { imgs.set(i, im); dirty = true; trim(); } })
      .catch(() => { if (mine === set) imgs.delete(i); })
      .finally(() => { if (mine === set) { inflight--; pump(); } });   // a shape switch resets the count
  }
  function trim() {
    const budget = phone() ? 110 : 220;
    let n = 0; for (const v of imgs.values()) if (typeof v === 'object') n++;
    if (n <= budget) return;
    const keep = new Set(wantList.slice(0, budget)), here = Math.round(cur);
    M.stops.forEach((s) => fileOf(repOf(s)).slice(0, 2).forEach((i) => keep.add(i)));
    const drop = [...imgs.keys()].filter((i) => ready(i) && !keep.has(i)).sort((x, y) => Math.abs(fileFrame[y] - here) - Math.abs(fileFrame[x] - here));
    for (const i of drop) { if (n <= budget) break; imgs.delete(i); n--; }
  }
  function startProgressive() {
    if (progressive || reduced || !set) return; progressive = true; planLoads(true);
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
    let w = innerWidth * dpr, h = innerHeight * dpr;
    // never draw more pixels than the frame has: the compositor scales the canvas up for free, and a smaller canvas
    // is cheaper to draw and upload on every step of the walk (1440x900: 1152x720 instead of 1440x900)
    const sz = set && set.size;
    if (sz) { const s = Math.max(w / sz[0], h / sz[1]); if (s > 1) { w /= s; h /= s; } }
    cw = Math.round(w); ch = Math.round(h);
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
    ctx.fillStyle = '#F0F0FA'; ctx.fillRect(0, 0, cw, ch);
    cover(A, 1, ready(a) ? za : 1);
    const B = b >= 0 && ready(b);
    if (B && t > 0) cover(B, t, zb);
    if (!film.classList.contains('ready')) film.classList.add('ready');
    return !!ready(a) && (b < 0 || !!B);
  }

  // ---------- the one value ----------
  let lastStop = -1, globe = null, lastY = -1, movedAt = 0;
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
      document.body.classList.toggle('dash-on', !!stops[k] && ['door', 'floor', 'build'].includes(stops[k].id));   // one purple thing
      $$('#plan .plan-map a').forEach((a, i) => (i === k ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
      $$('#plan svg .d').forEach((d, i) => { d.classList.toggle('here', i === k); d.classList.toggle('seen', i < k); });
    }
    const now = performance.now();
    if (y !== lastY) { lastY = y; movedAt = now; }
    if (globe) globe.near(y, now - movedAt > 300 && (!M || shown === Math.round(cur)));
    if (!M || !ctx) return;
    // film: ease toward the scroll target (wheel steps become walking); big jumps (the plan) cut straight there
    let target = frameAtY(y);
    if (reduced) { const s = M.stops[k] || M.stops[0]; target = repOf(s); }   // one still per stop, lights on
    const d = target - cur;
    if (Math.abs(d) > 0.5) dir = d > 0 ? 1 : -1;
    if (reduced || Math.abs(d) > total / 8) cur = target;
    else cur += d * (1 - Math.pow(1 - 0.16, dt * 60));
    if (Math.abs(target - cur) < 0.02) cur = target;
    const f = Math.round(cur);
    planLoads(false);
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
    // The globe shares the page's main thread (same-origin frame), so it waits while you walk: it loads once the
    // walk has come to rest on its frame, and pauses while the page scrolls (unless you are turning it).
    globe = {
      near(y, calm) {
        const r = stopRange[i3]; if (!r) return;
        const close = y > r[0] - vh * 1.2 && y < r[1] + vh * 0.6;
        if (close && autoload() && calm) load();
        if (!frame) return;
        const run = close && (live || (autoload() && calm));
        if (run && !playing) { post('play'); playing = true; }
        if (!run && playing) { post('pause'); playing = false; }
        if (!close && live) setLive(false);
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
  // a hash typed or pasted on the open page (no reload): the browser's own jump lands 72px before the stop's hold,
  // where its words are still hidden (QA white walk, reduced motion: #nightjar showed the film with no words)
  addEventListener('hashchange', arriveFromHash);
  addEventListener('resize', () => { layout(); resize(); const nv = M && pick(); if (M && nv !== set) { set = nv; imgs.clear(); inflight = 0; indexFiles(); resize(); shown = -1; planLoads(true); } });
  addEventListener('load', layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  ['scroll', 'pointerdown', 'keydown', 'touchstart'].forEach((ev) => addEventListener(ev, startProgressive, {once: true, passive: true}));
  requestAnimationFrame(tick);

  // read-only status for QA scripts (which frame is on screen, which shape, how many frames are decoded)
  window.__nskoWalk = {frame: () => shown, target: () => Math.round(frameAtY(scrollY)), set: () => set && set.dir, decoded: () => [...imgs.values()].filter((v) => typeof v === 'object').length, stops: () => M && M.stops};
  function pick() { return innerWidth / innerHeight < 0.8 ? M.sets.v : M.sets.h; }
  if (canvas) fetch(film.dataset.manifest).then((r) => r.json()).then((m) => {
    M = m; total = m.total; set = pick(); indexFiles(); layout(); resize();
    cur = frameAtY(scrollY);
    if (scrollY > vh) startProgressive();   // reloaded part way down: walk from here
    planLoads(true);
    arriveFromHash();
  }).catch(() => { /* the poster frame stays: the page still works without the film */ });
  else arriveFromHash();
})();
