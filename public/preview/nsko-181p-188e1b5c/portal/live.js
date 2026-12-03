/* NSKO live portal (1.8): what a real, signed-in member, coach or admin sees on the web.
   Zero demo data: every screen reads the live database through Supabase (publishable key + the person's own session; RLS decides
   what they may see). Empty tables show honest empty states. Server names follow supabase/CONTRACT-1.8.md.
   The build replaces the placeholders below. Only the publishable key ever goes here. */
(function () {
  'use strict';
  var CFG = { url: "https://eudndwpndpuuwksbxwlp.supabase.co", key: "sb_publishable_p4esFaFLQ5V7VqVfjS9M2g_ySOX7dig" };
  var UNBUILT = CFG.url.slice(0, 2) === '__';
  var N = window.NSKO18, doc = document;
  if (!N) return;
  var esc = N.esc, ic = N.ic, sec = N.sec, empty = N.empty;
  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || doc).querySelectorAll(s)); }
  var ss = { get: function (k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }, set: function (k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }, del: function (k) { try { sessionStorage.removeItem(k); } catch (e) {} } };
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  var BASE = CFG.url.replace(/\/+$/, ''), FN = BASE + '/functions/v1/';

  /* ---------- session + REST (no library: PostgREST and Edge Functions over fetch) ---------- */
  var SES = null;
  function hdr(extra) { var h = { apikey: CFG.key, Authorization: 'Bearer ' + SES.token, 'Content-Type': 'application/json' }; for (var k in (extra || {})) h[k] = extra[k]; return h; }
  function refresh() {
    if (!SES || !SES.refresh) return Promise.reject(new Error('expired'));
    return fetch(BASE + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: SES.refresh }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.access_token) throw new Error('expired'); SES.token = j.access_token; SES.refresh = j.refresh_token; SES.exp = Date.now() + (j.expires_in || 3600) * 1000; ss.set('nsko.real', SES); }); });
  }
  function call(url, opt, again) {
    var p = SES.exp && SES.exp - Date.now() < 60000 ? refresh().catch(function () {}) : Promise.resolve();
    return p.then(function () { return fetch(url, { method: opt.method || 'GET', headers: hdr(opt.headers), body: opt.body ? JSON.stringify(opt.body) : undefined }); }).then(function (r) {
      if (r.status === 401 && !again) return refresh().then(function () { return call(url, opt, true); }, function () { expired(); throw new Error('expired'); });
      return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {} if (!r.ok) { var e = new Error((j && (j.message || j.error)) || ('HTTP ' + r.status)); e.status = r.status; e.body = j; throw e; } return { j: j, r: r }; });
    });
  }
  function rest(path, opt) { return call(BASE + '/rest/v1/' + path, opt || {}).then(function (x) { return x.j; }); }
  function count(table, filter) { return call(BASE + '/rest/v1/' + table + '?select=*' + (filter ? '&' + filter : '') + '&limit=1', { headers: { Prefer: 'count=exact', Range: '0-0' } }).then(function (x) { var c = x.r.headers.get('content-range') || ''; return +(c.split('/')[1]) || 0; }); }
  function rpc(name, body) { return rest('rpc/' + name, { method: 'POST', body: body || {} }); }
  function fn(name, body) { return call(FN + name, { method: 'POST', body: body || {} }).then(function (x) { return x.j || {}; }); }
  // CONTRACT 1: the server word filter refuses with P0001 + hint content_blocked; show its message as it is
  function blocked(e) { return e && e.body && (e.body.hint === 'content_blocked' || e.body.code === 'P0001') && e.body.message ? e.body.message : null; }
  function soft(p, dflt) { return p.catch(function () { return dflt; }); }   // a table that isn't there yet reads as empty, never as fake data
  function inList(ids) { return '(' + ids.map(function (x) { return '"' + String(x).replace(/"/g, '') + '"'; }).join(',') + ')'; }

  /* ---------- toasts and dialogs (same look as the preview) ---------- */
  function toast(msg) { var t = $('#toasts'); if (!t) return; var open = $$('dialog[open]'); if (open.length && t.parentNode !== open[open.length - 1]) open[open.length - 1].appendChild(t); t.innerHTML = ''; var d = doc.createElement('div'); d.className = 'toast'; d.textContent = msg; t.appendChild(d); setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 4200); }
  var dn = 0;
  function dlg(o) {
    var d = doc.createElement('dialog'), id = 'ldlg' + (++dn);
    d.className = 'dlg ' + (o.cls || ''); d.setAttribute('aria-labelledby', id);
    d.innerHTML = '<div class="dlg-in"><div class="dlg-hd"><h2 id="' + id + '">' + esc(o.title) + '</h2><button type="button" class="ib plain" data-act="close" aria-label="Close">' + ic('x') + '</button></div>' + o.html + '</div>';
    doc.body.appendChild(d);
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    d.addEventListener('close', function () { var t = $('#toasts'); if (t && t.parentNode === d) doc.body.appendChild(t); if (d.parentNode) d.parentNode.removeChild(d); });
    d.showModal(); return d;
  }
  function closeTop() { var o = $$('dialog[open]'); if (o.length) o[o.length - 1].close(); }
  var pending = null;
  function ask(title, text, ok, f, red) { pending = f; dlg({ title: title, html: '<p class="soft">' + esc(text) + '</p><div class="acts"><button type="button" class="btn o" data-act="close">Cancel</button><button type="button" class="btn ' + (red ? 'end' : 'w') + '" data-act="confirm">' + esc(ok) + '</button></div>' }); }
  function fmsg(f, t) { var m = $('.msg', f); if (m) { m.textContent = ''; setTimeout(function () { m.textContent = t; }, 30); } }

  /* ---------- who is signed in ---------- */
  var ME = null, cur = { tab: null, arg: null }, cache = {}, PH = { avatar: null, background: null };
  // NSKO 1.8.1 (purple brief §3, §5): six tabs in the floating bar; a 4th item of 1 = lives under More
  var TABS = {
    member: [['home', 'Home', 'home'], ['plan', 'Plan', 'cal'], ['live', 'Live', 'live'], ['coaches', 'Coaches', 'people'], ['nsko', 'NSKO', 'nsko'], ['more', 'More', 'more'],
      ['crew', 'Crew', 'cup', 1], ['feed', 'Feed', 'feed', 1], ['messages', 'Messages', 'chat', 1], ['track', 'Runs and rides', 'shoe', 1], ['health', 'Your stats', 'heart', 1], ['photos', 'Photos', 'camera', 1],
      ['membership', 'Subscription', 'card', 1], ['settings', 'Settings', 'lock', 1], ['help', 'Help', 'help', 1]],
    coach: [['home', 'Home', 'home'], ['clients', 'Clients', 'people'], ['bookings', 'Bookings', 'cal'], ['golive', 'Go live', 'live'], ['chat', 'Chat', 'chat'], ['more', 'More', 'more'],
      ['mypage', 'My page', 'user', 1], ['workouts', 'Workouts', 'play', 1], ['videos', 'Workout videos', 'up', 1], ['store', 'Store', 'bag', 1], ['earnings', 'Earnings', 'pound', 1], ['track', 'Runs and rides', 'shoe', 1],
      ['photos', 'Photos', 'camera', 1], ['settings', 'Settings', 'lock', 1], ['help', 'Help', 'help', 1]],
    admin: [['inbox', 'Inbox', 'inbox'], ['house', 'Overview', 'chart'], ['coaches', 'Coaches', 'user'], ['code', 'Coach code', 'lock'], ['office', 'Live Office', 'office'], ['globe', 'Globe', 'globe'], ['live', 'Live', 'live'], ['videos', 'Workout videos', 'play']]
  };
  var IC = {
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2', feed: 'M4 6h16M4 12h16M4 18h10', shoe: 'M3 16c0-2 1.3-3.3 3-3.6l4-1 2.3-4.6c.4-.9 1.6-1.2 2.3-.5l1.3 1.3c.7.7 1.9.7 2.6 0l1-1c.6-.4 1.4 0 1.6.6l1.9 5.6V18H3zM3 18h20',
    people: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 19v-1a4 4 0 0 0-3-3.9M15.5 3.2a3.5 3.5 0 0 1 0 6.6', cup: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8',
    chat: 'M20 15a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z', spark: 'M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z', help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .9-1 1.5v.4M12 16.8h.01',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1', play: 'M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM10 8.5v7l6-3.5z', bag: 'M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1',
    pound: 'M16 6.5A3.5 3.5 0 0 0 9.5 8v4.5c0 2.5-.8 4.5-2.5 6.5h10M7.5 12.5h7', inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5', chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2',
    office: 'M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5zM12 8.6l3 1.7v3.4l-3 1.7-3-1.7v-3.4z', globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z',
    live: 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14', apply: 'M12 5v14M5 12h14', home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', nsko: 'M12 21c-4.4 0-8-3-8-7.6C4 7.8 7.6 3 12 3s8 4.8 8 10.4C20 18 16.4 21 12 21zM9.2 11v1.4M14.8 11v1.4M9.6 16c1.4.9 3.4.9 4.8 0', heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z', camera: 'M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', card: 'M3 6h18v12H3zM3 10h18M7 15h4', up: 'M12 16V4M7 9l5-5 5 5M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4', more: 'M5 12h.01M12 12h.01M19 12h.01', out: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9', trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'
  };
  function nic(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (n === 'more' ? 3 : 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' + IC[n] + '"/></svg>'; }

  function start(session) {
    SES = session; if (UNBUILT || !SES || !SES.token) return false;
    var el = $('#app'); $('#signin').hidden = true; $('#real').hidden = true; el.hidden = false;
    el.innerHTML = '<div class="bgw" aria-hidden="true"><i class="bgph none"></i></div><main class="realin" id="stage" tabindex="-1"><p class="soft">Loading your NSKO…</p></main>';
    call(BASE + '/auth/v1/user', {}).then(function (x) {
      var u = x.j || {}; SES.uid = u.id; SES.email = u.email || SES.email; ss.set('nsko.real', SES);
      return Promise.all([rest('profiles?id=eq.' + u.id + '&select=*'), soft(rest('pt_profiles?user_id=eq.' + u.id + '&select=*'), [])]);
    }).then(function (r) {
      var p = (r[0] || [])[0] || {}, pt = (r[1] || [])[0] || null;
      ME = { id: SES.uid, email: SES.email, name: p.full_name || (SES.email || '').split('@')[0], first: (p.full_name || '').split(' ')[0] || 'there', p: p, pt: pt };
      // CONTRACT 8: the app switches to coach tabs when profiles.role = 'pt' (set by admin_approve_application)
      ME.role = p.role === 'admin' ? 'admin' : p.role === 'pt' ? 'coach' : 'member';
      ME.pocket = ['trial', 'active'].indexOf(p.ai_coach_status) > -1 && (!p.ai_coach_until || new Date(p.ai_coach_until) >= new Date());
      ME.lifetime = !!p.lifetime_free;
      ME.tabs = TABS[ME.role].slice();
      return Promise.all([liveEnabled(), ME.role === 'member' ? soft(rpc('my_coach_application'), null) : null, ME.role === 'coach' ? soft(rpc('my_coach_status'), null) : null]).then(function (x) {
        ME.live = x[0]; var app = x[1]; ME.cs = x[2] || {};
        if (x[2]) { ME.lifetime = !!x[2].lifetime_free || ME.lifetime; }
        ME.applied = !!(app && app.id && app.status === 'new');
        if (ME.role === 'member') ME.tabs.push(['apply', ME.applied ? 'Application' : 'Become a coach', 'apply', 1]);
      });
    }).then(function () {
      // a coach's invite link (/join?coach=CODE or /i/CODE): claimed once after sign-in, which also follows that coach
      return loadPhotos(ME.p);
    }).then(function () {
      var inv = ls.get('nsko-invite');
      if (inv && ME.role === 'member') soft(rpc('claim_coach_invite', { p_code: inv }), null).then(function (j) { ls.set('nsko-invite', ''); if (j && j.ok) toast('You now follow the coach who invited you.'); });
      shell(); route();
    }).catch(function (e) {
      if (e && e.message === 'expired') return;
      $('#stage').innerHTML = '<a class="wm" href="/">NSKO</a><h1 class="h1">We couldn\'t load your account</h1><p class="lede">Check your connection and try again.</p><div class="rowx"><button type="button" class="btn w" data-act="reload">Try again</button><button type="button" class="btn o" data-act="signout">Sign out</button></div>';
    });
    return true;
  }
  function expired() { ss.del('nsko.real'); toast('You were signed out. Sign in again.'); setTimeout(function () { location.href = location.pathname; }, 1200); }
  function liveEnabled() { return soft(fn('live', { action: 'status' }).then(function (j) { return j.enabled === true; }), false); }   // provider-agnostic: hidden unless the server says it works

  function mains() { return ME.tabs.filter(function (t) { return !t[3]; }); }
  function sub(t) { return ME.tabs.some(function (x) { return x[0] === t && x[3]; }); }
  function shell() {
    var tabs = mains(), many = ME.role === 'admin' && tabs.length > 6, BAR = 5, mem = ME.role === 'member';
    doc.body.setAttribute('data-role', ME.role === 'admin' ? 'admin' : ME.role === 'coach' ? 'coach' : 'member');
    $('#app').innerHTML = '<div class="bgw" aria-hidden="true"><i class="bgph' + (PH.background ? '' : ' none') + '" id="bgph"' + (PH.background ? ' style="background-image:url(\'' + PH.background + '\')"' : '') + '></i></div>' +
      '<header class="hdr"><div class="hdr-in"><a class="wm" href="#' + tabs[0][0] + '" aria-label="NSKO, go to ' + tabs[0][1] + '">' + N.wordmark() + '</a>' +
      '<div class="row2"><span class="chip role">' + (ME.role === 'admin' ? 'Admin' : ME.role === 'coach' ? 'Coach' : 'Member') + '</span></div><span class="sp"></span>' +
      (mem && !ME.pocket ? '<a class="btn a sm upg" href="#membership">Upgrade</a>' : '') + (ME.role !== 'admin' ? '<a class="avbtn" href="#' + (mem ? 'nsko' : 'help') + '" aria-label="Ask NSKO">' + N.avatar() + '</a>' : '') +
      '<button type="button" class="acct" data-act="account" aria-haspopup="dialog" aria-label="Account, ' + esc(ME.name) + '"><span class="who">' + esc(ME.name) + '</span>' + (PH.avatar ? '<img class="av" src="' + PH.avatar + '" alt="">' : '<span class="av t" aria-hidden="true">' + esc(ME.name.charAt(0).toUpperCase()) + '</span>') + '</button></div></header>' +
      '<nav class="nav" aria-label="Sections"><ul>' + tabs.map(function (t, i) { return '<li' + (many && i >= BAR ? ' class="x"' : '') + '><a href="#' + t[0] + '" data-tab="' + t[0] + '">' + nic(t[2]) + '<span>' + t[1] + '</span></a></li>'; }).join('') +
      (many ? '<li class="morebtn"><button type="button" data-act="more" aria-haspopup="dialog">' + nic('more') + '<span>More</span></button></li>' : '') + '</ul></nav>' +
      '<div class="shell-main"><main id="stage" class="stage" tabindex="-1"></main></div>';
  }
  function parse() { var p = location.hash.replace(/^#\/?/, '').split('/'); return { tab: p[0] || '', arg: p[1] ? decodeURIComponent(p[1]) : '' }; }
  function has(t) { return ME.tabs.some(function (x) { return x[0] === t; }) || (t === 'clientact' && ME.role === 'coach'); }
  function route() {
    if (!ME) return;
    var p = parse();
    if (!has(p.tab)) { location.replace('#' + ME.tabs[0][0]); if (!has(p.tab) && p.tab === ME.tabs[0][0]) return; p = { tab: ME.tabs[0][0], arg: '' }; }
    cur.tab = p.tab; cur.arg = p.arg;
    var nt = p.tab === 'clientact' ? 'clients' : sub(p.tab) ? 'more' : p.tab;
    $$('.nav a').forEach(function (a) { if (a.getAttribute('data-tab') === nt) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    doc.title = ((ME.tabs.filter(function (t) { return t[0] === p.tab; })[0] || [0, 'Clients'])[1]) + ' · NSKO';
    paint();
  }
  window.addEventListener('hashchange', function () { if (ME) { $$('dialog[open]').forEach(function (d) { d.close(); }); route(); } });
  var seq = 0;
  function paint() {
    var st = $('#stage'); if (!st) return; N.unmountMap();
    var my = ++seq, v = VIEWS[cur.tab];
    st.innerHTML = '<div class="view v-' + cur.tab + '"><p class="soft" role="status">Loading…</p></div>';
    Promise.resolve().then(function () { return v(cur.arg); }).then(function (html) {
      if (my !== seq) return;
      st.innerHTML = '<div class="view v-' + cur.tab + ' enter">' + html + '</div>'; N.wireRings(st);
      var h = $('h1', st); if (h) h.focus({ preventScroll: true });
      if (AFTER[cur.tab]) AFTER[cur.tab](cur.arg);
    }).catch(function (e) {
      if (my !== seq || (e && e.message === 'expired')) return;
      st.innerHTML = '<div class="view"><header class="vh"><h1 class="h1" tabindex="-1">Couldn\'t load this</h1></header>' + empty('Something went wrong loading this page. Check your connection and try again.', '<button type="button" class="btn o" data-act="retry">Try again</button>') + '</div>';
    });
  }
  function head(t, lede) { return '<header class="vh"><h1 class="h1" tabindex="-1">' + t + '</h1>' + (lede ? '<p class="lede">' + lede + '</p>' : '') + '</header>'; }

  /* ---------- data, shaped for the NSKO18 screens ---------- */
  var D = {
    acts: function (uid) {
      return soft(rest('activities?user_id=eq.' + (uid || ME.id) + '&select=*&order=started_at.desc&limit=500'), []).then(function (rows) { return rows.map(actOf); });
    },
    follows: function () { return soft(rest('follows?member_id=eq.' + ME.id + '&select=coach_id'), []).then(function (r) { return r.map(function (x) { return x.coach_id; }); }); },
    family: function () { return soft(rest('family_links?user_id=eq.' + ME.id + '&select=family_id'), []).then(function (r) { return r.length ? r[0].family_id : null; }); },
    coaches: function () { return soft(rest('pt_profiles?approved=eq.true&select=user_id,display_name,bio,location,specialities,blue_tick,founding_coach,slug&order=created_at.asc&limit=200'), []); }
  };
  // CONTRACT 4: splits are per km [{m,s,hr}] (only full km count for PBs), hr_zones {z1_s..z5_s}, route_polyline = Google encoded, precision 5
  function actOf(a) {
    var sp = Array.isArray(a.splits) ? a.splits.filter(function (x) { return x && x.m >= 1000; }).map(function (x) { return x.s; }) : null, z = a.hr_zones;
    return { id: a.id, sport: a.type || a.sport, race: !!a.is_race, title: a.title || a.race_name, started_at: a.started_at, duration_s: a.moving_s || a.duration_s, distance_m: a.distance_m ? +a.distance_m : 0,
      elev_gain_m: a.elevation_gain_m != null ? +a.elevation_gain_m : null, avg_hr: a.avg_hr, max_hr: a.max_hr, kcal: a.calories, splits: sp && sp.length ? sp : null,
      zones: z ? [z.z1_s || 0, z.z2_s || 0, z.z3_s || 0, z.z4_s || 0, z.z5_s || 0] : null, finish_s: a.finish_time_s, route: routeOf(a), user_id: a.user_id };
  }
  function decodePoly(str) {
    var i = 0, lat = 0, lng = 0, out = [];
    while (i < str.length) {
      var b, sh = 0, r = 0; do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); lat += r & 1 ? ~(r >> 1) : r >> 1;
      sh = 0; r = 0; do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); lng += r & 1 ? ~(r >> 1) : r >> 1;
      out.push([lat / 1e5, lng / 1e5]);
    }
    return out;
  }
  function routeOf(a) {
    if (typeof a.route_polyline === 'string' && a.route_polyline) { try { var d = decodePoly(a.route_polyline); return d.length > 1 ? d : null; } catch (e) { return null; } }
    var r = a.route || a.route_points || a.polyline; if (!r) return null;
    if (typeof r === 'string') { try { r = JSON.parse(r); } catch (e) { return null; } }
    if (r && r.type === 'LineString') r = r.coordinates.map(function (c) { return [c[1], c[0]]; });
    return Array.isArray(r) && r.length > 1 ? r.map(function (p) { return Array.isArray(p) ? [p[0], p[1]] : [p.lat, p.lng]; }) : null;
  }
  function mapkitToken() { return fn('mapkit-token', {}).then(function (j) { return j && j.token ? j.token : null; }); }

  var VIEWS = {}, AFTER = {};
  /* ---- member + coach: Today ---- */
  VIEWS.today = function () {
    var coach = ME.role === 'coach';
    return Promise.all([D.acts(), soft(rest('plan_tasks?user_id=eq.' + ME.id + '&select=*&order=created_at.asc&limit=30'), []),
      coach ? soft(rest('bookings?pt_id=eq.' + ME.id + '&select=id,service,starts_at,status,price_pence&status=in.(requested,confirmed)&order=starts_at.asc&limit=20'), []) : soft(rest('bookings?member_id=eq.' + ME.id + '&select=id,service,starts_at,status,pt_id&status=in.(requested,confirmed)&order=starts_at.asc&limit=5'), []),
      soft(rest('messages?recipient_id=eq.' + ME.id + '&read_at=is.null&select=id'), []), soft(rpc('my_streak'), null), monday0() ? soft(rpc('weekly_recap'), null) : null]).then(function (r) {
      var acts = r[0], tasks = r[1], bk = r[2], unread = r[3].length;
      var monday = new Date().getDay() === 1, sk = r[4], rc = r[5];
      var streakN = sk && sk.days != null ? +sk.days : N.streak(acts.map(function (a) { return a.started_at; }));
      var recap = rc && rc.week_start ? { from: new Date(rc.week_start), to: new Date(new Date(rc.week_end).getTime() + 864e5), t: { n: rc.workouts || 0, m: +rc.distance_m || 0, s: +rc.moving_s || 0 }, best: rc.best_effort ? { sport: rc.best_effort.type, distance_m: +rc.best_effort.distance_m } : null } : null;
      return '<header class="vh greet"><h1 class="h1" tabindex="-1">Hello, ' + esc(ME.first) + '</h1>' + (ME.lifetime && coach ? '<p class="lede"><span class="chip ok">Lifetime free</span></p>' : '') + '</header>' +
        (ME.applied ? '<section class="panel hl"><div class="sh"><h2 class="h2">Application under review</h2></div><p class="soft">NSKO is checking your coach application. Your coach tabs appear here as soon as you\'re approved.</p></section>' : '') +
        N.flameCard(streakN, false) + (monday ? N.recapCard(recap, false) : '') +
        sec('tasks', "Today's list", '', tasks.length ? '<ul class="list tasks">' + tasks.map(function (t) { return '<li><label><input type="checkbox" data-chg="task" data-id="' + esc(t.id) + '"' + (t.done_at || t.done ? ' checked' : '') + '><span>' + esc(t.title || t.body || t.text) + '</span></label></li>'; }).join('') + '</ul>'
          : '<p class="fine">No tasks today. Your plan and reminders show here when you have them.</p>') +
        (coach ? sec('bk', 'Bookings', '<span class="fine">' + unread + (unread === 1 ? ' new message' : ' new messages') + '</span>', bk.length ? '<ul class="list">' + bk.map(function (b) { return '<li><div class="grow"><div class="nm">' + esc(b.service) + '</div><div class="sub">' + (b.starts_at ? esc(N.when(b.starts_at)) : 'Time to agree') + '</div></div><span class="chip' + (b.status === 'confirmed' ? ' ok' : '') + '">' + (b.status === 'confirmed' ? 'Confirmed' : 'Requested') + '</span></li>'; }).join('') + '</ul>' : '<p class="fine">No bookings yet.</p>') +
            '<p class="rowx"><a class="btn o sm" href="#earnings">This week\'s earnings</a></p>'
          : sec('next', 'Booked sessions', '', bk.length ? '<ul class="list">' + bk.map(function (b) { return '<li><div class="grow"><div class="nm">' + esc(b.service) + '</div><div class="sub">' + (b.starts_at ? esc(N.when(b.starts_at)) : 'Time to agree') + '</div></div></li>'; }).join('') + '</ul>' : '<p class="fine">Nothing booked. <a class="link" href="#coaches">Find a coach</a></p>')) +
        (acts.length ? '' : empty('No activity yet. Start one from Track in the NSKO app on iPhone.'));
    });
  };
  function monday0() { return new Date().getDay() === 1; }
  /* ---- Feed: coaches you follow + your family, filter Coaches · Family · All ---- */
  VIEWS.feed = function () {
    // CONTRACT 6: one RPC; RLS already hides blocked people and demo rows
    var f = cache.feedF || 'all';
    return Promise.all([rpc('feed', { p_filter: f, p_limit: 50 }), soft(rest('family_links?user_id=eq.' + ME.id + '&select=family_id'), [])]).then(function (r) {
      var rows = r[0] || [], fam = (r[1][0] || {}).family_id || null;
      var discover = !rows.length && f !== 'family' ? soft(rpc('feed', { p_filter: 'coaches', p_limit: 20, p_discover: true }), []) : Promise.resolve([]);
      return discover.then(function (d) {
        var posts = rows.map(feedItem), disc = (d || []).map(feedItem);
        cache.posts = posts.concat(disc); cache.fam = fam;
        return N.feedView(posts, { filter: f, hasFamily: !!fam, findCoaches: '<a class="btn o sm" href="#coaches">Find coaches</a>',
          familyForm: fam && f === 'family' ? '<form class="form" data-form="fampost" style="max-width:560px"><label for="fp-in">Share a win with your family<input id="fp-in" name="t" maxlength="300"></label><p class="msg err" role="alert"></p><div><button type="submit" class="btn w sm">Post</button></div></form>' : '' }) +
          (disc.length ? sec('disc', 'Coaches on NSKO', '<span class="fine">Follow one to fill your feed</span>', '<ul class="feed18">' + disc.map(function (p) { return N.postCard(p, {}); }).join('') + '</ul>') : '');
      });
    }, function (e) {
      if (e && (e.status === 404 || /42883|does not exist/.test(e.message))) return head('Feed') + empty('The feed opens as soon as it is switched on on the server.');
      throw e;
    });
  };
  function feedItem(x) {
    var media = x.media_path ? (/^https:/.test(x.media_path) ? x.media_path : BASE + '/storage/v1/object/public/' + (x.item_type === 'family_post' ? 'family-media/' : 'pt-media/') + x.media_path.replace(/^\/+/, '')) : null;
    var fam = x.item_type === 'family_post' || (x.item_type === 'repost' && x.family_id);
    var srcKind = x.item_type === 'workout' ? 'workout' : x.item_type === 'coach_post' ? 'pt_post' : x.repost_source_kind;
    return { id: x.id, kind: x.item_type, srcKind: srcKind, srcId: x.item_type === 'repost' ? x.repost_source_id : x.id, coachId: x.coach_id,
      src: fam && x.item_type !== 'repost' ? 'family' : 'coach', by: x.coach_name || x.author_name || 'NSKO', verified: !!x.verified, sport: x.coach_sport || '',
      repostBy: x.item_type === 'repost' ? x.author_name : null, when: N.ago(x.created_at), text: [x.title, x.body || (x.workout && x.workout.body)].filter(Boolean).join(' · '),
      video: x.media_kind === 'video' ? media : null, img: x.media_kind !== 'video' ? media : null, liked: !!x.liked_by_me, likes: x.likes || 0, comments: x.comments || 0, commentsOn: !!x.comments_on,
      href: x.coach_id ? '#coaches/' + x.coach_id : null };
  }
  /* ---- Track: history, totals, PBs; summary with the two 3D maps ---- */
  VIEWS.track = function (arg) {
    return D.acts().then(function (acts) { cache.acts = acts; var a = arg ? acts.filter(function (x) { return String(x.id) === arg; })[0] : null; return arg ? N.summaryView(a, { base: '#track' }) : N.historyView(acts, { base: '#track' }); });
  };
  AFTER.track = function (arg) { var a = arg && (cache.acts || []).filter(function (x) { return String(x.id) === arg; })[0]; if (a) N.mountMap(a, { mapkitToken: mapkitToken, toast: toast }); };
  /* ---- Coaches: list and the coach stage ---- */
  VIEWS.coaches = function (arg) {
    if (arg) return coachStage(arg, false);
    return Promise.all([D.coaches(), D.follows()]).then(function (r) {
      var cs = r[0], fol = {}; r[1].forEach(function (x) { fol[x] = 1; });
      return head('Coaches', 'Every coach on NSKO is checked by the team before they get the verified tick.') +
        (cs.length ? '<ul class="list">' + cs.map(function (c) { return '<li><a class="row" href="#coaches/' + c.user_id + '"><span class="av t" aria-hidden="true">' + esc((c.display_name || '?').charAt(0)) + '</span><span class="grow"><span class="nm">' + esc(c.display_name || 'Coach') + (c.blue_tick ? ' ' + N.TICK : '') + (c.founding_coach ? ' <span class="badge">Founding Coach</span>' : '') + '</span><span class="sub">' + esc((c.specialities || []).join(', ')) + (fol[c.user_id] ? ' · Following' : '') + '</span></span></a></li>'; }).join('') + '</ul>'
          : empty('Coaches appear here as they join.'));
    });
  };
  function coachStage(id, own) {
    return Promise.all([rest('pt_profiles?user_id=eq.' + id + '&select=*'), soft(rest('pt_posts?pt_id=eq.' + id + '&select=*&order=created_at.desc&limit=40'), []), soft(rest('pt_products?pt_id=eq.' + id + '&active=eq.true&select=*'), []),
      soft(rest('pt_services?pt_id=eq.' + id + '&active=eq.true&select=*'), []), own ? [] : D.follows(), soft(rest('app_live?user_id=eq.' + id + '&select=*&order=started_at.desc&limit=1'), [])]).then(function (r) {
      var c = r[0][0]; if (!c) return head('Coach not found') + empty('This coach isn\'t on NSKO any more.', '<a class="btn o" href="#coaches">All coaches</a>');
      var posts = r[1], ch = { training: [], tips: [], lives: [], results: [] };
      posts.forEach(function (p) { var k = ch[p.section] ? p.section : 'training'; ch[k].push({ video: p.kind === 'video' ? mediaUrl(p.media_path) : null, img: p.kind === 'photo' ? mediaUrl(p.media_path) : null, alt: p.title || p.caption || '', title: p.title || p.caption || '', when: N.ago(p.created_at) }); });
      var latest = posts.filter(function (p) { return p.kind === 'video'; })[0], lastLive = r[5][0];
      cache.coach = c; cache.products = r[2].filter(function (p) { return p.kind !== 'merch'; }).map(prod);   // digital only: no merch
      return N.stageView({ id: id, name: c.display_name || 'Coach', sport: (c.specialities || []).join(', '), place: c.location, verified: !!c.blue_tick, founding: !!c.founding_coach, lifetime: own && ME.lifetime, bio: c.bio,
        heroVideo: latest ? mediaUrl(latest.media_path) : null, heroLabel: latest ? 'Latest video' : lastLive ? 'Last live' : '', following: r[4].indexOf(id) > -1,
        url: location.origin + '/preview/nsko-181p-188e1b5c/coaches/' + (c.slug || id), chapters: ch, services: r[3].map(function (s) { return { id: s.id, name: s.name + (s.minutes ? ' · ' + s.minutes + ' min' : ''), price: s.price_pence / 100, delivery: s.delivery === 'remote' ? 'remote' : 'in_person' }; }), products: cache.products },
        { own: own, preview: own && cache.preview, base: '#' });
    });
  }
  function mediaUrl(p) { return !p ? null : /^https:\/\//.test(p) ? p : BASE + '/storage/v1/object/public/pt-media/' + p.replace(/^\/+/, '').replace(/^pt-media\//, ''); }
  function prod(p) { var k = { video: 'video', plan: 'plan', pdf: 'pdf', session_pack: 'pack' }[p.format] || { plan: 'plan', book: 'pdf', course: 'video' }[p.kind] || 'plan'; return { id: p.id, name: p.name, kind: k, price: p.price_pence / 100, desc: p.description, sold: p.sold }; }
  /* ---- Crew (CONTRACT 5) ---- */
  VIEWS.crew = function () {
    var today = new Date().toISOString().slice(0, 10);
    return Promise.all([soft(rpc('crew_leaderboard', { p_days: 30, p_metric: 'distance', p_scope: 'all' }), []), soft(rest('challenges?select=*&ends_on=gte.' + today + '&order=ends_on.asc&limit=20'), []),
      soft(rest('challenge_members?user_id=eq.' + ME.id + '&select=challenge_id'), []), soft(rest('badge_defs?select=*'), []), soft(rpc('refresh_my_badges'), []), D.acts()]).then(function (r) {
      var joined = {}; r[2].forEach(function (x) { joined[x.challenge_id] = 1; });
      var mr = N.monthRange(0), got = {}; (r[4] || []).forEach(function (b) { if (!b.period_start || new Date(b.period_start) >= new Date(mr[0].getTime() - 864e5)) got[b.badge_key] = 1; });
      var local = {}; N.badges(r[5], 0).forEach(function (b) { local[b.id] = b.p; });
      var map = { distance_50k: 'km50', workouts_12: 'w12' };
      var badges = (r[3] || []).map(function (d) { var k = d.key || d.badge_key || d.id; return { id: k, name: d.title || k, how: d.description || '', got: !!got[k], p: got[k] ? 1 : (map[k] && local[map[k]] != null ? local[map[k]] : 0) }; });
      return N.crewView({ board: (r[0] || []).map(function (b) { return { name: b.name, min: Math.round((+b.value || 0) / 100) / 10, me: !!b.is_me }; }),
        challenges: r[1].map(function (c) { return { id: c.id, title: c.title, desc: { steps: 'Steps', workouts: 'Workouts', tasks: 'Tasks', live: 'Live classes' }[c.metric] || '', ends: c.ends_on, joined: !!joined[c.id] }; }),
        badges: badges }, { metric: 'Last 30 days · km' });
    });
  };
  /* ---- Messages (CONTRACT 7) ---- */
  VIEWS.messages = function (arg) {
    return soft(rpc('my_conversations'), null).then(function (conv) {
      var list = conv || [];
      if (arg && !list.some(function (c) { return c.other_id === arg; })) list = [{ other_id: arg, other_name: (cache.coach && cache.coach.user_id === arg && cache.coach.display_name) || 'New conversation', last_body: '', can_reply: true }].concat(list);
      var open = arg || (window.matchMedia('(min-width:900px)').matches && list[0] ? list[0].other_id : null);
      if (!list.length) return head('Messages', ME.role === 'coach' ? 'Talk to the people you coach.' : 'Talk to coaches you follow or have booked.') + empty(ME.role === 'coach' ? 'No messages yet.' : 'No messages yet. Open a coach you follow or booked and press Message.', ME.role === 'coach' ? '' : '<a class="btn o sm" href="#coaches">Find coaches</a>');
      return (open ? rest('messages?or=(and(sender_id.eq.' + ME.id + ',recipient_id.eq.' + open + '),and(sender_id.eq.' + open + ',recipient_id.eq.' + ME.id + '))&select=*&order=created_at.asc&limit=300') : Promise.resolve([])).then(function (msgs) {
        if (open) rest('messages?recipient_id=eq.' + ME.id + '&sender_id=eq.' + open + '&read_at=is.null', { method: 'PATCH', body: { read_at: new Date().toISOString() } }).catch(function () {});
        var cur0 = list.filter(function (c) { return c.other_id === open; })[0] || {};
        return head('Messages') + '<div class="msgs' + (open ? ' has' : '') + '"><ul class="threads" aria-label="Conversations">' + list.map(function (c) { return '<li><a href="#messages/' + c.other_id + '"' + (c.other_id === open ? ' aria-current="true"' : '') + '><span class="av t" aria-hidden="true">' + esc((c.other_name || '?').charAt(0)) + '</span><span class="grow"><span class="nm" style="display:block;font-weight:600">' + esc(c.other_name || 'NSKO member') + (c.unread ? ' <span class="chip">' + c.unread + ' new</span>' : '') + '</span><span class="sub" style="display:block">' + esc((c.last_body || 'New conversation').slice(0, 60)) + '</span></span></a></li>'; }).join('') + '</ul>' +
          (open ? '<section class="thread" aria-label="Conversation with ' + esc(cur0.other_name || '') + '"><a class="link backl" href="#messages">‹ All messages</a><div class="rowx"><h2 class="h2">' + esc(cur0.other_name || '') + '</h2><button type="button" class="btn o sm" data-act="report" data-kind="profile" data-id="' + open + '">Report</button><button type="button" class="btn o sm" data-act="block" data-uid="' + open + '">Block</button></div>' +
            '<ol class="chatlog" role="log" aria-live="polite">' + msgs.map(function (m) { return '<li class="bub' + (m.sender_id === ME.id ? ' me' : '') + '">' + esc(m.body) + '</li>'; }).join('') + '</ol>' +
            (cur0.can_reply === false ? '<p class="fine">You can message coaches you follow or have booked.</p>' : '<form class="composer" data-form="msg" data-to="' + open + '" autocomplete="off"><label class="sr" for="m-in">Message</label><input class="in" id="m-in" name="t" maxlength="4000" placeholder="Write a message"><button type="submit" class="ib send" aria-label="Send">' + ic('send') + '</button></form>') + '</section>' : '') + '</div>';
      });
    });
  };
  /* ---- Become a coach (CONTRACT 8): details, sports, qualifications, insurance; optional lifetime code ---- */
  VIEWS.apply = function () {
    return soft(rpc('my_coach_application'), null).then(function (a) {
      return N.applyForm(a && a.id ? { status: a.status === 'declined' ? 'rejected' : a.status === 'approved' ? 'approved' : 'pending' } : {});
    });
  };
  /* ---- coach: Clients, My page, Workouts, Store, Earnings, Go live ---- */
  VIEWS.clients = function () {
    return Promise.all([soft(rpc('coach_clients'), []), soft(rpc('my_coach_invite'), null)]).then(function (r) {
      var inv = r[1] && r[1].code ? 'https://nsko.co.uk/join?coach=' + encodeURIComponent(r[1].code) + (r[1].signups ? '' : '') : '';
      cache.invite = inv;
      var share = inv ? '<button type="button" class="btn o sm" data-act="invitelink" data-url="' + esc(inv) + '">My invite link</button>' : '<button type="button" class="btn o sm" data-act="shareprofile">Share my profile</button>';
      var cl = r[0] || [], ids = cl.filter(function (c) { return c.activities_shared; }).map(function (c) { return c.member_id; });
      return (ids.length ? soft(rest('activities?user_id=in.' + inList(ids) + '&select=*&order=started_at.desc&limit=60'), []) : Promise.resolve([])).then(function (rows) {
        var acts = {}; rows.map(actOf).forEach(function (a) { (acts[a.user_id] = acts[a.user_id] || []).push(a); }); cache.clientActs = rows.map(actOf);
        return N.clientsView(cl.map(function (c) { return { id: c.member_id, name: c.name || 'Client', plan: (c.bookings ? c.bookings + (c.bookings === 1 ? ' booking' : ' bookings') : 'Follows you') + (c.unread_messages ? ' · ' + c.unread_messages + ' unread' : ''),
          next: c.next_booking ? N.when(c.next_booking) : '', shares: !!c.activities_shared, acts: acts[c.member_id] || [] }; }), { base: '', actBase: '#clientact', shareBtn: share })
          .replace(/href="\/messages\//g, 'href="#messages/').replace(/href="#clientact\/[^\/"]*\//g, 'href="#clientact/') + (cl.length && inv ? '<p class="rowx">' + share + '</p>' : '');
      });
    });
  };
  VIEWS.clientact = function (arg) { var a = (cache.clientActs || []).filter(function (x) { return String(x.id) === arg; })[0]; return N.summaryView(a, { base: '#clients' }); };
  AFTER.clientact = function (arg) { var a = (cache.clientActs || []).filter(function (x) { return String(x.id) === arg; })[0]; if (a) N.mountMap(a, { mapkitToken: mapkitToken, toast: toast }); };
  VIEWS.mypage = function () { return coachStage(ME.id, true); };
  VIEWS.workouts = function () {
    return soft(rest('coach_workouts?coach_id=eq.' + ME.id + '&select=*&order=created_at.desc&limit=50'), []).then(function (r) {
      return N.workoutsView(r.map(function (w) { return { title: w.title || 'Workout', chapterLabel: [w.sport, w.level, w.minutes ? w.minutes + ' min' : ''].filter(Boolean).join(' · '), when: w.created_at ? N.ago(w.created_at) : '' }; }));
    });
  };
  VIEWS.store = function () { return soft(rest('pt_products?pt_id=eq.' + ME.id + '&active=eq.true&select=*'), []).then(function (r) { cache.mine = r.map(prod); return N.storeEditor(cache.mine, { feeLine: ME.lifetime ? 'Lifetime free: NSKO keeps 0% of store sales. Stripe\'s own fees still apply. Downloads are sold on the NSKO website, not in the iPhone app.' : 'NSKO keeps 15% of store sales on the free coach plan, 0% on Pro or Lifetime free. Stripe\'s own fees apply. Downloads are sold on the NSKO website, not in the iPhone app.' }); }); };
  VIEWS.earnings = function () {
    return soft(rpc('coach_earnings'), null).then(function (e) {
      e = e || {};
      return N.earningsView({ week: (e.total_net_pence || 0) / 100, bookings: e.bookings ? e.bookings.count || 0 : 0, plan: ME.cs && ME.cs.commission_pct && ME.cs.commission_pct.booking === 0 ? 'pro' : 'free', lifetime: !!(e.lifetime_free || ME.lifetime), payout: { state: ME.pt && ME.pt.stripe_account_id ? 'ready' : 'none', toWithdraw: e.to_withdraw_pence != null ? e.to_withdraw_pence / 100 : null } }, { canBuyPro: false }) +
        (e.payouts && e.payouts.label ? '<p class="fine">' + esc(e.payouts.label) + '</p>' : '');
    });
  };
  VIEWS.golive = function () { return N.liveView({ enabled: ME.live, on: !!cache.liveOn, title: cache.liveTitle || '', viewers: 0 }, {}); };
  /* ---- admin ---- */
  VIEWS.inbox = function () {
    return soft(rest('inbox?select=*&status=eq.open&order=priority.asc,created_at.desc&limit=200'), []).then(function (r) {
      var items = r.map(function (m) { var p = m.payload || {}, age = (Date.now() - new Date(m.created_at)) / 36e5;
        return { id: m.id, type: m.kind, from: p.from || p.name || p.reporter_name || '', when: N.ago(m.created_at), t: m.title, full: p.text || p.note || p.details || m.title, overdue: m.kind === 'report' && (p.answer_by ? new Date(p.answer_by) < new Date() : age > 24), canRemove: !!(p.target_id && RM[p.target_kind]), payload: p }; });
      cache.inbox = items; return N.inboxView(items, { filter: cache.inboxF || 'all', base: '' }).replace(/href="\/coaches"/g, 'href="#coaches"');
    });
  };
  VIEWS.coaches = (function (member) { return function (arg) { return ME.role === 'admin' ? adminCoaches() : member(arg); }; })(VIEWS.coaches);
  function adminCoaches() {
    return Promise.all([soft(rest('applications?kind=eq.pt&select=*&order=created_at.desc&limit=200'), []), soft(rest('pt_profiles?approved=eq.true&select=*'), []), soft(rpc('admin_coach_stats'), null)]).then(function (r) {
      var st = r[2] || {}, stats = {}; (st.coaches || []).forEach(function (s) { stats[s.coach_id || s.user_id || s.id] = s; });
      var apps = r[0].map(function (a) { var d = a.details || {}; return { id: a.id, name: a.name, sports: d.sports || [].concat(d.coaching || []), town: d.area || d.town, quals: [].concat(d.qualifications || d.quals || []), qual_detail: d.qual_detail, insured: !!(d.insurance_declared || d.insured), code_ok: !!d.code_ok, status: a.status === 'new' ? 'pending' : a.status === 'declined' ? 'rejected' : a.status, when: N.ago(a.created_at) }; });
      var coaches = r[1].map(function (c) { var s = stats[c.user_id] || {}; return { id: c.user_id, name: c.display_name || 'Coach', sport: (c.specialities || []).join(', '), verified: !!c.blue_tick, founding: !!c.founding_coach, lifetime: !!s.lifetime_free, signups: s.invite_signups || s.signups || 0, active: !!s.active, invite: s.invite_code ? 'https://nsko.co.uk/join?coach=' + encodeURIComponent(s.invite_code) : '' }; });
      return N.adminCoachesView({ apps: apps, coaches: coaches, active: st.active != null ? st.active : coaches.filter(function (c) { return c.active; }).length }, {});
    });
  }
  VIEWS.code = function () {
    return Promise.all([soft(rest('coach_codes?select=*&order=created_at.desc&limit=1'), null), soft(rpc('admin_coach_code_uses'), [])]).then(function (r) {
      var row = (r[0] || [])[0] || {}; cache.cc = row;
      return head('Coach code', 'The lifetime coach code: who used it, and whether new coaches can.') + N.coachCodeView({ code: row.code || '', on: !!row.active, used: (r[1] || []).map(function (u) { return { name: u.name || u.display_name || 'Coach', when: u.used_at || u.redeemed_at ? N.when(u.used_at || u.redeemed_at) : '' }; }) }, {}) +
        (r[0] === null ? '<p class="fine">The coach code table isn\'t switched on yet on the server, so nothing can be saved here yet.</p>' : '');
    });
  };
  VIEWS.house = function () {
    function c(t, f) { return soft(count(t, f), null); }
    return Promise.all([c('profiles', 'role=eq.member'), soft(rpc('admin_coach_stats'), null), c('inbox', 'status=eq.open&kind=eq.report'), c('profiles', 'created_at=gte.' + N.monthRange(0)[0].toISOString())]).then(function (n) {
      function v(x) { return x == null ? '–' : x; } var s = n[1] || {};
      return head('Overview', 'Real numbers from the live database. A dash means the number couldn\'t be read.') +
        '<div class="stats c3"><div><span class="k">Members</span><span class="num">' + v(n[0]) + '</span></div><div><span class="k">Active coaches</span><span class="num">' + v(s.active) + '</span><span class="fine">Launch target ' + (s.launch_target || 10) + '</span></div><div><span class="k">Joined this month</span><span class="num">' + v(n[3]) + '</span></div>' +
        '<div><span class="k">Approved coaches</span><span class="num">' + v(s.approved) + '</span></div><div><span class="k">Coach applications waiting</span><span class="num">' + v(s.pending_applications) + '</span></div><div><span class="k">Open reports</span><span class="num">' + v(n[2]) + '</span></div></div>' +
        '<div class="rowx"><a class="btn o sm" href="#inbox">Open the inbox</a><a class="btn o sm" href="#coaches">Coaches</a></div>';
    });
  };
  VIEWS.office = function () {
    return soft(rest('desks?select=*&order=name.asc'), []).then(function (d) {
      return head('Live Office', 'Each NSKO desk and whether it needs you.') + (d.length ? '<ul class="list">' + d.map(function (x) { return '<li><div class="grow"><div class="nm">' + esc(x.name) + '</div><div class="sub">' + esc(x.note || '') + '</div></div><span class="chip' + (x.status === 'red' ? ' warn' : '') + '">' + esc({ ok: 'Fine', work: 'Working', red: 'Needs you' }[x.status] || x.status || '') + '</span></li>'; }).join('') + '</ul>'
        : empty('The Live Office fills in once its server check is switched on. Nothing is shown until then.'));
    });
  };
  VIEWS.globe = function () {
    return soft(rpc('admin_member_countries', {}), []).then(function (r) {
      return head('The globe', 'Where members are, by country, from their accounts.') + (r.length ? '<ul class="list">' + r.map(function (x) { return '<li><span class="grow">' + esc(x.country) + '</span><b>' + (+x.members) + '</b></li>'; }).join('') + '</ul>' : empty('No member locations yet. Countries show here as members join.'));
    });
  };
  VIEWS.live = function () {
    return soft(rest('live_sessions?status=eq.live&select=*&order=started_at.desc'), []).then(function (r) {
      return head('Live control room', 'Every class streaming right now.') + (r.length ? '<ul class="list wrap">' + r.map(function (s) { return '<li><span class="pill live"><i></i>Live</span><div class="grow"><div class="nm">' + esc(s.title) + '</div><div class="sub">Started ' + esc(N.when(s.started_at)) + '</div></div><button type="button" class="btn end sm" data-act="endstream" data-id="' + s.id + '">End stream</button></li>'; }).join('') + '</ul>'
        : empty(ME.live ? 'No one is live right now.' : 'Live isn\'t switched on yet. NSKO is connecting its video service.'));
    });
  };

  /* ====================== NSKO 1.8.1 purple relaunch: the live member, coach and admin screens ======================
     Server pieces (supabase/CONTRACT-1.8.md and the 1.8.1 migrations): plans, metrics, exercise_videos, coach_exercise_videos, member-photos bucket,
     profiles.photo_path / background_path. Tables that are not there yet read as empty (soft), never as made-up numbers. */
  var SB_PHOTO = BASE + '/storage/v1/object/';
  function photoBlob(path) {
    if (!path) return Promise.resolve(null);
    return fetch(SB_PHOTO + 'authenticated/member-photos/' + path.replace(/^\/+/, '').replace(/^member-photos\//, ''), { headers: { apikey: CFG.key, Authorization: 'Bearer ' + SES.token } })
      .then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) { return b ? URL.createObjectURL(b) : null; }).catch(function () { return null; });
  }
  function loadPhotos(p) { return Promise.all([photoBlob(p.photo_path), photoBlob(p.background_path)]).then(function (r) { PH.avatar = r[0]; PH.background = r[1]; ME.photoPath = p.photo_path; ME.bgPath = p.background_path; }); }
  function metricsOf(rows) {
    var met = {}; (rows || []).forEach(function (r) { var k = r.kind; if (!met[k]) met[k] = { v: Number(r.value), src: r.source || 'Apple Health', series: [] }; if (met[k].series.length < 7) met[k].series.unshift(Number(r.value)); });
    return met;
  }
  // only Apple Health (and the member's own logged weight) count on the web; anything else is left out
  function myMetrics() {
    return soft(rest('metrics?user_id=eq.' + ME.id + '&select=day,kind,value,source&day=gte.' + new Date(Date.now() - 8 * 864e5).toISOString().slice(0, 10) + '&order=day.desc&limit=200'), [])
      .then(function (rows) { return metricsOf(rows.filter(function (r) { return !r.source || /apple|manual|nsko/i.test(r.source); })); });
  }
  function myPlan() { return soft(rest('plans?user_id=eq.' + ME.id + '&active=eq.true&select=plan,created_at&order=created_at.desc&limit=1'), []).then(function (r) { return r[0] ? r[0].plan : null; }); }
  // ▶ only where a video exists: the coach's own video for this member wins over NSKO's library video
  function videosFor(keys) {
    if (!keys.length) return Promise.resolve({});
    // rpc my_exercise_videos(): {exercise_key, title, stream_uid, form_tip, source 'coach'|'nsko', coach_id}; the coach's row already wins
    return soft(rpc('my_exercise_videos'), []).then(function (rows) {
      var v = {}; (rows || []).forEach(function (x) { if (x.stream_uid && keys.indexOf(x.exercise_key) > -1 && (!v[x.exercise_key] || x.source === 'coach')) v[x.exercise_key] = { title: x.title, stream_uid: x.stream_uid, form_tip: x.form_tip, coach: x.source === 'coach' }; });
      return v;
    });
  }
  // plans.plan (jsonb) as the app writes it: summary, daily_list, weekly_sessions [{day,time,title,minutes,exercises?}], nutrition, milestones, start
  function planShape(pl) {
    if (!pl) return null;
    var start = pl.start ? new Date(pl.start) : null, dayN = start ? Math.max(1, Math.min(30, Math.floor((Date.now() - start) / 864e5) + 1)) : 1;
    return { summary: pl.summary, note: pl.note || pl.update_note, dayN: dayN, days: 30, focus: pl.focus || pl.daily_list || [], habits: pl.habits || [],
      nutrition: pl.nutrition ? { kcal: pl.nutrition.kcal, protein_g: pl.nutrition.protein_g, water_l: pl.nutrition.water_l, notes: pl.nutrition.notes } : {},
      milestones: pl.milestones || [], sessions: (pl.weekly_sessions || pl.sessions || []).map(function (s) { return { day: String(s.day || '').slice(0, 3), title: s.title, time: s.time, minutes: s.minutes, ex: s.exercises || s.ex || [] }; }) };
  }
  VIEWS.home = function () {
    var coach0 = ME.role === 'coach';
    return Promise.all([VIEWS.today(), coach0 ? {} : myMetrics(), coach0 ? soft(rpc('coach_earnings'), null) : null, coach0 ? soft(rpc('coach_clients'), []) : null,
      coach0 ? soft(rest('bookings?pt_id=eq.' + ME.id + '&status=eq.requested&select=id'), []) : null, coach0 ? soft(rest('messages?recipient_id=eq.' + ME.id + '&read_at=is.null&select=id'), []) : null]).then(function (r) {
      var html = r[0], m = r[1], rd = N.readinessFrom(m), coach = coach0;
      if (coach) {
        var e = r[2] || {}, todo = [];
        if (r[4].length) todo.push('<a class="link" href="#bookings">Answer ' + r[4].length + ' booking ' + (r[4].length === 1 ? 'request' : 'requests') + '</a>');
        if (r[5].length) todo.push('<a class="link" href="#chat">Reply to ' + r[5].length + ' ' + (r[5].length === 1 ? 'message' : 'messages') + '</a>');
        if (!(ME.pt && ME.pt.stripe_account_id)) todo.push('<a class="link" href="#earnings">Set up payouts with Stripe</a>');
        return html.replace('</header>', '</header>' + (ME.live ? '<div class="rowx"><a class="btn a" href="#golive">' + nic('live') + 'Go live</a></div>' : '') +
          sec('ctd', 'To-do', '', todo.length ? '<ul class="list">' + todo.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>' : '<p class="fine">Nothing waiting. Nice.</p>') +
          '<div class="stats c3"><div><span class="k">Earnings this week</span><span class="num">' + N.money((e.total_net_pence || 0) / 100) + '</span></div><div><span class="k">Clients</span><span class="num">' + (r[3] || []).length + '</span></div><div><span class="k">To withdraw</span><span class="num">' + (e.to_withdraw_pence != null ? N.money(e.to_withdraw_pence / 100) : '–') + '</span><span class="fine"><a class="link" href="#earnings">Payouts</a></span></div></div>');
      }
      var extra = (coach ? '' : '<form class="ask" data-form="ask" autocomplete="off">' + N.avatar('sm') + '<label class="sr" for="ask-in">Ask NSKO anything</label><input id="ask-in" name="t" placeholder="Ask NSKO anything" maxlength="300"><button type="submit" class="btn a sm">Ask</button></form>' +
        N.readinessCard(rd, {}) + N.homeHealth(m, { web: true, more: '#health' }));
      return html.replace('</header>', '</header>' + extra);
    });
  };
  VIEWS.plan = function () {
    return myPlan().then(function (pl) {
      var p = planShape(pl);
      if (!p) return '<header class="vh"><h1 class="h1" tabindex="-1">Your 30-day plan</h1></header>' + empty('No plan yet. Answer the questions in the NSKO app and NSKO builds your first 30 days. With the 24/7 Pocket Coach it updates every week from Apple Health.', '<a class="btn o sm" href="#membership">About the 24/7 Pocket Coach</a>');
      var keys = Object.keys(N.planExercises(p));
      return videosFor(keys).then(function (v) { cache.videos = v; return N.planView(p, { videos: v }); });
    });
  };
  VIEWS.live = (function (admin) {
    return function () {
      if (ME.role === 'admin') return admin();
      return Promise.all([soft(rest('live_sessions?status=eq.live&select=*&order=started_at.desc&limit=20'), []), soft(rest('live_sessions?status=eq.scheduled&starts_at=gte.' + new Date().toISOString() + '&select=*&order=starts_at.asc&limit=30'), null), soft(rest('live_class_bookings?user_id=eq.' + ME.id + '&select=class_id'), [])]).then(function (r) {
        var mine = {}; r[2].forEach(function (b) { mine[b.class_id] = 1; });
        return head('Live', 'Watch coaches live, free. Book a class and NSKO reminds you 15 minutes before.') +
          sec('lnow', 'Live now', '', r[0].length ? '<ul class="list wrap">' + r[0].map(function (s) { return '<li><span class="pill live"><i></i>Live</span><div class="grow"><div class="nm">' + esc(s.title) + '</div><div class="sub">Started ' + esc(N.when(s.started_at)) + '</div></div><span class="fine">Watch in the NSKO app</span></li>'; }).join('') + '</ul>' : empty(ME.live ? 'No coach is live right now.' : 'Live isn\'t switched on yet. NSKO is connecting its video service.')) +
          sec('lcl', 'Live classes', '', r[1] === null ? empty('Booking live classes opens soon.') : N.classesList(r[1].map(function (c) { return { id: c.id, title: c.title, when: N.when(c.starts_at), minutes: c.minutes, coach: c.coach_name, mine: !!mine[c.id] }; }), {}));
      });
    };
  })(VIEWS.live);
  AFTER.nsko = function () { if (cache.askQ) { var f = $('form[data-form=help]'); if (f) { f.t.value = cache.askQ; cache.askQ = null; F.help(f); } } };
  VIEWS.nsko = function () {
    var ok = ls.get('nsko-ai-ok-' + ME.id) === '1';
    return (ok ? soft(rest('help_messages?user_id=eq.' + ME.id + '&select=role,body,created_at&order=created_at.asc&limit=100'), []) : Promise.resolve([])).then(function (h) {
      var log = [{ t: 'Hi ' + ME.first + '. I\'m NSKO. Ask me about your plan, bookings, classes or your account.' }].concat(h.map(function (m) { return { me: m.role === 'member', t: m.body }; }));
      var gate = ok ? '' : '<section class="panel hl"><div class="sh"><h2 class="h2">Before you start</h2></div><p class="soft">NSKO is AI, made with Claude by Anthropic. What you type is sent to Anthropic to get an answer. It is not used for ads and not sold. You can email the NSKO team instead at any time.</p>' +
        '<div class="rowx"><button type="button" class="btn a" data-act="aiok">I agree, start chat</button><a class="btn o" href="mailto:hello@nsko.co.uk">Email the team</a></div></section>';
      return N.nskoView(log, { gate: gate || null, capLine: 'There is a daily limit on questions; the 24/7 Pocket Coach has a higher one. Refunds and complaints go to a person at NSKO.',
        membership: ME.pocket ? '' : N.pocketPanel({ status: 'none' }, {}) });
    });
  };
  VIEWS.help = function () {
    return Promise.resolve(head('Help', 'How NSKO works, and how to reach a person.') +
      '<section class="panel hl"><div class="rowx">' + N.avatar('lg') + '<div class="grow"><p class="h3">Ask NSKO</p><p class="fine">NSKO is AI. It answers about NSKO and your plan, any hour, and hands refunds and complaints to the NSKO team.</p></div></div>' + (ME.role === 'member' ? '<div><a class="btn a sm" href="#nsko">Ask NSKO anything</a></div>' : '') + '</section>' +
      sec('reach', 'Talk to a person', '', '<p class="soft">Email <a class="link" href="mailto:hello@nsko.co.uk">hello@nsko.co.uk</a>. We reply within one working day.</p>') +
      '<p class="fine">See the <a href="/preview/nsko-181p-188e1b5c/privacy">privacy notice</a> and the <a href="/preview/nsko-181p-188e1b5c/terms">terms</a>.</p>');
  };
  VIEWS.more = function () {
    if (ME.role === 'coach') return N.moreView([
      { title: 'Your page and content', items: [['#mypage', 'My page', nic('user'), 'Posts, services, store, reviews'], ['#workouts', 'Workouts', nic('play'), 'Post a workout to your followers'], ['#videos', 'Workout videos', nic('up'), 'Upload and assign form videos'], ['#store', 'Store', nic('bag'), 'Digital downloads only']] },
      { title: 'Money', items: [['#earnings', 'Earnings and payouts', nic('pound'), 'Stripe Connect payouts']] },
      { title: 'You', items: [['#track', 'Runs and rides', nic('shoe'), 'Your own tracked activity'], ['#photos', 'Photos', nic('camera'), 'Profile and background photo'], ['#settings', 'Settings', nic('lock'), 'Look, units, account'], ['#help', 'Help', nic('help'), 'How NSKO works']] }]);
    return N.moreView([
      { title: 'Crew', items: [['#crew', 'Leaderboard and challenges', nic('cup'), 'Your crew, monthly badges'], ['#feed', 'Feed and family', nic('feed'), 'Coaches you follow and your family']] },
      { title: 'You', items: [['#health', 'Your stats', nic('heart'), 'Apple Health, the last 7 days'], ['#track', 'Runs and rides', nic('shoe'), 'Tracked in the app, with maps'], ['#photos', 'Photos', nic('camera'), 'Profile and background photo'],
        ['#membership', 'Subscription', nic('card'), ME.pocket ? '24/7 Pocket Coach' : 'Free · see the 24/7 Pocket Coach'], ['#messages', 'Messages', nic('chat'), 'Coaches you follow or booked'], ['#apply', ME.applied ? 'Your coach application' : 'Become a coach', nic('apply'), ''],
        ['#settings', 'Settings', nic('lock'), 'Look, units, your data, delete account'], ['#help', 'Help', nic('help'), 'How NSKO works and how to reach us']] }]);
  };
  VIEWS.health = function () { return myMetrics().then(function (m) { return N.healthView(m, { web: true }); }); };
  VIEWS.photos = function () { return N.photosView(PH, {}); };
  VIEWS.membership = function () {
    return soft(rpc('my_ai_coach'), null).then(function (a) {
      a = a || {}; var st = a.status === 'trial' || a.status === 'active' ? a.status : ME.pocket ? 'active' : 'none';
      var days = st === 'trial' && a.until ? Math.max(0, Math.ceil((new Date(a.until) - Date.now()) / 864e5)) : null;
      return N.membershipView({ status: st, trialDaysLeft: days }, {});
    });
  };
  VIEWS.settings = function () {
    var dark = doc.documentElement.dataset.theme !== 'light', u = N.units();
    return Promise.resolve(head('Settings', 'How NSKO looks, your units and your account.') +
      sec('look', 'Look', '', '<button type="button" class="sw" role="switch" aria-checked="' + !dark + '" data-act="theme"><i></i><span>Light mode</span></button>') +
      sec('units', 'Units', '', '<div class="rowx" role="group" aria-label="Distance units"><button type="button" class="fbtn" data-act="units" data-u="km" aria-pressed="' + (u === 'km') + '">Kilometres</button><button type="button" class="fbtn" data-act="units" data-u="mi" aria-pressed="' + (u === 'mi') + '">Miles</button></div>') +
      sec('acc', 'Account', '', '<p class="fine">' + esc(ME.email || '') + '</p><div class="rowx"><button type="button" class="btn o sm" data-act="signout">' + nic('out') + 'Sign out</button>' + (ME.role !== 'admin' ? '<button type="button" class="btn o sm" data-act="delacct">' + nic('trash') + 'Delete my account</button>' : '') + '</div>'));
  };
  /* coach */
  VIEWS.bookings = function () {
    return soft(rest('bookings?pt_id=eq.' + ME.id + '&select=id,service,starts_at,status,price_pence&order=starts_at.asc&limit=100'), []).then(function (bk) {
      var req = bk.filter(function (b) { return b.status === 'requested'; }), rest0 = bk.filter(function (b) { return b.status !== 'requested'; });
      function row(b) { return '<li><div class="grow"><div class="nm">' + esc(b.service || 'Session') + '</div><div class="sub">' + (b.starts_at ? esc(N.when(b.starts_at)) : 'Time to agree') + (b.price_pence ? ' · ' + N.money(b.price_pence / 100) : '') + '</div></div><span class="chip' + (b.status === 'confirmed' ? ' ok' : '') + '">' + esc({ requested: 'Requested', confirmed: 'Confirmed', completed: 'Done', cancelled: 'Cancelled' }[b.status] || b.status) + '</span></li>'; }
      return head('Bookings', 'Requests and confirmed sessions. Members are told straight away when you answer in the app.') +
        sec('req', 'Requests', '', req.length ? '<ul class="list wrap">' + req.map(row).join('') + '</ul>' : empty('No requests waiting.')) + sec('conf', 'All bookings', '', rest0.length ? '<ul class="list wrap">' + rest0.map(row).join('') + '</ul>' : empty('No bookings yet.'));
    });
  };
  VIEWS.golive = function () {
    var plan = ME.cs && ME.cs.commission_pct && ME.cs.commission_pct.booking === 0 ? 'pro' : 'starter';
    return Promise.all([soft(rpc('my_live_minutes'), null), soft(rest('live_sessions?status=eq.scheduled&coach_id=eq.' + ME.id + '&starts_at=gte.' + new Date().toISOString() + '&select=*&order=starts_at.asc'), null)]).then(function (r) {
      // rpc my_live_minutes(): {tier, monthly_minutes, used_minutes, topup_minutes, minutes_left, ...}
      var lm = r[0] || {}, used = lm.used_minutes != null ? +lm.used_minutes : 0; if (lm.tier) plan = /pro/i.test(lm.tier) ? 'pro' : 'starter';
      if (lm.monthly_minutes != null && lm.minutes_left != null) used = Math.max(0, (N.minutesLeft(plan, 0).cap) - +lm.minutes_left);
      var sched = r[1] === null ? sec('lcs', 'Live classes', '', empty('Scheduling live classes opens once its table is switched on.')) : N.scheduleSection(r[1].map(function (c) { return { id: c.id, title: c.title, when: N.when(c.starts_at), minutes: c.minutes, booked: c.booked_count }; }), {});
      return N.goLiveView({ enabled: ME.live, on: !!cache.liveOn, title: cache.liveTitle || '', viewers: 0, plan: plan, used: used }, { schedule: sched });
    });
  };
  VIEWS.chat = function (arg) { return VIEWS.messages(arg).then(function (h) { return h.replace(/#messages/g, '#chat'); }); };
  VIEWS.videos = function () {
    if (ME.role === 'admin') return adminVideos();
    return Promise.all([soft(rpc('coach_clients'), []), soft(rest('coach_exercise_videos?coach_id=eq.' + ME.id + '&select=*&order=created_at.desc&limit=100'), []), soft(rest('exercise_videos?select=exercise_key,title&limit=1000'), [])]).then(function (r) {
      var ex = {}; r[2].forEach(function (x) { ex[x.exercise_key] = x.title || x.exercise_key; });
      var names = {}; (r[0] || []).forEach(function (c) { names[c.member_id] = c.name; });
      cache.cvClients = r[0] || [];
      return N.coachVideosView({ exercises: ex, clients: (r[0] || []).map(function (c) { return { id: c.member_id, name: c.name || 'Client' }; }),
        list: r[1].map(function (v) { return { title: ex[v.exercise_key] || v.exercise_key, client: v.client_id ? names[v.client_id] || 'Client' : 'All my clients', when: v.created_at ? N.ago(v.created_at) : '', status: v.stream_uid ? 'Ready' : 'Processing' }; }) }, {}) +
        (Object.keys(ex).length ? '' : '<p class="fine">The exercise list comes from NSKO\'s video library. It fills in as NSKO adds exercises.</p>');
    });
  };
  function adminVideos() {
    // rpc exercise_videos_missing() (admin only): {exercise_key, example_name, plans}; table exercise_videos: the NSKO library
    return Promise.all([soft(rest('exercise_videos?select=exercise_key,title,stream_uid&limit=2000'), []), soft(rest('coach_exercise_videos?select=exercise_key&limit=5000'), []), soft(rpc('exercise_videos_missing'), [])]).then(function (r) {
      var rows = {}, cv = {};
      r[1].forEach(function (x) { cv[x.exercise_key] = (cv[x.exercise_key] || 0) + 1; });
      (r[2] || []).forEach(function (x) { rows[x.exercise_key] = { key: x.exercise_key, name: x.example_name || x.exercise_key, has: false, title: x.plans ? 'in ' + x.plans + (x.plans === 1 ? ' plan' : ' plans') : '' }; });
      r[0].forEach(function (x) { var k = x.exercise_key; rows[k] = rows[k] || { key: k, name: x.title || k }; rows[k].has = !!x.stream_uid; rows[k].title = x.title; });
      Object.keys(rows).forEach(function (k) { rows[k].coaches = cv[k] || 0; });
      return N.adminVideosView(Object.keys(rows).map(function (k) { return rows[k]; }), {});
    });
  }
  VIEWS.mypage = function () { return coachProfile(ME.id, true); };
  function coachProfile(id, own) {
    return Promise.all([rest('pt_profiles?user_id=eq.' + id + '&select=*'), soft(rest('pt_posts?pt_id=eq.' + id + '&select=*&order=created_at.desc&limit=40'), []), soft(rest('pt_products?pt_id=eq.' + id + '&active=eq.true&select=*'), []),
      soft(rest('pt_services?pt_id=eq.' + id + '&active=eq.true&select=*'), []), own ? [] : D.follows(), soft(rest('pt_reviews?pt_id=eq.' + id + '&select=*&order=created_at.desc&limit=30'), [])]).then(function (r) {
      var c = r[0][0]; if (!c) return head('Coach not found') + empty('This coach isn\'t on NSKO any more.', '<a class="btn o" href="#coaches">All coaches</a>');
      cache.coach = c; cache.products = r[2].filter(function (p) { return p.kind !== 'merch'; }).map(prod);   // digital only: no merch
      var svc = r[3].map(function (s) { return { id: s.id, name: s.name + (s.minutes ? ' · ' + s.minutes + ' min' : ''), price: s.price_pence / 100, delivery: s.delivery === 'remote' ? 'remote' : 'in_person' }; });
      return N.profileView({ id: id, name: c.display_name || 'Coach', photo: c.photo_url || null, verified: !!c.blue_tick, founding: !!c.founding_coach, lifetime: own && ME.lifetime, sport: (c.specialities || []).join(', '), place: c.location,
        from: svc.length ? Math.min.apply(null, svc.map(function (s) { return s.price; })) : null, bio: c.bio, spec: [], following: r[4].indexOf(id) > -1, url: location.origin + '/preview/nsko-181p-188e1b5c/coaches/' + (c.slug || id),
        posts: r[1].map(function (p) { return { id: p.id, img: p.kind === 'photo' ? mediaUrl(p.media_path) : null, video: p.kind === 'video' ? mediaUrl(p.media_path) : null, isVideo: p.kind === 'video', title: p.title || p.caption || '', when: N.ago(p.created_at) }; }),
        services: svc, products: cache.products, reviews: r[5].map(function (x) { return { who: x.author_name || 'Member', t: x.body || x.text || '' }; }) }, { own: own, base: '#' });
    });
  }
  VIEWS.coaches = (function (old) { return function (arg) { if (ME.role !== 'admin' && arg) return coachProfile(arg, false); return old(arg); }; })(VIEWS.coaches);

  /* ---------- actions ---------- */
  function post(id) { return (cache.posts || []).filter(function (x) { return String(x.id) === String(id); })[0]; }
  var RM_VERB = 'DEL' + 'ETE';
  var RM = { app_post: 'app_posts', app_comment: 'app_comments', post_comment: 'post_comments', coach_workout: 'coach_workouts', repost: 'reposts' };   // report kinds an admin can take down (admin delete policies on the live DB)
  var A = {
    /* 1.8.1 */
    seg: function (el) { var w = el.closest('.segw'), t = el.getAttribute('data-t'); if (!w) return; $$('.fbtn[data-act=seg]', w).forEach(function (b) { b.setAttribute('aria-pressed', String(b === el)); }); $$('[data-seg]', w).forEach(function (x) { x.hidden = x.getAttribute('data-seg') !== t; }); },
    ptab: function (el) { var t = el.getAttribute('data-t'); $$('.fbtn[data-act=ptab]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === el)); }); $$('[data-pt]').forEach(function (x) { x.hidden = x.getAttribute('data-pt') !== t; }); },
    exvideo: function (el) { var v = (cache.videos || {})[el.getAttribute('data-key')]; if (!v) return; dlg({ title: el.getAttribute('data-name'), html: N.exerciseSheet({ name: el.getAttribute('data-name'), dose: el.getAttribute('data-dose') }, v, {}) }); },
    formcheck: function () { toast('Check my form runs in the NSKO app on iPhone, with the 24/7 Pocket Coach.'); },
    photodel: function (el) {
      var k = el.getAttribute('data-kind'), path = k === 'avatar' ? ME.photoPath : ME.bgPath; if (!path) return;
      ask('Remove your ' + (k === 'avatar' ? 'profile' : 'background') + ' photo?', 'It is deleted from NSKO straight away.', 'Remove photo', function () {
        call(SB_PHOTO + 'member-photos/' + path, { method: RM_VERB }).catch(function () {}).then(function () { return rest('profiles?id=eq.' + ME.id, { method: 'PATCH', body: k === 'avatar' ? { photo_path: null } : { background_path: null } }); })
          .then(function () { if (PH[k]) URL.revokeObjectURL(PH[k]); PH[k] = null; if (k === 'avatar') ME.photoPath = null; else ME.bgPath = null; shell(); route(); toast('Photo removed'); }, function () { toast('Couldn\'t remove it. Try again.'); });
      }, true);
    },
    clsbook: function (el) { var id = el.getAttribute('data-id'), on = el.getAttribute('aria-pressed') !== 'true';
      (on ? rest('live_class_bookings', { method: 'POST', body: { class_id: id, user_id: ME.id } }) : rest('live_class_bookings?class_id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + ME.id, { method: RM_VERB })).then(function () { toast(on ? 'Booked. NSKO reminds you 15 minutes before.' : 'Booking cancelled'); paint(); }, function () { toast('Booking classes isn\'t switched on yet.'); }); },
    clsdel: function (el) { var id = el.getAttribute('data-id'); ask('Cancel this class?', 'Everyone who booked is told.', 'Cancel class', function () { fn('live', { action: 'cancel', live_id: id }).then(function (j) { if (j.error) throw new Error(j.error); toast('Class cancelled'); paint(); }, function () { toast('Couldn\'t cancel it. Try again.'); }); }, true); },
    payoutsetup: function () { fn('connect', {}).then(function (j) { if (j.url && /^https:\/\/[a-z0-9.-]*stripe\.com\//.test(j.url)) location.href = j.url; else toast(j.error || 'Couldn\'t open Stripe. Try again.'); }, function (e) { toast(e.status === 503 ? 'Payouts aren\'t switched on yet.' : (e.message || 'Couldn\'t open Stripe. Try again.')); }); },
    payoutdash: function () { fn('connect', { action: 'dashboard' }).then(function (j) { if (j.url && /^https:\/\/[a-z0-9.-]*stripe\.com\//.test(j.url)) window.open(j.url, '_blank', 'noopener'); else toast('Couldn\'t open Stripe. Try again.'); }, function () { toast('Couldn\'t open Stripe. Try again.'); }); },
    close: closeTop, confirm: function () { var f = pending; pending = null; closeTop(); if (f) f(); }, reload: function () { location.reload(); }, retry: function () { paint(); },
    more: function () { dlg({ title: 'More', html: '<nav class="menu" aria-label="More sections">' + mains().slice(5).map(function (t) { return '<a href="#' + t[0] + '">' + nic(t[2]) + t[1] + '</a>'; }).join('') + '</nav>' }); },
    account: function () {
      var dark = doc.documentElement.dataset.theme !== 'light';
      dlg({ title: 'Account', html: '<div><p class="h3">' + esc(ME.name) + '</p><p class="fine">' + esc(ME.email || '') + (ME.lifetime ? ' · Lifetime free' : '') + '</p></div>' +
        '<button type="button" class="sw" role="switch" aria-checked="' + !dark + '" data-act="theme"><i></i><span>Light mode</span></button>' +
        '<div class="rowx" role="group" aria-label="Distance units"><button type="button" class="fbtn" data-act="units" data-u="km" aria-pressed="' + (N.units() === 'km') + '">Kilometres</button><button type="button" class="fbtn" data-act="units" data-u="mi" aria-pressed="' + (N.units() === 'mi') + '">Miles</button></div>' +
        '<button type="button" class="btn o wide" data-act="signout">' + nic('out') + 'Sign out</button>' + (ME.role !== 'admin' ? '<button type="button" class="link" data-act="delacct">' + nic('trash') + 'Delete my account</button>' : '') });
    },
    theme: function (el) { var t = doc.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; doc.documentElement.dataset.theme = t; ls.set('nsko-portal-theme', t); el.setAttribute('aria-checked', String(t === 'light')); },
    units: function (el) { N.setUnits(el.getAttribute('data-u')); $$('[data-act=units]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === el)); }); if (cur.tab === 'track') paint(); },
    signout: function () { if (SES && SES.token) fetch(BASE + '/auth/v1/logout', { method: 'POST', headers: hdr() }).catch(function () {}); ss.del('nsko.real'); location.href = location.pathname; },
    delacct: function () {
      ask('Delete your account?', 'Your account, activity, health data and messages are deleted. Anything that can\'t be removed straight away is gone within 30 days. This can\'t be undone. An Apple subscription is cancelled in iPhone Settings, not here.', 'Delete my account', function () {
        fn('account', { action: 'delete_me', confirm: 'DELETE' }).then(function () { ss.del('nsko.real'); toast('Your account is being deleted.'); setTimeout(function () { location.href = '/'; }, 1500); }, function () { toast('We couldn\'t delete it just now. Try again, or email hello@nsko.co.uk.'); });
      }, true);
    },
    feedfilter: function (el) { cache.feedF = el.getAttribute('data-f'); paint(); },
    like18: function (el) { var p = post(el.getAttribute('data-id')); if (!p || p.kind !== 'coach_post') { toast('Respect works on coach posts.'); return; } var on = el.getAttribute('aria-pressed') !== 'true';
      (on ? rest('post_likes', { method: 'POST', body: { post_id: p.id, user_id: ME.id } }) : rest('post_likes?post_id=eq.' + p.id + '&user_id=eq.' + ME.id, { method: 'DELETE' })).then(function () { el.setAttribute('aria-pressed', String(on)); }, function () { toast('Couldn\'t save that. Try again.'); }); },
    comment18: function (el) { var p = post(el.getAttribute('data-id')); if (!p || p.kind !== 'coach_post' || !p.commentsOn) { toast('Comments are off for this post.'); return; } var id = p.id; dlg({ title: 'Comment', html: '<form class="form" data-form="cmt" data-id="' + esc(id) + '"><label for="c-in">Your comment<input id="c-in" name="t" maxlength="500" required></label><p class="msg err" role="alert"></p><div class="acts"><button type="button" class="btn o" data-act="close">Cancel</button><button type="submit" class="btn w">Post comment</button></div></form>' }); },
    repost18: function (el) { var p = (cache.posts || []).filter(function (x) { return x.id === el.getAttribute('data-id'); })[0]; if (p) dlg({ title: 'Repost', html: N.repostDialog(p, !!cache.fam) }); },
    share18: function () { dlg({ title: 'Share', html: N.shareGrid(location.origin + '/', 'A workout on NSKO') }); },
    socto: function (el) { N.socialTo(el, toast); },
    postmenu18: function (el) { var p = post(el.getAttribute('data-id')); if (!p) return; var k = { coach_post: 'pt_post', workout: 'coach_workout', family_post: 'family_post', repost: 'repost' }[p.kind] || 'app_post';
      dlg({ title: 'Post options', html: '<div class="menu"><button type="button" data-act="report" data-kind="' + k + '" data-id="' + esc(p.id) + '">Report this post</button>' + (p.coachId ? '<button type="button" data-act="block" data-uid="' + esc(p.coachId) + '">Block ' + esc(p.by) + '</button>' : '') + '</div>' }); },
    report: function (el) {
      closeTop(); var R = [['abuse', 'Harassment or bullying'], ['spam', 'Spam or a scam'], ['nudity', 'Nudity or sexual content'], ['violence', 'Violence or unsafe advice'], ['other', 'Something else']];
      dlg({ title: 'Report', html: '<form class="form" data-form="report" data-kind="' + esc(el.getAttribute('data-kind') || 'profile') + '" data-id="' + esc(el.getAttribute('data-id') || el.getAttribute('data-uid') || '') + '"><fieldset class="opts"><legend class="lab">What is wrong?</legend>' + R.map(function (r) { return '<label><input type="radio" name="reason" value="' + r[0] + '">' + r[1] + '</label>'; }).join('') + '</fieldset><label for="r-note">Anything else (optional)<input id="r-note" name="note" maxlength="500"></label><p class="msg err" role="alert"></p><div class="acts"><button type="button" class="btn o" data-act="close">Cancel</button><button type="submit" class="btn w">Send report</button></div><p class="fine">We read every report within 24 hours. The person isn\'t told who reported them.</p></form>' });
    },
    block: function (el) { var uid = el.getAttribute('data-uid') || el.getAttribute('data-id'); closeTop(); ask('Block this person?', 'You won\'t see their posts, live sessions or messages. They aren\'t told.', 'Block', function () { rest('blocks', { method: 'POST', body: { user_id: ME.id, blocked_id: uid } }).then(function () { toast('Blocked.'); location.hash = '#' + ME.tabs[0][0]; }, function () { toast('Couldn\'t block just now. Try again.'); }); }); },
    follow: function (el) { var id = el.getAttribute('data-id'), on = el.getAttribute('aria-pressed') !== 'true';
      (on ? rest('follows', { method: 'POST', body: { member_id: ME.id, coach_id: id } }) : rest('follows?member_id=eq.' + ME.id + '&coach_id=eq.' + id, { method: 'DELETE' })).then(function () { el.setAttribute('aria-pressed', String(on)); el.textContent = on ? 'Following' : 'Follow'; }, function () { toast('Couldn\'t save that. Try again.'); }); },
    dm: function (el) { location.hash = '#messages/' + el.getAttribute('data-id'); },
    book: function () { dlg({ title: 'Book', html: '<p class="soft">Booking a coach on the web opens once NSKO card payments are switched on. For now, message the coach to arrange a time.</p><div class="acts"><button type="button" class="btn o" data-act="close">OK</button></div>' }); },
    coachmenu: function (el) { dlg({ title: 'Coach', html: '<div class="menu"><button type="button" data-act="report" data-uid="' + esc(el.getAttribute('data-id')) + '" data-what="Profile">Report this coach</button><button type="button" data-act="block" data-uid="' + esc(el.getAttribute('data-id')) + '">Block this coach</button></div>' }); },
    shareprofile: function (el) { dlg({ title: 'Share my profile', html: N.shareProfileDialog({ name: ME.name, url: (el && el.getAttribute('data-url')) || location.origin + '/preview/nsko-181p-188e1b5c/coaches/' }) }); },
    previewme: function () { cache.preview = !cache.preview; paint(); },
    prod: function (el) { var p = (cache.products || [])[+el.getAttribute('data-i')]; if (p) dlg({ title: 'Store', html: N.productDialog(p, { canBuy: false }) }); },
    delsvc: function (el) { var id = el.getAttribute('data-id'); ask('Take this session off your page?', 'Bookings already made are not affected.', 'Take it off', function () { rest('pt_services?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { active: false } }).then(function () { toast('Taken off your page'); paint(); }, function () { toast('Couldn\'t save that. Try again.'); }); }, true); },
    editprod: function (el) { var p = (cache.mine || [])[+el.getAttribute('data-i')]; if (!p) return; ask('Take "' + p.name + '" off your shelf?', 'People who bought it keep their download.', 'Take it off', function () { rest('pt_products?id=eq.' + p.id, { method: 'PATCH', body: { active: false } }).then(function () { toast('Taken off your shelf'); paint(); }, function () { toast('Couldn\'t save that. Try again.'); }); }, true); },
    units2: function () {}, mapstyle: function (el) { N.setStyle(el.getAttribute('data-s')); }, replay: function () { N.replay(); },
    sharecard: function () { var a = (cache.acts || []).filter(function (x) { return String(x.id) === cur.arg; })[0]; if (a) dlg({ title: 'Share card', html: N.shareCardHTML(a, false) }); },
    sctog: function (el) { N.scToggle(el); }, scto: function (el) { N.shareTo(el.getAttribute('data-to'), toast); },
    recapshare: function () { dlg({ title: 'Share my week', html: N.shareGrid(location.origin + '/', 'My week on NSKO') }); },
    trackapp: function () { toast('Track runs and rides in the NSKO app on iPhone.'); },
    chaljoin: function (el) { var id = el.getAttribute('data-id'), on = el.getAttribute('aria-pressed') !== 'true';
      (on ? rest('challenge_members', { method: 'POST', body: { challenge_id: id, user_id: ME.id } }) : rest('challenge_members?challenge_id=eq.' + id + '&user_id=eq.' + ME.id, { method: 'DELETE' })).then(function () { paint(); }, function () { toast('Couldn\'t save that. Try again.'); }); },
    vplay: function (el) { N.vplay(el); },
    aiok: function () { ls.set('nsko-ai-ok-' + ME.id, '1'); paint(); },
    inboxf: function (el) { cache.inboxF = el.getAttribute('data-f'); paint(); },
    inbdone: function (el) { rest('inbox?id=eq.' + el.getAttribute('data-id'), { method: 'PATCH', body: { status: 'done' } }).then(function () { toast('Marked done'); paint(); }, function () { toast('Couldn\'t save that. Try again.'); }); },
    rep18: function (el) {
      var m = (cache.inbox || []).filter(function (x) { return String(x.id) === el.getAttribute('data-id'); })[0], what = el.getAttribute('data-do'); if (!m) return; var p = m.payload || {};
      var T = { dismiss: ['Dismiss this report?', 'Nothing is removed and the report is closed.', 'Dismiss'], remove: ['Remove this content?', 'It is taken down for everyone.', 'Remove content'], suspend: ['Suspend this account?', 'They can\'t sign in, post or go live until you lift it.', 'Suspend account'] }[what];
      ask(T[0], T[1], T[2], function () {
        // CONTRACT 1: the inbox payload carries report_id, target_kind, target_id and reported_user_id
        var kind = p.target_kind, tid = p.target_id, uid = p.reported_user_id, job;
        if (what === 'dismiss') job = fn('admin', { action: 'resolve_report', report_id: p.report_id, status: 'dismissed' });
        else if (what === 'remove') {
          if (!tid || !RM[kind]) { toast('This kind of content can\'t be removed from here. Suspend the account instead.'); return; }
          job = (kind === 'app_post' ? fn('admin', { action: 'remove_post', post_id: tid }) : rest(RM[kind] + '?id=eq.' + encodeURIComponent(tid), { method: 'DELETE' }))
            .then(function () { return p.report_id ? fn('admin', { action: 'resolve_report', report_id: p.report_id, status: 'actioned' }) : null; });
        } else {
          if (!uid) { toast('We couldn\'t tell whose account this is. Open the report details and suspend them from Coaches or the member list.'); return; }
          job = fn('admin', { action: 'ban_user', user_id: uid, on: true, reason: 'report' }).then(function () { return p.report_id ? fn('admin', { action: 'resolve_report', report_id: p.report_id, status: 'actioned' }) : null; });
        }
        job.then(function () { return rest('inbox?id=eq.' + m.id, { method: 'PATCH', body: { status: 'done' } }); }).then(function () { toast('Done'); paint(); }, function () { toast('That didn\'t work. Try again.'); });
      }, what !== 'dismiss');
    },
    appdecide: function (el) {
      var id = el.getAttribute('data-id'), to = el.getAttribute('data-to');
      ask(to === 'approved' ? 'Approve this coach?' : 'Reject this application?', to === 'approved' ? 'They get their coach tabs. Give the verified tick once their ID, qualifications and insurance are checked.' : 'The application is closed.', to === 'approved' ? 'Approve' : 'Reject', function () {
        (to === 'approved' ? rpc('admin_approve_application', { p_id: id }) : rest('applications?id=eq.' + id, { method: 'PATCH', body: { status: 'declined' } })).then(function () { toast(to === 'approved' ? 'Approved' : 'Rejected'); paint(); }, function () { toast('That didn\'t work. Try again.'); });
      });
    },
    verify: function (el) { var on = el.getAttribute('aria-checked') !== 'true'; rest('pt_profiles?user_id=eq.' + el.getAttribute('data-id'), { method: 'PATCH', body: { blue_tick: on } }).then(function () { paint(); }, function () { toast('Couldn\'t save that. Try again.'); }); },
    founding18: function (el) { var on = el.getAttribute('aria-checked') !== 'true'; rest('pt_profiles?user_id=eq.' + el.getAttribute('data-id'), { method: 'PATCH', body: { founding_coach: on } }).then(function () { paint(); }, function () { toast('Couldn\'t save that. Try again.'); }); },
    invitelink: function (el) { var u = el.getAttribute('data-url'); dlg({ title: 'Invite link', html: '<p class="soft">Sign-ups through this link count for this coach.</p><p class="h3" style="word-break:break-all">' + esc(u) + '</p>' + N.shareGrid(u, 'Join me on NSKO') }); },
    ccon: function () { if (!cache.cc || !cache.cc.code) { toast('Save a code first.'); return; } var on = !cache.cc.active; rest('coach_codes?code=eq.' + encodeURIComponent(cache.cc.code), { method: 'PATCH', body: { active: on } }).then(function () { toast(on ? 'Code accepted for new coaches' : 'Code switched off for new coaches'); paint(); }, function () { toast('Couldn\'t save that. Try again.'); }); },
    endstream: function (el) { ask('End this stream?', 'The coach and everyone watching are disconnected.', 'End stream', function () { fn('live', { action: 'end', live_id: el.getAttribute('data-id'), reason: 'admin' }).then(function () { toast('Stream ended'); paint(); }, function () { toast('That didn\'t work. Try again.'); }); }, true); },
    endlive18: function () { ask('End your live session?', 'Everyone watching is disconnected.', 'End', function () { fn('live', { action: 'end', live_id: cache.liveId }).then(function () { cache.liveOn = 0; paint(); }); }, true); },
    gopro: function () {}
  };
  var F = {
    ask: function (f) { var t = f.t.value.trim(); if (!t) { toast('Type a question first'); return; } cache.askQ = t; location.hash = '#nsko'; },
    clsadd: function (f) {
      var t = f.title.value.trim(); if (t.length < 3) { fmsg(f, 'Give the class a title.'); return; } if (!f.date.value) { fmsg(f, 'Pick a day.'); return; }
      var at = new Date(f.date.value + 'T' + (f.time.value || '18:30'));
      fn('live', { action: 'schedule', title: t, starts_at: at.toISOString(), minutes: parseInt(f.minutes.value, 10) || 45 }).then(function (j) { if (j.error) { fmsg(f, j.error); return; } toast('Class scheduled'); paint(); }, function (e) { fmsg(f, blocked(e) || 'Scheduling classes isn\'t switched on yet.'); });
    },
    // 1.8.1 gap: the video-upload Edge Function returns a Cloudflare Stream direct-upload URL; the file goes straight to Stream, never through NSKO's server
    vupload: function (f) {
      var file = f.file.files && f.file.files[0]; if (!file) { fmsg(f, 'Choose a video first.'); return; } if (!/^video\//.test(file.type || '')) { fmsg(f, 'That isn\'t a video file.'); return; }
      if (file.size > 500 * 1024 * 1024) { fmsg(f, 'That video is over 500 MB. Use a shorter one.'); return; }
      var key = f.ex.value, client = f.client.value || null; if (!key) { fmsg(f, 'Pick the exercise.'); return; }
      fmsg(f, 'Uploading…');
      fn('video-upload', { exercise_key: key }).then(function (j) {
        if (j.max_bytes && file.size > j.max_bytes) throw new Error('toobig');
        if (!j.upload_url || !/^https:\/\/[a-z0-9.-]*(cloudflarestream\.com|videodelivery\.net|cloudflare\.com)\//.test(j.upload_url)) throw new Error('nourl');
        var fd = new FormData(); fd.append('file', file);
        return fetch(j.upload_url, { method: 'POST', body: fd }).then(function (r) { if (!r.ok) throw new Error('upload'); return j; });
      }).then(function (j) { return rest('coach_exercise_videos', { method: 'POST', body: { client_id: client, exercise_key: key, stream_uid: j.stream_uid } }); })
        .then(function () { toast('Video uploaded. It shows for your client once Stream has processed it.'); paint(); }, function (e) { fmsg(f, e && e.status === 503 ? (e.message || 'Video uploads aren\'t switched on yet.') : e && e.message === 'toobig' ? 'That video is too big. Use a shorter one.' : e && (e.status === 404 || e.message === 'nourl') ? 'Video upload opens once NSKO\'s video service is connected.' : e && e.message === 'upload' ? 'The upload didn\'t finish. Try again.' : blocked(e) || 'Couldn\'t upload just now. Try again.'); });
    },
    help: function (f) {
      var t = f.t.value.trim(); if (!t) { toast('Type a question first'); return; } f.t.value = '';
      var log = $('#help-log'); log.insertAdjacentHTML('beforeend', '<li class="bub me">' + esc(t) + '</li>');
      // CONTRACT 3: the portal keeps the AI yes in localStorage, so it tells the server with every help call (else 428 ai_consent_needed)
      fn('help', { message: t, ai_consent: true, client: 'portal' }).then(function (j) { log.insertAdjacentHTML('beforeend', '<li class="bub">' + esc(j.answer || 'Thanks. A person from NSKO will reply.') + (j.handed_over ? '<span class="fine" style="display:block">Passed to the NSKO team.</span>' : '') + '</li>'); }, function (e) { if (e && (e.status === 428 || (e.body && e.body.code === 'ai_consent_needed'))) { try { localStorage.removeItem('nsko-ai-ok-' + ME.id); } catch (x) {} paint(); return; } log.insertAdjacentHTML('beforeend', '<li class="bub">' + esc(e.message || 'We couldn\'t send that. Try again.') + '</li>'); });
    },
    msg: function (f) { var t = f.t.value.trim(), to = f.getAttribute('data-to'); if (!t) return; rest('messages', { method: 'POST', body: { sender_id: ME.id, recipient_id: to, body: t } }).then(function () { paint(); }, function (e) { toast(blocked(e) || (e && e.body && e.body.code === '42501' ? 'You can message coaches you follow or have booked.' : 'Couldn\'t send. Try again.')); }); },
    cmt: function (f) { var t = f.t.value.trim(); if (!t) { fmsg(f, 'Write a comment first.'); return; } rest('post_comments', { method: 'POST', body: { post_id: f.getAttribute('data-id'), user_id: ME.id, body: t } }).then(function () { closeTop(); toast('Comment posted'); }, function (e) { fmsg(f, blocked(e) || 'Couldn\'t post that. Try again.'); }); },
    repost18: function (f) {
      var to = []; if (f.crew.checked) to.push('crew'); if (f.family && f.family.checked) to.push('family'); if (!to.length) { fmsg(f, 'Pick at least one place to repost to.'); return; }
      var p = post(f.getAttribute('data-id')); if (!p) return;
      Promise.all(to.map(function (a) { return rest('reposts', { method: 'POST', body: { source_kind: p.srcKind === 'workout' ? 'workout' : 'pt_post', source_id: p.srcId, audience: a, family_id: a === 'family' ? cache.fam : null } }).catch(function (e) { if (e.body && e.body.code === '23505') return; throw e; }); }))
        .then(function () { closeTop(); toast('Reposted to ' + to.map(function (x) { return x === 'crew' ? 'Crew' : 'Family'; }).join(' and ')); }, function (e) { fmsg(f, blocked(e) || 'Couldn\'t repost just now. Try again.'); });
    },
    fampost: function (f) { var t = f.t.value.trim(); if (!t) { fmsg(f, 'Write a few words first.'); return; } rest('family_posts', { method: 'POST', body: { family_id: cache.fam, author_id: ME.id, kind: 'win', body: t } }).then(function () { toast('Posted to your family'); paint(); }, function (e) { fmsg(f, blocked(e) || 'Couldn\'t post that. Try again.'); }); },
    report: function (f) {
      var r = $('input[name=reason]:checked', f); if (!r) { fmsg(f, 'Choose a reason so we know what to look at.'); return; }
      rpc('report_content', { p_kind: f.getAttribute('data-kind'), p_id: f.getAttribute('data-id'), p_reason: r.value, p_note: (f.note.value || '').trim() || null })
        .catch(function () { return rest('app_reports', { method: 'POST', body: { reporter_id: ME.id, reason: r.value, note: ((f.note.value || '').trim() + ' [' + f.getAttribute('data-kind') + ' ' + f.getAttribute('data-id') + ']').slice(0, 500), reported_name: f.getAttribute('data-kind') } }); }).then(function () { closeTop(); toast('Report sent. We read every report within 24 hours.'); }, function () { fmsg(f, 'Couldn\'t send the report. Try again.'); });
    },
    apply18: function (f) {
      var sp = $$('input[name=sports]:checked', f).map(function (x) { return x.value; }), q = $$('input[name=quals]:checked', f).map(function (x) { return x.value; });
      if (!f.name.value.trim() || !f.town.value.trim()) { fmsg(f, 'Add your name and town.'); return; }
      if (!sp.length) { fmsg(f, 'Pick at least one sport you coach.'); return; }
      if (!q.length) { fmsg(f, 'Pick at least one qualification.'); return; }
      if (!f.insured.checked || !f.adult.checked) { fmsg(f, 'Tick the insurance and 18+ boxes to apply.'); return; }
      var code = f.code.value.trim();
      rpc('apply_as_coach', { p: { name: f.name.value.trim(), area: f.town.value.trim(), sports: sp, qualifications: q.join(', ') + (f.qual_detail.value.trim() ? ' · ' + f.qual_detail.value.trim() : ''), insurance_declared: true, bio: f.link.value.trim() || null } })
        .then(function (j) { if (j && j.ok === false) throw new Error(j.error); return code ? rpc('redeem_coach_code', { p_code: code }).then(function (c) { return c && c.ok ? 'code' : 'badcode'; }, function () { return 'badcode'; }) : 'sent'; })
        .then(function (k) { toast(k === 'code' ? 'Application sent. Lifetime free is on.' : k === 'badcode' ? 'Application sent. That coach code wasn\'t accepted.' : 'Application sent'); paint(); }, function (e) { fmsg(f, (e && e.message && e.message.length < 140 ? e.message : 'Couldn\'t send your application. Try again.')); });
    },
    coachcode: function (f) { var c = f.code.value.trim(); if (!c) { fmsg(f, 'Enter the code.'); return; } rpc('redeem_coach_code', { p_code: c }).then(function (j) { if (j && j.ok) { ME.lifetime = true; toast('Lifetime free is on'); paint(); } else fmsg(f, 'That code isn\'t valid. Check it and try again.'); }, function () { fmsg(f, 'That code isn\'t valid. Check it and try again.'); }); },
    ccset: function (f) { var c = f.code.value.trim(); if (!/^[A-Za-z0-9]{4,32}$/.test(c)) { fmsg(f, 'Use 4 to 32 letters and numbers, no spaces.'); return; } (cache.cc && cache.cc.code ? rest('coach_codes?code=eq.' + encodeURIComponent(cache.cc.code), { method: 'PATCH', body: { code: c.toUpperCase() } }) : rest('coach_codes', { method: 'POST', body: { code: c.toUpperCase(), active: true } })).then(function () { toast('Code saved'); paint(); }, function () { fmsg(f, 'Couldn\'t save the code. Try again.'); }); },
    product18: function (f) {
      var name = f.name.value.trim(), price = parseFloat(String(f.price.value).replace(/[£,\s]/g, ''));
      if (name.length < 2) { fmsg(f, 'Give the download a name.'); return; } if (!(price > 0) || price > 9999) { fmsg(f, 'Enter a price in pounds, for example 19.99.'); return; }
      var kind = { video: 'course', plan: 'plan', pdf: 'book', pack: 'plan' }[f.kind.value] || 'plan', fmt = { video: 'video', plan: 'plan', pdf: 'pdf', pack: 'session_pack' }[f.kind.value], file = f.file.files && f.file.files[0];
      if (file && file.size > 500 * 1024 * 1024) { fmsg(f, 'That file is over 500 MB. Use a smaller one.'); return; }
      var up = file ? fetch(BASE + '/storage/v1/object/store-files/' + ME.id + '/' + Date.now() + '-' + encodeURIComponent(file.name.replace(/[^\w.\-]+/g, '_')), { method: 'POST', headers: { apikey: CFG.key, Authorization: 'Bearer ' + SES.token, 'Content-Type': file.type || 'application/octet-stream' }, body: file })
        .then(function (r) { if (!r.ok) throw new Error('upload'); return r.json(); }).then(function (j) { return (j.Key || j.key || '').replace(/^store-files\//, ''); }) : Promise.resolve(null);
      up.then(function (path) { return rest('pt_products', { method: 'POST', body: { pt_id: ME.id, name: name, kind: kind, format: fmt, price_pence: Math.round(price * 100), file_path: path } }); })
        .then(function () { toast('Added to your shelf'); paint(); }, function (e) { fmsg(f, e && e.message === 'upload' ? 'The file didn\'t upload. Try again.' : blocked(e) || 'Couldn\'t save it. Try again.'); });
    },
    // CONTRACT 8 (B14): a coach picks In person or Remote for each session. The iPhone app only books in-person ones.
    svc18: function (f) {
      var name = f.name.value.trim(), mins = parseInt(f.minutes.value, 10), price = parseFloat(String(f.price.value).replace(/[£,\s]/g, '')), dl = $('input[name=delivery]:checked', f);
      if (name.length < 2) { fmsg(f, 'Give the session a name.'); return; } if (!(price > 0) || price > 9999) { fmsg(f, 'Enter a price in pounds, for example 40.'); return; } if (!dl) { fmsg(f, 'Choose in person or remote.'); return; }
      rest('pt_services', { method: 'POST', body: { pt_id: ME.id, name: name, minutes: mins > 0 && mins < 600 ? mins : null, price_pence: Math.round(price * 100), delivery: dl.value === 'remote' ? 'remote' : 'in_person', active: true } })
        .then(function () { toast('Session added'); paint(); }, function (e) { fmsg(f, blocked(e) || 'Couldn\'t save it. Try again.'); });
    },
    workout18: function (f) {
      var t = f.title.value.trim(); if (t.length < 3) { fmsg(f, 'Give the workout a title.'); return; }
      rest('coach_workouts', { method: 'POST', body: { coach_id: ME.id, title: t, body: f.text.value.trim() || null, sport: f.sport.value, level: f.level.value, minutes: parseInt(f.minutes.value, 10) || null, published: true } }).then(function () { toast('Workout posted'); paint(); }, function (e) { fmsg(f, blocked(e) || 'Couldn\'t post it. Try again.'); });
    },
    golive18: function (f) {
      var t = f.title.value.trim(); if (t.length < 3) { fmsg(f, 'Give your session a title.'); return; }
      fn('live', { action: 'start', title: t }).then(function (j) { cache.liveOn = 1; cache.liveTitle = t; cache.liveId = j.live && j.live.id; paint(); }, function (e) { fmsg(f, e.status === 503 ? 'Going live isn\'t switched on yet.' : 'Couldn\'t start. Try again.'); });
    }
  };
  doc.addEventListener('click', function (e) { if (!ME) { var r = e.target.closest && e.target.closest('.realin [data-act=reload],.realin [data-act=signout]'); if (r) { A[r.getAttribute('data-act')](r); } return; } var el = e.target.closest ? e.target.closest('[data-act]') : null; if (!el || el.disabled || !A[el.getAttribute('data-act')]) return; e.preventDefault(); A[el.getAttribute('data-act')](el, e); });
  doc.addEventListener('submit', function (e) { if (!ME) return; var f = e.target, k = f.getAttribute && f.getAttribute('data-form'); if (!k || !F[k]) return; e.preventDefault(); F[k](f); });
  doc.addEventListener('change', function (e) {
    var el = e.target; if (!ME || !el.getAttribute) return;
    if (el.getAttribute('data-chg') === 'photo') {
      var kind = el.getAttribute('data-kind'), file = el.files && el.files[0], m = $('#ph-msg-' + kind), path = ME.id + '/' + (kind === 'avatar' ? 'avatar' : 'background') + '.jpg'; if (!file) return;
      if (m) m.textContent = '';
      N.compressImage(file, kind === 'avatar' ? 512 : 1600, kind === 'avatar').then(function (b) {
        return fetch(SB_PHOTO + 'member-photos/' + path, { method: 'POST', headers: { apikey: CFG.key, Authorization: 'Bearer ' + SES.token, 'Content-Type': 'image/jpeg', 'x-upsert': 'true', 'cache-control': 'no-cache' }, body: b })
          .then(function (r) { if (!r.ok) throw new Error('upload'); return rest('profiles?id=eq.' + ME.id, { method: 'PATCH', body: kind === 'avatar' ? { photo_path: path } : { background_path: path } }); })
          .then(function () { if (PH[kind]) URL.revokeObjectURL(PH[kind]); PH[kind] = URL.createObjectURL(b); if (kind === 'avatar') ME.photoPath = path; else ME.bgPath = path; shell(); route(); toast('Photo saved'); });
      }).catch(function (er) { if (m) m.textContent = er.message === 'big' ? 'That photo is over 25 MB. Choose a smaller one.' : er.message === 'upload' ? 'The photo didn\'t upload. Try again.' : 'We couldn\'t read that photo. Try a JPEG or PNG.'; });
      return;
    }
    if (el.getAttribute('data-chg') !== 'task') return;
    rest('plan_tasks?id=eq.' + el.getAttribute('data-id'), { method: 'PATCH', body: { done_at: el.checked ? new Date().toISOString() : null } }).catch(function () { el.checked = !el.checked; toast('Couldn\'t save that. Try again.'); });
  });

  window.NSKO_LIVE = { start: start };
})();
