// NSKO site: keeps the Vigie buttons (and the Land panel above them) clear of the imagery credit strip.
(function () {
  function go() {
    var c = document.getElementById('credit'), root = document.documentElement;
    if (!c) return;
    function set() {
      var h = c.textContent.trim() && getComputedStyle(c).display !== 'none' ? c.getBoundingClientRect().height : 0;
      root.style.setProperty('--credit-h', Math.round(h) + 'px');
    }
    set();
    if ('ResizeObserver' in window) new ResizeObserver(set).observe(c);
    new MutationObserver(set).observe(c, { childList: true, characterData: true, subtree: true });
    addEventListener('resize', set);
  }
  // Credits: in the embed (bay one) the button opens the full NSKO Vigie in a new tab with Credits open;
  // the full page opens Credits itself when the address ends in #credits
  function credits() {
    var b = document.getElementById('credits-open');
    if (!b) return;
    if (/[?&]embed=1/.test(location.search)) {
      b.addEventListener('click', function () { window.open('/vigie/#credits', '_blank', 'noopener'); });
    } else if (location.hash === '#credits') {
      var tries = 0;
      (function wait() {
        var body = document.getElementById('credits-body');
        if (body && body.children.length) b.click(); else if (tries++ < 60) setTimeout(wait, 200);
      })();
    }
  }
  function both() { go(); credits(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', both); else both();
})();
