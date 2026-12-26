// NSKO Lab bays (home stop 7 and /lab/): each bay's short muted clip plays only while the bay is on screen,
// only on wider screens, never with reduced motion or data saver on. Phones keep the still picture.
(function () {
  var vids = [].slice.call(document.querySelectorAll('.lab video.loop[data-src]'));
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
