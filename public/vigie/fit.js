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
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
