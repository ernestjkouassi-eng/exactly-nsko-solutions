// NSKO Solutions v5: the warehouse walk (BRIEF s10).
// One value drives everything: the page's scroll position. It picks the film frame (walking), fades each
// stop's words in and out, lights the plan, wakes and pauses the live globe. Scroll back and you walk back.
// Film frames and their stop timing come from /media/v5/walk.json (scripts/v5_frames.py).
// Phones and small touch screens (snap mode, mobile fix 28 Dec 2026: "not mobile friendly; the scrolling is not
// sensitive enough, takes long to load and go to the next step"): the stops sit closer together, one short swipe
// (40 px or a flick) walks you to the next stop or back, a Prev / Next pill does the same, and the film plays each
// leg at a steady pace from a lighter frame set ('p', 540 px), loading only the legs around you.
// QA round 2 (28 Dec 2026): a swipe during a glide walks one stop further (it no longer restarts the same glide);
// in the rooms (6-8) every swipe scrolls the text, wherever the finger lands; the pill steps aside while you read.
// QA round 3 (28 Dec 2026): a tap right after a quick swipe is no longer lost (a quick swipe started an invisible
// fling that ate the next tap; the walk now cancels its own finger moves, with a backstop); scrolling out of a room
// lands on the very next stop (momentum can no longer carry you past one) and exactly on its rest point; in a room
// the pill sits on a solid bar, so no words show around it; on phones the services and the ten Lab bays sit in
// sideways rows, so rooms 6 and 7 are a screen or two each instead of four or five.
// QA round 4 (28 Dec 2026): one gesture moves at most one stop, whatever its speed: a fast flick out of a room is
// braked at the next stop's landing (its momentum could fly past stop 5 to 4, or past room 7 to 8); a tap on a radio
// button right after a swipe chooses it (it was only focused).
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const film = $('.film'), canvas = $('.film canvas'), ctx = canvas && canvas.getContext('2d', {alpha: false});
  const stops = $$('.stop[data-stop]');
  const planBtn = $('.planbtn'), plan = $('#plan'), num = $('.planbtn .num');
  const root = document.documentElement, stepper = $('.stepper');
  // snap mode: phones (under 760 px) and touch screens up to small-tablet width; desktop keeps the long scroll
  const snapMQ = matchMedia('(max-width: 759.98px), (pointer: coarse) and (max-width: 1099.98px)');
  // the walk takes the finger with touch-action (pan-x pinch-zoom) and, since QA round 3, by cancelling the finger's
  // moves on the walk itself; so a browser without that touch-action value (some Safari versions) still walks
  const canSwipe = !!((window.CSS && CSS.supports && CSS.supports('touch-action', 'pan-x pinch-zoom')) || ('ontouchstart' in window));
  let snap = false, swipe = false;
  function setMode() {
    snap = snapMQ.matches && stops.length > 1;
    swipe = snap && !reduced && canSwipe;   // with reduced motion: the pill only, plain scrolling, no gliding
    root.classList.toggle('snap', snap); root.classList.toggle('swipe', swipe);
    if (stepper) stepper.hidden = !snap;
    const hint = $('#door .hint');
    if (hint) { hint.dataset.t = hint.dataset.t || hint.textContent; hint.textContent = swipe ? 'Swipe up, or tap Next, to walk in' : hint.dataset.t; }
  }
  setMode();

  // ---------- scroll -> frame map, rebuilt from the page layout on every resize ----------
  let M = null, set = null, keys = [], vh = innerHeight, total = 480, footTop = 1e9;
  const stopRange = [];   // per stop: [startY, endY] of its hold
  // snap mode, per stop: where you may rest (z0..z1, no auto walk) and where a walk lands: yF arriving forwards,
  // yB arriving backwards. A hold rests on its rep frame (lights on); a room (6-8: words you scroll) is read with
  // plain scrolling, entered at its top going forwards and at its end coming back.
  const rest = [];
  function layout() {
    vh = innerHeight;
    keys = []; stopRange.length = 0; rest.length = 0;
    const maxY = Math.max(0, root.scrollHeight - vh);
    stops.forEach((el, i) => {
      const top = el.getBoundingClientRect().top + scrollY, h = el.offsetHeight;
      const room = el.classList.contains('room');
      let a = room ? top - vh * 0.35 : top, b = room ? top + h - vh * 0.65 : top + h - vh;
      if (i === 0) a = 0;
      if (b < a + 1) b = a + 1;
      stopRange.push([a, b]);
      const s = M && (M.stops[i] || M.stops[M.stops.length - 1]);
      if (s) keys.push([a, s.arrive], [b, s.leave]);
      if (room) {
        const z0 = Math.max(0, top - 72), z1 = i === stops.length - 1 ? maxY : Math.max(z0, top + h - vh);
        rest.push({z0, z1, yF: z0, yB: z1, room: true});
      } else {
        const z0 = i === 0 ? 0 : a + (b - a) * 0.12, z1 = a + (b - a) * 0.88;
        const p = s ? clamp((repOf(s) - s.arrive) / Math.max(1, s.leave - s.arrive), 0, 1) : 0.5;
        const y = i === 0 ? 0 : clamp(a + (b - a) * p, z0, z1);
        rest.push({z0, z1, yF: y, yB: y, room: false});
      }
    });
    const ft = $('.foot'); footTop = ft ? ft.getBoundingClientRect().top + scrollY : 1e9;
  }
  // snap helpers: the stop you rest in (or -1), the stop you were last past, the next landing in a direction
  const zoneAt = (y, tol = 2) => rest.findIndex((r) => y >= r.z0 - tol && y <= r.z1 + tol);
  const pastAt = (y) => { let k = 0; rest.forEach((r, i) => { if (y >= r.yF - 2) k = i; }); return k; };
  function landing(d, y) {   // [stop, y] of the next landing from y in direction d, or null
    // never the stop you already rest in (a swipe from the edge of a stop's zone goes on to the next stop, not 12 px)
    const z = zoneAt(y);
    if (d > 0) { for (let i = 0; i < rest.length; i++) if (rest[i].yF > y + 8 && i !== z) return [i, rest[i].yF]; }
    else { for (let i = rest.length - 1; i >= 0; i--) if (rest[i].yB < y - 8 && i !== z) return [i, rest[i].yB]; }
    return null;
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
  let warm = false;   // snap mode, before the first touch: the first leg loads in full once the page has settled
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
    else if (!progressive && snap) {
      // before the first touch: stop 1, stop 2's picture and the first leg, coarse. Only the light phone set ('p',
      // about 15 KB a frame) then warms the start of that leg once the page has settled; the big sets (landscape and
      // tablets, 22-33 KB a frame, one file per frame) stay coarse until you move, so idle data stays near the old walk
      const light = !!(M.sets.p && set === M.sets.p);
      const r2 = rest[1] ? Math.round(frameAtY(rest[1].yF)) : repOf(M.stops[1] || M.stops[0]);
      add(r2); for (let f = 1; f <= r2; f += light ? 12 : 16) add(f);
      if (warm && light) for (let f = 1; f <= Math.round(r2 * 0.4); f += 4) add(f);
    }
    else if (!progressive) {   // before the first scroll or tap: the door opening (every other frame), one picture per stop
      for (let f = 1; f <= 33; f += 2) add(f);
      M.stops.forEach((s) => add(repOf(s)));
    } else if (snap) {
      // only the legs around you: the leg ahead (in the direction you walk) coarse then fine, the leg after it, the
      // leg behind, then one picture per stop. Nothing across the whole walk.
      const anchors = [...new Set(rest.flatMap((r) => [Math.round(frameAtY(r.yF)), Math.round(frameAtY(r.yB))]))].sort((x, y) => x - y);
      const toward = (from, d) => { const a = d > 0 ? anchors.find((v) => v > from + 1) : [...anchors].reverse().find((v) => v < from - 1); return a === undefined ? (d > 0 ? total : 1) : a; };
      const leg = (from, to, strides) => { const d = to >= from ? 1 : -1; for (const st of strides) for (let f = from; d > 0 ? f <= to : f >= to; f += d * st) add(f); add(to); };
      const g = glide ? Math.round(frameAtY(glide.to)) : null;
      const a1 = g !== null && Math.sign(g - here) === dir ? g : toward(here, dir), a2 = toward(a1, dir), b1 = toward(here, -dir);
      leg(here, a1, [8, 4, 1]); leg(a1, a2, [8, 4, 1]); leg(here, b1, [8, 1]);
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
    const max = snap ? 6 : phone() ? 4 : 6;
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
    const budget = snap ? 90 : phone() ? 110 : 220;   // snap: 540 px frames, about 2 MB each decoded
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
  let lastStop = -1, globe = null, lastY = -1, movedAt = 0, scrollDir = 1;
  function update(dt) {
    const y = scrollY;
    if (lastY >= 0 && y !== lastY) scrollDir = y > lastY ? 1 : -1;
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
    if (snap) {
      const z = zoneAt(y), rz = z >= 0 && rest[z].room ? rest[z] : null;
      if (!glide) showStep(z >= 0 ? z : pastAt(y));
      root.classList.toggle('at-foot', y + vh > footTop + 24);   // the pill steps aside for the footer
      // in a room every swipe scrolls the text (the header, the pill and the gaps too), and the pill steps aside as
      // soon as you scroll into the text: it shows where you enter a room (to tap on) and at its end (not the last
      // room's end, which is the footer). In a room it sits on a solid bottom bar (html.in-room), like a phone's own
      // toolbar: the words and the form pass under it, never show through around it (QA round 3: the floating pill
      // sat over the first lines of rooms 6-7 and over the form's name field at stop 8)
      root.classList.toggle('reading', !!rz && !glide);
      root.classList.toggle('in-room', !!rz && !glide);
      root.classList.toggle('pill-off', !!rz && !glide && y > rz.z0 + 24 && (z === rest.length - 1 || y < rz.z1 - 24));
    }
    const now = performance.now();
    if (y !== lastY) { lastY = y; movedAt = now; }
    if (globe) globe.near(y, now - movedAt > 300 && (!M || shown === Math.round(cur)));
    if (!M || !ctx) return;
    // film: ease toward the scroll target (wheel steps become walking); big jumps (the plan) cut straight there.
    // Snap mode: a glide or a finger already moves smoothly, so the film follows it exactly.
    let target = frameAtY(y);
    if (reduced) { const s = M.stops[k] || M.stops[0]; target = repOf(s); }   // one still per stop, lights on
    const d = target - cur;
    if (Math.abs(d) > 0.5) dir = d > 0 ? 1 : -1;
    const ease = snap ? (glide || (touch && !touch.native) ? 1 : 0.5) : 0.16;   // desktop: as before (0.16)
    if (reduced || Math.abs(d) > total / 8 || ease >= 1) cur = target;
    else cur += d * (1 - Math.pow(1 - ease, dt * 60));
    if (Math.abs(target - cur) < 0.02) cur = target;
    const f = Math.round(cur);
    planLoads(false);
    if (f !== shown || dirty) { if (draw(f)) shown = f; else shown = -1; dirty = false; }
  }
  let last = 0;
  function tick(now) {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60; last = now;
    if (snap) snapTick(now, dt);
    update(dt);
    requestAnimationFrame(tick);
  }

  // ---------- snap mode: one swipe or one tap of Next = one stop ----------
  // A glide walks the page from where it is to a stop's landing point at a steady pace (about 0.8-1.6 s by the
  // number of frames in the leg). If the next frame has not arrived yet the glide slows down rather than jumping.
  let glide = null, touch = null, settleArmed = false, settleFrom = 0, scrolledAt = 0, announce = false;
  const armSettle = (from) => { if (!settleArmed) settleFrom = from === undefined ? scrollY : from; settleArmed = true; scrolledAt = performance.now(); };
  const maxY = () => Math.max(0, root.scrollHeight - innerHeight);
  const setGlide = (g) => { glide = g; root.classList.toggle('gliding', !!g); };
  // One gesture moves at most one stop, whatever its speed (QA round 4: a 450 px / 200 ms flick out of room 6 made the
  // page fly 2000 px on its own momentum, past stop 5, and it came to rest in stop 4). A finger that starts where the
  // page scrolls natively (a room, the footer) gets two bounds: the landing of the stop behind and of the stop ahead.
  // If the scroll, under the finger or on its momentum, reaches one, the page is braked there (overflow hidden for a
  // moment ends the browser's fling at once) and the walk takes over on that stop. Inside the bounds nothing changes.
  // (A frame or two of fling can still land after the brake: until it is released the page is held on the stop.)
  let gest = null, braked = null, brakeAt = 0;
  const brake = (l) => { braked = l; if (l) brakeAt = performance.now(); root.style.overflowY = l ? 'hidden' : ''; };
  function guard() {
    if (glide) return;
    if (braked) { const y = Math.round(braked[1]); if (Math.abs(scrollY - y) > 1) scrollTo(0, y); return; }
    if (!gest) return;
    const y = scrollY, l = y > gest.hi[1] ? gest.hi : y < gest.lo[1] ? gest.lo : null;
    if (!l) return;
    gest = null; brake(l);
    scrollTo(0, Math.round(l[1])); settleArmed = false; glideTo(l[0], l[1], true);
  }
  function glideTo(k, y, fromTouch) {
    y = clamp(Math.round(y), 0, maxY());
    settleArmed = false; gest = null; showStep(k);
    if (Math.abs(y - scrollY) < 2) { setGlide(null); arrived(k); return; }
    if (reduced || !M) { setGlide(null); scrollTo(0, y); arrived(k); return; }
    // about 0.5-1.3 s a leg, by the number of frames in it (stop 1 to 2 is the longest walk: about 1.2 s)
    const n = Math.abs(frameAtY(y) - frameAtY(scrollY));
    setGlide({from: scrollY, to: y, k, t: 0, dur: clamp(380 + n * 2.8, 500, 1300) / 1000, out: !!fromTouch});
    dir = y > scrollY ? 1 : -1;
    startProgressive(); planLoads(true);
  }
  // a swipe while the walk is still gliding: the same way walks one stop further (into a room's text: on down the
  // text), the other way turns back. The glide carries on from where it is; nothing restarts.
  function chain(d, dist) {
    const y = scrollY;
    if (!glide) {   // it arrived while the finger was down: a fresh swipe from here
      const z = zoneAt(y), r = z >= 0 ? rest[z] : null;
      if (r && r.room) { const y2 = clamp(y + d * dist * 1.6, r.z0, r.z1); if (Math.abs(y2 - y) > 4) return glideTo(z, y2, true); }
      const l = landing(d, y); if (l) glideTo(l[0], l[1], true);
      return;
    }
    const gd = glide.to > glide.from ? 1 : -1, k = glide.k, r = rest[k];
    if (d === gd) {
      if (r.room) {   // heading into a room: carry on into its text
        const y2 = clamp(glide.to + d * dist * 1.6, r.z0, r.z1);
        if (Math.abs(y2 - glide.to) > 4) return glideTo(k, y2, true);
      }
      const l = landing(d, glide.to); if (l) glideTo(l[0], l[1], true);
    } else {
      const l = landing(d, y); if (l) glideTo(l[0], l[1], true);
    }
  }
  function arrived(k) {
    showStep(k);
    if (M && set) planLoads(true);   // the next leg starts loading as soon as the words are up
    const live = stepper && $('.vh', stepper);
    if (announce && live) {
      const el = stops[k], name = el && (el.querySelector('.pname') || el.querySelector('h1,h2'));
      live.textContent = 'Stop ' + (k + 1) + ' of ' + stops.length + (name ? ': ' + name.textContent.trim() : '');
    }
    announce = false;
  }
  function snapTick(now, dt) {
    guard();
    if (braked && !touch && now - brakeAt > 200) brake(null);   // the fling is over: the finger scrolls again
    if (glide) {
      // slow to a quarter speed while no frame within 2 of the one under the glide has arrived (a stall, then a jump,
      // read as lag; 2 frames of 1200 cannot be seen at walking pace)
      const f = Math.round(frameAtY(scrollY));
      let ok = !set; for (let g = f - 2; !ok && g <= f + 2; g++) ok = g >= 1 && g <= total && !!ready(fileOf(g)[0]);
      glide.t += dt * (ok ? 1 : 0.25);
      const x = clamp(glide.t / glide.dur, 0, 1);
      const e = glide.out ? 1 - Math.pow(1 - x, 3) : (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
      scrollTo(0, Math.round(glide.from + (glide.to - glide.from) * e));
      if (x >= 1) { const k = glide.k; setGlide(null); arrived(k); }
      return;
    }
    // after plain scrolling (a room, a wheel, the keys) comes to rest between stops: walk on to the next stop
    if (swipe && settleArmed && !touch && now - scrolledAt > 160) {
      settleArmed = false; gest = null;
      const y = scrollY, z = zoneAt(y);
      if (z >= 0) {
        // resting in a stop: a room is read where it is; a hold goes onto its rest point (momentum could stop it
        // 60-80 px short or long, with the words half faded)
        if (!rest[z].room && Math.abs(y - rest[z].yF) > 3) glideTo(z, rest[z].yF, true); else showStep(z);
        return;
      }
      // just past the edge of a stop: back onto it; otherwise the very next stop from where the scroll began, in the
      // direction you were going, even if momentum carried the page past it (out of room 6's top in landscape the
      // page could fly past stop 5, and the walk then went on to stop 4: QA round 3)
      // (a hold's edge leads to its rest point, where its words are fully up; a room's edge is where its text is)
      let best = null;
      rest.forEach((r, i) => { for (const e of [r.z0, r.z1]) { const dd = Math.abs(e - y); if (dd < 48 && (!best || dd < best[2])) best = [i, r.room ? e : r.yF, dd]; } });
      const d = y === settleFrom ? scrollDir : Math.sign(y - settleFrom);
      const l = best ? [best[0], best[1]] : landing(d, settleFrom) || landing(d, y) || landing(-d, y);
      if (l) glideTo(l[0], l[1], true);
    }
  }
  function step(d) {   // the pill's Prev / Next: always to the start of the stop
    const y = glide ? glide.to : scrollY;
    const z = zoneAt(y, 8);
    let k = glide ? glide.k : (z >= 0 ? z : pastAt(y));
    if (d < 0 && z < 0 && !glide) k += 1;   // between two stops: Prev is the one behind you
    const t = clamp(k + d, 0, stops.length - 1);
    if (t === k && (glide || z >= 0)) return;
    announce = true; glideTo(t, rest[t].yF, false);
  }
  let stepShown = -1;
  function showStep(k) {
    if (!stepper || k === stepShown) return;
    stepShown = k;
    const n = $('.st-num', stepper);
    if (n) n.textContent = String(k + 1).padStart(2, '0') + ' / ' + String(stops.length).padStart(2, '0');
    const p = $('.st-prev', stepper), nx = $('.st-next', stepper);
    if (p) p.disabled = k <= 0;
    if (nx) nx.disabled = k >= stops.length - 1;
  }
  if (stepper) {
    $('.st-prev', stepper).addEventListener('click', () => step(-1));
    $('.st-next', stepper).addEventListener('click', () => step(1));
    // out of the way while you type in the form (the phone keyboard moves fixed things about) and over the footer
    addEventListener('focusin', (e) => root.classList.toggle('typing', !!(e.target.closest && e.target.closest('input,textarea,select'))));
    addEventListener('focusout', () => root.classList.remove('typing'));
  }
  const stamp = (e) => (e.timeStamp > 0 ? e.timeStamp : performance.now());   // when the finger moved, even if the page was busy
  // the page scrolls by itself (natively) inside a room, the footer, the plan, form fields and the live globe. In a
  // room that holds wherever the finger lands (html.reading lifts the walk's touch-action from the header, the pill
  // and the gaps), so a swipe never skips a room's text because it started on the pill.
  const nativeAt = (t) => !!(t && t.closest && t.closest('.stop.room,.foot,#plan,input,textarea,select,.screen.live'));
  const swipeDir = (dist, v) => (Math.abs(dist) >= 40 || (Math.abs(dist) >= 12 && Math.abs(v) > 0.25) ? Math.sign(dist) : 0);
  addEventListener('touchstart', (e) => {
    if (!swipe) return;
    if (e.touches.length !== 1 || (plan && !plan.hidden)) { touch = null; return; }
    const t = e.touches[0], y = scrollY;
    // while a glide runs the whole page takes no native pan (html.gliding): the finger can only add to the walk
    if (glide) { touch = {chain: true, y0: t.clientY, fired: false, hist: [[stamp(e), t.clientY]]}; return; }
    const z = zoneAt(y), inRoom = z >= 0 && rest[z].room;
    const hi = landing(1, y), lo = landing(-1, y);
    touch = {y0: t.clientY, s0: y, native: inRoom || nativeAt(e.target), moved: false, hi: hi ? hi[1] : maxY(), lo: lo ? lo[1] : 0, hist: [[stamp(e), t.clientY]]};
    gest = touch.native ? {hi: hi || [rest.length - 1, maxY()], lo: lo || [0, 0]} : null;
  }, {passive: true});
  addEventListener('touchmove', (e) => {
    if (!touch || touch.native || e.touches.length !== 1) return;
    const cy = e.touches[0].clientY, dy = touch.y0 - cy;
    touch.hist.push([stamp(e), cy]); if (touch.hist.length > 6) touch.hist.shift();
    if (touch.chain) {   // one stop further as soon as the swipe is long enough, not at the lift
      if (!touch.fired && Math.abs(dy) >= 40) { touch.fired = true; chain(Math.sign(dy), Math.abs(dy)); }
      return;
    }
    if (Math.abs(dy) > 6) touch.moved = true;
    if (touch.moved) scrollTo(0, Math.round(clamp(touch.s0 + dy, touch.lo, touch.hi)));   // the picture follows the finger
  }, {passive: true});
  const touchEnd = () => {
    const t = touch; touch = null;
    if (!t) return;
    if (t.native) { armSettle(t.s0); return; }
    const [t0, y0] = t.hist[0], [t1, y1] = t.hist[t.hist.length - 1];
    if (t.moved || t.fired || Math.abs(t.y0 - y1) > 10) walkSwipeAt = performance.now();
    const dist = t.y0 - y1, v = (y0 - y1) / Math.max(16, t1 - t0);   // px/ms, + = forwards
    if (t.chain) { if (!t.fired) { const d = swipeDir(dist, v); if (d) chain(d, Math.abs(dist)); } return; }   // a tap: the glide goes on
    if (!t.moved) return;   // a tap: buttons and links do their own thing
    const d = swipeDir(dist, v);
    const l = d ? landing(d, t.s0) : null;
    if (l) glideTo(l[0], l[1], true);
    else { const z = zoneAt(t.s0, 8); glideTo(z >= 0 ? z : pastAt(t.s0), t.s0, true); }   // too short: back to where it was
  };
  addEventListener('touchend', touchEnd, {passive: true});
  // A tap just after a quick swipe on the walk. There the page takes the finger (touch-action pan-x), yet Chromium still
  // starts an invisible fling from a quick swipe, and for a second or two the next tap only "stops" that fling: no click
  // follows (QA round 3: 5 of 5 taps on Next lost 0.4 s after a quick swipe). The walk's own parts (the holds, the gaps,
  // the header and the pill) now cancel the finger's moves themselves, so no fling starts at all. Listeners on those
  // parts only, so the rooms and the footer keep fully native, non-blocking scrolling; two fingers (pinch zoom) pass.
  const holdMove = (e) => { if (touch && !touch.native && e.cancelable && e.touches.length === 1) e.preventDefault(); };
  $$('.stop.hold,.gap,.top,.stepper').forEach((el) => el.addEventListener('touchmove', holdMove, {passive: false}));
  // Backstop (a swipe that starts on a room while the walk glides into it): for 2.5 s after a swipe on the walk the
  // page acts on a tap itself: the touch's default is cancelled (so it can never fire twice) and the tapped control is
  // clicked, or a field focused. Taps at other times, and after native scrolling (rooms, the footer), are untouched.
  let walkSwipeAt = -1e9, tapAt = null;
  const TAPPABLE = 'a[href],button,summary,label,input,select,textarea,[role=button],.prod[id],.screen[data-vigie]';
  addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    tapAt = e.touches.length === 1 && t ? {x: t.clientX, y: t.clientY, at: performance.now(), el: e.target} : null;
  }, {passive: true, capture: true});
  addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    if (tapAt && (!t || Math.hypot(t.clientX - tapAt.x, t.clientY - tapAt.y) > 10)) tapAt = null;
  }, {passive: true, capture: true});
  addEventListener('touchend', (e) => {
    const t = tapAt; tapAt = null;
    if (!swipe || !t || e.touches.length || performance.now() - walkSwipeAt > 2500 || performance.now() - t.at > 600) return;
    const el = t.el && t.el.closest && t.el.closest(TAPPABLE);
    if (!el || el.disabled) return;
    // a radio or a tick box is chosen (clicked), not only focused (QA round 4); other fields get the cursor
    const act = () => { if (el.matches('input,select,textarea') && !el.matches('[type=radio],[type=checkbox]')) el.focus(); else el.click(); };
    if (e.cancelable) { e.preventDefault(); act(); return; }
    // the touch could not be cancelled: act only if the browser's own click does not come
    let clicked = false; const seen = () => { clicked = true; };
    el.addEventListener('click', seen, {once: true, capture: true});
    setTimeout(() => { el.removeEventListener('click', seen, {capture: true}); if (!clicked) act(); }, 350);
  }, {passive: false});
  addEventListener('touchcancel', touchEnd, {passive: true});
  addEventListener('scroll', () => { scrolledAt = performance.now(); if (swipe) guard(); }, {passive: true});
  addEventListener('wheel', () => { if (swipe) { gest = null; setGlide(null); armSettle(); } }, {passive: true});
  addEventListener('keydown', (e) => { if (swipe && ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Home', 'End'].includes(e.key)) { gest = null; setGlide(null); armSettle(); } });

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
    if (snap) setGlide(null);
    const y = snap && i >= 0 && rest[i] ? rest[i].yF : i >= 0 && stopRange[i] ? (el.classList.contains('room') ? el.getBoundingClientRect().top + scrollY - 72 : stopRange[i][0] + (stopRange[i][1] - stopRange[i][0]) * 0.35) : el.getBoundingClientRect().top + scrollY;
    scrollTo({top: Math.max(0, y), behavior: 'auto'});
    if (snap && i >= 0) arrived(i);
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
  // iOS shows and hides its address bar as you scroll, which resizes the window by a few percent: in snap mode a
  // height-only change under 15 % re-measures the stops (so a walk still lands on its stop) but keeps the canvas and
  // the frame set as they are (no redraw mid-walk); a glide under way is re-aimed at the same stop
  let lastW = innerWidth, lastH = innerHeight;
  addEventListener('resize', () => {
    const w = innerWidth, h = innerHeight;
    if (snap && snapMQ.matches && w === lastW && Math.abs(h - lastH) < lastH * 0.15) {
      const k = stepShown;
      layout();
      if (glide && !rest[glide.k].room) glide.to = clamp(Math.round(rest[glide.k].yF), 0, maxY());
      // resting on a stop and the page moved under you (the stops grew or shrank): back onto that stop
      else if (!glide && !touch && k >= 0 && rest[k] && !rest[k].room && zoneAt(scrollY) !== k) scrollTo(0, Math.round(rest[k].yF));
      return;
    }
    lastW = w; lastH = h;
    const was = snap; setMode(); if (was !== snap) setGlide(null);
    layout(); resize(); const nv = M && pick(); if (M && nv !== set) { set = nv; imgs.clear(); inflight = 0; indexFiles(); resize(); shown = -1; planLoads(true); }
  });
  addEventListener('load', () => { layout(); setTimeout(() => { warm = true; if (snap && !progressive) planLoads(true); }, 2500); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  ['scroll', 'pointerdown', 'keydown', 'touchstart'].forEach((ev) => addEventListener(ev, startProgressive, {once: true, passive: true}));
  requestAnimationFrame(tick);

  // read-only status for QA scripts (which frame is on screen, which shape, how many frames are decoded)
  window.__nskoWalk = {frame: () => shown, target: () => Math.round(frameAtY(scrollY)), set: () => set && set.dir, decoded: () => [...imgs.values()].filter((v) => typeof v === 'object').length, stops: () => M && M.stops,
    snap: () => snap, gliding: () => !!glide, step: () => Math.max(0, stepShown), rest: () => rest.map((r) => [Math.round(r.yF), Math.round(r.yB)])};
  // tall screens: the portrait walk; phones get its light version ('p', 540 px) when the manifest has one
  function pick() { return innerWidth / innerHeight < 0.8 ? (innerWidth < 760 && M.sets.p ? M.sets.p : M.sets.v) : M.sets.h; }
  if (canvas) fetch(film.dataset.manifest).then((r) => r.json()).then((m) => {
    M = m; total = m.total; set = pick(); indexFiles(); layout(); resize();
    cur = frameAtY(scrollY);
    if (snap) { const z = zoneAt(scrollY); showStep(z >= 0 ? z : pastAt(scrollY)); }
    if (scrollY > vh) startProgressive();   // reloaded part way down: walk from here
    planLoads(true);
    arriveFromHash();
  }).catch(() => { /* the poster frame stays: the page still works without the film */ });
  else arriveFromHash();
})();
