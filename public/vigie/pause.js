// Lets the NSKO home page pause this globe when bay one is off screen (saves battery on phones).
(function () {
  var raf = window.requestAnimationFrame.bind(window), paused = false, queue = [];
  window.requestAnimationFrame = function (cb) {
    if (!paused) return raf(cb);
    queue.push(cb); return 0;
  };
  function play() { if (!paused) return; paused = false; var q = queue; queue = []; q.forEach(function (cb) { raf(cb); }); }
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.vigie === 'pause') paused = true;
    if (e.data.vigie === 'play') play();
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) play(); });
})();
