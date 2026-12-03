/* NSKO 1.8 portal pieces, shared by the live portal (live.js) and the preview (portal.js).
   No sample data lives in this file: every number shown comes from the data passed in.
   Same names and words as the app (team/app/APP-1.8-SCREENS.md): Home, Plan, Live, Coaches, NSKO (the AI), More.
   3D maps: Simple 3D = MapLibre GL JS 5.24.0 (vendored, pinned, BSD-3) with OpenFreeMap vector tiles in NSKO dark tones.
            Realistic = Apple MapKit JS satellite (Apple only allows loading it from its own CDN), needs a token from the
            mapkit-token Edge Function. No token: Simple 3D with an honest note. */
(function () {
  'use strict';
  var doc = document;
  // NSKO 1.8.1 colours come only from the CSS tokens (portal.css :root), never typed here
  function tok(n) { return getComputedStyle(doc.documentElement).getPropertyValue('--' + n).trim(); }
  function rgb(h) { h = (h || '').replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16) || 0; }); }
  function mixc(a, b, t, al) { var x = rgb(tok(a)), y = rgb(tok(b)); return 'rgba(' + x.map(function (v, i) { return Math.round(v + (y[i] - v) * t); }).join(',') + ',' + (al == null ? 1 : al) + ')'; }
  function alpha(n, al) { return 'rgba(' + rgb(tok(n)).join(',') + ',' + al + ')'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || doc).querySelectorAll(s)); }
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };

  /* ---------- icons: runner shoe (runs), cyclist (rides), and the rest. Our own drawings. ---------- */
  var P = {
    flame: 'M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.4 3.6-8.3.4 1.9 1.4 3 2.6 3.6C11.4 7 12.6 4.6 15 3c-.4 3 3.5 5.6 3.5 11.2 0 4-2.7 6.8-6.5 6.8zM12 21c-1.8 0-3-1.2-3-2.9 0-2 1.8-3 2.4-4.6.9 1.2 3.6 2.2 3.6 4.6 0 1.7-1.2 2.9-3 2.9z',
    repost: 'M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4',
    share: 'M12 15V3M8 7l4-4 4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7',
    heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
    chat: 'M20 15a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z',
    replay: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5',
    walk: 'M13 4.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM10 22l2-7 3 3v6M8 12l2-5 4 1 2 4M10 7l-3 3',
    hike: 'M12 4.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM9 22l2-7 3 3v6M8 12l2-5 4 1 2 4M18 9v13M3 20l5-8 4 5 3-4 6 7',
    gym: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12',
    flag: 'M5 21V4M5 4h11l-2 4 2 4H5', crew: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1M14 14h2a5 5 0 0 1 5 5v1',
    play: 'M8 5v14l11-7z', x: 'M6 6l12 12M18 6L6 18', save: 'M12 4v11M7 10l5 5 5-5M5 19h14', link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    store: 'M4 9l1.5-5h13L20 9M4 9h16v11H4zM9 20v-6h6v6', badge: 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.5 14L7 22l5-3 5 3-1.5-8',
    lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', ok: 'M5 12.5l4.5 4.5L19 7.5', pound: 'M16 6.5A3.5 3.5 0 0 0 9.5 8v4.5c0 2.5-.8 4.5-2.5 6.5h10M7.5 12.5h7',
    help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .9-1 1.5v.4M12 16.8h.01', mic: 'M12 15a3 3 0 0 0 3-3V7a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zM6 12a6 6 0 0 0 12 0M12 18v3',
    send: 'M5 12h14M13 6l6 6-6 6', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', people: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 19v-1a4 4 0 0 0-3-3.9M15.5 3.2a3.5 3.5 0 0 1 0 6.6',
    eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', up: 'M12 16V4M7 9l5-5 5 5M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4', live: 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14'
  };
  function ic(n, cls) { return '<svg class="' + (cls || 'i18') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' + (P[n] || '') + '"/></svg>'; }
  // Running shoe and cyclist marks: purple disc, white drawing (the same marks the app uses on the map, history and share card)
  var SHOE = '<path d="M30 74c0-6 4-10 9-11l12-3 7-14c1-3 5-4 7-2l4 4c2 2 6 2 8 0l3-3c2-1 4 0 5 2l7 18c6 1 10 5 10 10v4c0 3-2 5-5 5H35c-3 0-5-2-5-5z" style="fill:var(--white)"/><path d="M33 82h63" style="stroke:var(--purple)" stroke-width="4" stroke-linecap="round"/><path d="M58 52l6 5M54 58l6 5M50 64l6 5" style="stroke:var(--purple)" stroke-width="3.5" stroke-linecap="round"/>';
  var CYCLIST = '<g style="stroke:var(--white)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"><circle cx="36" cy="86" r="17"/><circle cx="92" cy="86" r="17"/><path d="M36 86H56L76 60H50L36 86M56 86L50 60M76 60L92 86M74 54L82 52"/><path stroke-width="7" d="M54 56L66 38 78 52M54 56L62 72 56 86"/></g><circle cx="72" cy="28" r="8" style="fill:var(--white)"/>';
  function mark(sport, size, label) {
    var k = kind(sport);
    var inner = k === 'ride' ? CYCLIST : k === 'run' ? SHOE : '<g transform="translate(16 16) scale(4)" style="stroke:var(--white)" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="' + P[k === 'gym' ? 'gym' : k === 'hike' ? 'hike' : 'walk'] + '"/></g>';
    return '<svg class="mark" width="' + (size || 28) + '" height="' + (size || 28) + '" viewBox="0 0 128 128" ' + (label ? 'role="img" aria-label="' + esc(label) + '"' : 'aria-hidden="true"') + '><circle cx="64" cy="64" r="60" style="fill:var(--purple)"/>' + inner + '</svg>';
  }

  /* ---------- sports and numbers ---------- */
  // GPS sports get both 3D maps. Tennis, padel and football were removed in 1.8.
  var SPORTS = { run: 'Run', ride: 'Ride', walk: 'Walk', hike: 'Hike', gym: 'Gym' };
  function kind(s) { s = String(s || '').toLowerCase(); return s.indexOf('ride') > -1 || s.indexOf('cycl') > -1 ? 'ride' : s.indexOf('run') > -1 ? 'run' : SPORTS[s] ? s : 'run'; }
  function gps(a) { return kind(a.sport) !== 'gym' && a.route && a.route.length > 1; }
  function sportLabel(a) { return (a.race ? 'Race · ' : '') + (SPORTS[kind(a.sport)] || 'Workout'); }
  function units() { return ls.get('nsko-units') === 'mi' ? 'mi' : 'km'; }
  function setUnits(u) { ls.set('nsko-units', u === 'mi' ? 'mi' : 'km'); }
  var MI = 1609.344;
  function dist(m, u) { u = u || units(); var v = (m || 0) / (u === 'mi' ? MI : 1000); return (v >= 100 ? v.toFixed(0) : v.toFixed(2)) + ' ' + u; }
  function distN(m, u) { u = u || units(); var v = (m || 0) / (u === 'mi' ? MI : 1000); return v >= 100 ? v.toFixed(0) : v.toFixed(2); }
  function dur(s) { s = Math.round(s || 0); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + x).slice(-2); }
  function durWords(s) { s = Math.round(s || 0); var h = Math.floor(s / 3600), m = Math.round(s % 3600 / 60); return h ? h + ' h ' + m + ' min' : m + ' min'; }
  function pace(a, u) { u = u || units(); if (!a.distance_m || !a.duration_s) return '–'; var spu = a.duration_s / (a.distance_m / (u === 'mi' ? MI : 1000)); return dur(spu) + ' /' + u; }
  function speed(a, u) { u = u || units(); if (!a.distance_m || !a.duration_s) return '–'; var v = (a.distance_m / (u === 'mi' ? MI : 1000)) / (a.duration_s / 3600); return v.toFixed(1) + (u === 'mi' ? ' mph' : ' km/h'); }
  function paceOrSpeed(a) { return kind(a.sport) === 'ride' ? ['Avg speed', speed(a)] : ['Avg pace', pace(a)]; }
  function hasHR(a) { return a.avg_hr > 0 && a.max_hr > 0; }   // no heart rate: the fields are hidden, never shown as 0
  function day(d) { d = new Date(d); d.setHours(0, 0, 0, 0); return d; }
  function monday(d) { d = day(d); var w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return d; }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAYN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function when(iso) {
    var d = new Date(iso), t = day(new Date()), dd = day(d), diff = Math.round((t - dd) / 864e5), hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    return diff === 0 ? 'Today, ' + hm : diff === 1 ? 'Yesterday, ' + hm : diff < 7 ? DAYN[d.getDay()] + ', ' + hm : d.getDate() + ' ' + MONTHS[d.getMonth()] + (d.getFullYear() !== t.getFullYear() ? ' ' + d.getFullYear() : '');
  }
  function ago(iso) {
    var s = (Date.now() - new Date(iso)) / 1000;
    return s < 90 ? 'Just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : when(iso);
  }
  function money(n) { n = Number(n) || 0; return '£' + n.toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }

  /* ---------- totals, personal bests, streak, weekly recap, monthly badges. Only from real tracked activity. ---------- */
  function totals(acts, from, to) {
    var t = { n: 0, m: 0, s: 0, run: 0, ride: 0 };
    acts.forEach(function (a) { var d = new Date(a.started_at); if (d >= from && d < to) { t.n++; t.m += a.distance_m || 0; t.s += a.duration_s || 0; if (kind(a.sport) === 'run') t.run += a.distance_m || 0; if (kind(a.sport) === 'ride') t.ride += a.distance_m || 0; } });
    return t;
  }
  function weekRange(off) { var s = monday(new Date()); s.setDate(s.getDate() + 7 * (off || 0)); var e = new Date(s); e.setDate(e.getDate() + 7); return [s, e]; }
  function monthRange(off) { var n = new Date(), s = new Date(n.getFullYear(), n.getMonth() + (off || 0), 1), e = new Date(n.getFullYear(), n.getMonth() + (off || 0) + 1, 1); return [s, e]; }
  // fastest N km from per-km splits (seconds), the way a watch counts it; no splits, no PB (never guessed)
  function bestKm(acts, n) {
    var best = null;
    acts.forEach(function (a) {
      if (kind(a.sport) !== 'run' || !a.splits || a.splits.length < n) return;
      for (var i = 0; i + n <= a.splits.length; i++) { var s = 0; for (var k = 0; k < n; k++) s += a.splits[i + k]; if (!best || s < best.s) best = { s: s, a: a }; }
    });
    return best;
  }
  function longest(acts, sp) { var b = null; acts.forEach(function (a) { if (kind(a.sport) === sp && (!b || a.distance_m > b.distance_m)) b = a; }); return b; }
  function pbs(acts) {
    var out = [], k1 = bestKm(acts, 1), k5 = bestKm(acts, 5), k10 = bestKm(acts, 10), lr = longest(acts, 'run'), lb = longest(acts, 'ride');
    if (k1) out.push(['Fastest 1 km', dur(k1.s), k1.a]); if (k5) out.push(['Fastest 5 km', dur(k5.s), k5.a]); if (k10) out.push(['Fastest 10 km', dur(k10.s), k10.a]);
    if (lr) out.push(['Longest run', dist(lr.distance_m), lr]); if (lb) out.push(['Longest ride', dist(lb.distance_m), lb]);
    return out;
  }
  // days in a row with any activity, task or live class; one rest day a week doesn't break it
  function streak(dayList) {
    var set = {}; (dayList || []).forEach(function (d) { set[day(d).toDateString()] = 1; });
    var d = day(new Date()), n = 0, rest = {};
    if (!set[d.toDateString()]) d.setDate(d.getDate() - 1);   // today isn't over yet
    for (var i = 0; i < 400; i++) {
      var key = d.toDateString(), wk = monday(d).toDateString();
      if (set[key]) n++;
      else if (!rest[wk] && n > 0) rest[wk] = 1;
      else break;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }
  function recap(acts, liveCount) {
    var r = weekRange(-1), t = totals(acts, r[0], r[1]);
    if (!t.n && !liveCount) return null;   // no activity last week: no recap at all
    var best = null; acts.forEach(function (a) { var d = new Date(a.started_at); if (d >= r[0] && d < r[1] && (!best || a.distance_m > best.distance_m)) best = a; });
    return { from: r[0], to: r[1], t: t, best: best, live: liveCount || 0 };
  }
  var BADGES = [['km50', '50 km this month', 'Run, ride, walk or hike 50 km in a month', function (m) { return m.m >= 50000; }, function (m) { return Math.min(1, m.m / 50000); }],
    ['w12', '12 workouts this month', 'Track 12 workouts in a month', function (m) { return m.n >= 12; }, function (m) { return Math.min(1, m.n / 12); }],
    ['live4', '4 live classes this month', 'Join 4 live classes in a month', function (m, l) { return l >= 4; }, function (m, l) { return Math.min(1, l / 4); }]];
  function badges(acts, liveThisMonth) {
    var r = monthRange(0), m = totals(acts, r[0], r[1]);
    return BADGES.map(function (b) { return { id: b[0], name: b[1], how: b[2], got: b[3](m, liveThisMonth || 0), p: b[4](m, liveThisMonth || 0) }; });
  }

  /* ---------- small HTML parts shared by both portals ---------- */
  function sec(id, title, extra, body, cls) { return '<section class="sec' + (cls ? ' ' + cls : '') + '" aria-labelledby="h-' + id + '"><div class="sh"><h2 class="h2" id="h-' + id + '">' + title + '</h2>' + (extra || '') + '</div>' + body + '</section>'; }
  function empty(t, act) { return '<div class="empty18"><p>' + t + '</p>' + (act || '') + '</div>'; }
  function demoTag(on) { return on ? '<span class="demo-badge">Demo</span>' : ''; }

  function flameCard(n, demo) {
    return '<section class="flame18' + (n ? ' on' : '') + '" aria-label="Streak: ' + n + (n === 1 ? ' day' : ' days') + '">' + ic('flame', 'fl') +
      '<div><p class="fn">' + n + '<small>' + (n === 1 ? 'day' : 'days') + '</small></p><p class="fine">' + (n ? 'In a row with a workout, a task or a live class. One rest day a week keeps it going.' : 'Start a streak today: a workout, a task or a live class counts.') + '</p></div>' + demoTag(demo) + '</section>';
  }
  function recapCard(r, demo) {
    if (!r) return '';
    var f = r.from, t = new Date(r.to - 864e5), rng = f.getDate() + ' ' + MONTHS[f.getMonth()] + ' to ' + t.getDate() + ' ' + MONTHS[t.getMonth()];
    return '<section class="recap18" aria-labelledby="h-recap"><div class="sh"><h2 class="h2" id="h-recap">Your week</h2><span class="fine">' + rng + '</span>' + demoTag(demo) + '</div>' +
      '<dl class="rc"><div><dt>Distance</dt><dd>' + dist(r.t.m) + '</dd></div><div><dt>Time</dt><dd>' + durWords(r.t.s) + '</dd></div><div><dt>Workouts</dt><dd>' + r.t.n + '</dd></div>' +
      (r.best ? '<div><dt>Best effort</dt><dd>' + esc(sportLabel(r.best)) + ' · ' + dist(r.best.distance_m) + '</dd></div>' : '') + '</dl>' +
      '<div class="rowx"><button type="button" class="btn o sm" data-act="recapshare">' + ic('share') + 'Share my week</button></div></section>';
  }
  function badgeList(bs, demo) {
    return '<ul class="badges18">' + bs.map(function (b) {
      return '<li class="' + (b.got ? 'got' : '') + '"><span class="bdg" aria-hidden="true">' + ic('badge') + '</span><div class="grow"><p class="nm">' + esc(b.name) + '</p><p class="fine">' + (b.got ? 'Earned this month' : esc(b.how)) + '</p>' +
        '<span class="meter18" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(b.p * 100) + '" aria-label="' + esc(b.name) + ' progress"><i style="width:' + Math.round(b.p * 100) + '%"></i></span></div></li>';
    }).join('') + '</ul>' + (demo ? '<p class="fine">Demo: badges here come from sample activity.</p>' : '<p class="fine">Badges come only from activity you track in NSKO and live classes you join.</p>');
  }
  function routeSvg(route, opts) {
    opts = opts || {}; if (!route || route.length < 2) return '';
    var pts = trim(route, opts.hideEnds ? 200 : 0); if (pts.length < 2) pts = route;
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, xy = pts.map(function (p) { var x = p[1] * Math.cos(p[0] * Math.PI / 180), y = -p[0]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); return [x, y]; });
    var w = x1 - x0 || 1e-6, h = y1 - y0 || 1e-6, s = 180 / Math.max(w, h), ox = (200 - w * s) / 2, oy = (200 - h * s) / 2;
    var d = 'M' + xy.map(function (p) { return ((p[0] - x0) * s + ox).toFixed(1) + ' ' + ((p[1] - y0) * s + oy).toFixed(1); }).join(' L');
    return '<svg class="' + (opts.cls || 'rsvg') + '" viewBox="0 0 200 200" aria-hidden="true"><path d="' + d + '" fill="none" style="stroke:var(--powder)" stroke-width="' + (opts.w || 10) + '" stroke-opacity=".28" stroke-linecap="round" stroke-linejoin="round"/><path d="' + d + '" fill="none" style="stroke:var(--powder)" stroke-width="' + (opts.w ? opts.w / 2.5 : 4) + '" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  function hav(a, b) { var R = 6371000, r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r, x = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2); return 2 * R * Math.asin(Math.sqrt(x)); }
  // hidden start and end: the first and last `m` metres are left off so nobody can see where you live
  function trim(route, m) {
    if (!m || !route || route.length < 3) return route || [];
    var a = 0, i = 0, j = route.length - 1, b = 0;
    while (i < route.length - 1 && a < m) { a += hav(route[i], route[i + 1]); i++; }
    while (j > i && b < m) { b += hav(route[j], route[j - 1]); j--; }
    return j - i > 1 ? route.slice(i, j + 1) : route.slice(Math.floor(route.length / 3), Math.ceil(route.length * 2 / 3));
  }

  function activityRow(a, base) {
    var ps = paceOrSpeed(a);
    return '<li><a class="act18" href="' + base + '/' + encodeURIComponent(a.id) + '">' + mark(a.sport, 40, sportLabel(a)) +
      '<span class="grow"><span class="nm">' + esc(a.title || sportLabel(a)) + (a.race ? ' <span class="chip">Race</span>' : '') + '</span><span class="sub">' + esc(when(a.started_at)) + '</span></span>' +
      (gps(a) || a.distance_m ? '<span class="am"><b>' + dist(a.distance_m) + '</b><small>' + dur(a.duration_s) + (kind(a.sport) === 'gym' ? '' : ' · ' + ps[1]) + '</small></span>' : '<span class="am"><b>' + durWords(a.duration_s) + '</b></span>') +
      (gps(a) ? routeSvg(a.route, { cls: 'rmini', w: 9 }) : '') + '</a></li>';
  }
  function historyView(acts, o) {
    o = o || {};
    var wr = weekRange(0), mr = monthRange(0), w = totals(acts, wr[0], wr[1]), m = totals(acts, mr[0], mr[1]), pb = pbs(acts), u = units();
    var start = o.canStart ? '<a class="btn a" href="' + o.base.replace(/\/activity$/, '') + '/activity/start" data-act="trackapp">' + mark('run', 22) + 'Start a run or ride</a>' : '';
    return '<header class="vh"><h1 class="h1" tabindex="-1">Track</h1><p class="lede">Your runs, rides, walks, hikes and gym sessions. ' + (o.demo ? '' : 'Track them in the NSKO app; they show here too.') + '</p></header>' +
      (o.demo ? '<p class="demo-badge">Demo · sample activity</p>' : '') +
      '<div class="rowx unitsw" role="group" aria-label="Distance units"><button type="button" class="fbtn" data-act="units" data-u="km" aria-pressed="' + (u === 'km') + '">Kilometres</button><button type="button" class="fbtn" data-act="units" data-u="mi" aria-pressed="' + (u === 'mi') + '">Miles</button></div>' +
      '<div class="stats c3 tot18"><div><span class="k">This week</span><span class="num">' + distN(w.m) + '<small>' + u + '</small></span><span class="fine">' + w.n + (w.n === 1 ? ' workout' : ' workouts') + ' · ' + durWords(w.s) + '</span></div>' +
      '<div><span class="k">This month</span><span class="num">' + distN(m.m) + '<small>' + u + '</small></span><span class="fine">' + m.n + (m.n === 1 ? ' workout' : ' workouts') + ' · ' + durWords(m.s) + '</span></div>' +
      '<div><span class="k">Runs and rides this month</span><span class="num">' + distN(m.run) + '<small>' + u + ' run</small></span><span class="fine">' + dist(m.ride) + ' ridden</span></div></div>' +
      sec('pb', 'Personal bests', '', pb.length ? '<ul class="pb18">' + pb.map(function (p) { return '<li><span class="k">' + p[0] + '</span><b>' + p[1] + '</b><a class="fine" href="' + o.base + '/' + encodeURIComponent(p[2].id) + '">' + esc(when(p[2].started_at)) + '</a></li>'; }).join('') + '</ul>'
        : '<p class="fine">Personal bests show once you have tracked a run or a ride.</p>') +
      sec('hist', 'History', '', acts.length ? '<ul class="hist18">' + acts.slice().sort(function (a, b) { return new Date(b.started_at) - new Date(a.started_at); }).map(function (a) { return activityRow(a, o.base); }).join('') + '</ul>'
        : empty('No activity yet. Start one from Track in the NSKO app on iPhone: your route, distance and pace show up here too.', start));
  }

  /* ---------- activity summary with the two 3D map styles, Replay and the share card ---------- */
  function summaryView(a, o) {
    o = o || {};
    if (!a) return '<header class="vh"><h1 class="h1" tabindex="-1">Not found</h1></header>' + empty('This activity isn\'t here any more.', '<a class="btn o" href="' + o.base + '">Back to Track</a>');
    var ps = paceOrSpeed(a), hr = hasHR(a), g = gps(a);
    var cells = a.distance_m ? [['Distance', dist(a.distance_m)], ['Time', dur(a.duration_s)], ps] : [['Time', dur(a.duration_s)]];
    if (hr) cells.push(['Avg heart rate', a.avg_hr + ' bpm'], ['Max heart rate', a.max_hr + ' bpm']);
    if (a.elev_gain_m != null && g) cells.push(['Elevation', Math.round(a.elev_gain_m) + ' m']);
    if (a.kcal) cells.push(['Calories', Math.round(a.kcal) + ' kcal']);
    if (a.race && a.finish_s) cells.push(['Finish time', dur(a.finish_s)]);
    return '<a class="link backl" href="' + o.base + '">‹ Track</a>' +
      '<header class="vh"><p class="dateln">' + esc(when(a.started_at)) + '</p><h1 class="h1" tabindex="-1">' + mark(a.sport, 40, sportLabel(a)) + ' ' + esc(a.title || sportLabel(a)) + '</h1>' + (o.demo ? '<span class="demo-badge">Demo · sample ' + (g ? 'route' : 'activity') + '</span>' : '') + '</header>' +
      (g ? '<section class="map18" id="map18" aria-label="Route map"><div class="mapc" id="mapc"></div>' +
        '<div class="mtop"><div class="seg18 glass18" role="group" aria-label="Map style"><button type="button" data-act="mapstyle" data-s="real" aria-pressed="false">Realistic</button><button type="button" data-act="mapstyle" data-s="simple" aria-pressed="false">Simple 3D</button></div>' +
        '<p class="mnote glass18" id="mnote" role="status" hidden></p></div>' +
        '<div class="mstats glass18"><dl>' + cells.slice(0, 6).map(function (c) { return '<div' + (/heart/.test(c[0]) ? ' class="hr"' : '') + '><dt>' + c[0] + '</dt><dd>' + c[1] + '</dd></div>'; }).join('') + '</dl>' +
        '<div class="mrow"><button type="button" class="btn o sm" data-act="replay">' + ic('replay') + 'Replay</button><button type="button" class="btn a sm" data-act="sharecard">' + ic('share') + 'Share card</button></div></div>' +
        '<p class="mhint" aria-hidden="true">Drag to turn · pinch or scroll to zoom</p><p class="mattr" id="mattr" hidden>Map <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></p></section>'
        : '<div class="stats c3">' + cells.map(function (c) { return '<div><span class="k">' + c[0] + '</span><span class="num sm">' + c[1] + '</span></div>'; }).join('') + '</div><div class="rowx"><button type="button" class="btn a sm" data-act="sharecard">' + ic('share') + 'Share card</button></div>') +
      (hr && a.zones ? sec('zones', 'Heart rate zones', '', zonesHTML(a.zones)) : '') +
      (a.splits && a.splits.length ? sec('splits', 'Splits', '<span class="fine">per ' + units() + '</span>', splitsHTML(a)) : '') +
      (!hr ? '<p class="fine">No heart rate for this one. Wear an Apple Watch, or connect Apple Health in the app, and it shows here.</p>' : '');
  }
  function zonesHTML(z) {
    var tot = z.reduce(function (t, x) { return t + x; }, 0) || 1, names = ['Easy', 'Steady', 'Tempo', 'Hard', 'Max'];
    return '<ul class="zones18">' + z.map(function (s, i) { return '<li><span>' + names[i] + '</span><span class="hbar"><i style="width:' + Math.round(s / tot * 100) + '%"></i></span><b>' + durWords(s) + '</b></li>'; }).join('') + '</ul>';
  }
  function splitsHTML(a) {
    // splits are stored per km; in miles they're regrouped from the same data
    var sp = a.splits, u = units(), rows = [];
    if (u === 'km') rows = sp.map(function (s, i) { return [i + 1, s]; });
    else { var acc = 0, km = 0, n = 0; sp.forEach(function (s) { acc += s; km += 1; if (km >= MI / 1000 * (n + 1)) { n++; rows.push([n, acc * (MI / 1000) / km * 1]); acc = 0; km = 0; } }); }
    var mx = Math.max.apply(null, rows.map(function (r) { return r[1]; }));
    return '<table class="tbl split18"><caption class="sr">Splits</caption><thead><tr><th scope="col">' + u + '</th><th scope="col">' + (kind(a.sport) === 'ride' ? 'Time' : 'Pace') + '</th><th scope="col"><span class="sr">Bar</span></th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><td class="n">' + r[0] + '</td><td class="n">' + dur(r[1]) + '</td><td><span class="hbar"><i style="width:' + Math.round(r[1] / mx * 100) + '%"></i></span></td></tr>'; }).join('') + '</tbody></table>';
  }

  // ---- the 3D map itself ----
  var MAP = null;
  function mapStyle() { var s = ls.get('nsko-map-style'); return s === 'simple' ? 'simple' : 'real'; }
  var ML = '/preview/nsko-181p-188e1b5c/portal/vendor/maplibre-gl-5.24.0/';
  var loading = {};
  function loadScript(src, attrs) {
    if (loading[src]) return loading[src];
    loading[src] = new Promise(function (ok, no) {
      var s = doc.createElement('script'); s.src = src; s.async = true; if (attrs) Object.keys(attrs).forEach(function (k) { s.setAttribute(k, attrs[k]); });
      s.onload = function () { ok(); }; s.onerror = function () { loading[src] = null; no(new Error('load ' + src)); }; doc.head.appendChild(s);
    });
    return loading[src];
  }
  function loadCss(href) { if ($('link[href="' + href + '"]')) return; var l = doc.createElement('link'); l.rel = 'stylesheet'; l.href = href; doc.head.appendChild(l); }
  function webgl() { try { var c = doc.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }
  // NSKO 1.8.1 on OpenFreeMap's OpenMapTiles data (free, no key): ink base, powder roads and buildings, purple route
  function nskoStyle() {
    return { version: 8, sources: { omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': tok('ink-deep') } },
        { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': mixc('ink-deep', 'ink', .7) } },
        { id: 'land', type: 'fill', source: 'omt', 'source-layer': 'landcover', paint: { 'fill-color': mixc('ink-deep', 'ink', .5), 'fill-opacity': .8 } },
        { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': mixc('ink-deep', 'muted-dark', .16) } },
        { id: 'roads', type: 'line', source: 'omt', 'source-layer': 'transportation', paint: { 'line-color': alpha('muted-dark', .34), 'line-width': ['interpolate', ['linear'], ['zoom'], 12, .6, 16, 3, 18, 8] } },
        { id: 'bld', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13,
          paint: { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, mixc('ink', 'muted-dark', .12), 40, mixc('ink', 'powder', .3)],
            'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': .92 } }
      ] };
  }
  function bounds(route) { var b = [[1e9, 1e9], [-1e9, -1e9]]; route.forEach(function (p) { b[0][0] = Math.min(b[0][0], p[1]); b[0][1] = Math.min(b[0][1], p[0]); b[1][0] = Math.max(b[1][0], p[1]); b[1][1] = Math.max(b[1][1], p[0]); }); return b; }
  function bearing(a, b) { var r = Math.PI / 180, y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r), x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r); return (Math.atan2(y, x) / r + 360) % 360; }
  function note(t) { var n = $('#mnote'); if (!n) return; n.textContent = t || ''; n.hidden = !t; if (t) n.setAttribute('data-n', String((+n.getAttribute('data-n') || 0) + 1)); }
  function markerEl(sport) { var e = doc.createElement('div'); e.className = 'mk18'; e.innerHTML = '<i class="glow"></i>' + mark(sport, 34, kind(sport) === 'ride' ? 'Cyclist' : kind(sport) === 'run' ? 'Running shoe' : sportLabel({ sport: sport })); return e; }

  function mountMap(a, o) {
    unmountMap(); o = o || {};
    var host = $('#mapc'); if (!host || !gps(a)) return;
    MAP = { a: a, o: o, style: null, gl: null, mk: null, apple: null, raf: 0 };
    setStyle(mapStyle(), true);
  }
  function unmountMap() {
    if (!MAP) return;
    cancelAnimationFrame(MAP.raf);
    try { if (MAP.gl) MAP.gl.remove(); } catch (e) {}
    try { if (MAP.apple) MAP.apple.destroy(); } catch (e) {}
    var h = $('#mapc'); if (h) h.innerHTML = '';
    MAP = null;
  }
  function pressStyle(s) { $$('[data-act=mapstyle]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-s') === s)); }); }
  function setStyle(s, first) {
    if (!MAP) return;
    if (!first) ls.set('nsko-map-style', s);
    cancelAnimationFrame(MAP.raf);
    try { if (MAP.gl) MAP.gl.remove(); } catch (e) {} MAP.gl = null; MAP.flat = false;
    try { if (MAP.apple) MAP.apple.destroy(); } catch (e) {} MAP.apple = null;
    var host = $('#mapc'); host.innerHTML = ''; note(''); var at0 = $('#mattr'); if (at0) at0.hidden = true;
    MAP.style = s; pressStyle(s);
    if (s === 'real') {
      var tok = MAP.o.mapkitToken;
      if (!tok) { note('Realistic map opens in the iPhone app. Showing Simple 3D.'); if (!first && MAP.o.toast) MAP.o.toast('Realistic map opens in the iPhone app.'); pressStyle('simple'); simple(); return; }
      tok().then(function (t) {
        if (!MAP || MAP.style !== 'real') return;
        if (!t) throw new Error('no token');
        return realistic(t);
      }).catch(function () {
        if (!MAP || MAP.style !== 'real') return;
        note('Realistic map opens in the iPhone app. Showing Simple 3D.'); if (!first && MAP.o.toast) MAP.o.toast('Realistic map opens in the iPhone app.'); pressStyle('simple'); simple();
      });
    } else simple();
  }
  function flat(why) {
    // no WebGL or the map couldn't load: an honest flat outline instead of a broken box
    var host = $('#mapc'); if (!host || !MAP) return;
    host.innerHTML = '<div class="mflat">' + routeSvg(MAP.a.route, { cls: 'rbig', w: 8 }).replace('</svg>', '<circle class="fdot" r="5" cx="-20" cy="-20"/></svg>') + '</div>'; var at = $('#mattr'); if (at) at.hidden = true;
    MAP.flat = true;
    note(why);
  }
  function simple() {
    if (!webgl()) { flat('3D maps need WebGL, which this browser has turned off. Showing a flat outline.'); return; }
    loadCss(ML + 'maplibre-gl.css');
    loadScript(ML + 'maplibre-gl.js').then(function () {
      if (!MAP || MAP.style !== 'simple' || !window.maplibregl) return;
      var a = MAP.a, r = a.route, host = $('#mapc'), b = bounds(r);
      var gl = new window.maplibregl.Map({ container: host, style: nskoStyle(), bounds: b, fitBoundsOptions: { padding: { top: 90, bottom: 190, left: 30, right: 30 } }, pitch: 58, bearing: -20,
        maxPitch: 75, attributionControl: false });
      var at = $('#mattr'); if (at) at.hidden = false;   // our own static credit line, so the page's buttons never move
      MAP.gl = gl;
      var failed = setTimeout(function () {
        if (MAP && MAP.gl === gl && !gl.__ok) { try { gl.remove(); } catch (e) {} MAP.gl = null; flat('The map couldn\'t reach the map server. Showing a flat outline of your route.'); }
      }, 7000);
      gl.on('error', function () {});
      gl.on('load', function () {
        clearTimeout(failed); gl.__ok = 1;
        var line = { type: 'Feature', geometry: { type: 'LineString', coordinates: r.map(function (p) { return [p[1], p[0]]; }) } };
        gl.addSource('route', { type: 'geojson', data: line });
        gl.addLayer({ id: 'route-glow', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': tok('powder'), 'line-width': 16, 'line-opacity': .32, 'line-blur': 6 } });
        gl.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': tok('powder'), 'line-width': 5 } });
        if (a.race) {
          [[r[0], 'Start'], [r[r.length - 1], 'Finish']].forEach(function (x) { var e = doc.createElement('div'); e.className = 'rflag'; e.textContent = x[1]; new window.maplibregl.Marker({ element: e }).setLngLat([x[0][1], x[0][0]]).addTo(gl); });
        }
        MAP.mk = new window.maplibregl.Marker({ element: markerEl(a.sport) }).setLngLat([r[r.length - 1][1], r[r.length - 1][0]]).addTo(gl);
        // decorative: the stats panel carries the numbers, so the markers are hidden from keyboard and screen readers
        $$('.maplibregl-marker', host).forEach(function (m) { m.removeAttribute('role'); m.removeAttribute('tabindex'); m.setAttribute('aria-hidden', 'true'); });
      });
    }).catch(function () { flat('The 3D map couldn\'t load. Showing a flat outline.'); });
  }
  function realistic(token) {
    // Apple requires MapKit JS to load from its own CDN (it can't be copied into our site)
    return loadScript('https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.core.js', { 'data-libraries': 'map,overlays,annotations', crossorigin: 'anonymous' }).then(function () {
      var mk = window.mapkit; if (!mk) throw new Error('no mapkit');
      return new Promise(function (ok) { if (mk.loadedLibraries && mk.loadedLibraries.length) ok(); else { mk.addEventListener('load', ok); setTimeout(ok, 4000); } }).then(function () {
        if (!MAP || MAP.style !== 'real') return;
        if (!mk.__nsko) { mk.init({ authorizationCallback: function (done) { done(token); } }); mk.__nsko = 1; }
        var a = MAP.a, r = a.route, host = $('#mapc');
        var map = new mk.Map(host, { mapType: mk.Map.MapTypes.Hybrid, isRotationEnabled: true, showsCompass: mk.FeatureVisibility.Adaptive, colorScheme: mk.Map.ColorSchemes.Dark, showsPointsOfInterest: false });
        MAP.apple = map;
        if ('showsPitchControl' in map) map.showsPitchControl = true;
        if ('pitch' in map) map.pitch = 55;             // 3D elevation where MapKit JS supports it
        var coords = r.map(function (p) { return new mk.Coordinate(p[0], p[1]); });
        map.addOverlay(new mk.PolylineOverlay(coords, { style: new mk.Style({ strokeColor: tok('powder'), lineWidth: 12, strokeOpacity: .3, lineCap: 'round', lineJoin: 'round' }) }));
        map.addOverlay(new mk.PolylineOverlay(coords, { style: new mk.Style({ strokeColor: tok('powder'), lineWidth: 5, lineCap: 'round', lineJoin: 'round' }) }));
        map.showItems(map.overlays, { padding: new mk.Padding(90, 30, 190, 30) });
        var last = coords[coords.length - 1];
        MAP.mk = new mk.Annotation(last, function () { return markerEl(a.sport); });
        map.addAnnotation(MAP.mk);
      });
    });
  }
  function replay() {
    if (!MAP) return;
    var a = MAP.a, r = a.route, n = r.length, T = reduce ? 4000 : 14000, t0 = performance.now();
    cancelAnimationFrame(MAP.raf);
    var hint = $('.mhint'); if (hint) hint.style.opacity = 0;
    var rb = $('[data-act=replay]');
    function busy(on) { if (!rb) return; rb.setAttribute('aria-pressed', String(on)); rb.lastChild.textContent = on ? 'Replaying…' : 'Replay'; }
    if (!MAP.flat && !MAP.apple && !(MAP.gl && MAP.gl.__ok)) { if (MAP.o.toast) MAP.o.toast('The map is still loading. Press Replay again in a moment.'); return; }
    if (MAP.flat) {   // flat outline: the dot runs along the drawn route
      var path = $('#mapc path:last-of-type'), dot = $('#mapc .fdot'); if (!path || !dot) return;
      var L = path.getTotalLength(); busy(true);
      (function fstep(now) { if (!MAP) return; var q = Math.max(0, Math.min(1, (now - t0) / T)), pt = path.getPointAtLength(L * q); dot.setAttribute('cx', pt.x.toFixed(1)); dot.setAttribute('cy', pt.y.toFixed(1)); if (q < 1) MAP.raf = requestAnimationFrame(fstep); else busy(false); })(t0);
      return;
    }
    function at(p) { var f = p * (n - 1), i = Math.min(n - 2, Math.floor(f)), k = f - i; return [r[i][0] + (r[i + 1][0] - r[i][0]) * k, r[i][1] + (r[i + 1][1] - r[i][1]) * k, i]; }
    busy(true);
    (function step(now) {
      if (!MAP) return;
      var p = Math.max(0, Math.min(1, (now - t0) / T)), c = at(p), ahead = at(Math.min(1, p + .02));
      if (MAP.gl && MAP.gl.getSource && MAP.gl.getSource('route')) {
        var seg = r.slice(0, c[2] + 1).map(function (q) { return [q[1], q[0]]; }); seg.push([c[1], c[0]]);
        MAP.gl.getSource('route').setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: seg.length > 1 ? seg : [[c[1], c[0]], [c[1], c[0]]] } });
        if (MAP.mk) MAP.mk.setLngLat([c[1], c[0]]);
        MAP.gl.jumpTo({ center: [c[1], c[0]], bearing: bearing(c, ahead), pitch: 62, zoom: 16.2 });
      } else if (MAP.apple && window.mapkit) {
        var co = new window.mapkit.Coordinate(c[0], c[1]); if (MAP.mk) MAP.mk.coordinate = co;
        MAP.apple.setCenterAnimated(co, false); if ('rotation' in MAP.apple) MAP.apple.rotation = bearing(c, ahead);
      } else { busy(false); return; }
      if (p < 1) MAP.raf = requestAnimationFrame(step);
      else { busy(false); if (MAP.gl) { MAP.gl.getSource('route').setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: r.map(function (q) { return [q[1], q[0]]; }) } }); MAP.gl.fitBounds(bounds(r), { padding: { top: 90, bottom: 190, left: 30, right: 30 }, pitch: 58, duration: reduce ? 0 : 1600 }); } }
    })(t0);
  }

  /* ---------- share card: route outline, distance, time, pace or speed, heart rate. Always the person's own choice. ---------- */
  var SC = null;
  function shareCardHTML(a, demo) {
    SC = { a: a, hr: hasHR(a), map: gps(a), ends: true };
    return '<div class="sc18w"><div class="sc18" id="sc18">' + cardInner() + '</div>' +
      '<div class="sct" role="group" aria-label="What shows on the card">' +
      (hasHR(a) ? '<button type="button" class="sw" role="switch" aria-checked="false" data-act="sctog" data-k="hr"><i></i><span>Hide HR</span></button>' : '') +
      (gps(a) ? '<button type="button" class="sw" role="switch" aria-checked="true" data-act="sctog" data-k="map"><i></i><span>Show map</span></button>' +
        '<button type="button" class="sw" role="switch" aria-checked="true" data-act="sctog" data-k="ends"><i></i><span>Hide start and end</span></button>' : '') + '</div>' +
      '<div class="scb"><button type="button" class="btn a" data-act="scto" data-to="ig">Instagram Stories</button><button type="button" class="btn a" data-act="scto" data-to="snap">Snapchat</button>' +
      '<button type="button" class="btn o" data-act="scto" data-to="save">' + ic('save') + 'Save image</button><button type="button" class="btn o" data-act="scto" data-to="more">' + ic('share') + 'More</button></div>' +
      '<p class="fine">Nothing is posted for you. You pick where it goes.' + (demo ? ' Demo: sample activity.' : '') + '</p></div>';
  }
  function cardInner() {
    var a = SC.a, ps = paceOrSpeed(a);
    return '<div class="sch"><span class="wm">NSKO</span>' + mark(a.sport, 30) + '</div>' +
      (SC.map ? '<div class="scr">' + routeSvg(a.route, { hideEnds: SC.ends, cls: 'rcard', w: 10 }) + '</div>' : '<div class="scr none"></div>') +
      '<p class="scs">' + esc(sportLabel(a)) + '</p><p class="scd">' + dist(a.distance_m) + '</p>' +
      '<dl class="scg"><div><dt>Time</dt><dd>' + dur(a.race && a.finish_s ? a.finish_s : a.duration_s) + '</dd></div><div><dt>' + (kind(a.sport) === 'ride' ? 'Speed' : 'Pace') + '</dt><dd>' + ps[1] + '</dd></div>' +
      (SC.hr ? '<div><dt>Avg HR</dt><dd>' + a.avg_hr + ' bpm</dd></div><div><dt>Max HR</dt><dd>' + a.max_hr + ' bpm</dd></div>' : '') + '</dl>' +
      (a.race && a.finish_s ? '<p class="scf">Finish time ' + dur(a.finish_s) + '</p>' : '') + '<p class="scu">nsko.co.uk</p>';
  }
  function scToggle(el) {
    if (!SC) return; var k = el.getAttribute('data-k'), on = el.getAttribute('aria-checked') !== 'true';
    el.setAttribute('aria-checked', String(on));
    if (k === 'hr') SC.hr = !on; else if (k === 'map') SC.map = on; else SC.ends = on;
    var c = $('#sc18'); if (c) c.innerHTML = cardInner();
  }
  // the card as a 1080 x 1920 PNG for Stories
  function cardPng() {
    return new Promise(function (ok) {
      var a = SC.a, cv = doc.createElement('canvas'); cv.width = 1080; cv.height = 1920; var g = cv.getContext('2d'), ps = paceOrSpeed(a);
      var bg = g.createLinearGradient(0, 0, 1080, 1920); bg.addColorStop(0, tok('ink')); bg.addColorStop(.42, tok('ink-deep')); bg.addColorStop(1, tok('ink-deep')); g.fillStyle = bg; g.fillRect(0, 0, 1080, 1920);
      g.fillStyle = alpha('powder', .09); g.strokeStyle = alpha('powder', .14); g.lineWidth = 3; rr(g, 70, 70, 940, 1780, 64); g.fill(); g.stroke();
      g.fillStyle = tok('text'); g.font = '900 64px Inter, system-ui, sans-serif'; g.fillText('NSKO', 130, 190);
      g.fillStyle = tok('powder'); g.beginPath(); g.arc(900, 168, 46, 0, 7); g.fill();
      if (SC.map && a.route) {
        var pts = trim(a.route, SC.ends ? 200 : 0), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, xy = pts.map(function (p) { var x = p[1] * Math.cos(p[0] * Math.PI / 180), y = -p[0]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); return [x, y]; });
        var s = 720 / Math.max(x1 - x0, y1 - y0, 1e-6), ox = 180 + (720 - (x1 - x0) * s) / 2, oy = 300 + (720 - (y1 - y0) * s) / 2;
        [[30, alpha('powder', .3)], [12, tok('powder')]].forEach(function (L) { g.strokeStyle = L[1]; g.lineWidth = L[0]; g.lineCap = g.lineJoin = 'round'; g.beginPath(); xy.forEach(function (p, i) { var X = (p[0] - x0) * s + ox, Y = (p[1] - y0) * s + oy; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.stroke(); });
      }
      g.fillStyle = tok('powder'); g.font = '600 44px Inter, system-ui, sans-serif'; g.fillText(sportLabel(a).toUpperCase(), 130, 1180);
      g.fillStyle = tok('text'); g.font = '900 150px Inter, system-ui, sans-serif'; g.fillText(dist(a.distance_m), 130, 1340);
      var cells = [['TIME', dur(a.race && a.finish_s ? a.finish_s : a.duration_s)], [kind(a.sport) === 'ride' ? 'SPEED' : 'PACE', ps[1]]];
      if (SC.hr) cells.push(['AVG HR', a.avg_hr + ' bpm'], ['MAX HR', a.max_hr + ' bpm']);
      cells.forEach(function (c, i) { var x = 130 + (i % 2) * 420, y = 1450 + Math.floor(i / 2) * 170; g.fillStyle = tok('muted-dark'); g.font = '600 34px Inter, system-ui, sans-serif'; g.fillText(c[0], x, y); g.fillStyle = tok('text'); g.font = '800 62px Inter, system-ui, sans-serif'; g.fillText(c[1], x, y + 70); });
      g.fillStyle = tok('powder'); g.font = '700 40px Inter, system-ui, sans-serif'; g.fillText('nsko.co.uk', 130, 1790);
      cv.toBlob(function (b) { ok(b); }, 'image/png');
    });
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function shareTo(to, toast) {
    if (!SC) return;
    cardPng().then(function (blob) {
      var file = null; try { file = new File([blob], 'nsko-' + kind(SC.a.sport) + '.png', { type: 'image/png' }); } catch (e) {}
      function save() { var u = URL.createObjectURL(blob), l = doc.createElement('a'); l.href = u; l.download = file ? file.name : 'nsko.png'; doc.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); }
      if (to === 'save') { save(); toast('Image saved'); return; }
      // on a phone the share sheet lists Instagram and Snapchat; on a computer the image is saved for you to post
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: 'My NSKO ' + sportLabel(SC.a).toLowerCase() }).catch(function () {}); return; }
      save();
      toast(to === 'ig' ? 'Image saved. Open Instagram and add it to your Story.' : to === 'snap' ? 'Image saved. Open Snapchat and add it to your Story.' : 'Image saved. Share it wherever you like.');
    });
  }

  /* ---------- feed: one feed with a filter (Coaches · Family · All), reposts, one glass action bar ---------- */
  var FILTERS = [['all', 'All'], ['coaches', 'Coaches'], ['family', 'Family']];
  function feedView(posts, o) {
    o = o || {}; var f = o.filter || 'all';
    var list = posts.filter(function (p) { return f === 'all' || (f === 'coaches' ? p.src === 'coach' : p.src === 'family'); });
    return '<header class="vh"><h1 class="h1" tabindex="-1">Feed</h1><p class="lede">Coaches you follow and your family, in one place. It isn\'t a public network.</p></header>' +
      (o.demo ? '<p class="demo-badge">Demo · sample posts</p>' : '') +
      '<div class="filters seg" role="group" aria-label="Show posts from">' + FILTERS.map(function (x) { return '<button type="button" class="fbtn" data-act="feedfilter" data-f="' + x[0] + '" aria-pressed="' + (x[0] === f) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      (o.familyForm ? o.familyForm : '') +
      (list.length ? '<ul class="feed18">' + list.map(function (p) { return postCard(p, o); }).join('') + '</ul>'
        : empty(f === 'family' ? (o.hasFamily ? 'Nothing from your family yet. Share a win and it shows here.' : 'No family on NSKO yet. Add your family from Account in the app.') : 'Nothing here yet. Follow a coach or start your family.', o.findCoaches || ''));
  }
  function frame(p) {
    // videos sit in a rounded glass frame with a purple progress ring (not full-bleed)
    if (p.video) return '<div class="vf18" data-ring><video src="' + esc(p.video) + '" ' + (p.poster ? 'poster="' + esc(p.poster) + '" ' : '') + 'muted playsinline preload="none" loop aria-label="Video from ' + esc(p.by) + '"></video>' + ring() + '<button type="button" class="vplay" data-act="vplay" aria-label="Play video">' + ic('play') + '</button></div>';
    if (p.loop) return '<div class="vf18" data-ring><video data-loop="' + esc(p.loop) + '" poster="/preview/nsko-181p-188e1b5c/media/' + esc(p.loop) + '.jpg" muted loop playsinline preload="none" aria-hidden="true" tabindex="-1"></video>' + ring() + '</div>';
    if (p.img) return '<div class="vf18 ph"><img src="' + esc(p.img) + '" alt="' + esc(p.alt || '') + '" loading="lazy" decoding="async"></div>';
    if (p.act) return '<div class="vf18 actp">' + mark(p.act.sport, 36) + routeSvg(p.act.route, { cls: 'rpost', w: 8 }) + '<p class="ap"><b>' + dist(p.act.distance_m) + '</b> · ' + dur(p.act.duration_s) + '</p></div>';
    return '';
  }
  function ring() { return '<svg class="ring18" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" class="t"/><circle cx="22" cy="22" r="19" class="p" stroke-dasharray="0 120"/></svg>'; }
  function postCard(p, o) {
    var who = p.src === 'coach' ? esc(p.by) + (p.verified ? ' ' + TICK : '') : esc(p.by);
    return '<li><article class="pc18' + (p.src === 'family' ? ' fam' : '') + '" aria-label="Post by ' + esc(p.by) + '">' +
      (p.repostBy ? '<p class="rp">' + ic('repost') + esc(p.repostBy) + ' reposted</p>' : '') +
      '<header><span class="who">' + (p.href ? '<a href="' + p.href + '">' + who + '</a>' : who) + '</span>' + (p.sport ? '<span class="sport">' + esc(p.sport) + '</span>' : '') + (p.src === 'family' ? '<span class="sport">Family</span>' : '') +
      '<span class="sub">' + esc(p.when) + '</span><button type="button" class="ib plain" data-act="postmenu18" data-id="' + esc(p.id) + '" aria-haspopup="dialog" aria-label="More options for this post">' + ic('flag') + '</button></header>' +
      frame(p) + (p.text ? '<p class="body">' + esc(p.text) + '</p>' : '') +
      '<div class="abar" role="group" aria-label="Post actions">' +
      '<button type="button" data-act="like18" data-id="' + esc(p.id) + '" aria-pressed="' + !!p.liked + '">' + ic('ok') + '<span>Respect</span>' + (p.likes ? '<b>' + p.likes + '</b>' : '') + '</button>' +
      '<button type="button" data-act="comment18" data-id="' + esc(p.id) + '" aria-haspopup="dialog">' + ic('chat') + '<span>Comment</span>' + (p.comments ? '<b>' + p.comments + '</b>' : '') + '</button>' +
      (p.src === 'coach' ? '<button type="button" data-act="repost18" data-id="' + esc(p.id) + '" aria-haspopup="dialog">' + ic('repost') + '<span>Repost</span></button>' : '') +
      '<button type="button" data-act="share18" data-id="' + esc(p.id) + '" aria-haspopup="dialog">' + ic('share') + '<span>Share</span></button></div></article></li>';
  }
  var TICK = '<svg class="tick" viewBox="0 0 20 20" role="img" aria-label="Verified coach"><path fill="currentColor" d="M10 1l2.2 1.6 2.7-.1.9 2.6 2.2 1.6-.8 2.6.8 2.6-2.2 1.6-.9 2.6-2.7-.1L10 19l-2.2-1.6-2.7.1-.9-2.6L2 13.3l.8-2.6L2 8.1l2.2-1.6.9-2.6 2.7.1z"/><path d="M6.6 10.2l2.3 2.3 4.5-4.8" fill="none" style="stroke:var(--ink-deep)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function repostDialog(p, hasFamily) {
    return '<form class="form" data-form="repost18" data-id="' + esc(p.id) + '"><p class="soft">Repost ' + esc(p.by) + '\'s workout. Only the people you pick can see it.</p>' +
      '<fieldset class="opts"><legend class="lab" style="margin-bottom:8px">Repost</legend><label><input type="checkbox" name="crew" checked>Repost to Crew</label>' + (hasFamily ? '<label><input type="checkbox" name="family" checked>Repost to Family</label>' : '') + '</fieldset>' +
      '<p class="msg err" role="alert"></p><div class="acts"><button type="button" class="btn o" data-act="close">Cancel</button><button type="submit" class="btn w">Repost</button></div></form>';
  }
  var SOCIAL = [['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['snapchat', 'Snapchat'], ['whatsapp', 'WhatsApp'], ['x', 'X'], ['facebook', 'Facebook'], ['copy', 'Copy link'], ['more', 'More']];
  function shareGrid(url, title) {
    return '<div class="sg18">' + SOCIAL.map(function (s) { return '<button type="button" data-act="socto" data-to="' + s[0] + '" data-url="' + esc(url) + '" data-title="' + esc(title || '') + '"><span class="si18 ' + s[0] + '" aria-hidden="true">' + s[1].charAt(0) + '</span>' + s[1] + '</button>'; }).join('') + '</div>' +
      '<p class="fine">Links open the NSKO app if it\'s installed, or the website if not.</p>';
  }
  // web share targets. Instagram, TikTok and Snapchat have no web share link: copy the link and open the app or the share sheet.
  function socialTo(el, toast) {
    var to = el.getAttribute('data-to'), url = el.getAttribute('data-url'), title = el.getAttribute('data-title') || 'NSKO', e = encodeURIComponent;
    function copy(msg) { var done = function () { toast(msg); }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, done); else done(); }
    if (to === 'whatsapp') { window.open('https://wa.me/?text=' + e(title + ' ' + url), '_blank', 'noopener'); return; }
    if (to === 'x') { window.open('https://x.com/intent/post?text=' + e(title) + '&url=' + e(url), '_blank', 'noopener'); return; }
    if (to === 'facebook') { window.open('https://www.facebook.com/sharer/sharer.php?u=' + e(url), '_blank', 'noopener'); return; }
    if (to === 'copy') { copy('Link copied'); return; }
    if (navigator.share && (to === 'more' || /Mobi/.test(navigator.userAgent))) { navigator.share({ title: title, url: url }).catch(function () {}); return; }
    copy(to === 'more' ? 'Link copied' : 'Link copied. Open ' + ({ instagram: 'Instagram', tiktok: 'TikTok', snapchat: 'Snapchat' }[to] || 'the app') + ' and paste it.');
  }

  /* ---------- Crew: leaderboard + challenges + monthly badges in one place ---------- */
  function crewView(d, o) {
    o = o || {};
    var b = d.board || [];
    return '<header class="vh"><h1 class="h1" tabindex="-1">Crew</h1><p class="lede">The leaderboard, challenges and your monthly badges. Tracked activity and live classes count.</p></header>' +
      (o.demo ? '<p class="demo-badge">Demo · sample crew</p>' : '') +
      '<div class="crew18">' +
      sec('board', 'Leaderboard', '<span class="fine">' + esc(o.metric || 'This month · active minutes') + '</span>', b.length ? '<ol class="board18">' + b.map(function (r, i) { return '<li' + (r.me ? ' class="me"' : '') + '><span class="pl">' + (i + 1) + '</span><span class="grow">' + esc(r.name) + (r.me ? ' (you)' : '') + '</span><b>' + r.min.toLocaleString('en-GB') + '</b></li>'; }).join('') + '</ol>'
        : empty('Your crew board fills up as people track activities.')) +
      sec('chal', 'Challenges', '', (d.challenges || []).length ? '<ul class="chal18">' + d.challenges.map(function (c) {
        return '<li><div class="grow"><p class="nm">' + esc(c.title) + '</p><p class="fine">' + esc(c.desc || '') + (c.ends ? ' · ends ' + esc(c.ends) : '') + '</p>' + (c.joined && c.p != null ? '<span class="meter18" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round((c.p || 0) * 100) + '" aria-label="Your progress"><i style="width:' + Math.round((c.p || 0) * 100) + '%"></i></span>' : '') + '</div>' +
          '<button type="button" class="btn ' + (c.joined ? 'o' : 'a') + ' sm" data-act="chaljoin" data-id="' + esc(c.id) + '" aria-pressed="' + !!c.joined + '">' + (c.joined ? 'Joined' : 'Join') + '</button></li>'; }).join('') + '</ul>'
        : empty('No challenges running right now. New ones show here.')) +
      sec('bad', 'Badges', '<span class="fine">This month</span>', badgeList(d.badges || [], o.demo)) + '</div>';
  }

  /* ---------- coach: My page as a stage ---------- */
  var CHAPTERS = [['training', 'Training'], ['tips', 'Tips'], ['lives', 'Lives'], ['results', 'Results']];
  function stageView(c, o) {
    o = o || {};
    var hero = c.heroVideo ? '<video src="' + esc(c.heroVideo) + '" muted loop playsinline autoplay preload="metadata" aria-hidden="true"></video>' : c.heroLoop ? '<video data-loop="' + esc(c.heroLoop) + '" poster="/preview/nsko-181p-188e1b5c/media/' + esc(c.heroLoop) + '.jpg" muted loop playsinline preload="none" aria-hidden="true" tabindex="-1"></video>' : c.heroImg ? '<img src="' + esc(c.heroImg) + '" alt="">' : '<span class="nohero">' + ic('live') + '</span>';
    var own = !!o.own;
    return (own ? '<div class="rowx ownbar"><p class="note" style="margin:0">This is your page. ' + (o.preview ? 'You are seeing it as a member does.' : '') + '</p>' +
        '<button type="button" class="btn o sm" data-act="previewme" aria-pressed="' + !!o.preview + '">' + ic('eye') + (o.preview ? 'Back to editing' : 'Preview as member') + '</button></div>' : '') +
      '<header class="stage18"><div class="hero">' + hero + '<span class="heroshade"></span>' + (c.heroLabel ? '<span class="pill' + (c.heroLive ? ' live' : '') + '">' + (c.heroLive ? '<i></i>' : '') + esc(c.heroLabel) + '</span>' : '') +
      '<div class="heroid glass18"><h1 class="h1" tabindex="-1">' + esc(c.name) + (c.verified ? ' ' + TICK : '') + '</h1><p class="sp">' + esc(c.sport || '') + (c.place ? ' · ' + esc(c.place) : '') + '</p>' +
      '<p class="rowx">' + (c.founding ? '<span class="badge">Founding Coach</span>' : '') + (c.lifetime && own ? '<span class="chip">Lifetime free</span>' : '') + (o.demo ? '<span class="demo-badge" style="margin:0">Demo</span>' : '') + '</p></div></div>' +
      (c.bio ? '<p class="lede">' + esc(c.bio) + '</p>' : (own && !o.preview ? '<p class="fine">Add a bio so members know who you are.</p>' : '')) +
      '<div class="rowx cp-acts">' + (own && !o.preview ? '<a class="btn a sm" href="' + o.base + '/live">' + ic('live') + 'Go live</a><a class="btn o sm" href="' + o.base + '/workouts">Post a workout</a>'
        : '<button type="button" class="btn a" data-act="book" data-id="' + esc(c.id) + '">Book</button><button type="button" class="btn o" data-act="dm" data-id="' + esc(c.id) + '" aria-haspopup="dialog">Message</button>' +
          '<button type="button" class="btn o" data-act="follow" data-id="' + esc(c.id) + '" aria-pressed="' + !!c.following + '">' + (c.following ? 'Following' : 'Follow') + '</button>') +
      '<button type="button" class="btn o sm shareme" data-act="shareprofile" data-id="' + esc(c.id) + '" data-url="' + esc(c.url || '') + '" aria-haspopup="dialog">' + ic('share') + 'Share' + (own ? ' my profile' : '') + '</button>' +
      (own ? '' : '<button type="button" class="ib" data-act="coachmenu" data-id="' + esc(c.id) + '" aria-haspopup="dialog" aria-label="Report or block ' + esc(c.name) + '">' + ic('flag') + '</button>') + '</div></header>' +
      CHAPTERS.map(function (ch) {
        var items = (c.chapters && c.chapters[ch[0]]) || [];
        return '<section class="chap18" aria-labelledby="ch-' + ch[0] + '"><div class="sh"><h2 class="h2" id="ch-' + ch[0] + '">' + ch[1] + '</h2><span class="fine">' + items.length + '</span></div>' +
          (items.length ? '<ul class="deck18" tabindex="0" aria-label="' + ch[1] + ', swipe sideways">' + items.map(function (x) { return '<li class="dc">' + frame(x) + '<p class="dt">' + esc(x.title || '') + '</p>' + (x.when ? '<p class="fine">' + esc(x.when) + '</p>' : '') + '</li>'; }).join('') + '</ul>'
            : '<p class="fine">' + (own ? 'Nothing in ' + ch[1] + ' yet. Post from Workouts or go live and it lands here.' : 'Nothing here yet.') + '</p>') + '</section>';
      }).join('') +
      (c.services && c.services.length ? sec('svc', 'Sessions and prices', '', '<ul class="list svc">' + c.services.map(function (s) { return '<li><span class="grow">' + esc(s.name) + '<span class="sub" style="display:block">' + (s.delivery === 'remote' ? 'Remote' : 'In person') + '</span></span><span class="chip price">' + money(s.price) + '</span>' + (own ? (o.preview || !s.id ? '' : '<button type="button" class="btn o sm" data-act="delsvc" data-id="' + esc(s.id) + '" aria-label="Take ' + esc(s.name) + ' off your page">Remove</button>') : '<button type="button" class="btn a sm" data-act="book" data-id="' + esc(c.id) + '">Book</button>') + '</li>'; }).join('') + '</ul>' + (c.hours ? '<p class="fine">Hours: ' + esc(c.hours) + '</p>' : '')) : '') +
      (own && !o.preview ? sec('svcadd', 'Add a session', '', '<form class="form" data-form="svc18" style="max-width:520px"><label for="sv-n">Name<input id="sv-n" name="name" maxlength="80" required placeholder="1-to-1 strength session"></label>' +
        '<div class="rowx"><label for="sv-m">Minutes<input id="sv-m" name="minutes" type="number" min="10" max="600" inputmode="numeric" value="60"></label><label for="sv-p">Price (£)<input id="sv-p" name="price" inputmode="decimal" required placeholder="40"></label></div>' +
        '<fieldset class="opts inline"><legend>Where it happens</legend><label><input type="radio" name="delivery" value="in_person" checked> In person</label><label><input type="radio" name="delivery" value="remote"> Remote</label></fieldset>' +
        '<p class="fine">Members book in-person sessions in the iPhone app too. Remote sessions are booked on the website only.</p><p class="msg err" role="alert"></p><div><button type="submit" class="btn w sm">Add session</button></div></form>') : '') +
      (c.products && c.products.length ? sec('shelf', 'Store', '<span class="fine">Digital downloads</span>', shelf(c.products, { own: own && !o.preview, demo: o.demo })) : '');
  }
  function shareProfileDialog(c) { return '<p class="soft">Send people to your NSKO page.</p>' + shareGrid(c.url || location.origin + '/preview/nsko-181p-188e1b5c/coaches/', c.name + ' on NSKO'); }

  /* ---------- Store as a glass shelf (digital downloads: video workouts, plans, PDFs) ---------- */
  var KINDS = { video: 'Video workout', plan: 'Plan', pdf: 'PDF guide', pack: 'Session pack' };
  function shelf(items, o) {
    o = o || {};
    return '<ul class="shelf18" tabindex="0" aria-label="Store shelf, scroll sideways">' + items.map(function (p, i) {
      return '<li><button type="button" class="sc18p" data-act="' + (o.own ? 'editprod' : 'prod') + '" data-i="' + i + '" data-id="' + esc(p.id || i) + '" aria-haspopup="dialog">' +
        '<span class="kind">' + esc(KINDS[p.kind] || 'Download') + '</span><span class="pn">' + esc(p.name) + '</span><span class="pp">' + money(p.price) + '</span>' +
        (o.own ? '<span class="fine">' + (p.sold != null ? p.sold + ' sold' : '') + '</span>' : '<span class="fine">Download</span>') + '</button></li>';
    }).join('') + '</ul>';
  }
  function productDialog(p, o) {
    o = o || {};
    return '<div class="pd18"><p class="tag">' + esc(KINDS[p.kind] || 'Download') + '</p><p class="h3">' + esc(p.name) + '</p>' + (p.desc ? '<p class="soft">' + esc(p.desc) + '</p>' : '') + '<p class="pp">' + money(p.price) + '</p>' +
      (o.canBuy ? '<button type="button" class="btn a wide" data-act="buyprod" data-id="' + esc(p.id) + '">Buy and download</button>'
        : '<p class="note">' + (o.demo ? 'Demo: nothing is charged.' : 'Buying opens here on the NSKO website once card payments are switched on. Nothing can be bought yet.') + '</p>') + '</div>';
  }
  function storeEditor(items, o) {
    o = o || {};
    return '<header class="vh"><h1 class="h1" tabindex="-1">Store</h1><p class="lede">Sell downloads: video workouts, plans, PDF guides and session packs.</p></header>' + (o.demo ? '<p class="demo-badge">Demo · sample products</p>' : '') +
      sec('shelf', 'Your shelf', '<span class="fine">' + items.length + (items.length === 1 ? ' product' : ' products') + '</span>', items.length ? shelf(items, { own: true }) : empty('Your shelf is empty. Add your first download below.')) +
      sec('add', 'Add a download', '', '<form class="form" data-form="product18" style="max-width:560px"><label for="p-name">Name<input id="p-name" name="name" maxlength="60" autocomplete="off" required></label>' +
        '<div class="two"><label for="p-kind">Type<select id="p-kind" name="kind">' + Object.keys(KINDS).map(function (k) { return '<option value="' + k + '">' + KINDS[k] + '</option>'; }).join('') + '</select></label>' +
        '<label for="p-price">Price in £<input id="p-price" name="price" inputmode="decimal" autocomplete="off" placeholder="19.99" required></label></div>' +
        '<label for="p-file">File<input id="p-file" name="file" type="file" accept="video/*,application/pdf"></label>' +
        '<p class="msg err" role="alert"></p><div><button type="submit" class="btn w sm">Add to shelf</button></div><p class="fine">' + esc(o.feeLine || 'NSKO keeps 15% of store sales on the free coach plan, 0% on Pro or with the lifetime coach code. Apple and Stripe fees still apply.') + '</p></form>');
  }

  /* ---------- coach: Workouts, Clients, earnings, coach code, payouts, Go live, application ---------- */
  function workoutsView(list, o) {
    o = o || {};
    return '<header class="vh"><h1 class="h1" tabindex="-1">Workouts</h1><p class="lede">Post workouts for the people who follow you. They show in their feed and in Training on your page.</p></header>' + (o.demo ? '<p class="demo-badge">Demo · sample workouts</p>' : '') +
      sec('wnew', 'Post a workout', '', '<form class="form" data-form="workout18" style="max-width:620px"><label for="w-title">Title<input id="w-title" name="title" maxlength="80" required></label>' +
        '<div class="two"><label for="w-lvl">Level<select id="w-lvl" name="level"><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></label>' +
        '<label for="w-min">Minutes<input id="w-min" name="minutes" inputmode="numeric" maxlength="3" placeholder="30"></label></div><div class="two">' +
        '<label for="w-sport">Sport<select id="w-sport" name="sport"><option>Strength</option><option>Running</option><option>Cycling</option><option>Classes</option><option>Mobility</option><option>Walking and hiking</option></select></label></div>' +
        '<label for="w-txt">What to do<textarea id="w-txt" name="text" maxlength="600"></textarea></label><label for="w-vid">Video (optional)<input id="w-vid" name="video" type="file" accept="video/*"></label>' +
        '<p class="msg err" role="alert"></p><div><button type="submit" class="btn w sm">Post workout</button></div></form>') +
      sec('wl', 'Posted', '', list.length ? '<ul class="list wrap">' + list.map(function (w) { return '<li><div class="grow"><div class="nm">' + esc(w.title) + '</div><div class="sub">' + esc(w.chapterLabel || '') + (w.when ? ' · ' + esc(w.when) : '') + '</div></div>' + (w.reposts ? '<span class="chip">' + w.reposts + (w.reposts === 1 ? ' repost' : ' reposts') + '</span>' : '') + '</li>'; }).join('') + '</ul>' : empty('No workouts posted yet.'));
  }
  function clientsView(list, o) {
    o = o || {};
    return '<header class="vh"><h1 class="h1" tabindex="-1">Clients</h1><p class="lede">Everyone who books or follows a plan with you. You only see runs and rides a client has chosen to share with you.</p></header>' + (o.demo ? '<p class="demo-badge">Demo · sample clients</p>' : '') +
      (list.length ? '<ul class="clients18">' + list.map(function (c) {
        return '<li class="sec"><div class="rowx"><span class="av t" aria-hidden="true">' + esc(initials(c.name)) + '</span><div class="grow"><p class="nm">' + esc(c.name) + '</p><p class="fine">' + esc(c.plan || 'No plan yet') + (c.next ? ' · next: ' + esc(c.next) : '') + '</p></div>' +
          (o.base ? '<a class="btn o sm" href="' + o.base + '/messages/' + encodeURIComponent(c.id) + '">Message</a>' : '') + '</div>' +
          (c.shares ? (c.acts && c.acts.length ? '<ul class="hist18 mini">' + c.acts.slice(0, 3).map(function (a) { return activityRow(a, o.actBase + '/' + encodeURIComponent(c.id)); }).join('') + '</ul>' : '<p class="fine">Shares runs and rides with you. None tracked yet.</p>')
            : '<p class="fine">' + ic('lock') + ' Runs and rides are private. ' + esc(c.name.split(' ')[0]) + ' can share them with you from the app.</p>') + '</li>';
      }).join('') + '</ul>' : empty('No clients yet. Share your profile or your invite link so people can find and book you.', o.shareBtn || ''));
  }
  function initials(n) { return String(n || '?').split(' ').map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase(); }
  // Earnings → Stripe Connect payouts (the connect Edge Function: action onboard = set-up link, action dashboard = Stripe Express dashboard)
  function payoutsSection(p, o) {
    o = o || {};
    var st = p.state || 'none';
    var chip = st === 'ready' ? '<span class="chip ok">Payouts on</span>' : st === 'pending' ? '<span class="chip warn">Finish set-up</span>' : st === 'off' ? '<span class="chip">Not switched on yet</span>' : '<span class="chip">Not set up</span>';
    return sec('pay', 'Payouts', chip,
      (p.toWithdraw != null ? '<div class="stats c2"><div><span class="k">To withdraw</span><span class="num">' + money(p.toWithdraw) + '</span>' + (o.demo ? '<span class="fine">Sample</span>' : '') + '</div><div><span class="k">Next payout</span><span class="num sm">' + esc(p.next || 'Weekly, Fridays') + '</span></div></div>' : '') +
      '<p class="soft">' + (st === 'ready' ? 'Stripe pays your share to your bank every week. See every payout in your Stripe dashboard.' : st === 'off' ? 'Payouts open once NSKO switches on Stripe. Nothing is paid out before that.' : 'Connect a Stripe account so NSKO can pay your share of bookings, tips and store sales to your bank.') + '</p>' +
      (st === 'off' ? '' : '<div class="rowx">' + (st === 'ready' ? '<button type="button" class="btn o sm" data-act="payoutdash">Open Stripe dashboard</button>' : '<button type="button" class="btn a sm" data-act="payoutsetup">' + (st === 'pending' ? 'Finish payout set-up' : 'Set up payouts with Stripe') + '</button>') + '</div>') +
      '<p class="fine">Stripe Connect Express. NSKO never sees your bank details.' + (o.demo ? ' Demo: nothing is connected.' : '') + '</p>');
  }
  function earningsView(e, o) {
    o = o || {};
    var free = !!e.lifetime, plan = free ? 'Lifetime free' : e.plan === 'pro' ? 'Pro' : 'Free coach plan';
    var fee = free ? 'Lifetime free: NSKO takes 0% of your bookings and store sales. Only Apple\'s and Stripe\'s own fees apply.'
      : e.plan === 'pro' ? 'On Pro, NSKO keeps 0% of your bookings and store sales. Only Apple\'s and Stripe\'s own fees apply.'
      : 'NSKO keeps 15% of each booking and store sale. Apple and Stripe take their own fees too.';
    return '<header class="vh"><h1 class="h1" tabindex="-1">Earnings</h1><p class="lede">What you made this week, what NSKO keeps, and your payouts.</p></header>' + (o.demo ? '<p class="demo-badge">Demo · sample earnings</p>' : '') +
      '<div class="stats c3"><div><span class="k">This week</span><span class="num">' + money(e.week || 0) + '</span><span class="fine">After fees</span></div><div><span class="k">Bookings this week</span><span class="num">' + (e.bookings || 0) + '</span></div><div><span class="k">Your plan</span><span class="num sm">' + plan + '</span></div></div>' +
      '<p class="note">' + fee + '</p>' +
      sec('code', 'Lifetime coach code', free ? '<span class="chip ok">Lifetime free</span>' : '', free ? '<p class="soft">Your code is applied. Everything is free for life: Pro with no monthly fee, and 0% to NSKO.</p>'
        : '<form class="form" data-form="coachcode" style="max-width:440px"><label for="cc-in">Got a code? Enter it here<input id="cc-in" name="code" autocomplete="off" autocapitalize="characters" maxlength="32" required></label><p class="msg err" role="alert"></p><div><button type="submit" class="btn w sm">Apply code</button></div><p class="fine">The code is checked on NSKO\'s server.</p></form>') +
      payoutsSection(e.payout || {}, o) +
      (free || e.plan === 'pro' ? '' : sec('pro', 'Pro', '', '<p class="soft">£24.99 a month: keep 100% of bookings and store sales. Coach plans are paid by card on the web.</p>' + (o.canBuyPro ? '<button type="button" class="btn a sm" data-act="gopro">Switch to Pro</button>' : '<p class="fine">Switching to Pro opens once NSKO card payments are live.</p>')));
  }
  function liveView(l, o) {
    o = o || {};
    if (!l.enabled) return '<header class="vh"><h1 class="h1" tabindex="-1">Go live</h1></header>' + empty('Going live isn\'t switched on yet. NSKO is connecting its video service; this tab opens the day it works.');
    if (l.on) return '<header class="vh"><h1 class="h1" tabindex="-1">You are live</h1><p class="lede">' + esc(l.title) + '</p></header>' +
      '<div class="golive"><div class="vid vf18" id="livecam">' + (l.preview || '') + '<span class="pill live"><i></i>Live</span></div><div class="sec"><div class="stats"><div><span class="k">Watching now</span><span class="num">' + (l.viewers || 0) + '</span></div></div>' +
      '<div><button type="button" class="btn end" data-act="endlive18">End</button></div></div></div>';
    return '<header class="vh"><h1 class="h1" tabindex="-1">Go live</h1><p class="lede">Stream a class or a session to the people who follow you.</p></header>' +
      '<div class="golive"><div class="vid vf18" id="livecam">' + (l.preview || '<span class="nohero">' + ic('live') + '</span>') + '<span class="pill">Camera preview</span></div>' +
      '<form class="form" data-form="golive18" style="max-width:480px"><label for="live-title">Session title<input id="live-title" name="title" maxlength="60" required></label><p class="msg err" role="alert"></p>' +
      '<div><button type="submit" class="btn a">' + ic('live') + 'Start</button></div><p class="fine">' + (o.demo ? 'Demo: the camera is a sample clip.' : 'Your browser asks to use your camera and microphone.') + '</p></form></div>';
  }
  var QUALS = ['Level 2 Gym Instructor', 'Level 3 Personal Trainer', 'Level 4 or higher', 'Group exercise or class instructor', 'Running or cycling coach (UKA, British Cycling)', 'Other'];
  var CSPORTS = ['Strength', 'Running', 'Cycling', 'Classes', 'Mobility and recovery', 'Walking and hiking', 'Boxing fitness', 'Pilates and yoga'];
  function applyForm(o) {
    o = o || {};
    if (o.status) return '<header class="vh"><h1 class="h1" tabindex="-1">Your application</h1></header>' +
      '<section class="sec"><p class="h3">' + (o.status === 'pending' ? 'Thanks. NSKO is checking your application.' : o.status === 'rejected' ? 'Your application wasn\'t approved this time.' : 'Approved') + '</p><p class="soft">' +
      (o.status === 'pending' ? 'We check your details, qualifications and insurance. You get your coach tabs here and in the app as soon as you\'re approved.' : o.status === 'rejected' ? esc(o.reason || 'Reply to the email we sent if you have questions.') : '') + '</p></section>';
    return '<header class="vh"><h1 class="h1" tabindex="-1">Apply to coach</h1><p class="lede">Real coaches, live, free to join. Tell us about you; the NSKO team checks every coach before they get the verified tick.</p></header>' + (o.demo ? '<p class="demo-badge">Demo · nothing is sent</p>' : '') +
      '<form class="form apply18" data-form="apply18"><fieldset class="sec"><legend class="h2">Your details</legend><div class="two"><label for="ap-name">Full name<input id="ap-name" name="name" autocomplete="name" required maxlength="80"></label>' +
      '<label for="ap-town">Town or city<input id="ap-town" name="town" autocomplete="address-level2" required maxlength="60"></label></div>' +
      '<div class="two"><label for="ap-ig">Instagram or website (optional)<input id="ap-ig" name="link" maxlength="120"></label><label for="ap-code">Coach code (optional)<input id="ap-code" name="code" maxlength="32" autocapitalize="characters" autocomplete="off"></label></div></fieldset>' +
      '<fieldset class="sec"><legend class="h2">Sports you coach</legend><div class="chips18">' + CSPORTS.map(function (s, i) { return '<label><input type="checkbox" name="sports" value="' + esc(s) + '"><span>' + esc(s) + '</span></label>'; }).join('') + '</div></fieldset>' +
      '<fieldset class="sec"><legend class="h2">Qualifications</legend><div class="chips18">' + QUALS.map(function (s) { return '<label><input type="checkbox" name="quals" value="' + esc(s) + '"><span>' + esc(s) + '</span></label>'; }).join('') + '</div>' +
      '<label for="ap-qd">Details (body, year, number)<textarea id="ap-qd" name="qual_detail" maxlength="400"></textarea></label></fieldset>' +
      '<fieldset class="sec"><legend class="h2">Insurance</legend><label class="chk18"><input type="checkbox" name="insured" required><span>I hold valid public liability and professional indemnity insurance for coaching, and I\'ll show it if NSKO asks.</span></label>' +
      '<label class="chk18"><input type="checkbox" name="adult" required><span>I\'m 18 or over and agree to the <a href="/preview/nsko-181p-188e1b5c/coach-terms" target="_blank" rel="noopener">coach terms</a>.</span></label></fieldset>' +
      '<p class="msg err" role="alert"></p><div><button type="submit" class="btn a">Send application</button></div></form>';
  }

  /* ---------- admin: coach applications, verified tick, Founding Coach, coach code, invite links ---------- */
  function adminCoachesView(d, o) {
    o = o || {};
    var apps = d.apps || [], coaches = d.coaches || [];
    return '<header class="vh"><h1 class="h1" tabindex="-1">Coaches</h1><p class="lede">Approve applications, give the verified tick and the Founding Coach badge, and see who each coach brings in.</p></header>' + (o.demo ? '<p class="demo-badge">Demo data</p>' : '') +
      '<div class="stats c3"><div><span class="k">Active coaches</span><span class="num">' + (d.active || 0) + '</span><span class="fine">Profile, a post and bookable hours</span></div><div><span class="k">Approved</span><span class="num">' + coaches.length + '</span></div><div><span class="k">Applications waiting</span><span class="num">' + apps.filter(function (a) { return a.status === 'pending'; }).length + '</span></div></div>' +
      '<p class="fine">Public launch target: 10 active coaches. ' + (d.active >= 10 ? 'Reached.' : (10 - (d.active || 0)) + ' to go.') + '</p>' +
      sec('apps', 'Applications', '', apps.length ? '<ul class="list wrap">' + apps.map(function (a) {
        return '<li><div class="grow"><div class="nm">' + esc(a.name) + '</div><div class="sub">' + esc((a.sports || []).join(', ')) + (a.town ? ' · ' + esc(a.town) : '') + ' · ' + esc(a.when || '') + '</div>' +
          '<div class="sub">' + esc((a.quals || []).join(', ')) + (a.qual_detail ? ' · ' + esc(a.qual_detail) : '') + '</div><div class="sub">Insurance: ' + (a.insured ? 'declared' : 'not declared') + (a.code_ok ? ' · used the lifetime code' : '') + '</div></div>' +
          (a.status === 'pending' ? '<div class="acts"><button type="button" class="btn o sm" data-act="appdecide" data-id="' + esc(a.id) + '" data-to="rejected" aria-label="Reject ' + esc(a.name) + '">Reject</button><button type="button" class="btn w sm" data-act="appdecide" data-id="' + esc(a.id) + '" data-to="approved" aria-label="Approve ' + esc(a.name) + '">Approve</button></div>'
            : '<span class="chip' + (a.status === 'approved' ? ' ok' : '') + '">' + (a.status === 'approved' ? 'Approved' : 'Rejected') + '</span>') + '</li>'; }).join('') + '</ul>'
        : empty('No applications yet. They land here and in the inbox.')) +
      sec('ver', 'Approved coaches', '', coaches.length ? '<ul class="list wrap">' + coaches.map(function (c) {
        return '<li><div class="grow"><div class="nm">' + esc(c.name) + (c.verified ? ' ' + TICK : '') + (c.founding ? ' <span class="badge">Founding Coach</span>' : '') + (c.lifetime ? ' <span class="chip">Lifetime free</span>' : '') + '</div>' +
          '<div class="sub">' + esc(c.sport || '') + ' · ' + (c.signups || 0) + ' sign-ups from their invite link' + (c.active ? ' · active' : '') + '</div></div>' +
          '<button type="button" class="sw" role="switch" aria-checked="' + !!c.verified + '" data-act="verify" data-id="' + esc(c.id) + '" aria-label="Verified tick for ' + esc(c.name) + '"><i></i><span>Verified</span></button>' +
          '<button type="button" class="sw" role="switch" aria-checked="' + !!c.founding + '" data-act="founding18" data-id="' + esc(c.id) + '" aria-label="Founding Coach badge for ' + esc(c.name) + '"><i></i><span>Founding</span></button>' +
          '<button type="button" class="btn o sm" data-act="invitelink" data-id="' + esc(c.id) + '" data-url="' + esc(c.invite || '') + '" aria-haspopup="dialog">Invite link</button></li>'; }).join('') + '</ul>'
        : empty('No approved coaches yet.'));
  }
  function coachCodeView(cc, o) {
    o = o || {};
    return sec('ccode', 'Lifetime coach code', cc.on ? '<span class="chip ok">On for new coaches</span>' : '<span class="chip warn">Off for new coaches</span>',
      '<p class="soft">A coach who enters this code at sign-up or in their account gets everything free for life: Pro with no monthly fee, and NSKO keeps 0%. Checked on the server, not case-sensitive.</p>' +
      '<form class="form" data-form="ccset" style="max-width:440px"><label for="cc-code">Current code<input id="cc-code" name="code" value="' + esc(cc.code || '') + '" maxlength="32" autocapitalize="characters" autocomplete="off" required></label><p class="msg err" role="alert"></p>' +
      '<div class="rowx"><button type="submit" class="btn w sm">Save code</button><button type="button" class="sw" role="switch" aria-checked="' + !!cc.on + '" data-act="ccon"><i></i><span>Accept for new coaches</span></button></div></form>' +
      '<h3 class="h3" style="margin-top:14px">Who used it (' + (cc.used || []).length + ')</h3>' + ((cc.used || []).length ? '<ul class="list">' + cc.used.map(function (u) { return '<li><div class="grow"><div class="nm">' + esc(u.name) + '</div><div class="sub">' + esc(u.when || '') + '</div></div><span class="chip">Lifetime free</span></li>'; }).join('') + '</ul>' : '<p class="fine">No coach has used it yet.</p>') +
      (o.demo ? '<p class="fine">Demo: nothing is saved.</p>' : ''), 'cc18');
  }
  function inboxView(items, o) {
    o = o || {}; var f = o.filter || 'all', TYPES = [['all', 'All'], ['report', 'Reports'], ['application', 'Coach applications'], ['help', 'NSKO chats'], ['contact', 'Contact']];
    var list = items.filter(function (m) { return f === 'all' || m.type === f; });
    return '<header class="vh"><h1 class="h1" tabindex="-1">Inbox</h1><p class="lede">Reports, coach applications, NSKO chats handed to the team, and contact messages. Reports are answered within 24 hours.</p></header>' + (o.demo ? '<p class="demo-badge">Demo data</p>' : '') +
      '<div class="filters seg" role="group" aria-label="Show">' + TYPES.map(function (t) { var n = items.filter(function (m) { return t[0] === 'all' || m.type === t[0]; }).length; return '<button type="button" class="fbtn" data-act="inboxf" data-f="' + t[0] + '" aria-pressed="' + (t[0] === f) + '">' + t[1] + (n ? ' · ' + n : '') + '</button>'; }).join('') + '</div>' +
      (list.length ? '<div class="inb18">' + list.map(function (m) {
        var lbl = { report: 'Report', application: 'Coach application', help: 'NSKO chat', contact: 'Contact', block: 'Block' }[m.type] || m.type;
        return '<details class="inb"><summary><span class="chip' + (m.type === 'report' ? ' warn' : '') + '">' + esc(lbl) + '</span><span class="nm">' + esc(m.from || '') + '</span><span class="mute" style="margin-left:auto;font-size:14.5px">' + esc(m.when || '') + '</span><span class="sub">' + esc(m.t || '') + '</span></summary>' +
          '<div class="full"><p>' + esc(m.full || m.t || '') + '</p>' + (m.overdue ? '<p class="msg err">Over 24 hours old: answer this first.</p>' : '') +
          '<div class="acts">' + (m.type === 'report' ? '<button type="button" class="btn o sm" data-act="rep18" data-id="' + esc(m.id) + '" data-do="dismiss">Dismiss</button>' + (m.canRemove === false ? '' : '<button type="button" class="btn o sm" data-act="rep18" data-id="' + esc(m.id) + '" data-do="remove">Remove content</button>') + '<button type="button" class="btn end sm" data-act="rep18" data-id="' + esc(m.id) + '" data-do="suspend">Suspend account</button>'
            : m.type === 'application' ? '<a class="btn o sm" href="' + o.base + '/preview/nsko-181p-188e1b5c/coaches">Open in Coaches</a>' : '<button type="button" class="btn o sm" data-act="inbdone" data-id="' + esc(m.id) + '">Mark done</button>') + '</div></div></details>';
      }).join('') + '</div>' : empty(f === 'all' ? 'Inbox zero. New reports, applications and messages land here.' : 'Nothing here.'));
  }

  /* ====================== NSKO 1.8.1 purple relaunch (Ernest, 3 Dec 2026): shared by the preview and the live portal ======================
     The AI is called NSKO. The paid tier is the 24/7 Pocket Coach (£9.99 a month or £79.99 a year, first month free, bought in the iPhone app).
     Apple Health is the only health source. A ▶ appears only where an exercise really has a video (no dead links). */
  // the NSKO avatar: a soft matte purple character with powder eyes (CSS only; a still under reduced motion). Not a real person.
  function avatar(cls) { return '<span class="nskoav' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><i class="e1"></i><i class="e2"></i><i class="mo"></i></span>'; }
  function wordmark() { return 'NSKO<span class="wmd">.</span>'; }

  /* ---------- 30-day plan: Overview · Workouts · Nutrition · Habits · Milestones, the day grid and the Focus card ---------- */
  var DAY7 = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  // the same rule as public.exercise_key(name) on the server ("Goblet squat 3x10" -> goblet-squat)
  function exKey(n) { return String(n || '').toLowerCase().trim().replace(/\([^)]*\)/g, ' ').replace(/\s+\d.*$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
  function exList(s) { return (s.ex || s.exercises || []).map(function (e) { return Array.isArray(e) ? { name: e[0], dose: e[1] || '', key: e[2] || exKey(e[0]) } : { name: e.name, dose: e.dose || e.sets || '', key: e.key || e.exercise_key || exKey(e.name) }; }); }
  function planExercises(p) { var out = {}; (p.sessions || []).forEach(function (s) { exList(s).forEach(function (e) { if (!out[e.key]) out[e.key] = e.name; }); }); return out; }
  function planView(p, o) {
    o = o || {}; p = p || {};
    var vids = o.videos || {}, days = p.days || 30, now = p.dayN || 1, today = DAY7[(new Date().getDay() + 6) % 7], nv = 0;
    var grid = ''; for (var i = 1; i <= days; i++) grid += '<li class="' + (i < now ? 'done' : i === now ? 'now' : '') + '"><span class="sr">Day ' + i + (i < now ? ', done' : i === now ? ', today' : '') + '</span></li>';
    var segs = [['overview', 'Overview'], ['workouts', 'Workouts'], ['nutrition', 'Nutrition'], ['habits', 'Habits'], ['milestones', 'Milestones']];
    var tag = o.demo ? '<span class="sample">Sample</span>' : '';
    var sessions = (p.sessions || []).map(function (s) {
      var ex = exList(s);
      return '<li class="wday"><span class="dpill' + (s.day === today ? ' today' : '') + '"' + (s.day === today ? ' aria-label="' + esc(s.day) + ', today"' : '') + '>' + esc(s.day) + '</span><div class="grow"><p class="wt">' + esc(s.title) + (s.time ? ' · ' + esc(s.time) : '') + (s.minutes ? ' <span class="fine">' + s.minutes + ' min</span>' : '') + '</p>' +
        (ex.length ? '<p class="wex">' + ex.map(function (e) {
          var v = vids[e.key]; if (v) nv++;
          return '<span class="ex">' + esc(e.name) + (e.dose ? ' ' + esc(e.dose) : '') + (v ? '<button type="button" class="exv" data-act="exvideo" data-key="' + esc(e.key) + '" data-name="' + esc(e.name) + '" data-dose="' + esc(e.dose) + '" aria-haspopup="dialog" aria-label="Form video: ' + esc(e.name) + '">' + ic('play') + '</button>' : '') + '</span>';
        }).join('<span class="dotsep" aria-hidden="true"> · </span>') + '</p>' : '') + '</div></li>';
    }).join('');
    var n = p.nutrition || {};
    return '<header class="vh"><h1 class="h1" tabindex="-1">Your 30-day plan</h1>' + (p.summary ? '<p class="lede">' + esc(p.summary) + '</p>' : '') + '</header>' +
      (p.note ? '<p class="note">' + esc(p.note) + ' ' + tag + '</p>' : '') +
      '<div class="segw"><div class="filters seg" role="group" aria-label="Plan sections">' + segs.map(function (s, i) { return '<button type="button" class="fbtn" data-act="seg" data-t="' + s[0] + '" aria-pressed="' + (i === 0) + '">' + s[1] + '</button>'; }).join('') + '</div>' +
      '<div data-seg="overview">' + sec('pd', days + ' days', '<span class="fine">Day ' + now + '</span>', '<ol class="days" aria-label="Plan days">' + grid + '</ol>') +
        sec('fo', 'Focus', tag, (p.focus || []).length ? '<ul class="list">' + p.focus.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<p class="fine">Your focus shows here once NSKO builds your plan.</p>') + '</div>' +
      '<div data-seg="workouts" hidden>' + sec('wo', 'This week', tag, sessions ? '<ul class="wdays">' + sessions + '</ul>' : '<p class="fine">No sessions yet.</p>') +
        '<p class="fine">' + (nv ? 'Tap ▶ for the form video, sets and a form tip.' : 'A ▶ appears next to an exercise once its form video is in the NSKO library' + (o.demo ? ' (none in this demo).' : '.')) + '</p></div>' +
      '<div data-seg="nutrition" hidden>' + sec('nu', 'Daily targets', tag, (n.kcal || n.protein_g || n.water_l ? '<div class="macro">' + (n.kcal ? '<div><b>' + Number(n.kcal).toLocaleString('en-GB') + '</b><span>kcal</span></div>' : '') + (n.protein_g ? '<div><b>' + n.protein_g + ' g</b><span>protein</span></div>' : '') + (n.water_l ? '<div><b>' + n.water_l + ' l</b><span>water</span></div>' : '') + '</div>' : '<p class="fine">No targets yet.</p>') +
        ((n.notes || []).length ? '<ul class="list">' + n.notes.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '<p class="fine">Targets are general guidance, not medical advice.</p>') + '</div>' +
      '<div data-seg="habits" hidden>' + sec('ha', 'Habits', tag, (p.habits || []).length ? '<ul class="list">' + p.habits.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<p class="fine">No habits yet.</p>') + '</div>' +
      '<div data-seg="milestones" hidden>' + sec('ms', 'Milestones', tag, (p.milestones || []).length ? '<ul class="list">' + p.milestones.map(function (m) { return '<li><span class="mwk' + (m.done ? ' got' : '') + '">Week ' + esc(m.week) + '</span><span class="grow">' + esc(m.goal) + '</span>' + (m.done ? '<span class="chip win">Done</span>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="fine">No milestones yet.</p>') + '</div></div>';
  }
  // the ▶ sheet: the video (Cloudflare Stream), sets and reps, a form tip and "Check my form"
  function exerciseSheet(e, v, o) {
    o = o || {};
    var uid = v && /^[A-Za-z0-9_-]{6,64}$/.test(v.stream_uid || '') ? v.stream_uid : '';
    return '<div class="exs">' + (uid ? '<div class="exvid"><iframe src="https://iframe.videodelivery.net/' + uid + '" title="Form video: ' + esc(e.name) + '" loading="lazy" allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>' : '') +
      (v && v.coach ? '<p class="chip">From your coach</p>' : '') +
      '<dl class="exdl">' + (e.dose ? '<div><dt>Sets and reps</dt><dd>' + esc(e.dose) + '</dd></div>' : '') + (v && v.form_tip ? '<div><dt>Form tip</dt><dd>' + esc(v.form_tip) + '</dd></div>' : '') + '</dl>' +
      '<button type="button" class="btn a wide" data-act="formcheck">' + ic('eye') + 'Check my form</button><p class="fine">Check my form uses your camera in the NSKO app (24/7 Pocket Coach). NSKO is AI: general guidance, not medical advice.</p></div>';
  }

  /* ---------- Apple Health stats (the only health source). No data: the tile is hidden, never a made-up number ---------- */
  var METRICS = [['steps', 'Steps', ''], ['sleep_min', 'Sleep', ''], ['active_kcal', 'Active calories', 'kcal'], ['rhr', 'Resting heart rate', 'bpm'], ['hrv', 'HRV', 'ms'], ['weight_kg', 'Weight', 'kg'], ['vo2max', 'VO2 max', 'ml/kg/min'], ['spo2', 'Blood oxygen', '%']];
  function mval(k, v) { v = Number(v); if (k === 'sleep_min') return Math.floor(v / 60) + 'h ' + ('0' + Math.round(v % 60)).slice(-2); if (k === 'steps' || k === 'active_kcal') return Math.round(v).toLocaleString('en-GB'); if (k === 'weight_kg' || k === 'vo2max') return v.toFixed(1); return String(Math.round(v)); }
  function spark(v) {
    v = (v || []).filter(function (x) { return x != null && isFinite(x); }); if (v.length < 2) return '';
    var mx = Math.max.apply(null, v), mn = Math.min.apply(null, v), w = 120, h = 36;
    var pts = v.map(function (x, i) { return (i * w / (v.length - 1)).toFixed(1) + ',' + (h - 4 - (h - 8) * (x - mn) / ((mx - mn) || 1)).toFixed(1); }).join(' ');
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><polyline points="' + pts + '"/></svg>';
  }
  function hasMetrics(m) { return METRICS.some(function (x) { return m && m[x[0]] && m[x[0]].v != null; }); }
  function metricTiles(m, o) {
    o = o || {};
    var t = METRICS.filter(function (x) { return m && m[x[0]] && m[x[0]].v != null; });
    return '<ul class="tiles">' + t.map(function (x) { var d = m[x[0]]; return '<li class="tile"><div class="th"><b>' + x[1] + '</b><span>' + esc(d.src || 'Apple Health') + '</span></div><p class="tv">' + mval(x[0], d.v) + (x[2] ? '<small>' + x[2] + '</small>' : '') + '</p><p class="ts">' + ((d.series || []).length > 1 ? 'Last 7 days' : 'Today') + '</p>' + spark(d.series) + '</li>'; }).join('') + '</ul>';
  }
  function connectCard(o) {
    o = o || {};
    return '<section class="panel hl conn18" aria-labelledby="h-conn"><div class="sh"><h2 class="h2" id="h-conn">Connect in the NSKO app</h2></div><p class="soft">Apple Health connects in the NSKO app on your iPhone. Once it syncs, your steps, sleep and heart numbers show here too. We read them to shape your plan; they are never sold.</p>' +
      (o.appLink ? '<div><a class="btn o sm" href="' + esc(o.appLink) + '">Get the NSKO app</a></div>' : '') + '</section>';
  }
  function homeHealth(m, o) {
    o = o || {};
    if (!hasMetrics(m)) return o.web ? connectCard(o) : '';
    var pick = ['steps', 'sleep_min', 'active_kcal'].filter(function (k) { return m[k] && m[k].v != null; });
    return sec('ah', 'Today from Apple Health', o.demo ? '<span class="sample">Sample</span>' : '',
      '<ul class="ahc">' + pick.map(function (k) { var x = METRICS.filter(function (y) { return y[0] === k; })[0]; return '<li><span class="k">' + x[1] + '</span><b>' + mval(k, m[k].v) + (x[2] ? '<small> ' + x[2] + '</small>' : '') + '</b></li>'; }).join('') + '</ul>' +
      '<a class="link" href="' + esc(o.more || '#health') + '">All your stats</a>');
  }
  // readiness from Apple Health sleep, HRV and resting heart rate; null (hidden) without enough data
  function readinessFrom(m) {
    if (!m || !m.sleep_min || !m.hrv || !m.rhr || m.sleep_min.v == null || m.hrv.v == null || m.rhr.v == null) return null;
    function avg(a) { a = (a || []).filter(function (x) { return isFinite(x); }); return a.length ? a.reduce(function (t, x) { return t + x; }, 0) / a.length : null; }
    var hb = avg(m.hrv.series) || m.hrv.v, rb = avg(m.rhr.series) || m.rhr.v;
    var s = Math.min(1, m.sleep_min.v / 480) * 40 + Math.max(0, Math.min(1.3, m.hrv.v / hb)) / 1.3 * 35 + Math.max(0, Math.min(1.2, rb / m.rhr.v)) / 1.2 * 25;
    return Math.max(5, Math.min(99, Math.round(s)));
  }
  function dial(p) {
    var n = 46, out = '', cx = 110, cy = 104, R = 86, a0 = 135, span = 270;
    for (var i = 0; i < n; i++) {
      var a = (a0 + span * i / (n - 1)) * Math.PI / 180, on = i / (n - 1) <= p / 100, l = i % 5 === 0 ? 13 : 9;
      out += '<line x1="' + (cx + R * Math.cos(a)).toFixed(1) + '" y1="' + (cy + R * Math.sin(a)).toFixed(1) + '" x2="' + (cx + (R - l) * Math.cos(a)).toFixed(1) + '" y2="' + (cy + (R - l) * Math.sin(a)).toFixed(1) + '" class="' + (on ? 'on' : '') + '"/>';
    }
    var ae = (a0 + span * p / 100) * Math.PI / 180;
    return '<svg class="dial" viewBox="0 0 220 190" role="img" aria-label="Readiness ' + p + ' percent">' + out + '<circle cx="' + (cx + (R - 22) * Math.cos(ae)).toFixed(1) + '" cy="' + (cy + (R - 22) * Math.sin(ae)).toFixed(1) + '" r="5" class="dot"/><text x="' + cx + '" y="' + (cy + 12) + '" text-anchor="middle" class="dv">' + p + '%</text></svg>';
  }
  function readinessCard(p, o) {
    o = o || {}; if (p == null) return '';
    var msg = p >= 80 ? 'Primed for effort. Train as planned.' : p >= 60 ? 'Steady. Train, but keep the top set easy.' : 'Take it easy today. A walk and a stretch.';
    return sec('rd', 'Readiness', '<span class="sample">' + (o.demo ? 'Sample · ' : '') + 'from Apple Health</span>', '<div class="dialw">' + dial(p) + '<p class="soft">' + msg + '</p>' + (o.checkin ? '<button type="button" class="btn o sm" data-act="checkin" aria-haspopup="dialog">Check in</button>' : '') + '</div>');
  }
  function healthView(m, o) {
    o = o || {};
    return '<header class="vh"><h1 class="h1" tabindex="-1">Your stats</h1><p class="lede">Steps, sleep, heart and more from Apple Health. Each tile shows the last 7 days.</p></header>' + (o.demo ? '<p class="demo-badge">Demo · sample Apple Health data</p>' : '') +
      (hasMetrics(m) ? sec('mt', 'From Apple Health', '<span class="fine">' + METRICS.filter(function (x) { return m[x[0]] && m[x[0]].v != null; }).length + ' of 8</span>', metricTiles(m, o)) + '<p class="fine">A number you haven\'t shared from Apple Health is left out, never guessed. Not medical advice.</p>' : connectCard(o)) +
      (o.extra || '');
  }

  /* ---------- membership: Free and the 24/7 Pocket Coach ---------- */
  function pocketPanel(s, o) {
    o = o || {}; s = s || {};
    var st = s.status || 'none', days = s.trialDaysLeft;
    var head = st === 'active' ? 'Your 24/7 Pocket Coach is on' : st === 'trial' ? '24/7 Pocket Coach: first month free' + (days != null ? ', ' + days + (days === 1 ? ' day' : ' days') + ' left' : '') : st === 'expired' ? 'Your 24/7 Pocket Coach has ended' : '24/7 Pocket Coach';
    return '<section class="panel hl ai18" aria-labelledby="h-aic"><div class="sh"><h2 class="h2" id="h-aic">' + esc(head) + '</h2>' + (o.demo ? '<span class="demo-badge" style="margin:0">Demo</span>' : '') + '</div>' +
      '<p class="soft">NSKO builds your daily plan, scans your meals and checks your form. Everything else stays free.</p>' +
      '<ul class="pr18"><li><b>£9.99 a month</b> or <b>£79.99 a year</b></li><li>The <b>first month is free</b> (Apple\'s free trial), then the plan price</li><li>Renews until you cancel. Cancel at least 24 hours before it renews and you keep it to the end of the period.</li></ul>' +
      (st === 'active' ? '<p class="fine">Manage or cancel where you subscribed: iPhone Settings, your name, Subscriptions.</p>'
        : '<p class="fine">On the web this is information only. You subscribe in the NSKO app on iPhone, and Restore purchases is there too (More, Subscription). Once you subscribe, it works here as well.</p>') +
      '<p class="fine">NSKO is AI. General fitness guidance, not medical advice. See the <a href="/preview/nsko-181p-188e1b5c/terms">terms</a> and <a href="/preview/nsko-181p-188e1b5c/privacy">privacy notice</a>.</p></section>';
  }
  function membershipView(s, o) {
    o = o || {}; s = s || {};
    var on = s.status === 'active' || s.status === 'trial';
    return '<header class="vh"><h1 class="h1" tabindex="-1">Your membership</h1><p class="lede">' + (on ? '24/7 Pocket Coach' : 'Free') + '. Change or cancel in the NSKO app at any time.</p></header>' + (o.demo ? '<p class="demo-badge">Demo · nothing is charged</p>' : '') +
      '<div class="grid2 tiers181"><section class="plan' + (on ? '' : ' hl') + '" aria-labelledby="h-free"><div class="rowx"><h2 class="h2" id="h-free">Free</h2>' + (on ? '' : '<span class="chip role">Your plan</span>') + '</div><p class="pr">£0</p>' +
        '<ul class="ticks">' + ['The NSKO app and this portal', 'Real coaches: follow, message and book', 'Live classes', 'Your feed and your family', 'Workout videos', 'Apple Health stats', 'Ask NSKO about the app'].map(function (x) { return '<li>' + ic('ok') + '<span>' + x + '</span></li>'; }).join('') + '</ul></section>' +
      '<section class="plan' + (on ? ' hl' : '') + '" aria-labelledby="h-pc"><div class="rowx"><h2 class="h2" id="h-pc">24/7 Pocket Coach</h2>' + (on ? '<span class="chip role">Your plan</span>' : '') + '</div><p class="pr">£9.99<small> a month</small></p><p class="fine">or £79.99 a year. First month free.</p>' +
        '<ul class="ticks">' + ['Everything in Free', 'NSKO\'s daily plan, updated weekly from Apple Health', 'Meal scanner', 'Form coach: Check my form'].map(function (x) { return '<li>' + ic('ok') + '<span>' + x + '</span></li>'; }).join('') + '</ul>' +
        (on ? '<p class="fine">Manage it in iPhone Settings, your name, Subscriptions.</p>' : '<p class="fine">Subscribe in the NSKO app on iPhone. Purchases are made through your Apple account.</p>') + '</section></div>' +
      '<section class="panel" aria-labelledby="h-rp"><div class="sh"><h2 class="h2" id="h-rp">Restore purchases</h2></div><p class="soft">Bought the 24/7 Pocket Coach on another iPhone? Open the NSKO app, More, Subscription, Restore purchases.</p></section>' +
      '<p class="fine">NSKO is AI. General fitness guidance, not medical advice.</p>';
  }

  /* ---------- photos: profile and background (member-photos bucket, compressed in the browser) ---------- */
  function photosView(ph, o) {
    o = o || {}; ph = ph || {};
    function box(kind, url, label, hint) {
      return '<section class="sec ph181" aria-labelledby="h-ph-' + kind + '"><div class="sh"><h2 class="h2" id="h-ph-' + kind + '">' + label + '</h2></div>' +
        '<div class="phrow"><span class="phprev ' + kind + '">' + (url ? '<img src="' + esc(url) + '" alt="Your ' + label.toLowerCase() + '">' : '<span class="fine">No photo</span>') + '</span>' +
        '<div class="phacts"><label class="btn a sm phpick">' + ic('up') + (url ? 'Change' : 'Choose a photo') + '<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" data-chg="photo" data-kind="' + kind + '" class="sr"></label>' +
        (url ? '<button type="button" class="btn o sm" data-act="photodel" data-kind="' + kind + '">Remove photo</button>' : '') + '<p class="fine">' + hint + '</p></div></div><p class="msg err" role="alert" id="ph-msg-' + kind + '"></p></section>';
    }
    return '<header class="vh"><h1 class="h1" tabindex="-1">Photos</h1><p class="lede">Your profile photo, and a background photo that sits behind the glass. Only you, your family and your coach can see them.</p></header>' + (o.demo ? '<p class="demo-badge">Demo · photos stay in this tab and are never uploaded</p>' : '') +
      box('avatar', ph.avatar, 'Profile photo', 'Squared and shrunk to 512 px on your device before upload.') +
      box('background', ph.background, 'Background photo', 'Shrunk to 1600 px on your device. A dark layer keeps text easy to read.') +
      '<p class="fine">No body scans or progress photos. Photos are stored in NSKO\'s storage in the UK/EU and deleted with your account.</p>';
  }
  // resize in the browser: JPEG, longest side `max` px (square crop for the avatar)
  function compressImage(file, max, square) {
    return new Promise(function (ok, no) {
      if (!file || !/^image\//.test(file.type || 'image/')) { no(new Error('type')); return; }
      if (file.size > 25 * 1024 * 1024) { no(new Error('big')); return; }
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var w = im.naturalWidth, h = im.naturalHeight, sx = 0, sy = 0, sw = w, sh = h;
        if (square) { var m = Math.min(w, h); sx = (w - m) / 2; sy = (h - m) / 2; sw = sh = m; }
        var k = Math.min(1, max / Math.max(sw, sh)), cw = Math.round(sw * k), ch = Math.round(sh * k);
        var c = doc.createElement('canvas'); c.width = cw; c.height = ch; var g = c.getContext('2d');
        g.drawImage(im, sx, sy, sw, sh, 0, 0, cw, ch); URL.revokeObjectURL(url);
        c.toBlob(function (b) { if (b) ok(b); else no(new Error('encode')); }, 'image/jpeg', .85);
      };
      im.onerror = function () { URL.revokeObjectURL(url); no(new Error('read')); };
      im.src = url;
    });
  }

  /* ---------- More: Crew and You ---------- */
  function moreView(groups, o) {
    o = o || {};
    return '<header class="vh"><h1 class="h1" tabindex="-1">More</h1>' + (o.lede ? '<p class="lede">' + o.lede + '</p>' : '') + '</header>' +
      groups.map(function (g, gi) {
        return sec('mg' + gi, esc(g.title), '', '<ul class="morel">' + g.items.map(function (x) { return '<li><a href="' + esc(x[0]) + '"><span class="mic">' + (x[2] || '') + '</span><span class="grow"><b>' + esc(x[1]) + '</b>' + (x[3] ? '<span class="fine">' + esc(x[3]) + '</span>' : '') + '</span><span aria-hidden="true" class="chev">›</span></a></li>'; }).join('') + '</ul>');
      }).join('') + (o.foot || '');
  }

  /* ---------- NSKO chat (help, support, plan questions) ---------- */
  function nskoView(log, o) {
    o = o || {};
    return '<header class="vh nskoh">' + avatar('lg') + '<div><h1 class="h1" tabindex="-1">NSKO</h1><p class="fine ailine">NSKO is AI. It answers questions about NSKO and your plan, and passes refunds and complaints to the NSKO team.</p></div></header>' +
      (o.demo ? '<p class="demo-badge">Demo · replies are samples</p>' : '') +
      (o.gate || ('<ol class="chatlog" id="help-log" role="log" aria-live="polite" aria-label="Chat with NSKO">' + log.map(function (m) { return '<li class="bub' + (m.me ? ' me' : '') + '">' + esc(m.t) + (m.s ? '<span class="sample">Sample reply</span>' : '') + '</li>'; }).join('') + '</ol>' +
        '<form class="composer" data-form="help" autocomplete="off"><label class="sr" for="help-in">Ask NSKO anything</label><input class="in" id="help-in" name="t" placeholder="Ask NSKO anything" maxlength="1000"><button type="submit" class="ib send" aria-label="Send">' + ic('send') + '</button></form>' +
        (o.capLine ? '<p class="fine">' + esc(o.capLine) + '</p>' : ''))) +
      (o.tools || '') + (o.membership || '');
  }

  /* ---------- live: members (now and booked classes), coaches (Go live, minutes, tips, chat, schedule) ---------- */
  var LIVE_HOURS = { starter: 2, pro: 20 };
  function minutesLeft(plan, used) { var cap = (LIVE_HOURS[plan] || 2) * 60; return { cap: cap, left: Math.max(0, cap - (used || 0)) }; }
  function hm(min) { var h = Math.floor(min / 60), m = min % 60; return (h ? h + ' h ' : '') + (m || !h ? m + ' min' : ''); }
  function classesList(list, o) {
    o = o || {};
    return list.length ? '<ul class="list wrap cls181">' + list.map(function (c) {
      return '<li><div class="grow"><div class="nm">' + esc(c.title) + '</div><div class="sub">' + esc(c.when) + (c.minutes ? ' · ' + c.minutes + ' min' : '') + (c.coach ? ' · ' + esc(c.coach) : '') + (c.booked != null && o.coach ? ' · ' + c.booked + ' booked' : '') + '</div></div>' +
        (o.coach ? (c.id ? '<button type="button" class="btn o sm" data-act="clsdel" data-id="' + esc(c.id) + '" aria-label="Cancel ' + esc(c.title) + '">Cancel class</button>' : '')
          : '<button type="button" class="btn ' + (c.mine ? 'o' : 'a') + ' sm" data-act="clsbook" data-id="' + esc(c.id) + '" aria-pressed="' + !!c.mine + '">' + (c.mine ? 'Booked · remind me' : 'Book') + '</button>') + '</li>';
    }).join('') + '</ul>' : empty(o.coach ? 'No classes scheduled. Add one below and members can book it.' : 'No live classes booked yet. Coaches add them here.');
  }
  function goLiveView(l, o) {
    o = o || {}; l = l || {};
    var ml = minutesLeft(l.plan, l.used), cap = '<p class="mleft"><b>' + hm(ml.left) + '</b> of ' + hm(ml.cap) + ' left this month <span class="fine">(' + (l.plan === 'pro' ? 'Pro' : 'Starter') + ': ' + (LIVE_HOURS[l.plan] || 2) + ' h a month)</span></p>';
    var tips = '<ul class="ticks tips181">' + ['Face a window or a lamp, not away from it', 'Prop your phone at chest height, landscape', 'Say hello by name as people join', 'Members can tip you; NSKO keeps 20% after Apple\'s share'].map(function (x) { return '<li>' + ic('ok') + '<span>' + x + '</span></li>'; }).join('') + '</ul>';
    if (!l.enabled) return '<header class="vh"><h1 class="h1" tabindex="-1">Go live</h1></header>' + empty('Going live isn\'t switched on yet. NSKO is connecting its video service; this opens the day it works.') + (o.schedule || '');
    if (l.on) return '<header class="vh"><h1 class="h1" tabindex="-1">You are live</h1><p class="lede">' + esc(l.title) + '</p></header>' + (o.demo ? '<p class="demo-badge">Demo · sample viewers and chat</p>' : '') +
      '<div class="golive"><div class="vid vf18" id="livecam">' + (l.preview || '') + '<span class="pill live"><i></i>Live</span></div><div class="sec"><div class="stats"><div><span class="k">Watching now</span><span class="num" id="cl-view">' + (l.viewers || 0) + '</span></div><div><span class="k">Tips</span><span class="num" id="cl-tips">' + money(l.tips || 0) + '</span></div></div>' + cap +
      '<h2 class="h2">Chat</h2><ol class="lchat" id="cl-chat" aria-live="off" aria-label="Live chat">' + (l.chat || []).map(function (c) { return '<li><b>' + esc(c[0]) + '</b>' + esc(c[1]) + '</li>'; }).join('') + '</ol>' +
      '<div><button type="button" class="btn end" data-act="endlive18">End live</button></div></div></div>';
    return '<header class="vh"><h1 class="h1" tabindex="-1">Go live</h1><p class="lede">Stream a class or a session to the people who follow you.</p></header>' + (o.demo ? '<p class="demo-badge">Demo · the camera is a sample clip</p>' : '') +
      '<div class="golive"><div class="vid vf18" id="livecam">' + (l.preview || '<span class="nohero">' + ic('live') + '</span>') + '<span class="pill">Camera preview</span></div>' +
      '<form class="form gl181" data-form="golive18"><label for="live-title">Title<input id="live-title" name="title" maxlength="60" required placeholder="Step class: all levels"></label>' + cap + '<p class="msg err" role="alert"></p>' +
      '<button type="submit" class="btn a golivebtn"' + (ml.left ? '' : ' disabled') + '>' + ic('live') + 'Go live</button><p class="fine">' + (o.demo ? 'Demo: nothing is streamed.' : 'Your browser asks to use your camera and microphone.') + '</p>' + tips + '</form></div>' + (o.schedule || '');
  }
  function scheduleSection(list, o) {
    o = o || {};
    return sec('lcs', 'Live classes', o.demo ? '<span class="sample">Sample</span>' : '', classesList(list, { coach: true }) +
      '<form class="form" data-form="clsadd" style="max-width:560px"><label for="cl-t">Class title<input id="cl-t" name="title" maxlength="60" required placeholder="Saturday circuit"></label>' +
      '<div class="two"><label for="cl-d">Day<input id="cl-d" name="date" type="date" required></label><label for="cl-h">Time<input id="cl-h" name="time" type="time" required value="18:30"></label></div>' +
      '<label for="cl-m">Minutes<input id="cl-m" name="minutes" type="number" min="10" max="180" value="45" inputmode="numeric"></label><p class="msg err" role="alert"></p><div><button type="submit" class="btn w sm">Schedule class</button></div>' +
      '<p class="fine">Members book in the app and here, and get a reminder 15 minutes before.</p></form>');
  }

  /* ---------- coach: workout videos (upload, assign to an exercise and a client) ---------- */
  function coachVideosView(d, o) {
    o = o || {}; d = d || {};
    var ex = d.exercises || {}, keys = Object.keys(ex).sort(function (a, b) { return ex[a] < ex[b] ? -1 : 1; });
    return '<header class="vh"><h1 class="h1" tabindex="-1">Workout videos</h1><p class="lede">Upload your own form video and give it to a client for an exercise. Your video replaces NSKO\'s for that client.</p></header>' + (o.demo ? '<p class="demo-badge">Demo · nothing is uploaded</p>' : '') +
      sec('vup', 'Upload and assign', '', '<form class="form" data-form="vupload" style="max-width:560px"><label for="vu-f">Video<input id="vu-f" name="file" type="file" accept="video/*" required></label>' +
        '<div class="two"><label for="vu-x">Exercise<select id="vu-x" name="ex">' + keys.map(function (k) { return '<option value="' + esc(k) + '">' + esc(ex[k]) + '</option>'; }).join('') + '</select></label>' +
        '<label for="vu-c">Client<select id="vu-c" name="client"><option value="">All my clients</option>' + (d.clients || []).map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('') + '</select></label></div>' +
        '<p class="msg err" role="alert"></p><div><button type="submit" class="btn a sm">' + ic('save') + 'Upload video</button></div><p class="fine">Real footage of you only. Up to 2 minutes, filmed side-on so the form is clear.</p></form>') +
      sec('vl', 'Your videos', '', (d.list || []).length ? '<ul class="list wrap">' + d.list.map(function (v) { return '<li><div class="grow"><div class="nm">' + esc(v.title) + '</div><div class="sub">' + esc(v.client || 'All my clients') + (v.when ? ' · ' + esc(v.when) : '') + '</div></div><span class="chip">' + esc(v.status || 'Ready') + '</span></li>'; }).join('') + '</ul>' : empty('No videos yet. Upload one above.'));
  }

  /* ---------- admin: which exercises have a form video ---------- */
  function adminVideosView(rows, o) {
    o = o || {};
    var miss = rows.filter(function (r) { return !r.has; });
    return '<header class="vh"><h1 class="h1" tabindex="-1">Workout videos</h1><p class="lede">Every exercise used in members\' plans, and which still need a form video. No video means no ▶ in the plan.</p></header>' + (o.demo ? '<p class="demo-badge">Demo data</p>' : '') +
      '<div class="stats c3"><div><span class="k">Exercises in plans</span><span class="num">' + rows.length + '</span></div><div><span class="k">With a video</span><span class="num">' + (rows.length - miss.length) + '</span></div><div><span class="k">Missing a video</span><span class="num">' + miss.length + '</span></div></div>' +
      sec('vx', 'Exercises', '<span class="fine">Missing first</span>', rows.length ? '<ul class="list wrap">' + rows.slice().sort(function (a, b) { return (a.has - b.has) || (a.name < b.name ? -1 : 1); }).map(function (r) {
        return '<li><div class="grow"><div class="nm">' + esc(r.name) + '</div><div class="sub"><code>' + esc(r.key) + '</code>' + (r.title ? ' · ' + esc(r.title) : '') + (r.coaches ? ' · ' + r.coaches + ' coach ' + (r.coaches === 1 ? 'video' : 'videos') : '') + '</div></div>' +
          (r.has ? '<span class="chip ok">' + ic('ok') + 'Has video</span>' : '<span class="chip warn"><span class="sev warn" aria-hidden="true"></span>Missing</span>') + '</li>'; }).join('') + '</ul>' : empty('No exercises yet. They show here once plans use them.'));
  }

  /* ---------- the coach profile as members see it (the reference layout): photo, name, tick, Book / DM / Search, Posts · Services · Store · Reviews ---------- */
  function profileView(c, o) {
    o = o || {};
    var own = !!o.own, base = o.base || '#', ph = c.photo ? '<img class="cp-ph" src="' + esc(c.photo) + '" alt="' + esc(c.name) + '">' : '<span class="cp-ph cp-ini" aria-hidden="true">' + esc(initials(c.name)) + '</span>';
    var posts = c.posts || [], svc = c.services || [], prods = c.products || [], revs = c.reviews || [];
    var stats = [[posts.length, posts.length === 1 ? 'post' : 'posts'], [svc.length, svc.length === 1 ? 'session' : 'sessions'], [prods.length, prods.length === 1 ? 'download' : 'downloads']];
    var tag = o.demo ? '<span class="sample">Sample</span>' : '';
    return '<header class="vh cp"><div class="cp-top">' + ph + '<div class="cp-id"><h1 class="h1 cp-nm" tabindex="-1">' + esc(c.name) + (c.verified ? ' ' + TICK : '') + '</h1>' +
      '<p class="cp-meta">' + [c.sport, c.place, c.from ? 'from ' + money(c.from) : ''].filter(Boolean).map(esc).join(' · ') + '</p>' +
      '<p class="rowx">' + (c.founding ? '<span class="badge">Founding Coach</span>' : '') + (c.lifetime && own ? '<span class="chip">Lifetime free</span>' : '') + (o.demo ? '<span class="sample">Sample profile</span>' : '') + '</p></div></div>' +
      '<ul class="cp-stats">' + stats.map(function (x) { return '<li><b>' + x[0] + '</b><span>' + x[1] + '</span></li>'; }).join('') + '</ul>' +
      (c.bio ? '<p class="lede">' + esc(c.bio) + '</p>' : (own ? '<p class="fine">Add a bio so members know who you are.</p>' : '')) + ((c.spec || []).length ? '<p class="cp-spec">' + c.spec.map(esc).join(' · ') + '</p>' : '') +
      (own ? '<div class="rowx cp-acts"><a class="btn a sm" href="' + base + 'golive">' + ic('live') + 'Go live</a><a class="btn o sm" href="' + base + 'store">Edit store</a><a class="btn o sm" href="' + base + 'chat">Messages</a><button type="button" class="btn o sm" data-act="shareprofile" data-url="' + esc(c.url || '') + '" aria-haspopup="dialog">' + ic('share') + 'Share</button></div>'
        : '<div class="rowx cp-acts"><button type="button" class="btn a" data-act="book" data-id="' + esc(c.id) + '">Book</button><button type="button" class="btn o" data-act="dm" data-id="' + esc(c.id) + '" aria-haspopup="dialog">DM</button>' +
          '<a class="btn o" href="' + base + 'coaches">‹ Search</a><button type="button" class="btn o" data-act="follow" data-id="' + esc(c.id) + '" aria-pressed="' + !!c.following + '">' + (c.following ? 'Following' : 'Follow') + '</button>' +
          '<button type="button" class="ib" data-act="coachmenu" data-id="' + esc(c.id) + '" aria-haspopup="dialog" aria-label="Report or block ' + esc(c.name) + '">' + ic('flag') + '</button></div>') +
      '</header>' +
      '<div class="filters seg" role="group" aria-label="Profile sections">' + [['posts', 'Posts'], ['services', 'Services'], ['store', 'Store'], ['reviews', 'Reviews']].map(function (t, i) { return '<button type="button" class="fbtn" data-act="ptab" data-t="' + t[0] + '" aria-pressed="' + (i === 0) + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<section class="ptab" data-pt="posts" aria-label="Posts">' + (posts.length ? '<ul class="ptiles">' + posts.map(function (p) {
        var m = p.img ? '<img src="' + esc(p.img) + '" alt="' + esc(p.alt || '') + '" loading="lazy">' : p.video ? '<video src="' + esc(p.video) + '" muted playsinline preload="metadata" aria-hidden="true"></video>' : p.loop ? '<img src="/preview/nsko-181p-188e1b5c/media/' + esc(p.loop) + '.jpg" alt="" loading="lazy">' : '';
        return '<li class="ptile">' + m + '<span class="pill">' + (p.isVideo ? '▶ Video' : 'Photo') + '</span><span class="pcap">' + (p.title ? esc(p.title) + '<br>' : '') + esc(p.when || '') + '</span>' + (own ? '' : '<button type="button" class="ib ptm" data-act="postmenu18" data-id="' + esc(p.id || '') + '" aria-haspopup="dialog" aria-label="Report or remove this post">' + ic('flag') + '</button>') + '</li>';
      }).join('') + '</ul>' : empty(own ? 'No posts yet. Post a workout or go live and it shows here.' : 'No posts yet.')) + '</section>' +
      '<section class="ptab sec" data-pt="services" aria-label="Services" hidden><div class="sh"><h2 class="h2">Services</h2>' + tag + '</div>' + (svc.length ? '<ul class="list svc">' + svc.map(function (s) {
        return '<li><span class="grow">' + esc(s.name) + (s.delivery ? '<span class="sub" style="display:block">' + (s.delivery === 'remote' ? 'Remote' : 'In person') + '</span>' : '') + '</span><span class="chip price">' + money(s.price) + '</span>' + (own ? (s.id && !o.demo ? '<button type="button" class="btn o sm" data-act="delsvc" data-id="' + esc(s.id) + '">Remove</button>' : '') : '<button type="button" class="btn a sm" data-act="book" data-id="' + esc(c.id) + '" aria-label="Book ' + esc(s.name) + '">Book</button>') + '</li>'; }).join('') + '</ul>' : '<p class="fine">No sessions listed yet.</p>') + '</section>' +
      '<section class="ptab" data-pt="store" aria-label="Store" hidden>' + (o.demo ? '<p class="sample">Sample store · demo, nothing is charged</p>' : '') + (prods.length ? '<ul class="shop">' + prods.map(function (p, i) {
        return '<li class="sc"><span class="scg t-' + esc(p.kind) + '" aria-hidden="true"><b>' + esc(KINDS[p.kind] || 'Download') + '</b><i>NSKO</i></span><p class="nm">' + esc(p.name) + '</p><p class="pr">' + money(p.price) + '</p><button type="button" class="btn a sm" data-act="' + (own ? 'editprod' : 'prod') + '" data-i="' + i + '" aria-haspopup="dialog" aria-label="' + (own ? 'Edit ' : 'Buy ') + esc(p.name) + '">' + (own ? 'Edit' : 'Buy') + '</button></li>'; }).join('') + '</ul>' : empty('No downloads yet.')) + '<p class="fine">Digital only: plans, PDF guides, video courses and session packs.</p></section>' +
      '<section class="ptab sec" data-pt="reviews" aria-label="Reviews" hidden><div class="sh"><h2 class="h2">Reviews</h2>' + (o.demo && revs.length ? '<span class="sample">Sample reviews</span>' : '') + '</div>' + (revs.length ? '<ul class="list">' + revs.map(function (x) {
        return '<li><div class="grow"><div class="nm">' + esc(x.who) + '</div><div class="sub">' + esc(x.t) + '</div></div>' + (own ? '' : '<button type="button" class="ib plain" data-act="report" data-what="Review" data-c="' + esc(c.id) + '" data-target="Review by ' + esc(x.who) + '" aria-haspopup="dialog" aria-label="Report this review">' + ic('flag') + '</button>') + '</li>'; }).join('') + '</ul>' : '<p class="fine">No reviews yet. Reviews come from members who booked a session.</p>') + '</section>';
  }

  /* ---------- help bubble (the 3D orb is gone): a small frosted-glass bubble, chat and voice stay ---------- */
  function helpBubble() { return avatar(); }

  /* ---------- video frame progress ring ---------- */
  function wireRings(root) {
    $$('[data-ring] video', root).forEach(function (v) {
      if (v.__ring) return; v.__ring = 1;
      var p = v.parentNode.querySelector('.ring18 .p'); if (!p) return;
      v.addEventListener('timeupdate', function () { if (v.duration) p.setAttribute('stroke-dasharray', (119.4 * v.currentTime / v.duration).toFixed(1) + ' 120'); });
    });
  }
  function vplay(el) { var v = el.parentNode.querySelector('video'); if (!v) return; if (v.paused) { v.muted = false; v.play().catch(function () {}); el.setAttribute('aria-label', 'Pause video'); el.classList.add('on'); } else { v.pause(); el.setAttribute('aria-label', 'Play video'); el.classList.remove('on'); } }

  window.NSKO18 = {
    esc: esc, ic: ic, mark: mark, TICK: TICK, sec: sec, empty: empty, money: money, when: when, ago: ago, kind: kind, gps: gps, sportLabel: sportLabel, SPORTS: SPORTS,
    units: units, setUnits: setUnits, dist: dist, dur: dur, durWords: durWords, pace: pace, speed: speed, hasHR: hasHR,
    totals: totals, weekRange: weekRange, monthRange: monthRange, pbs: pbs, streak: streak, recap: recap, badges: badges,
    flameCard: flameCard, recapCard: recapCard, badgeList: badgeList, routeSvg: routeSvg, trim: trim,
    historyView: historyView, summaryView: summaryView, mountMap: mountMap, unmountMap: unmountMap, setStyle: function (s) { setStyle(s); }, replay: replay,
    shareCardHTML: shareCardHTML, scToggle: scToggle, shareTo: shareTo,
    feedView: feedView, postCard: postCard, repostDialog: repostDialog, shareGrid: shareGrid, socialTo: socialTo,
    crewView: crewView, stageView: stageView, shareProfileDialog: shareProfileDialog, shelf: shelf, productDialog: productDialog, storeEditor: storeEditor, KINDS: KINDS,
    workoutsView: workoutsView, clientsView: clientsView, earningsView: earningsView, liveView: liveView, applyForm: applyForm, CHAPTERS: CHAPTERS,
    adminCoachesView: adminCoachesView, coachCodeView: coachCodeView, inboxView: inboxView, aiCoachPanel: pocketPanel, pocketPanel: pocketPanel, helpBubble: helpBubble,
    avatar: avatar, wordmark: wordmark, exKey: exKey, exList: exList, planExercises: planExercises, planView: planView, exerciseSheet: exerciseSheet, METRICS: METRICS, hasMetrics: hasMetrics, metricTiles: metricTiles,
    connectCard: connectCard, homeHealth: homeHealth, readinessFrom: readinessFrom, readinessCard: readinessCard, dial: dial, healthView: healthView, membershipView: membershipView, photosView: photosView,
    compressImage: compressImage, moreView: moreView, nskoView: nskoView, minutesLeft: minutesLeft, classesList: classesList, goLiveView: goLiveView, scheduleSection: scheduleSection,
    coachVideosView: coachVideosView, adminVideosView: adminVideosView, profileView: profileView, initials: initials, DAY7: DAY7,
    wireRings: wireRings, vplay: vplay
  };
})();
