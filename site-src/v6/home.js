/* NSKO Solutions v6 "street": the homepage (built to /js/v6-home.<hash>.js by site-src/v6/build_v6.py).
   The menu sheet and the ad players are the shared /js/v6-site.<hash>.js (site-src/v6/site.js).
   One clock drives everything: render(t, scrollY). Live: t = seconds since load (requestAnimationFrame).
   ?capture=1: t = window.__t, set by the recorder; window.__seek(t[, scrollY]) seeks every <video>, renders and
   resolves. No CSS animation runs on its own in capture mode, and every random number comes from a seeded PRNG. */
(() => {
  'use strict';
  const D = document, W = window, HTML = D.documentElement;
  const Q = new URLSearchParams(location.search);
  const CAP = Q.get('capture') === '1';
  // old v5 homepage addresses (v6 QA fix round 1): the walk's stops live on /warehouse/ now. #floor and #build are
  // ids on this page (the hero, "What we build"); #vigie, #lab and #start never moved.
  // old homepage anchors that now live elsewhere. #lagune is back on the homepage (NSKO Lagune, 31 Dec 2026); NSKO
  // Nightjar is retired, so its old link opens the warehouse
  const MOVED = { door: '/warehouse/#door', nightjar: '/warehouse/' };
  const moved = () => { const to = MOVED[location.hash.slice(1)]; if (to) { location.replace(to); return true; } return false; };
  W.addEventListener('hashchange', moved);
  if (!CAP && moved()) return;
  const RM = !CAP && W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  HTML.classList.add(CAP ? 'is-capture' : 'is-live');
  if (RM) HTML.classList.add('is-rm');
  const GEO = JSON.parse(D.getElementById('v6-geo').textContent);
  const $ = (s, r = D) => r.querySelector(s);
  const $$ = (s, r = D) => Array.from(r.querySelectorAll(s));
  // capture: a <video> is not painted in step with a seek, so each one is shown through a canvas (same classes) that
  // gets the seeked frame drawn into it; the video element itself stays hidden and only decodes
  const frameOf = new Map();
  if (CAP) $$('video[data-src]').forEach((v) => {
    const c = D.createElement('canvas');
    c.className = v.className; c.setAttribute('aria-hidden', 'true'); c.width = 16; c.height = 9;
    v.after(c); v.hidden = true; frameOf.set(v, c);
  });
  const drawFrame = (v) => {
    const c = frameOf.get(v);
    if (!c || !v.videoWidth) return;
    if (c.width !== v.videoWidth || c.height !== v.videoHeight) { c.width = v.videoWidth; c.height = v.videoHeight; }
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  };

  /* ---------------------------------------------------------------- maths */
  const cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const eo3 = (t) => 1 - Math.pow(1 - cl(t), 3);
  const eo4 = (t) => 1 - Math.pow(1 - cl(t), 4);
  const eio = (t) => { t = cl(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const sm = (t) => { t = cl(t); return t * t * (3 - 2 * t); };
  const backOut = (x, s = 0.9) => { x = cl(x); return 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2); };
  const prng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const f3 = (x) => Math.round(x * 1000) / 1000;
  // capture: 2D transforms only, so nothing is moved as a pre-rastered GPU layer (identical pixels whatever came before)
  const T2 = /translate3d\(([^,]+),([^,]+),0\)/g;
  const css = (el, p, v) => {
    if (CAP && p === 'transform') v = v.replace(T2, 'translate($1,$2)');
    const c = el.__c || (el.__c = {}); if (c[p] === v) return; c[p] = v;
    if (p[0] === '-') el.style.setProperty(p, v); else el.style[p] = v;
  };

  /* ---------------------------------------------------------------- clock */
  W.__t = 0;
  const T0 = performance.now();
  const clock = () => (CAP ? (+W.__t || 0) : (performance.now() - T0) / 1000);

  /* ---------------------------------------------------------------- layout cache */
  let vw = 0, vh = 0, phone = false;
  const pageTop = (el) => el.getBoundingClientRect().top + W.scrollY;

  /* ---------------------------------------------------------------- header + menu */
  // QA fix 1: the bar is clear only at the very top (the hero type sits below it there) and solid after 48 px of
  // scroll, so the big type never slides under the logo and the Menu pill
  const hdr = $('#hdr');
  const rHeader = (t, sy) => css(hdr, '--hdr-a', String(f3(cl(sy / 48))));

  /* ---------------------------------------------------------------- grain */
  const grain = $('.grain');
  const rGrain = (t) => {
    const step = RM ? 0 : Math.floor(t * 12);
    if (grain.__s === step) return; grain.__s = step;
    const r = prng(step * 7919 + 13);
    css(grain, 'transform', `translate3d(${Math.floor(r() * 240)}px,${Math.floor(r() * 240)}px,0)`);
  };

  /* ---------------------------------------------------------------- 01 hero */
  const hero = $('#hero');
  const typeSolid = $('.hero-type:not(.hero-type--ol)', hero), typeOl = $('.hero-type--ol', hero);
  const lineS = $$('.ln > span', typeSolid), lineO = $$('.ln > span', typeOl);
  const drone = $('#hero-drone'), droneIn = $('.hd-in', drone), eye = $('.hd-eye', drone);
  const pipeSvg = $('.hd-pipe', drone);
  const pipes = ['in', 'mid', 'out', 'run', 'run2'].reduce((o, k) => { o[k] = $('.pp-' + k, pipeSvg); return o; }, {});
  const tags = $$('.hero-tags .tag', hero);
  const side = $('.hero-side', hero);
  const badgeSpin = $('.b-spin', hero), badge = $('#badge');
  const H = { dr: null, ol: null, len: {} };
  for (const k in pipes) pipes[k].setAttribute('pathLength', '1');
  const measureHero = () => {
    css(droneIn, 'transform', 'none'); css(typeOl, 'transform', 'none');
    const hb = hero.getBoundingClientRect(), db = drone.getBoundingClientRect(), ob = typeOl.getBoundingClientRect();
    H.dr = { x: db.left - hb.left, y: db.top - hb.top, w: db.width, h: db.height };
    H.ol = { x: ob.left - hb.left, y: ob.top - hb.top };
    H.s = db.width / GEO.hero.w;                           // screen px per traced px
    for (const k of ['in', 'mid', 'out', 'run', 'run2']) H.len[k] = pipes[k].getTotalLength() * H.s;
    const sw = { in: 1.3, mid: 1, out: 1, run: 2.2, run2: 1.6 };
    for (const k in sw) pipes[k].setAttribute('stroke-width', String(f3(sw[k] / H.s)));
    // dotted outer line: 2 px dots every 11 px of screen
    pipes.out.setAttribute('stroke-dasharray', `${f3(2 / H.len.out)} ${f3(9 / H.len.out)}`);
    const hi = $('.hd-img', drone);
    css(typeOl, '--olmask', `url(${(hi && hi.currentSrc) || '/media/v6/hero-drone-2400.webp'})`);
    H.ready = true;
  };
  const rHero = (t, sy) => {
    if (!H.ready || sy > vh * 1.2) return;
    const hp = cl(sy / vh);
    const tt = RM ? 99 : t;
    // type: lines rise out of their own clip; then drift up with the scroll
    for (let i = 0; i < 2; i++) {
      const y = (1 - eo4((tt - 0.05 - 0.13 * i) / 0.95)) * 108;
      const v = `translate3d(0,${f3(y)}%,0)`;
      css(lineS[i], 'transform', v); css(lineO[i], 'transform', v);
    }
    const ty = -sy * 0.18;
    css(typeSolid, 'transform', `translate3d(0,${f3(ty)}px,0)`);
    css(typeOl, 'transform', `translate3d(0,${f3(ty)}px,0)`);
    // drone: slides in, floats, drops away with the scroll
    const din = eo4((tt - 0.25) / 1.7);
    const fl = RM ? 0 : Math.sin(t * 0.85) * 7 + Math.sin(t * 0.37) * 3;
    const dx = (1 - din) * vw * 0.09;
    const dy = fl + sy * 0.34;
    const sc = lerp(1.05, 1, din) * (1 + hp * 0.08);
    const rot = (RM ? 0 : Math.sin(t * 0.5) * 0.35) - hp * 2.2;
    css(droneIn, 'transform', `translate3d(${f3(dx)}px,${f3(dy)}px,0) rotate(${f3(rot)}deg) scale(${f3(sc)})`);
    css(droneIn, 'opacity', String(f3(cl((tt - 0.25) / 0.8))));
    // outline type only where the drone is: mask follows the drone box
    const w = H.dr.w * sc, h = H.dr.h * sc;
    const cx = H.dr.x + H.dr.w / 2 + dx, cy = H.dr.y + H.dr.h / 2 + dy;
    css(typeOl, '-webkit-mask-size', `${f3(w)}px ${f3(h)}px`); css(typeOl, 'mask-size', `${f3(w)}px ${f3(h)}px`);
    const mp = `${f3(cx - w / 2 - H.ol.x)}px ${f3(cy - h / 2 - H.ol.y - ty)}px`;
    css(typeOl, '-webkit-mask-position', mp); css(typeOl, 'mask-position', mp);
    css(typeOl, 'opacity', String(f3(cl((tt - 1.1) / 0.8))));
    // contour piping: drawn on, then a white flare runs along it like reflective trim
    const dIn = eio((tt - 0.7) / 1.9), dMid = eio((tt - 0.95) / 1.9), dOut = cl((tt - 1.5) / 1.2);
    css(pipes.in, 'stroke-dasharray', '1 1'); css(pipes.in, 'stroke-dashoffset', String(f3(1 - dIn)));
    css(pipes.mid, 'stroke-dasharray', '1 1'); css(pipes.mid, 'stroke-dashoffset', String(f3(1 - dMid)));
    css(pipes.out, 'opacity', String(f3(0.16 * dOut)));
    const run = cl((tt - 2.5) / 0.6);
    const seg = 90 / H.len.mid;
    css(pipes.run, 'stroke-dasharray', `${f3(seg)} ${f3(1 - seg)}`);
    css(pipes.run, 'stroke-dashoffset', String(f3(-(((t - 2.5) * 0.085) % 1 + 1) % 1)));
    css(pipes.run, 'opacity', String(f3(0.95 * run)));
    const seg2 = 60 / H.len.run2;
    css(pipes.run2, 'stroke-dasharray', `${f3(seg2)} ${f3(1 - seg2)}`);
    css(pipes.run2, 'stroke-dashoffset', String(f3(((t - 2.5) * 0.05) % 1 + 0.4)));
    css(pipes.run2, 'opacity', String(f3(0.55 * run)));
    css(eye, 'opacity', String(f3(cl((tt - 1.2) / 0.3) * (0.55 + 0.45 * (0.5 + 0.5 * Math.cos(t * 2.6))))));
    // tags type on (mono), lede and badge fade up
    tags.forEach((el, i) => {
      const full = el.dataset.type;
      const n = Math.max(0, Math.min(full.length, Math.floor((tt - 1.05 - 0.28 * i) * 38)));
      const s = full.slice(0, n) + (n > 0 && n < full.length ? '_' : '');
      if (el.__t !== s) { el.__t = s; el.textContent = s; }
    });
    const so = eo3((tt - 1.6) / 0.8);
    css(side, 'opacity', String(f3(so))); css(side, 'transform', `translate3d(0,${f3((1 - so) * 16)}px,0)`);
    css(badge, 'opacity', String(f3(eo3((tt - 1.4) / 0.8))));
    badgeSpin.setAttribute('transform', `rotate(${f3(RM ? 0 : t * 14)} 100 100)`);
  };

  /* ---------------------------------------------------------------- marquees */
  const mqs = $$('.marquee').map((el) => ({ el, tr: $('.mq-track', el), seq: $('.mq-seq', el), sp: +el.dataset.speed || 60, w: 0, top: 0, h: 0 }));
  const measureMq = () => mqs.forEach((m) => { m.w = m.seq.offsetWidth; m.top = pageTop(m.el); m.h = m.el.offsetHeight; });
  const rMq = (t, sy) => mqs.forEach((m) => {
    if (!m.w || m.top > sy + vh + 50 || m.top + m.h < sy - 50) return;
    const x = RM ? 0 : (t * m.sp) % m.w;
    css(m.tr, 'transform', `translate3d(${f3(-x)}px,0,0)`);
  });

  /* ---------------------------------------------------------------- reveals (pure functions of scroll) */
  // an element inside [data-rv-root] (a full-screen panel) reveals with its panel, not with its own position,
  // so copy at the foot of a 100vh panel is complete once the panel is on screen
  const rvs = $$('[data-rv]').map((el) => ({ el, k: el.dataset.rv, top: 0, h: 0, root: el.closest('[data-rv-root]'), inner: el.dataset.rv === 'slide' ? el.firstElementChild : el.dataset.rv === 'clip' ? $('.lk-img', el) : null, media: el.dataset.rv === 'clip' ? $('.lk-img > img, .lk-img > video:not([hidden]), .lk-img > canvas', el) : null }));
  const measureRv = () => {
    const idx = new Map();
    rvs.forEach((r) => {
      css(r.el, 'transform', 'none');
      const b = r.el.getBoundingClientRect(); r.top = b.top + W.scrollY; r.h = b.height;
      if (r.root) {
        const n = idx.get(r.root) || 0; idx.set(r.root, n + 1);
        r.vtop = pageTop(r.root) + vh * (0.35 + 0.05 * n);
      } else r.vtop = r.top;
    });
  };
  const rRv = (t, sy) => rvs.forEach((r) => {
    if (r.top - sy > vh * 1.4 || r.top + r.h - sy < -vh * 0.6) return;
    const top = r.vtop - sy;
    const p = RM ? 1 : eo3((vh * 0.94 - top) / (vh * 0.3));
    if (r.k === 'up' || r.k === 'tile') {
      css(r.el, 'opacity', String(f3(p)));
      css(r.el, 'transform', `translate3d(0,${f3((1 - p) * (r.k === 'tile' ? 60 : 30))}px,0)`);
    } else if (r.k === 'slide') {
      const q = RM ? 1 : eo4((vh * 0.96 - top) / (vh * 0.34));
      css(r.inner, 'transform', `translate3d(0,${f3((1 - q) * 105)}%,0)`);
    } else if (r.k === 'clip') {
      const q = RM ? 1 : eo3((vh * 0.98 - top) / (vh * 0.5));
      css(r.inner, 'clip-path', `inset(${f3((1 - q) * 100)}% 0 0 0)`);
      // parallax inside the frame
      const c = (r.top - sy + r.h / 2 - vh / 2) / (vh / 2 + r.h / 2);
      if (r.media && !RM) css(r.media, 'transform', `translate3d(0,${f3(-7.6 + cl(c, -1, 1) * 7)}%,0)`);
      else if (r.media) css(r.media, 'transform', 'translate3d(0,-7.6%,0)');
    }
  });

  /* ---------------------------------------------------------------- 02 the drop (break-apart) */
  const drop = $('#drop'), dpin = $('.drop-pin', drop), stage = $('#drop-stage'), cv = $('#drop-canvas');
  const ctx = cv.getContext('2d');
  const dlines = $('#drop-lines'), dmarks = $('#drop-labels'), specs = $$('#drop-specs li'), meter = $('#drop-meter');
  const dcopy = $('.drop-copy', drop), bgword = $('.drop-bgword', drop);
  const DG = GEO.drop;
  const layers = DG.layers.map((L) => Object.assign({}, L, { img: new Image() }));
  const yc = layers.reduce((a, L) => a + L.cy, 0) / layers.length;
  const imgLoads = layers.map((L) => new Promise((res) => { L.img.onload = L.img.onerror = () => { DR.lastKey = ''; res(); }; L.img.decoding = 'async'; L.img.src = '/media/v6/' + L.src; }));
  // callout order on screen = spec order (shell, computer, lift, payload, headset camera)
  const calls = DG.callouts;
  const DR = { top: 0, h: 0, sw: 0, sh: 0, sx: 0, sy: 0, li: [], lastKey: '' };
  const NS = 'http://www.w3.org/2000/svg';
  const cpaths = calls.map(() => { const p = D.createElementNS(NS, 'path'); p.setAttribute('pathLength', '1'); p.setAttribute('fill', 'none'); dlines.appendChild(p); return p; });
  const cdots = calls.map(() => { const c = D.createElementNS(NS, 'circle'); c.setAttribute('r', '4.5'); dlines.appendChild(c); return c; });
  const cdotsIn = calls.map(() => { const c = D.createElementNS(NS, 'circle'); c.setAttribute('r', '1.8'); c.setAttribute('class', 'dot-in'); dlines.appendChild(c); return c; });
  const cmarks = calls.map((c, i) => { const d = D.createElement('div'); d.className = 'dl'; d.appendChild(D.createElement('i')); const n = D.createElement('span'); n.className = 'n'; n.textContent = '0' + (i + 1); d.appendChild(n); dmarks.appendChild(d); return d; });
  const measureDrop = () => {
    DR.top = pageTop(drop); DR.h = drop.offsetHeight;
    const pb = dpin.getBoundingClientRect(), sb = stage.getBoundingClientRect();
    DR.sx = sb.left - pb.left; DR.sy = sb.top - pb.top; DR.sw = sb.width; DR.sh = sb.height;
    const dpr = Math.min(W.devicePixelRatio || 1, 2);
    cv.width = Math.round(DR.sw * dpr); cv.height = Math.round(DR.sh * dpr); DR.dpr = dpr;
    // the part of the plate to show (parts span x 558-1477, y 168-1020 in plate px)
    const VB = phone ? { x: 520, y: 150, w: 1010, h: 900 } : { x: 520, y: 140, w: 1000, h: 920 };
    DR.s = Math.min(DR.sw / VB.w, DR.sh / VB.h);
    DR.ox = (DR.sw - VB.w * DR.s) / 2 - VB.x * DR.s;
    DR.oy = (DR.sh - VB.h * DR.s) / 2 - VB.y * DR.s;
    DR.li = specs.map((li) => { const b = li.getBoundingClientRect(); return { x: b.left - pb.left, y: b.top - pb.top, w: b.width, h: b.height }; });
    dlines.setAttribute('viewBox', `0 0 ${Math.round(pb.width)} ${Math.round(pb.height)}`);
    DR.lastKey = '';
  };
  const dropC = (p, l) => 1 - backOut(sm((p - 0.07 - 0.032 * l) / 0.3));
  const callP = (i) => 0.4 + 0.075 * i;
  const rDrop = (t, sy) => {
    if (!DR.h) return;
    const top = DR.top - sy;
    if (top > vh || top + DR.h < 0) return;
    const p = RM ? 1 : cl((sy - DR.top) / (DR.h - vh));
    const enter = RM ? 1 : eo3(1 - top / vh);              // 0 when the section is a screen below, 1 when pinned
    css(dcopy, 'opacity', String(f3(cl(enter * 1.3 - 0.2))));
    css(dcopy, 'transform', `translate3d(0,${f3((1 - enter) * 50)}px,0)`);
    css(bgword, 'transform', `translate3d(${f3(-p * vw * 0.18)}px,0,0)`);
    // canvas
    const fl = RM ? 0 : Math.sin(t * 0.8) * 4;
    const push = 1 + 0.085 * sm(p);
    const apart = RM ? 0 : cl((p - 0.3) / 0.15);
    const key = `${f3(p)}|${f3(fl)}|${DR.sw}|${f3(t)}`;
    const offs = layers.map((L, l) => (yc - L.cy) * dropC(p, l) + apart * 5 * Math.sin(t * 1.25 + l * 1.9));
    const s = DR.s * push, cxS = DR.sw / 2, cyS = DR.sh / 2;
    const ox = cxS + (DR.ox - cxS) * push, oy = cyS + (DR.oy - cyS) * push + fl;
    if (key !== DR.lastKey) {
      DR.lastKey = key;
      const d = DR.dpr;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.setTransform(s * d, 0, 0, s * d, ox * d, oy * d);
      ctx.imageSmoothingQuality = 'high';
      const L0 = layers[0], off0 = offs[0];
      const e = L0.edge, x0 = e[0][0], x1 = e[e.length - 1][0];
      const clip = new Path2D();
      clip.rect(-6000, -6000, x0 + 6000, 14000);
      clip.rect(x1, -6000, 9000, 14000);
      clip.moveTo(x0, 8000);
      for (let i = 0; i < e.length; i++) clip.lineTo(e[i][0], (e[i][1] == null ? L0.y : e[i][1]) + off0 + 1.5);
      clip.lineTo(x1, 8000); clip.closePath();
      for (let l = layers.length - 1; l >= 1; l--) {
        const L = layers[l];
        ctx.save(); ctx.clip(clip);
        ctx.drawImage(L.img, L.x, L.y + offs[l], L.w, L.h);
        ctx.restore();
      }
      ctx.drawImage(L0.img, L0.x, L0.y + off0, L0.w, L0.h);
    }
    // callouts: desktop = elbow lines to the spec column; phone = numbered marks on the parts
    const partsR = DR.sx + ox + 1490 * s;
    calls.forEach((c, i) => {
      const ax = DR.sx + ox + c.x * s, ay = DR.sy + oy + (c.y + offs[c.layer]) * s;
      const q = RM ? 1 : cl((p - callP(i)) / 0.06);
      const on = q > 0;
      specs[i] && specs[i].classList.toggle('on', RM || p >= callP(i) - 0.005);
      if (!phone && DR.li[i]) {
        const li = DR.li[i];
        const ly = li.y + 26, lx = li.x - 16;
        const xk = Math.max(ax + 24, Math.min(partsR + 24, lx - 120) - i * 16);
        cpaths[i].setAttribute('d', `M${f3(ax)} ${f3(ay)}H${f3(xk)}L${f3(xk + 34)} ${f3(ly)}H${f3(lx)}`);
        css(cpaths[i], 'stroke-dasharray', '1 1'); css(cpaths[i], 'stroke-dashoffset', String(f3(1 - eio(q))));
        css(cpaths[i], 'opacity', on ? '1' : '0');
        cdots[i].setAttribute('cx', f3(ax)); cdots[i].setAttribute('cy', f3(ay));
        cdotsIn[i].setAttribute('cx', f3(ax)); cdotsIn[i].setAttribute('cy', f3(ay));
        css(cdots[i], 'opacity', String(f3(eo3(q * 2)))); css(cdotsIn[i], 'opacity', String(f3(eo3(q * 2))));
        css(cmarks[i], 'display', 'none');
      } else {
        css(cpaths[i], 'opacity', '0'); css(cdots[i], 'opacity', '0'); css(cdotsIn[i], 'opacity', '0');
        css(cmarks[i], 'display', '');
        const side = c.x > 900 ? 1 : -1;                  // the dot sits on the part, the number points away from the middle
        const mx = ax - DR.sx, my = ay - DR.sy;
        cmarks[i].classList.toggle('dl-l', side < 0);
        css(cmarks[i], 'left', `${f3(mx)}px`); css(cmarks[i], 'top', `${f3(my)}px`);
        css(cmarks[i], 'opacity', String(f3(eo3(q))));
        css(cmarks[i], 'transform', side > 0 ? 'translate(-4.5px,-50%)' : 'translate(calc(-100% + 4.5px),-50%)');
      }
    });
    css(meter, 'transform', `scaleX(${f3(RM ? 1 : cl((p - 0.07) / 0.33))})`);
  };

  /* ---------------------------------------------------------------- 05 storm zoom */
  const storm = $('#storm'), stormV = $('.storm-v:not([hidden])', storm);
  const ST = { top: 0, h: 0 };
  const measureStorm = () => { ST.top = pageTop(storm); ST.h = storm.offsetHeight; };
  const rStorm = (t, sy) => {
    const top = ST.top - sy;
    if (top > vh || top + ST.h < 0) return;
    const q = RM ? 1 : cl(1 - top / vh);
    const out = cl(-top / ST.h);
    css(stormV, 'transform', `translate3d(0,${f3(out * ST.h * 0.25)}px,0) scale(${f3(lerp(1.14, 1.0, eo3(q)))})`);
  };

  /* ---------------------------------------------------------------- 06 the lab (horizontal strip) */
  const lab = $('#lab'), labTrack = $('#lab-track'), labCount = $('#lab-count'), labBar = $('#lab-bar'), labMeter = $('.lab-meter');
  const LB = { top: 0, h: 0, max: 0, step: 1, k: 1 };
  const labCards = $$('.card', labTrack);
  const measureLab = () => {
    css(labTrack, 'transform', 'none');
    LB.max = Math.max(0, labTrack.scrollWidth - vw);
    // one step = one card (its width plus the gap): the strip comes to rest on each card position in turn
    LB.step = labCards.length > 1 ? Math.max(1, labCards[1].offsetLeft - labCards[0].offsetLeft) : Math.max(1, LB.max);
    LB.k = Math.max(1, Math.ceil(LB.max / LB.step - 0.02));
    // the strip only moves when the cards are wider than the screen. Two demos (31 Dec 2026) fit a desktop screen:
    // then nothing is pinned (lab-flat) and the section scrolls like the others, with no dead scroll and nothing cut
    // off under the header on a short laptop screen
    const flat = LB.max < 8;
    lab.classList.toggle('lab-flat', flat);
    if (!RM) lab.style.height = flat ? '' : `${Math.round(vh + LB.max * (phone ? 1.15 : 1.0) + vh * 0.35)}px`;
    if (labMeter) labMeter.hidden = flat;
    LB.top = pageTop(lab); LB.h = lab.offsetHeight;
  };
  const rLab = (t, sy) => {
    if (RM || !LB.h) return;
    const top = LB.top - sy;
    if (top > vh || top + LB.h < 0) return;
    const p = cl((sy - LB.top - vh * 0.12) / (LB.h - vh * 1.24));
    // QA fix 2: a staircase, not a slide. Each step holds still for 40 % of its scroll (no motion, nothing to blur)
    // and eases to the next card in between, so every card can be read while you scroll at any speed
    const u = p * LB.k, i = Math.min(LB.k - 1, Math.floor(u)), f = u - i;
    const HOLD = 0.4, g = u >= LB.k ? 1 : sm(cl((f - HOLD / 2) / (1 - HOLD)));
    const x = Math.min(LB.max, (i + g) * LB.step), q = LB.max ? x / LB.max : 0;
    css(labTrack, 'transform', `translate3d(${f3(-x)}px,0,0)`);
    const n = String(1 + Math.round(q * Math.max(0, labCards.length - 1))).padStart(2, '0');
    if (labCount.textContent !== n) labCount.textContent = n;
    css(labBar, 'transform', `scaleX(${f3(0.1 + 0.9 * q)})`);
  };

  /* ---------------------------------------------------------------- 03 vigie + 08 warehouse (slow drift) */
  const vgWord = $('.vg-bgword'), vg = $('#vigie'), whImg = $('.whs-pic img'), whs = $('#warehouse');
  const VG = { top: 0, h: 0 }, WH = { top: 0, h: 0 };
  const measureDrift = () => { if (vg) { VG.top = pageTop(vg); VG.h = vg.offsetHeight; } if (whs) { WH.top = pageTop(whs); WH.h = whs.offsetHeight; } };
  const rDrift = (t, sy) => {
    if (vgWord && VG.h) { const top = VG.top - sy; if (top < vh && top + VG.h > 0) css(vgWord, 'transform', `translate3d(${f3(RM ? 0 : (top / vh) * vw * 0.06)}px,0,0)`); }
    if (whImg && WH.h) {
      const top = WH.top - sy; if (top > vh || top + WH.h < 0) return;
      const c = cl((top + WH.h / 2 - vh / 2) / (vh / 2 + WH.h / 2), -1, 1);
      css(whImg, 'transform', RM ? 'none' : `translate3d(0,${f3(c * 4)}%,0) scale(1.1)`);
    }
  };

  /* ---------------------------------------------------------------- videos */
  const vids = $$('video[data-src]');
  const vsrc = (v) => (phone && v.dataset.srcS ? v.dataset.srcS : v.dataset.src);
  // posters (v6 QA fix round 1): a poster attribute is fetched at once, wherever the clip is, so the clips carry
  // data-poster (data-poster-s for phones) and get their poster as you scroll near them. Without JavaScript the same
  // pictures show as the videos' background (build_v6.py noscript_posters).
  const vposter = (v) => (HTML.clientWidth <= 760 && v.dataset.posterS ? v.dataset.posterS : v.dataset.poster);
  const givePoster = (v) => { if (v.dataset.poster && !v.getAttribute('poster')) v.poster = vposter(v); };
  if (CAP) vids.forEach(givePoster);
  else if ('IntersectionObserver' in W) {
    const pio = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) { givePoster(e.target); pio.unobserve(e.target); } }), { rootMargin: '900px 0px' });
    vids.forEach((v) => pio.observe(v));
  } else vids.forEach(givePoster);
  let vidLoads = [];
  if (CAP) {
    // capture: each clip is fetched whole and played from a blob URL, so every frame is seekable on any server
    // (a plain static server without range requests cannot seek an mp4)
    vidLoads = vids.map((v) => {
      v.preload = 'auto'; v.muted = true; v.loop = false; v.pause();
      return fetch(vsrc(v)).then((r) => r.blob()).then((bl) => new Promise((res) => {
        const done = () => { v.removeEventListener('loadeddata', done); v.removeEventListener('error', done); res(); };
        v.addEventListener('loadeddata', done); v.addEventListener('error', done);
        v.src = URL.createObjectURL(bl); v.load(); setTimeout(done, 15000);
      })).catch(() => {});
    });
  } else {
    const io = new IntersectionObserver((ents) => ents.forEach((e) => {
      const v = e.target;
      if (e.isIntersecting) {
        if (!v.getAttribute('src')) { v.src = vsrc(v); }
        if (!RM) { const pr = v.play(); pr && pr.catch(() => {}); }
      } else if (!v.paused) v.pause();
    }), { rootMargin: '300px 0px' });
    vids.forEach((v) => io.observe(v));
  }
  const seekVideo = (v, time) => new Promise((res) => {
    if (!(v.duration > 0)) return res();
    // land on the middle of a frame, never on a frame boundary, so the decoded frame is the same whichever way we came
    const fps = +v.dataset.fps || 24, nf = Math.max(1, Math.round(v.duration * fps));
    const fi = ((Math.floor((time + 1e-6) * fps) % nf) + nf) % nf;
    const target = (fi + 0.5) / fps;
    const fin = () => { v.removeEventListener('seeked', fin); clearTimeout(to); drawFrame(v); res(); };
    if (Math.abs(v.currentTime - target) < 1e-4 && v.readyState >= 2) { drawFrame(v); return res(); }
    v.addEventListener('seeked', fin);
    const to = setTimeout(fin, 6000);
    v.currentTime = target;
  });

  /* ---------------------------------------------------------------- render + measure */
  const render = (t) => {
    const sy = W.scrollY;
    rHeader(t, sy); rGrain(t); rHero(t, sy); rMq(t, sy); rRv(t, sy); rDrop(t, sy); rStorm(t, sy); rLab(t, sy); rDrift(t, sy);
  };
  const measure = () => {
    vw = HTML.clientWidth; vh = W.innerHeight; phone = vw <= 760;
    measureHero(); measureMq(); measureLab(); measureDrop(); measureStorm(); measureDrift(); measureRv();
    for (const r of rvs) r.el.__c && (r.el.__c.transform = null);
    if (droneIn.__c) droneIn.__c.transform = null;
    if (typeOl.__c) typeOl.__c.transform = null;
    if (labTrack.__c) labTrack.__c.transform = null;
    render(clock());
  };
  let rz = 0;
  W.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(measure, 120); });

  /* ---------------------------------------------------------------- readiness */
  if (CAP) $$('img[loading="lazy"]').forEach((i) => { i.loading = 'eager'; });
  const fontLoads = ['400 40px Anton', '800 30px ArchivoC', '700 40px Fraktur', '800 40px Stencil', '400 16px Inter', '500 16px Inter', '500 12px JBM']
    .map((f) => D.fonts.load(f).catch(() => {}));
  const imgReady = (i) => (i.complete ? Promise.resolve() : new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }))
    .then(() => (CAP && i.decode ? i.decode().catch(() => {}) : 0));
  const imgsReady = () => Promise.all($$('img').filter((i) => CAP || i.loading !== 'lazy').map(imgReady));   // live: lazy images load on scroll
  const vidsReady = () => Promise.all(vidLoads);
  measure();
  W.__ready = Promise.all([...fontLoads, D.fonts.ready, ...imgLoads, imgsReady(), vidsReady()])
    .then(() => { measure(); return CAP ? W.__seek(W.__t) : 0; }).then(() => true);
  W.__ready.then(() => measure());

  /* ---------------------------------------------------------------- capture API */
  W.__seek = async (t, scrollY, videoT) => {
    if (typeof scrollY === 'number') W.scrollTo(0, scrollY);
    W.__t = +t || 0;
    // videoT: the clock for <video> frames (the recorder passes one value per film frame, so a motion-blurred frame
    // never mixes two different video frames)
    const vt = typeof videoT === 'number' ? videoT : W.__t;
    await Promise.all(vids.map((v) => seekVideo(v, vt)));
    render(W.__t);
    await new Promise((r) => W.requestAnimationFrame(() => W.requestAnimationFrame(r)));   // let the frame paint
    return W.__t;
  };
  const info = () => {
    const s = (sel) => { const el = $(sel); return el ? Math.round(pageTop(el)) : null; };
    return {
      version: 'nsko-v6-street-home', capture: CAP, viewport: [vw, vh], docHeight: D.documentElement.scrollHeight,
      sections: { hero: s('#hero'), drop: s('#drop'), vigie: s('#vigie'), room: s('#room'), work: s('#work'), field: s('#field'), storm: s('#storm'), look: s('.look'), lab: s('#lab'), warehouse: s('#warehouse'), start: s('#start'), form: s('#start-form'), footer: s('.foot') },
      pinned: {
        drop: { start: Math.round(DR.top), end: Math.round(DR.top + DR.h - vh), note: 'break-apart 7-40 %, callouts 40-73 %' },
        lab: { start: Math.round(LB.top), end: Math.round(LB.top + LB.h - vh), steps: LB.k, note: 'strip moves 12-88 % of the pin, in steps: each card position holds for 40 % of its step' },
      },
      intro: 'hero intro runs t = 0 to 3 s at scrollY 0; marquee, badge, piping flare and drone float loop on t',
    };
  };
  Object.defineProperty(W, '__capture', { get: info });

  /* ---------------------------------------------------------------- loop */
  const loop = () => { render(clock()); W.requestAnimationFrame(loop); };
  W.requestAnimationFrame(loop);
})();
