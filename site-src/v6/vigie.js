/* NSKO Solutions v6: the /vigie/ page (built to /js/v6-vigie.<hash>.js by site-src/v6/build_v6.py).
   Loaded in <head> without defer, so step 1 runs before anything paints.
   1. Old addresses: /vigie/?anything or /vigie/#credits belonged to the globe app, which now lives at /vigie/globe/
      (the Lab's Land panel uses /vigie/?layer=land, the globe's embed opens /vigie/#credits). Forward them there.
   2. "Load the live globe": the real app in a frame, loaded only on a tap (it is a big download); paused whenever it
      is scrolled out of view (the app listens for {vigie: 'pause' | 'play'}). */
(() => {
  'use strict';
  const L = location;
  if (L.search.length > 1 || L.hash === '#credits') { L.replace('/vigie/globe/' + L.search + L.hash); return; }
  const go = () => {
    const box = document.querySelector('.vp-screen[data-globe]');
    if (!box) return;
    const btn = box.querySelector('.vp-load');
    let frame = null, playing = false;
    const post = (m) => { try { frame && frame.contentWindow && frame.contentWindow.postMessage({ vigie: m }, L.origin); } catch (e) { /* not ready */ } };
    btn.addEventListener('click', () => {
      if (frame) return;
      frame = document.createElement('iframe');
      frame.title = 'NSKO Vigie: a live globe you can turn (simulated data)';
      frame.src = box.dataset.globe;
      frame.setAttribute('allow', 'fullscreen');
      frame.addEventListener('load', () => { box.classList.add('loaded'); playing = true; });
      box.appendChild(frame);
      btn.textContent = 'Loading the globe';
      btn.disabled = true;
      frame.focus();
    });
    if ('IntersectionObserver' in window) new IntersectionObserver((ents) => ents.forEach((en) => {
      if (!frame) return;
      if (en.isIntersecting && !playing) { post('play'); playing = true; }
      if (!en.isIntersecting && playing) { post('pause'); playing = false; }
    })).observe(box);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
