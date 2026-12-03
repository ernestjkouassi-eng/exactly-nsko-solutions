/* NSKO website v3 (1.8.1 purple): small, dependency-free. Videos load only when near the screen and only if motion is allowed. */
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saveData = navigator.connection && navigator.connection.saveData;

  // 1.8.1 purple relaunch: the website is light only (cream, white, purple). No theme switch.

  // mobile menu
  var mb = document.querySelector('.menu'), nav = document.querySelector('.nav');
  if (mb && nav) mb.addEventListener('click', function () {
    var open = nav.classList.toggle('open'); mb.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  // lazy looping video: poster first, sources attached when close to the viewport, paused when off screen
  var vids = [].slice.call(document.querySelectorAll('video[data-loop]'));
  var motionOK = !reduce && !saveData;
  function attach(v) {
    if (v.dataset.on || !motionOK) return;
    v.dataset.on = '1';
    ['webm', 'mp4'].forEach(function (x) { var s = document.createElement('source'); s.src = '/preview/nsko-181p-188e1b5c/media/' + v.dataset.loop + '.' + x; s.type = 'video/' + x; v.appendChild(s); });
    v.load();
  }
  if (!reduce && !saveData && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var v = e.target;
        if (e.isIntersecting) {
          if (v.closest('.screen') && !v.closest('.screen.on')) return; // channel guide: only the screen on air loads
          attach(v);
          var p = v.play(); if (p && p.catch) p.catch(function () {});
        } else if (v.dataset.on) v.pause();
      });
    }, { rootMargin: '200px 0px' });
    vids.forEach(function (v) { io.observe(v); });
  }

  // scroll reveals (added by JS only, so the page is complete without it)
  if (!reduce && 'IntersectionObserver' in window) {
    var groups = document.querySelectorAll('.sec .head, .sec .stack, .plans, .guide, .bento, .trio, .pricebar, .cb-copy, .finale-copy, .who');
    var rio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); } });
    }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
    [].forEach.call(groups, function (g) {
      [].forEach.call(g.children, function (c, i) { if (i < 8) { c.classList.add('rv'); c.style.setProperty('--d', (i * 80) + 'ms'); rio.observe(c); } });
    });
  }

  // channel guide: tabs switch the big screen; auto-advance every 7s unless the visitor is hovering, focused or prefers less motion
  [].forEach.call(document.querySelectorAll('[data-guide]'), function (g) {
    var tabs = [].slice.call(g.querySelectorAll('[role=tab]')), scr = [].slice.call(g.querySelectorAll('[data-screen]'));
    var title = g.querySelector('[data-title]'), cur = 0, timer = null, DWELL = 7000;
    g.style.setProperty('--dwell', DWELL + 'ms');
    function show(i, focus) {
      cur = (i + tabs.length) % tabs.length;
      tabs.forEach(function (t, k) { t.setAttribute('aria-selected', k === cur ? 'true' : 'false'); t.tabIndex = k === cur ? 0 : -1; var b = t.querySelector('.ch-bar'); if (b) { b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; } });
      scr.forEach(function (s, k) {
        s.classList.toggle('on', k === cur);
        var v = s.querySelector('video');
        if (!v) return;
        if (k === cur) { attach(v); if (v.dataset.on) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } }
        else if (v.dataset.on) v.pause();
      });
      if (title) title.textContent = scr[cur].dataset.title;
      if (focus) tabs[cur].focus();
      arm();
    }
    function arm() { clearTimeout(timer); if (!reduce && !g.classList.contains('hold')) timer = setTimeout(function () { show(cur + 1); }, DWELL); }
    tabs.forEach(function (t, k) {
      t.addEventListener('click', function () { show(k); });
      t.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); show(cur + 1, true); }
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); show(cur - 1, true); }
      });
    });
    g.addEventListener('mouseenter', function () { g.classList.add('hold'); clearTimeout(timer); });
    g.addEventListener('mouseleave', function () { g.classList.remove('hold'); arm(); });
    g.addEventListener('focusin', function () { g.classList.add('hold'); clearTimeout(timer); });
    g.addEventListener('focusout', function () { g.classList.remove('hold'); arm(); });
    tabs.forEach(function (t, k) { t.tabIndex = k === 0 ? 0 : -1; });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) arm(); else clearTimeout(timer); }); }, { threshold: 0.3 }).observe(g);
    }
  });

  // "Inside the account": Member, Coach, Family tabs. Without JS every panel simply shows, one under the other.
  [].forEach.call(document.querySelectorAll('[data-tabs]'), function (box) {
    var tabs = [].slice.call(box.querySelectorAll('[role=tab]')), panels = [].slice.call(box.querySelectorAll('[role=tabpanel]'));
    function show(i, focus) {
      tabs.forEach(function (t, k) { t.setAttribute('aria-selected', k === i ? 'true' : 'false'); t.tabIndex = k === i ? 0 : -1; });
      panels.forEach(function (p, k) { p.hidden = k !== i; });
      if (focus) tabs[i].focus();
    }
    tabs.forEach(function (t, k) {
      t.addEventListener('click', function () { show(k); });
      t.addEventListener('keydown', function (e) {
        var n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (n) { e.preventDefault(); show((k + n + tabs.length) % tabs.length, true); }
      });
    });
    show(0);
  });

  // voice line types itself out once, when it scrolls into view
  [].forEach.call(document.querySelectorAll('.voice[data-type]'), function (fig) {
    var line = fig.querySelector('.vline'), full = fig.dataset.type;
    if (reduce || !('IntersectionObserver' in window)) return;
    line.setAttribute('aria-label', full);
    var done = false;
    new IntersectionObserver(function (es, o) {
      es.forEach(function (e) {
        if (!e.isIntersecting || done) return; done = true; o.disconnect();
        var i = 0, caret = '<span class="caret" aria-hidden="true"></span>';
        fig.classList.add('talking'); line.innerHTML = caret;
        (function tick() {
          i++; line.innerHTML = full.slice(0, i).replace(/&/g, '&amp;').replace(/</g, '&lt;') + caret;
          if (i < full.length) setTimeout(tick, full[i - 1] === '.' || full[i - 1] === ',' ? 260 : 34);
          else setTimeout(function () { fig.classList.remove('talking'); line.textContent = full; }, 900);
        })();
      });
    }, { threshold: 0.6 }).observe(fig);
  });

  // v3: pinned app story. The step nearest the middle of the screen picks the phone's screen.
  [].forEach.call(document.querySelectorAll('[data-story]'), function (st) {
    var steps = [].slice.call(st.querySelectorAll('[data-step]')), shots = [].slice.call(st.querySelectorAll('[data-shot]'));
    var curShot = 0;
    function pick(i) {
      if (i === curShot) return;
      steps.forEach(function (s, k) { s.classList.toggle('on', k === i); });
      shots.forEach(function (s, k) { s.classList.toggle('on', k === i); s.classList.toggle('was', k === curShot); });
      curShot = i;
    }
    if (!('IntersectionObserver' in window)) return;
    var sio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) pick(+e.target.dataset.step); });
    }, { rootMargin: matchMedia('(max-width: 820px)').matches ? '-62% 0px -28% 0px' : '-45% 0px -45% 0px' }); // phones: the line sits just under the pinned phone
    steps.forEach(function (s) { sio.observe(s); });
  });

  // v3: three.js voice orb, loaded only when near the screen and motion is allowed
  var orbs = document.querySelectorAll('.voice .vorb');
  if (orbs.length && !reduce && !saveData && 'IntersectionObserver' in window && window.WebGLRenderingContext) {
    var oio = new IntersectionObserver(function (es, o) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return; o.unobserve(e.target);
        import('/preview/nsko-181p-188e1b5c/vendor/orb.js').then(function (m) { m.mountOrb(e.target); }).catch(function () {});
      });
    }, { rootMargin: '300px 0px' });
    [].forEach.call(orbs, function (el) { oio.observe(el); });
  }

  // v3: iPhone scroll feel. The phone turns in 3D as it travels through the screen, eased like a hand-held product shot.
  var tilts = [].slice.call(document.querySelectorAll('[data-tilt]'));
  if (tilts.length && !reduce) {
    var state = tilts.map(function () { return { ry: 0, rx: 0, rz: 0 }; }), ticking = false, running = false;
    function target(el) {
      var story = el.closest('[data-story]');
      if (story) { // across a pinned story: start turned left, face you mid-way, finish turned right
        var r = story.getBoundingClientRect(), p = Math.min(1, Math.max(0, (innerHeight * 0.5 - r.top) / Math.max(1, r.height - innerHeight * 0.2)));
        return { ry: -16 + p * 26, rx: 7 - p * 9, rz: -2 + p * 3.5 };
      }
      var b = el.getBoundingClientRect(), c = (b.top + b.height / 2 - innerHeight / 2) / innerHeight; // -1..1 around the middle
      return { ry: -14 * c, rx: 8 * c, rz: -2 * c };
    }
    function step() {
      var moving = false;
      tilts.forEach(function (el, i) {
        var t = target(el), s = state[i];
        ['ry', 'rx', 'rz'].forEach(function (k) { var d = t[k] - s[k]; s[k] += d * 0.12; if (Math.abs(d) > 0.02) moving = true; });
        el.style.setProperty('--ry', s.ry.toFixed(2) + 'deg'); el.style.setProperty('--rx', s.rx.toFixed(2) + 'deg'); el.style.setProperty('--rz', s.rz.toFixed(2) + 'deg');
      });
      if (moving) requestAnimationFrame(step); else running = false;
    }
    function kick() { if (!running) { running = true; requestAnimationFrame(step); } }
    addEventListener('scroll', kick, { passive: true }); addEventListener('resize', kick); kick();
  }

  // coach application form -> existing NSKO "submit-form" function
  var f = document.getElementById('apply');
  if (f) f.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var msg = f.querySelector('.msg'), btn = f.querySelector('button[type=submit]'), d = new FormData(f);
    function say(t, cls) { msg.textContent = t; msg.className = 'msg ' + cls; }
    var name = (d.get('name') || '').trim(), email = (d.get('email') || '').trim();
    if (name.length < 2) { say('Add your name so we know who to reply to.', 'err'); f.name.focus(); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say('Check your email address. It needs an @ and a domain.', 'err'); f.email.focus(); return; }
    if (!d.get('insured')) { say('Tick the insurance box: every NSKO coach needs their own cover.', 'err'); return; }
    if (!d.get('consent')) { say('Tick the box so we can contact you about your application.', 'err'); return; }
    var cfg = window.NSKO || {};
    if (!cfg.forms) { say('Preview build: nothing was sent. On the live site this goes to the NSKO team.', 'ok'); return; }
    btn.disabled = true; say('Sending your application…', '');
    fetch(cfg.fn + 'submit-form', {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.key, Authorization: 'Bearer ' + cfg.key },
      body: JSON.stringify({ kind: 'pt', name: name, email: email, phone: d.get('phone') || '',
        details: { area: d.get('area') || '', coaching: d.get('coaching') || '', clients: d.get('clients') || '', link: d.get('link') || '', quals: d.get('quals') || '', insured: !!d.get('insured'), code: (d.get('code') || '').trim() || null, source: 'website-v3 founding coach' } })
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }).then(function (r) {
      btn.disabled = false;
      if (r.ok) { f.reset(); say('Application sent. Ernest reads every one and will reply by email.', 'ok'); }
      else say((r.j && r.j.error) || 'That did not send. Try again in a minute.', 'err');
    }).catch(function () { btn.disabled = false; say('No connection. Check your internet and send again.', 'err'); });
  });
})();
