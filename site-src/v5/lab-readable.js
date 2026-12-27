// NSKO Lab demos: Ernest's readability rule, applied to every demo on the site (scripts/v5_lab.py adds this file).
// Each demo was designed at a fixed size and its type shrinks with the window, so on a phone it fell to 8-11px.
// This keeps every piece of text at a readable size and contrast, whatever the window:
//   - body text, buttons, inputs and notices (Simulated data, Concept, Credits, safety lines): at least 16px;
//   - short labels (a few words in capitals or spaced letters): at least 14px;
//   - line height at least 1.4; weight at least 400;
//   - the demos are light on the site (scripts/v5_lab.py, the light look): text under 4.5:1 on its light backing is
//     set in Graphite (#1A1C20); light text under 4.5:1 on a dark backing (a dark button) is set in Spectral;
//   - text that sits straight on the 3D picture gets a solid white backing so it never fights the scene.
// It only ever makes text larger or clearer, never smaller. Film capture (?record=1) is left exactly as designed.
(() => {
  'use strict';
  if (/[?&]record=1/.test(location.search)) return;
  const NOTICE = /simulat|concept|credit|licen|safety|must check|person must|research demo|saved example|not for sale|example run/i;
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CANVAS', 'SVG', 'PATH', 'IMG', 'VIDEO', 'IFRAME', 'BR', 'HR', 'OPTION']);
  const CONTROL = new Set(['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY', 'LABEL']);
  // the rules live in /lab/readable.css (the demos' CSP allows no inline styles)

  const ownText = (el) => {
    let s = '';
    for (const n of el.childNodes) if (n.nodeType === 3) s += n.nodeValue;
    return s.replace(/\s+/g, ' ').trim();
  };
  const rgb = (c) => { const m = c.match(/[\d.]+/g); return m ? m.map(Number) : [0, 0, 0, 1]; };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
  const WHITE = [255, 255, 255];
  // the nearest background behind an element: [rgba, element]; null when nothing opaque until the page
  function backing(el) {
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const bg = rgb(getComputedStyle(e).backgroundColor);
      if ((bg[3] === undefined ? 1 : bg[3]) >= 0.6) return {bg, el: e};
    }
    return null;
  }
  let canvases = [];
  const overScene = (r) => canvases.some((c) => { const q = c.getBoundingClientRect(); return q.width > 80 && r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top; });

  // chart and map labels drawn in SVG: their size depends on the drawing's scale, so measure what is on screen
  function fixSvgText(el) {
    const txt = el.textContent.trim();
    if (!txt || el._rd === txt || (el.tagName === 'tspan' && el.parentNode.closest('text'))) return;
    const m = el.getScreenCTM && el.getScreenCTM();
    if (!m) return;
    const sc = Math.hypot(m.a, m.b), fs = parseFloat(getComputedStyle(el).fontSize);
    if (!sc || !fs) return;
    el._rd = txt;
    if (fs * sc < 13.75) el.style.setProperty('font-size', (14 / sc).toFixed(2) + 'px', 'important');   // CSSOM: allowed by the CSP
  }
  function fix(el) {
    if (el.tagName === 'text' || el.tagName === 'tspan') return fixSvgText(el);
    if (SKIP.has(el.tagName) || el.closest('svg')) return;
    const txt = CONTROL.has(el.tagName) ? (el.value || ownText(el) || el.placeholder || '') : ownText(el);
    if (!txt || el._rd === txt) return;   // already checked with this text
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;   // checked again once it shows
    el._rd = txt;
    const fs = parseFloat(cs.fontSize);
    const label = txt.length <= 24 && !NOTICE.test(txt) && !CONTROL.has(el.tagName) &&
      (cs.textTransform === 'uppercase' || parseFloat(cs.letterSpacing) >= fs * 0.05 || /^[\d\s.,:%/+\-–·×°]+[a-z%°]{0,4}$/i.test(txt));
    const floor = label ? 14 : 16;
    if (fs < floor - 0.25 && el.dataset.rd !== String(floor)) el.dataset.rd = String(floor);
    const lh = parseFloat(cs.lineHeight);
    if (!label && txt.length > 40 && lh && lh / Math.max(fs, floor) < 1.4) el.dataset.rdLh = '';
    if (parseInt(cs.fontWeight, 10) < 400) el.dataset.rdW = '';
    // contrast: light demos, dark text. Darken dim text; back text that sits on the 3D scene in white.
    const col = rgb(cs.color), b = backing(el);
    if (b) {
      if (ratio(col, b.bg) < 4.5) { if (lum(b.bg) > 0.3) el.dataset.rdC = ''; else el.dataset.rdCl = ''; }
    } else {
      if (ratio(col, WHITE) < 4.5) el.dataset.rdC = '';
      if (overScene(el.getBoundingClientRect())) { el.dataset.rdBg = ''; if (parseFloat(cs.paddingLeft) >= 4) el.dataset.rdPad = ''; }
    }
  }
  function scan() {
    canvases = [...document.querySelectorAll('canvas')];
    for (const el of document.body.querySelectorAll('*')) fix(el);
  }
  let queued = false;
  const later = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; requestAnimationFrame(scan); }, 250); };
  const start = () => {
    scan();
    new MutationObserver(later).observe(document.body, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class', 'open']});
    addEventListener('resize', later);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
