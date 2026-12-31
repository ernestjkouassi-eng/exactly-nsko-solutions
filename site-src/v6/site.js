/* NSKO Solutions v6: the SHARED page script (built to /js/v6-site.<hash>.js by site-src/v6/chrome.py).
   1. The menu sheet (phones and narrow screens): open, close, Escape, focus kept inside while open.
   2. The ad player ([data-adp]): a silent teaser loops (muted, only while on screen, never with reduced motion or
      Save-Data) until you tap Play; then the full ad plays with sound and its own controls, 720p on phones.
      The teaser waits until the page has loaded and gone idle, so its 1.4 MB never competes with the first paint
      (the poster <picture> carries the first screen; v6 QA fix round 1). On phones it never loads with the page at
      all: it waits for the visitor's first touch, scroll, wheel or key, then loads only while on screen (site changes,
      31 Dec 2026: the /vigie/ player sits in the first screen, so a phone fetched 1.4 MB it had not asked for).
      A slot whose film is not wired yet (.adp-still, no data-adp) is a plain picture and is left alone here.
   No CSS animation is started here. With ?capture=1 (the homepage film) the ad players keep their poster. */
(() => {
  'use strict';
  const D = document, W = window;
  const $ = (s, r = D) => r.querySelector(s);
  const $$ = (s, r = D) => Array.from(r.querySelectorAll(s));
  const CAP = new URLSearchParams(location.search).get('capture') === '1';
  const RM = W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SAVE = !!(navigator.connection && navigator.connection.saveData);

  /* ---------------------------------------------------------------- 1. menu sheet */
  const menu = $('#menu'), btn = $('#menu-btn'), close = $('#menu-close');
  if (menu && btn && close) {
    const set = (open, back) => {
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      D.documentElement.style.overflow = open ? 'hidden' : '';
      if (open) { const a = $('a', menu); a && a.focus(); } else if (back) btn.focus();
    };
    btn.addEventListener('click', () => set(true));
    close.addEventListener('click', () => set(false, true));
    $$('a', menu).forEach((a) => a.addEventListener('click', () => set(false)));
    D.addEventListener('keydown', (e) => {
      if (menu.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); set(false, true); }
      if (e.key === 'Tab') {
        const f = $$('a,button', menu), first = f[0], last = f[f.length - 1];
        if (e.shiftKey && D.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && D.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  /* ---------------------------------------------------------------- 2. ad players */
  const players = $$('[data-adp]');
  if (CAP) { players.forEach((f) => f.classList.add('js')); return; }   // the film shows the poster and the Play button
  if (!players.length) return;
  const small = () => W.innerWidth <= 760 || SAVE;
  // after the load event, then the first idle moment (or 300 ms where there is no idle callback)
  const afterLoad = (fn) => {
    const idle = () => (W.requestIdleCallback ? W.requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 300));
    if (D.readyState === 'complete') idle(); else W.addEventListener('load', idle, { once: true });
  };
  // phones: run fn after the first sign of intent (touch, pointer, key, wheel, or a real scroll of 40 px or more)
  const intent = (fn) => {
    if (!small()) { fn(); return; }
    const y0 = W.scrollY, kinds = ['touchstart', 'pointerdown', 'keydown', 'wheel'], o = { passive: true };
    let done = false;
    const go = () => { if (done) return; done = true; kinds.forEach((k) => W.removeEventListener(k, go, o)); W.removeEventListener('scroll', sc, o); fn(); };
    const sc = () => { if (Math.abs(W.scrollY - y0) >= 40) go(); };
    kinds.forEach((k) => W.addEventListener(k, go, o)); W.addEventListener('scroll', sc, o);
  };
  const all = [];
  players.forEach((fig) => {
    const ad = $('.adp-ad', fig), tz = $('.adp-tz', fig), go = $('.adp-go', fig), pic = $('.adp-pos img', fig);
    if (!ad || !go) return;
    fig.classList.add('js');
    const P = { fig, ad, tz, on: false };
    all.push(P);
    // the poster: the <picture> under the videos has picked (and lazily loaded) the right size; the videos get the
    // same file (already in the cache) so no browser ever shows a bare black box before their first frame
    const lend = () => { const u = pic.currentSrc || pic.src; if (!u) return; if (tz && !tz.getAttribute('poster')) tz.poster = u; if (!ad.getAttribute('poster')) ad.poster = u; };
    if (pic) { if (pic.complete && pic.naturalWidth) lend(); else pic.addEventListener('load', lend, { once: true }); }
    // the teaser: loaded and played only while it is on screen, and only once the page has loaded and gone idle
    if (tz && !RM && !SAVE && 'IntersectionObserver' in W) afterLoad(() => intent(() => {
      new IntersectionObserver((ents) => ents.forEach((e) => {
        if (P.on) return;
        if (e.isIntersecting) {
          if (!tz.getAttribute('src')) tz.src = tz.dataset.tz;
          const p = tz.play(); p && p.catch(() => {});
        } else if (!tz.paused) tz.pause();
      }), { rootMargin: small() ? '0px' : '200px 0px' }).observe(tz);
    }));
    // a playing ad pauses once it is scrolled right out of view (tap the player's own Play to go on)
    if ('IntersectionObserver' in W) new IntersectionObserver((ents) => ents.forEach((e) => {
      if (!e.isIntersecting && P.on && !ad.paused) ad.pause();
    })).observe(ad);
    go.addEventListener('click', () => {
      all.forEach((o) => { if (o !== P && o.on && !o.ad.paused) o.ad.pause(); });
      const want = small() ? ad.dataset.srcS : ad.dataset.srcL;
      if (want && ad.getAttribute('src') !== want) { ad.src = want; ad.load(); }
      P.on = true;
      fig.classList.add('playing');
      if (tz && !tz.paused) tz.pause();
      ad.muted = false;
      const p = ad.play(); p && p.catch(() => {});
      ad.focus({ preventScroll: true });
    });
  });
})();
