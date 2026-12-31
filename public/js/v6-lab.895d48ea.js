// NSKO Solutions v6: the NSKO Lab pages (built to /js/v6-lab.<hash>.js by scripts/v5_labpages.py). A port of
// site-src/v5/lab.js for the v6 markup. Shared header, menu and footer: site.js.

// /lab/ cards: each card's short muted clip plays only while the card is on screen, only on wider screens, never with
// reduced motion or data saver on. Phones keep the still picture.
(function () {
  var vids = [].slice.call(document.querySelectorAll('.lab-cards video.loop[data-src]'));
  if (!vids.length || !('IntersectionObserver' in window)) return;
  var wide = window.matchMedia('(min-width: 760px)');
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var save = navigator.connection && navigator.connection.saveData;
  function allowed() { return wide.matches && !calm.matches && !save; }
  function stop(v) { if (!v.paused) v.pause(); }
  vids.forEach(function (v) {
    v.addEventListener('playing', function () { v.classList.add('on'); });
    v.addEventListener('error', function () { v.classList.remove('on'); });
  });
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      var v = en.target;
      if (en.isIntersecting && allowed()) {
        if (!v.getAttribute('src')) { v.src = v.dataset.src; }
        var p = v.play(); if (p && p.catch) p.catch(function () {});
      } else stop(v);
    });
  }, {threshold: 0.35});
  vids.forEach(function (v) { io.observe(v); });
  function recheck() { if (!allowed()) vids.forEach(function (v) { stop(v); v.classList.remove('on'); }); }
  [wide, calm].forEach(function (m) { m.addEventListener ? m.addEventListener('change', recheck) : m.addListener(recheck); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) vids.forEach(stop); });
})();

// /lab/<name>/: the demo frame loads only when Start is pressed (it is 1 to 5 MB). Without JavaScript, Start is a
// plain link to the demo full screen. Once loaded, the frame is scrolled to sit just under the fixed header.
(function () {
  var box = document.querySelector('.demo[data-frame]');
  if (!box) return;
  var go = box.querySelector('.demo-go');
  if (!go) return;
  go.addEventListener('click', function (ev) {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button > 0) return;   // new tab or window: let the link work
    ev.preventDefault();
    var f = document.createElement('iframe');
    f.src = box.dataset.frame; f.title = box.dataset.title || 'NSKO Lab demo'; f.setAttribute('allow', 'fullscreen');
    var stage = document.createElement('div'); stage.className = 'demo-stage'; stage.appendChild(f);
    box.replaceChildren(stage);
    box.classList.add('on');
    // jump (no smooth scroll: a demo that focuses its own input while loading would stop it half way), then line it
    // up once more when the demo has loaded, unless the visitor has scrolled or typed since
    var wrap = box.closest('.lab-demo') || box, moved = false;
    function align() { try { wrap.scrollIntoView({block: 'start', behavior: 'instant'}); } catch (e) { wrap.scrollIntoView(true); } }
    function mark() { moved = true; }
    ['wheel', 'touchstart', 'keydown'].forEach(function (t) { window.addEventListener(t, mark, {once: true, passive: true}); });
    f.addEventListener('load', function () { if (!moved) setTimeout(function () { if (!moved) align(); }, 60); }, {once: true});
    align();
    try { f.focus({preventScroll: true}); } catch (e) { f.focus(); }
  });
})();
