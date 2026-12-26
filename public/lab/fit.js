// NSKO Lab demos: phone layout and contrast, on top of /lab/readable.js. Written by scripts/v5_lab.py.
//   - phones: the boxes at the bottom of a demo (footer, notice, buttons, panel) are stacked in order, 8px apart,
//     so the larger text never makes one cover another;
//   - every Credits link and Simulated data chip sits on solid Obsidian, so it reads on light scenes too.
// Film capture (?record=1) is left exactly as designed.
(() => {
  'use strict';
  if (/[?&]record=1/.test(location.search)) return;
  const root = document.documentElement;
  root.dataset.live = '';
  const key = root.dataset.lab;
  // bottom first; each box sits 8px above the one before it
  const STACK = {
    build: ['.foot', '.cta', '.stats'],
    circuit: ['.foot', '#notice', '#panel'],
    orbit: ['.foot', '.action', '#team'],
    pulse: ['.foot', '#panel'],
    factory: ['#cta', '#stats'],
    scan: ['#stats'],
  };
  // [box, what sits 8px under it]: the message line and the toast both go under the status bar
  const TOP = {
    orbit: [['.status', '#toast'], ['.status', '.log']],
  };
  const GAP = 8;
  const phone = () => innerWidth <= 600 || matchMedia('(orientation: portrait)').matches;
  const shown = (el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
  // only boxes placed at a fixed distance from the bottom; boxes already in normal flow (readable.css) are left alone
  const placed = (el) => /^(absolute|fixed)$/.test(getComputedStyle(el).position);
  function stack() {
    const list = (STACK[key] || []).map((s) => document.querySelector(s)).filter(Boolean);
    if (!phone()) for (const [, s] of TOP[key] || []) { const el = document.querySelector(s); if (el && el.dataset.fitTop != null) { el.style.removeProperty('top'); delete el.dataset.fitTop; } }
    if (!phone()) { for (const el of list) if (el.dataset.fitStack != null) { el.style.removeProperty('bottom'); el.style.removeProperty('top'); delete el.dataset.fitStack; } return; }
    let prev = null;
    for (const el of list) {
      if (!shown(el)) continue;
      if (!placed(el) && el.dataset.fitStack != null) { el.style.removeProperty('bottom'); el.style.removeProperty('top'); delete el.dataset.fitStack; }
      if (prev && placed(el)) {
        const box = el.offsetParent ? el.offsetParent.getBoundingClientRect() : { bottom: innerHeight };
        const want = Math.round(box.bottom - prev.getBoundingClientRect().top + GAP);
        if (Math.abs(parseFloat(getComputedStyle(el).bottom) - want) > 0.5) {
          el.style.setProperty('bottom', want + 'px', 'important');
          el.style.setProperty('top', 'auto', 'important');
          el.dataset.fitStack = '';
        }
      }
      prev = el;
    }
    for (const [a, b] of TOP[key] || []) {
      const top = document.querySelector(a), el = document.querySelector(b);
      if (!top || !el || !shown(top) || !placed(el)) continue;
      const box = el.offsetParent ? el.offsetParent.getBoundingClientRect() : { top: 0 };
      const want = Math.round(top.getBoundingClientRect().bottom - box.top + GAP);
      if (Math.abs(parseFloat(getComputedStyle(el).top) - want) > 0.5) { el.style.setProperty('top', want + 'px', 'important'); el.dataset.fitTop = ''; }
    }
  }
  // Orbit, short phones: the lowest map targets fell under the rover card. The map and its labels move up together
  // (never into the status bar) until every target and its ring clear the card by 8px. Taps still land right: the
  // app reads the canvas position from getBoundingClientRect.
  // Worked out once per screen size (so the map never jumps while the rovers drive), then kept.
  let lift = 0, liftFor = '', liftSeen = null;
  function liftMap() {
    if (key !== 'orbit') return;
    const gl = document.getElementById('gl'), layer = document.getElementById('labels');
    const card = document.querySelector('.team'), bar = document.querySelector('.status'), log = document.querySelector('.log');
    if (!gl || !layer || !card || !bar) return;
    // worked out again only if the screen or the card's height changes (the card keeps three lines from the start)
    const size = innerWidth + 'x' + innerHeight + ':' + Math.round(card.getBoundingClientRect().height / 8);
    if (liftFor === size) return;
    let want = 0;
    if (phone() && shown(card)) {
      const objs = [...layer.querySelectorAll('.lbl.obj')].filter((e) => e.getBoundingClientRect().height > 0);
      const all = [...layer.querySelectorAll('.lbl')].filter((e) => e.getBoundingClientRect().height > 0 && getComputedStyle(e).opacity !== '0');
      // before the camera is set the labels sit off the screen: wait for real positions
      const placedOk = all.length && all.every((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + lift * 2; });
      if (objs.length && placedOk) {
        // positions as if not lifted; the target ring sits about 12px under its label
        const low = Math.max(...objs.map((e) => e.getBoundingClientRect().bottom)) + lift + 12;
        const high = Math.min(...all.map((e) => e.getBoundingClientRect().top)) + lift;
        const need = low - (card.getBoundingClientRect().top - GAP);
        // never into the status bar or the message line under it
        const logLow = log && shown(log) && log.textContent.trim() ? log.getBoundingClientRect().bottom : 0;
        const room = high - (Math.max(bar.getBoundingClientRect().bottom, logLow) + GAP);
        want = Math.max(0, Math.min(Math.ceil(need + 4), Math.floor(room)));
        // kept once readings 0.6 s apart agree (labels settle as the fonts load and readable.js resizes them)
        const now = performance.now();
        if (!liftSeen || liftSeen.size !== size || Math.abs(liftSeen.want - want) > 2) { liftSeen = { size, want, t: now }; return; }
        if (now - liftSeen.t < 600) return;
        want = Math.max(want, liftSeen.want);
        liftFor = size;
      }
    }
    if (Math.abs(want - lift) < 2) return;
    lift = want;
    // the canvas grows upwards by twice the lift and the app re-frames the map in it (its own resize handler), so
    // the map sits higher by the lift with nothing stretched and no gap at the foot; the labels layer follows
    if (lift) {
      gl.style.setProperty('top', -2 * lift + 'px');
      gl.style.setProperty('height', `calc(100% + ${2 * lift}px)`);
      layer.style.setProperty('translate', `0 ${-2 * lift}px`);
    } else for (const [el, p] of [[gl, 'top'], [gl, 'height'], [layer, 'translate']]) el.style.removeProperty(p);
    dispatchEvent(new Event('resize'));
  }
  // Orbit: the rover letters (A, B, C) drive across the map, and during a run they sat on the target names and the
  // shared hazard. A letter that would cover another label (or a panel) moves just beside what is in its way, nearest
  // side first; only when no side is free does it hide until one is. Checked every frame (a few rectangles), and
  // again straight after the app moves a label (a MutationObserver runs before the frame is painted), so a letter
  // never sits on a name or a card for even one frame; a 4px margin covers how far a rover drives in a frame.
  const roverAt = new WeakMap();
  function rovers() {
    const layer = document.getElementById('labels');
    if (!layer) return;
    const all = [...layer.querySelectorAll('.lbl')];
    const block = all.filter((e) => !e.classList.contains('rover') && getComputedStyle(e).opacity !== '0')
      .map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    for (const s of ['.team', '.status', '.log', '.action', '.foot', '.toast.on']) {
      const el = document.querySelector(s);
      if (el && shown(el) && el.textContent.trim() && getComputedStyle(el).opacity !== '0') block.push(el.getBoundingClientRect());
    }
    const hit = (r, pad) => block.find((q) => r.left < q.right + pad && r.right > q.left - pad && r.top < q.bottom + pad && r.bottom > q.top - pad);
    for (const el of all.filter((e) => e.classList.contains('rover'))) {
      const st = roverAt.get(el) || { dx: 0, dy: 0, hide: false };
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const w = r.width, h = r.height, bx = r.left - st.dx, by = r.top - st.dy;
      const at = (x, y) => ({ left: bx + x, right: bx + x + w, top: by + y, bottom: by + y + h });
      const moved = st.dx || st.dy || st.hide;
      let { dx, dy, hide } = st;
      const inWay = hit(at(0, 0), moved ? 8 : 4);
      if (!inWay) { dx = 0; dy = 0; hide = false; }                 // the drawn place is (clearly) free again
      else if (hide || hit(at(dx, dy), 2)) {                         // where it sits is taken: find the nearest free side
        const q = inWay;
        const sides = [[q.left - 7 - (bx + w), 0], [q.right + 7 - bx, 0], [0, q.top - 7 - (by + h)], [0, q.bottom + 7 - by]]
          .sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1]));
        const ok = sides.find(([x, y]) => { const c = at(x, y); return !hit(c, 5) && c.left >= 0 && c.right <= innerWidth && c.top >= 0 && c.bottom <= innerHeight; });
        if (ok) { [dx, dy] = ok.map(Math.round); hide = false; } else hide = true;
      }
      if (dx !== st.dx || dy !== st.dy || hide !== st.hide) {
        if (dx || dy) el.style.setProperty('translate', `${dx}px ${dy}px`); else el.style.removeProperty('translate');
        if (hide) el.dataset.fitHide = ''; else delete el.dataset.fitHide;
        roverAt.set(el, { dx, dy, hide });
      }
      if (!hide) block.push(at(dx, dy));
    }
  }
  const CHIP = /^(simulated data|simulation only|research demo|concept|saved example run|sample designs made by nsko)$/i;
  const INDIALOG = '[role="dialog"], dialog, .sheet, .overlay-panel, .credits, #credits, .card';
  function mark() {
    for (const el of document.body.querySelectorAll('span, a, button, div, p, li')) {
      if (el.children.length || el.closest(INDIALOG)) continue;
      const t = el.textContent.replace(/\s+/g, ' ').trim();
      if (t === 'Credits') el.classList.add('fit-credits');
      else if (CHIP.test(t)) {
        const bg = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
        if (bg && bg.length === 4 && +bg[3] > 0) el.classList.add('fit-chip');   // a translucent pill: make it solid
      }
    }
  }
  let queued = false;
  const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; mark(); stack(); liftMap(); }); };
  const start = () => {
    later();
    setTimeout(later, 600); setTimeout(later, 2000);
    if (key === 'orbit') {
      setInterval(liftMap, 300);   // the map labels move with the camera, not the DOM (cheap once kept)
      const tick = () => { if (!document.hidden) rovers(); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      const layer = document.getElementById('labels');
      if (layer) new MutationObserver(rovers).observe(layer, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
    }
    new MutationObserver(later).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'data-rd'] });
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(later);
      for (const s of [...(STACK[key] || []), ...(TOP[key] || []).flat()]) { const el = document.querySelector(s); if (el) ro.observe(el); }
    }
    addEventListener('resize', later);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
