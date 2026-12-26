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
  const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; mark(); stack(); }); };
  const start = () => {
    later();
    setTimeout(later, 600); setTimeout(later, 2000);
    new MutationObserver(later).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'data-rd'] });
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(later);
      for (const s of [...(STACK[key] || []), ...(TOP[key] || []).flat()]) { const el = document.querySelector(s); if (el) ro.observe(el); }
    }
    addEventListener('resize', later);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
