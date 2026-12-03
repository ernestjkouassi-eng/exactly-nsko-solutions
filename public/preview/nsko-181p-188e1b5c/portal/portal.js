/* NSKO portal: sign-in for members, families, coaches and admin. No dependencies.
   The build replaces three placeholders in the next line (URL, publishable key, demo on or off).
   Only the publishable key ever goes here. Never a service key. */
(function () {
  'use strict';
  var CFG = { url: "https://eudndwpndpuuwksbxwlp.supabase.co", key: "sb_publishable_p4esFaFLQ5V7VqVfjS9M2g_ySOX7dig", demo: "true" };
  // If the build never ran, the placeholders are still here: treat the page as a preview with no real sign-in.
  var UNBUILT = CFG.url.slice(0, 2) === '__' || CFG.key.slice(0, 2) === '__';
  CFG.demo = String(CFG.demo).toLowerCase() === 'true' || String(CFG.demo).slice(0, 2) === '__';

  var doc = document;
  // The portal is dark frosted glass by default (Ernest, 22 Nov 2026: the old look comes back for the portal).
  // A light switch stays in Account. Its own storage key, so the website's light default is not affected.
  function theme() { return doc.documentElement.dataset.theme === 'light' ? 'light' : 'dark'; }
  function setTheme(t, keep) {
    doc.documentElement.dataset.theme = t === 'light' ? 'light' : 'dark';
    var m = doc.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', getComputedStyle(doc.documentElement).getPropertyValue('--purple').trim());
    if (keep) { try { localStorage.setItem('nsko-portal-theme', t); } catch (e) {} }
  }
  setTheme('dark');
  try { setTheme(localStorage.getItem('nsko-portal-theme')); } catch (e) {}
  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || doc).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saveData = navigator.connection && navigator.connection.saveData;
  var ss = {
    get: function (k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { sessionStorage.removeItem(k); } catch (e) {} }
  };

  // toasts: one polite status region. It moves into the top open dialog so it is never hidden behind one.
  var toasts = $('#toasts');
  function toastHome() {
    var open = $$('dialog[open]'), top = open.length ? open[open.length - 1] : doc.body;
    if (toasts.parentNode !== top) top.appendChild(toasts);
  }
  function toast(msg) {
    toastHome();
    while (toasts.firstChild) toasts.removeChild(toasts.firstChild);
    var t = doc.createElement('div'); t.className = 'toast'; t.textContent = msg; toasts.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 4200);
  }

  // looping clips: poster first, sources attached when on screen, paused off screen, never played if motion is reduced
  var io = (!reduce && !saveData && 'IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var v = e.target;
      if (e.isIntersecting) {
        if (!v.dataset.on) {
          v.dataset.on = '1';
          ['webm', 'mp4'].forEach(function (x) { var s = doc.createElement('source'); s.src = '/preview/nsko-181p-188e1b5c/media/' + v.dataset.loop + '.' + x; s.type = 'video/' + x; v.appendChild(s); });
          v.load();
        }
        var p = v.play(); if (p && p.catch) p.catch(function () {});
      } else if (v.dataset.on) v.pause();
    });
  }, { rootMargin: '120px 0px' }) : null;
  function watchVideos(root) { if (io) $$('video[data-loop]', root).forEach(function (v) { io.observe(v); }); }

  var elSign = $('#signin'), elReal = $('#real'), elApp = $('#app'), skip = $('.skip');
  function show(which) {
    elSign.hidden = which !== 'signin'; elReal.hidden = which !== 'real'; elApp.hidden = which !== 'app';
    skip.setAttribute('href', which === 'app' ? '#stage' : which === 'real' ? '#real' : '#main');
    if (which !== 'app') { doc.body.removeAttribute('data-role'); doc.title = (which === 'real' ? 'Signed in' : 'Sign in') + ' · NSKO'; }
    if (which === 'signin') authRoute();
    window.scrollTo(0, 0);
  }

  var DEMO = null;
  /*DEMO*/
  DEMO = (function () {
    var N = window.NSKO18;
    var ACCOUNTS = {
      'ashleigh@nsko.co.uk': { role: 'member', pw: 'vitality2026' },
      'family@nsko.co.uk': { role: 'family', pw: 'family2026' },
      'pt@nsko.co.uk': { role: 'coach', pw: 'pt2026' },
      'ernest@nsko.co.uk': { role: 'admin', pw: 'house2026' },
      // the brief's spelling (old domain) works too
      'ashleigh@demo.nsko.co.uk': { role: 'member', pw: 'vitality2026' },
      'family@demo.nsko.co.uk': { role: 'family', pw: 'family2026' },
      'pt@demo.nsko.co.uk': { role: 'coach', pw: 'pt2026' },
      'ernest@demo.nsko.co.uk': { role: 'admin', pw: 'house2026' }
    };
    var ROLES = {
      member: { label: 'Member', name: 'Ashleigh', first: 'Ashleigh', email: 'ashleigh@demo.nsko.co.uk', plan: 'Free plan' },
      family: { label: 'Family', name: 'Nadia Okafor', first: 'Nadia', email: 'family@demo.nsko.co.uk', plan: 'Family account · free' },
      coach: { label: 'Coach', name: 'Paige-Jaye', first: 'Paige', email: 'pt@demo.nsko.co.uk', plan: 'Starter plan' },
      admin: { label: 'Admin', name: 'Ernest', first: 'Ernest', email: 'ernest@demo.nsko.co.uk', plan: 'NSKO team' }
    };
    // id, label, icon
    // Bloods stays hidden behind a flag (code kept, purple brief §3).
    var FLAGS18 = { bloods: false };
    // NSKO 1.8.1 (purple brief §3, §5): six tabs in the floating bar; everything else lives under More (4th item = 1: a More page, not in the bar)
    var MEMBER_TABS = [['home', 'Home', 'home'], ['plan', 'Plan', 'cal'], ['live', 'Live', 'live'], ['coaches', 'Coaches', 'people'], ['nsko', 'NSKO', 'nsko'], ['more', 'More', 'more'],
      ['crew', 'Crew', 'cup', 1], ['family', 'Family', 'family', 1], ['feed', 'Feed', 'feed', 1], ['messages', 'Messages', 'chat', 1], ['activity', 'Runs and rides', 'shoe', 1],
      ['health', 'Your stats', 'heart', 1], ['photos', 'Photos', 'camera', 1], ['membership', 'Subscription', 'card', 1], ['settings', 'Settings', 'lock', 1], ['help', 'Help', 'help', 1], ['library', 'Workout videos', 'play', 1]]
      .concat(FLAGS18.bloods ? [['bloods', 'Bloods', 'drop', 1]] : []);
    var TABS = {
      member: MEMBER_TABS,
      family: MEMBER_TABS,
      coach: [['home', 'Home', 'home'], ['clients', 'Clients', 'people'], ['bookings', 'Bookings', 'cal'], ['golive', 'Go live', 'live'], ['chat', 'Chat', 'chat'], ['more', 'More', 'more'],
        ['profile', 'My page', 'user', 1], ['workouts', 'Workouts', 'play', 1], ['videos', 'Workout videos', 'up', 1], ['store', 'Store', 'bag', 1], ['earnings', 'Earnings', 'pound', 1],
        ['activity', 'Runs and rides', 'shoe', 1], ['photos', 'Photos', 'camera', 1], ['settings', 'Settings', 'lock', 1], ['help', 'Help', 'help', 1]],
      // the admin bar: Overview · Users · Coaches · Money · Payments, then More holds the rest (Office, To-do, Globe, Heart, ...)
      admin: [['overview', 'Overview', 'chart'], ['members', 'Users', 'people'], ['coaches', 'Coaches', 'user'], ['money', 'Money', 'pound'], ['payments', 'Payments', 'card'],
        ['office', 'Office', 'office'], ['todo', 'To-do', 'check'], ['globe', 'Globe', 'globe'], ['heart', 'Heart', 'heart'], ['live', 'Live', 'live'], ['inbox', 'Inbox', 'inbox'], ['reports', 'Reports', 'flag'], ['videos', 'Workout videos', 'play'], ['signups', 'Sign-ups', 'grow'], ['settings', 'Settings', 'lock'], ['agent', 'Agent', 'spark']]
    };
    var BAR = 5;
    // the photo blurred behind everything: the signed-in person's, or the coach being viewed (real footage only)
    var ROLE_BG = { member: 'deadlift', family: 'group', coach: 'paige', admin: '' };
    var PH = { avatar: null, background: null };   // demo photos: in memory only, never uploaded or saved
    var COACHES = [
      { id: 'paige', name: 'Paige-Jaye', tag: 'Personal training and classes', cat: 'Classes', m: 'paige', bg: 'paige', stats: [['14', 'posts'], ['8.4k', 'followers'], ['52', 'clients']],
        place: 'Online and in person', from: 35, spec: ['Step', 'Circuits', 'Glutes, legs and core', '1 to 1 PT'],
        services: [['1 to 1 PT session · 60 min', 35], ['Online coaching · monthly', 89], ['Step class drop-in · 45 min', 8], ['Family session · 60 min', 45]],
        ig: [['p01', 'pin'], ['p02', 'set'], ['p03', 'reel'], ['p04', 'reel'], ['p05', 'reel'], ['p06', 'reel'], ['p07', 'set'], ['p08', 'reel'], ['p09', 'reel'], ['p10', 'set'], ['p11', 'reel'], ['p12', ''], ['p13', 'reel'], ['p14', 'set']], g: ['class', 'group', 'walk', 'run'] },
      { id: 'lena', name: 'Lena Hart', tag: 'Walking and hiking', cat: 'Running', m: 'walk', bio: 'Brisk walks and weekend hikes. Build the habit, then the hills.', g: ['walk', 'run', 'group', 'class'] },
      { id: 'dev', name: 'Dev Kapoor', tag: 'Strength', cat: 'Strength', m: 'deadlift', bio: 'Barbell basics for beginners and improvers. Short sessions you can repeat.', g: ['deadlift', 'group', 'run', 'walk'] },
      { id: 'sofia', name: 'Sofia Lindqvist', tag: 'Running', cat: 'Running', m: 'run', bio: 'From your first 5K to your next personal best.', g: ['run', 'walk', 'group', 'class', 'deadlift'] },
      { id: 'amara', name: 'Amara Cole', tag: 'Group calisthenics', cat: 'Classes', m: 'group', bio: 'Bodyweight classes that fit in a lunch break. Bring a mat.', g: ['group', 'class', 'deadlift', 'walk', 'run'] }
    ];
    // sample profile fields for the coaches that have none (all shown with a Sample label)
    COACHES.forEach(function (c, i) {
      if (!c.stats) c.stats = [[String(c.g.length), 'posts'], [String(18 + i * 7), 'clients'], [String(9 + i * 5), 'reviews']];
      c.place = c.place || 'UK · online'; c.from = c.from || 30 + i * 5;
      c.spec = c.spec || [c.tag, 'Beginners welcome', '1 to 1'];
      c.services = c.services || [[c.tag + ' 1 to 1 · 60 min', c.from], ['Small group · 60 min', 15], ['Online plan · monthly', 49]];
      c.bg = c.bg || c.m;
    });
    var REVIEWS = [['Jordan P.', 5, 'Clear cues, and the plan fits around my shifts.'], ['Leah M.', 5, 'First coach who made me like leg day.'], ['Chris A.', 4, 'Good sessions. Booking a later slot is easy.']];
    var POSTS = [
      { id: 'p1', c: 'paige', m: 'class', t: 'Thursday step class is back. Bring water and a friend.', likes: 128, when: '2 hours ago' },
      { id: 'p2', c: 'paige', m: 'deadlift', t: 'Glutes, legs and core tonight. Push through your heels and own every rep.', likes: 96, when: '5 hours ago' },
      { id: 'p3', c: 'lena', m: 'walk', t: 'Brisk 30 minutes before work. Tall posture, short quick steps.', likes: 74, when: 'Yesterday' },
      { id: 'p4', c: 'amara', m: 'group', t: 'Saturday circuit was a good one. Same time next week.', likes: 61, when: '2 days ago' }
    ];
    var CHAT = [['Jo', 'Loving this pace 🔥'], ['Sam', 'First time here, hello 👋'], ['Meera', 'Can you show that again?'], ['Chris', 'That cue helped 🙌'], ['Ada', 'Joining from Leeds'], ['Ben', 'Legs are feeling it 😅'], ['Lou', 'Same time next week? 💪']];
    var LIBRARY = [['deadlift', 'Deadlift', 'Strength'], ['class', 'Step basics', 'Classes'], ['run', 'Easy run form', 'Running'], ['walk', 'Brisk walk', 'Everyday'], ['group', 'Circuit moves', 'Classes']];
    var BOARD = [['Priya S.', 1420], ['Tom W.', 1365], ['Jordan P.', 1290], ['Leah M.', 1105], ['Chris A.', 980], ['Meera K.', 940], ['Sam T.', 875]];
    var REASONS = ['Unsafe or harmful advice', 'Harassment or bullying', 'Nudity or sexual content', 'Spam or a scam', 'Something else'];
    var INBOX = [
      { type: 'NSKO chat', from: 'Ashleigh', when: 'Today, 10:42', t: 'How do I change my booking time?', full: 'How do I change my booking time? I booked Thursday at 18:30 and need a later slot.' },
      { type: 'Coach application', from: 'Jonah Price', when: 'Today, 09:05', t: 'Boxing fitness coach, Manchester.', full: 'Boxing fitness coach based in Manchester. Six years coaching groups and 1 to 1. Open the Coaches tab to check and approve.' },
      { type: 'Contact', from: 'Leah M.', when: 'Yesterday', t: 'Do you run sessions for complete beginners?', full: 'Do you run sessions for complete beginners? I have not exercised in a few years and want to start gently.' },
      { type: 'NSKO chat', from: 'Nadia Okafor', when: 'Yesterday', t: 'Can I add my partner to our family account?', full: 'Can I add my partner to our family account? He wants his own log-in and plan.' },
      { type: 'Coach application', from: 'Imani Clarke', when: '2 days ago', t: 'Pilates coach, Bristol.', full: 'Pilates coach based in Bristol. Mat and reformer. Open the Coaches tab to check and approve.' },
      { type: 'Contact', from: 'Sam T.', when: '3 days ago', t: 'Is the app on Android yet?', full: 'Is the app on Android yet? I would like to join with my brother.' }
    ];
    var MEMBERS = [['Ashleigh', 'Member', 'United Kingdom'], ['Nadia Okafor', 'Family', 'United Kingdom'], ['Tunde Okafor', 'Family', 'United Kingdom'], ['Priya S.', 'Member', 'United Kingdom'], ['Tom W.', 'Member', 'Ireland'], ['Jordan P.', 'Member', 'United Kingdom'], ['Leah M.', 'Member', 'United Kingdom'], ['Chris A.', 'Member', 'France'], ['Meera K.', 'Member', 'United Kingdom'], ['Sam T.', 'Member', 'United States'], ['Ada O.', 'Family', 'Nigeria'], ['Ben R.', 'Member', 'Ireland']];
    var COUNTRIES = [['United Kingdom', 812], ['Ireland', 96], ['United States', 88], ['France', 71], ['Nigeria', 64], ['Ghana', 41], ['Other', 112]];

    var SV = 8;   // bump when the seed data changes, so old saved state is dropped
    function seed() {
      return {
        v: SV,
        todo: {}, approvals: {}, checks: {}, su: { '0-0': 1, '1-0': 1, '1-1': 1, '2-0': 1, '4-0': 1, '4-1': 1, '4-2': 1 }, keys: {}, agentOn: 1, agentLog: [], meals: [],
        tasks: [{ t: 'Warm up with 5 minutes of easy movement', d: 1 }, { t: 'Lower body strength, 3 rounds', d: 0 }, { t: 'Walk for 20 minutes at an easy pace', d: 0 }, { t: 'Stretch for 5 minutes before bed', d: 1 }],
        bookings: [{ c: 'paige', day: 'Thursday', time: '18:30' }],
        streams: [
          { id: 's1', c: 'paige', title: 'Step class for all levels', m: 'class', viewers: 214, at: '18:02', pub: 1 },
          { id: 's2', c: 'amara', title: 'Group calisthenics class', m: 'group', viewers: 96, at: '18:10', pub: 1 },
          { id: 's3', c: 'lena', title: 'Brisk walk: posture and pace', m: 'walk', viewers: 71, at: '18:14', pub: 1 },
          { id: 's4', c: 'dev', title: 'Barbell basics: the deadlift', m: 'deadlift', viewers: 58, at: '18:20', pub: 0 }
        ],
        likes: {}, hearts: {}, chat: {}, follows: { paige: 1, amara: 1, lena: 1 }, blocked: [],
        reports: [
          { id: 'r1', who: 'Tom W.', what: 'Post', target: 'Amara Cole', reason: 'Spam or a scam', when: 'Today, 09:14' },
          { id: 'r2', who: 'Priya S.', what: 'Live chat', target: 'A viewer in Step class for all levels', reason: 'Harassment or bullying', when: 'Today, 08:51' },
          { id: 'r3', who: 'Leah M.', what: 'Post', target: 'Dev Kapoor', reason: 'Something else', when: 'Yesterday, 21:30' }
        ],
        resolved: 0, rn: 3,
        wins: [
          { who: 'Zara', t: 'New 5K personal best: 27 minutes 40.', when: 'Today' },
          { coach: 1, who: 'Paige-Jaye', t: 'Great week, Okafors. Saturday is a family step class, bring trainers.', when: 'Yesterday' },
          { who: 'Tunde', t: 'Finished the 4-week strength plan.', when: '2 days ago' }
        ],
        products: [{ name: 'Step basics guide', type: 'book', price: 12 }, { name: '8-week glutes, legs and core plan', type: 'plan', price: 39 }, { name: 'Step basics video course', type: 'video', price: 24 }],
        cb: [
          { id: 'b1', who: 'Jordan P.', what: '1 to 1 PT session', when: 'Today, 12:00', st: 'accepted' },
          { id: 'b2', who: 'Nadia Okafor', what: 'Family session', when: 'Today, 16:00', st: 'accepted' },
          { id: 'b3', who: 'Chris A.', what: '1 to 1 PT session', when: 'Today, 19:00', st: 'accepted' },
          { id: 'b4', who: 'Ashleigh', what: '1 to 1 PT session', when: 'Thursday, 18:30', st: 'accepted' },
          { id: 'b5', who: 'Priya S.', what: 'Intro call', when: 'Friday, 07:30', st: 'pending' },
          { id: 'b6', who: 'Tom W.', what: '1 to 1 PT session', when: 'Saturday, 10:00', st: 'pending' }
        ],
        bn: 6,
        threads: [
          { id: 't1', who: 'Ashleigh', msgs: [{ t: 'Could we move Thursday to 19:00?' }, { me: 1, t: 'Yes, 19:00 works. See you then.' }, { t: 'Thank you. Anything I should bring?' }] },
          { id: 't2', who: 'Nadia Okafor', msgs: [{ t: 'My sister and I loved Saturday. Can we do the same again?' }, { me: 1, t: 'Of course. I will plan a new circuit for you both.' }] },
          { id: 't3', who: 'Jordan P.', msgs: [{ me: 1, t: 'Good work today. Rest tomorrow, then the plan picks up on Wednesday.' }, { t: 'Will do.' }] }
        ],
        bio: 'Personal trainer and class coach. Step, circuits, glutes, legs and core. 1 to 1 PT and online coaching. Stronger, healthier, happier.',
        coachLive: null,
        apps: [{ id: 'a1', name: 'Jonah Price', tag: 'Boxing fitness', where: 'Manchester' }, { id: 'a2', name: 'Imani Clarke', tag: 'Pilates', where: 'Bristol' }, { id: 'a3', name: 'Rhys Morgan', tag: 'Mobility and recovery', where: 'Cardiff' }],
        founding: { paige: 1 },
        help: []
      };
    }
    var S = ss.get('nsko.demo');
    if (!S || S.v !== SV) S = seed();
    // Live Office (22 Nov 2026): the Heart is retired and kept behind a flag, on by default in the demo
    if (!S.flags) S.flags = { heart: 1 };
    if (!S.office) S.office = { desk: {}, agent: {} };
    var ADMIN_ALL = TABS.admin.slice();
    function adminTabs() { TABS.admin = ADMIN_ALL.filter(function (t) { return t[0] !== 'heart' || S.flags.heart; }); }
    adminTabs();
    function save() { ss.set('nsko.demo', S); }

    var cur = { role: null, key: null, tab: null, arg: null };
    var viewTimers = [], viewer = null;

    /* ---------- small pieces ---------- */
    var IC = {
      office: 'M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5zM12 8.6l3 1.7v3.4l-3 1.7-3-1.7v-3.4zM12 2.5v6.1M12 15.4v6.1M3.8 7.25l5.2 3.05M15 13.7l5.2 3.05M20.2 7.25L15 10.3M9 13.7l-5.2 3.05',
      globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z', pound: 'M16 6.5A3.5 3.5 0 0 0 9.5 8v4.5c0 2.5-.8 4.5-2.5 6.5h10M7.5 12.5h7', flag: 'M5 21V4M5 4h11l-2 4 2 4H5', inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 2h6l1-2h5', grow: 'M4 18l6-6 4 4 6-8M14 8h6v6',
      camera: 'M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', share: 'M12 15V3M8 7l4-4 4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7',
      home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', feed: 'M4 6h16M4 12h16M4 18h10',
      people: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 19v-1a4 4 0 0 0-3-3.9M15.5 3.2a3.5 3.5 0 0 1 0 6.6',
      spark: 'M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z',
      cup: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8',
      play: 'M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM10 8.5v7l6-3.5z',
      chat: 'M20 15a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z',
      heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
      family: 'M9 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17.5 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M17 14h1a4 4 0 0 1 4 4v2',
      live: 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14',
      user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
      bag: 'M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', card: 'M3 6h18v12H3zM3 10h18M7 15h4',
      chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3', flag: 'M5 21V4M5 4h12l-2 4 2 4H5', inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5',
      more: 'M5 12h.01M12 12h.01M19 12h.01', x: 'M6 6l12 12M18 6L6 18', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
      send: 'M5 12h14M13 6l6 6-6 6', mic: 'M12 15a3 3 0 0 0 3-3V7a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zM6 12a6 6 0 0 0 12 0M12 18v3', back: 'M15 5l-7 7 7 7',
      check: 'M10 6h10M10 12h10M10 18h10M3.5 6l1.2 1.2L7 4.8M3.5 12l1.2 1.2L7 10.8M3.5 18l1.2 1.2L7 16.8', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2',
      barcode: 'M4 6v12M7.5 6v12M10 6v12M13.5 6v12M16 6v12M20 6v12', ok: 'M5 12.5l4.5 4.5L19 7.5', moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
      out: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9', block: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8', reset: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5',
      clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2', drop: 'M12 3.5s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z',
      help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .9-1 1.5v.4M12 16.8h.01', trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
      shoe: 'M3 16c0-2 1.3-3.3 3-3.6l4-1 2.3-4.6c.4-.9 1.6-1.2 2.3-.5l1.3 1.3c.7.7 1.9.7 2.6 0l1-1c.6-.4 1.4 0 1.6.6l1.9 5.6V18H3zM3 18h20',
      upload: 'M12 16V4M7 9l5-5 5 5M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4', up: 'M12 16V4M7 9l5-5 5 5M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4',
      nsko: 'M12 21c-4.4 0-8-3-8-7.6C4 7.8 7.6 3 12 3s8 4.8 8 10.4C20 18 16.4 21 12 21zM9.2 11v1.4M14.8 11v1.4M9.6 16c1.4.9 3.4.9 4.8 0'
    };
    if (/[?&]film=1/.test(location.search)) doc.documentElement.classList.add('film');
    function ic(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (n === 'more' ? 3 : 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' + IC[n] + '"/></svg>'; }
    var TICK = '<svg class="tick" viewBox="0 0 20 20" role="img" aria-label="Verified coach"><path fill="currentColor" d="M10 1l2.2 1.6 2.7-.1.9 2.6 2.2 1.6-.8 2.6.8 2.6-2.2 1.6-.9 2.6-2.7-.1L10 19l-2.2-1.6-2.7.1-.9-2.6L2 13.300l.8-2.600L2 8.100l2.200-1.600.9-2.600 2.700.1z"/><path d="M6.600 10.200l2.300 2.300 4.500-4.800" fill="none" style="stroke:var(--ink-deep)" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    var SAMPLE = '<span class="sample">Sample</span>';
    function coach(id) { for (var i = 0; i < COACHES.length; i++) if (COACHES[i].id === id) return COACHES[i]; return null; }
    function stream(id) { for (var i = 0; i < S.streams.length; i++) if (S.streams[i].id === id) return S.streams[i]; return null; }
    function isBlocked(id) { return S.blocked.indexOf(id) > -1; }
    function cname(c) { return esc(c.name) + ' ' + TICK + (S.founding[c.id] ? ' <span class="badge">Founding Coach</span>' : ''); }
    function bioOf(c) { return c.id === 'paige' ? S.bio : c.bio; }
    var IGI = { reel: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" style="stroke:var(--text)" stroke-width="2"/><path d="M10 8.5v7l6-3.5z" style="fill:var(--text)"/></svg>',
      set: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="3" width="14" height="14" rx="3" style="fill:var(--text)"/><path d="M4 7v11a3 3 0 0 0 3 3h11" fill="none" style="stroke:var(--text)" stroke-width="2" stroke-linecap="round"/></svg>',
      pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3l7 7-3 1-4 4 1 4-2 2-4-5-5 5-1-1 5-5-5-4 2-2 4 1 4-4z" style="fill:var(--text)"/></svg>' };
    function igGrid(c, only) {
      var list = c.ig.filter(function (x) { return !only || x[1] === only; });
      return '<ul class="iggrid">' + list.map(function (x) { return '<li>' + img('paige/' + x[0], '', x[1] === 'reel' ? 'Reel by ' + c.name : 'Post by ' + c.name) + (IGI[x[1]] ? '<span class="igi">' + IGI[x[1]] + '</span>' : '') + '</li>'; }).join('') + '</ul>';
    }
    function igHead(c) {
      return '<ul class="igstats">' + c.stats.map(function (x) { return '<li><b>' + esc(x[0]) + '</b><span>' + esc(x[1]) + '</span></li>'; }).join('') + '</ul>';
    }
    function vid(n) { return '<video data-loop="' + n + '" muted loop playsinline preload="none" poster="/preview/nsko-181p-188e1b5c/media/' + n + '.jpg" aria-hidden="true" tabindex="-1"></video>'; }
    function img(n, cls, alt) { return '<img' + (cls ? ' class="' + cls + '"' : '') + ' src="/preview/nsko-181p-188e1b5c/media/' + n + '.webp" alt="' + esc(alt || '') + '" loading="lazy" decoding="async" width="576" height="1024">'; }
    function initials(n) { return esc(n.split(' ').map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase()); }
    function avt(n) { return '<span class="av t" aria-hidden="true">' + initials(n) + '</span>'; }
    function money(n) { n = Number(n); return '£' + n.toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
    function nfmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
    function me() { return ROLES[cur.role]; }
    function head(title, lede) { return '<header class="vh"><h1 class="h1" tabindex="-1">' + title + '</h1>' + (lede ? '<p class="lede">' + lede + '</p>' : '') + '</header>'; }
    function sec(id, title, extra, body) { return '<section class="sec" aria-labelledby="h-' + id + '"><div class="sh"><h2 class="h2" id="h-' + id + '">' + title + '</h2>' + (extra || '') + '</div>' + body + '</section>'; }
    function nowHM() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }

    /* ---------- dialogs: native <dialog> gives the focus trap, Escape and focus return ---------- */
    var dn = 0;
    function dlg(o) {
      var d = doc.createElement('dialog'), id = 'dlg-h' + (++dn);
      d.className = 'dlg ' + (o.cls || ''); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', id);
      d.innerHTML = o.bare ? o.html.replace('%ID%', id) : '<div class="dlg-in"><div class="dlg-hd"><h2 id="' + id + '">' + esc(o.title) + '</h2><button type="button" class="ib plain" data-act="close" aria-label="Close">' + ic('x') + '</button></div>' + o.html + '</div>';
      doc.body.appendChild(d);
      d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
      d.addEventListener('close', function () {
        if (toasts.parentNode === d) doc.body.appendChild(toasts);
        d.parentNode && d.parentNode.removeChild(d); toastHome();
        if (o.onclose) o.onclose();
      });
      d.showModal(); watchVideos(d);
      return d;
    }
    function closeTop() { var o = $$('dialog[open]'); if (o.length) o[o.length - 1].close(); }
    function closeAll() { $$('dialog[open]').reverse().forEach(function (d) { d.close(); }); }
    var pending = null;
    function ask(title, text, ok, fn, red) {
      pending = fn;
      dlg({ title: title, html: '<p class="soft">' + esc(text) + '</p><div class="acts"><button type="button" class="btn o" data-act="close">Cancel</button><button type="button" class="btn ' + (red ? 'end' : 'w') + '" data-act="confirm">' + esc(ok) + '</button></div>' });
    }

    /* ---------- shell and router ---------- */
    function mainTabs(role) { return TABS[role].filter(function (t) { return !t[3]; }); }
    function isSub(role, tab) { return TABS[role].some(function (t) { return t[0] === tab && t[3]; }); }
    function shell() {
      var r = me(), tabs = mainTabs(cur.role), role = cur.role, many = role === 'admin' && tabs.length > BAR + 1, moreNb = 0, mem = role === 'member' || role === 'family';
      doc.body.setAttribute('data-role', role);
      elApp.innerHTML = '<div class="bgw" aria-hidden="true"><i class="bgph" id="bgph"></i></div>' +
        '<header class="hdr"><div class="hdr-in">' +
        '<a class="wm" href="#' + role + '/' + tabs[0][0] + '" aria-label="NSKO, go to ' + tabs[0][1] + '">' + N.wordmark() + '</a>' +
        '<div class="row2"><span class="chip role">' + r.label + '</span><span class="chip demo">Demo<span class="lg"> · sample data</span></span></div>' +
        '<span class="sp"></span>' +
        (mem ? '<a class="btn a sm upg" href="#' + role + '/membership">Upgrade</a><a class="avbtn" href="#' + role + '/nsko" aria-label="Ask NSKO">' + N.avatar() + '</a>' : '') +
        '<button type="button" class="acct" data-act="account" aria-haspopup="dialog" aria-label="Account, ' + esc(r.name) + '"><span class="who">' + esc(r.name) + '</span>' + (PH.avatar ? '<img class="av" src="' + PH.avatar + '" alt="">' : role === 'coach' ? img('paige', 'av', '') : avt(r.name)) + '</button>' +
        '</div></header>' +
        '<nav class="nav" aria-label="Sections"><ul>' + tabs.map(function (t, i) {
          var nb = role === 'admin' && t[0] === 'office' ? officeRed() : 0, x = many && i >= BAR;
          if (x) moreNb += nb;
          return '<li' + (x ? ' class="x"' : '') + '><a href="#' + role + '/' + t[0] + '" data-tab="' + t[0] + '">' + ic(t[2]) + '<span>' + t[1] + '</span>' + (nb ? '<b class="nbadge" aria-label="' + nb + (nb === 1 ? ' desk needs' : ' desks need') + ' you">' + nb + '</b>' : '') + '</a></li>';
        }).join('') + (many ? '<li class="morebtn"><button type="button" data-act="more" aria-haspopup="dialog">' + ic('more') + '<span>More</span>' + (moreNb ? '<b class="nbadge" aria-label="' + moreNb + ' in More need you">' + moreNb + '</b>' : '') + '</button></li>' : '') +
        '</ul><p class="railfoot">Demo build. Nothing here is real and nothing is charged.</p></nav>' +
        '<div class="shell-main"><main id="stage" class="stage" tabindex="-1"></main></div>';
    }
    function setBg(n) {
      var b = $('#bgph'); if (!b || b.getAttribute('data-n') === (n || '')) return;
      b.setAttribute('data-n', n || ''); b.style.backgroundImage = n ? 'url("' + (/^(blob|data):/.test(n) ? n : '/preview/nsko-181p-188e1b5c/media/' + n + '.jpg') + '")' : '';
      b.className = 'bgph' + (n ? '' : ' none');
    }
    function bgFor() {
      var c = cur.tab === 'coaches' && cur.arg ? coach(cur.arg) : null;
      if (c) return c.bg;
      if (PH.background && cur.role !== 'admin') return PH.background;
      if (cur.role === 'coach' && cur.tab === 'profile') return 'paige';
      return ROLE_BG[cur.role] || '';
    }
    function parse() { var p = location.hash.replace(/^#\/?/, '').split('/'); return { role: p[0] || '', tab: p[1] || '', arg: p[2] ? decodeURIComponent(p[2]) : '' }; }
    function go(h) { if (location.hash === '#' + h) route(); else location.hash = h; }
    function hasTab(role, tab) { return TABS[role].some(function (t) { return t[0] === tab; }); }
    function clearTimers() { viewTimers.forEach(clearInterval); viewTimers = []; }
    function viewFn(role, tab) { return V[role + '.' + tab] || (role === 'family' ? V['member.' + tab] : null); }
    function paint(animate) {
      var stage = $('#stage'), fn = viewFn(cur.role, cur.tab);
      clearTimers(); N.unmountMap(); setBg(bgFor());
      stage.innerHTML = '<div class="view v-' + cur.tab + (animate ? ' enter' : '') + '">' + fn(cur.arg) + '</div>';
      watchVideos(stage); N.wireRings(stage);
      var after = AFTER[cur.role + '.' + cur.tab] || (cur.role === 'family' ? AFTER['member.' + cur.tab] : null);
      if (after) after(stage);
    }
    function refresh() { var y = window.scrollY; paint(false); window.scrollTo(0, y); }
    function route() {
      if (!cur.role) return;
      var p = parse();
      if (!TABS[p.role]) { go(cur.role + '/' + ((ss.get('nsko.tab') || {})[cur.role] || TABS[cur.role][0][0])); return; }
      var first = !cur.key, changedRole = p.role !== cur.role || !$('#stage');
      if (changedRole) { cur.role = p.role; ss.set('nsko.role', p.role); closeAll(); shell(); cur.key = null; }
      var tab = p.tab, arg = p.arg, watch = null;
      if (tab === 'watch' && p.role !== 'coach') { watch = arg; arg = ''; tab = p.role === 'admin' ? 'live' : 'home'; }
      if (!hasTab(p.role, tab)) { go(p.role + '/' + TABS[p.role][0][0]); return; }
      var key = p.role + '/' + tab + '/' + arg;
      if (!(watch && viewer && viewer.id === watch)) closeAll();
      if (key !== cur.key) {
        cur.key = key; cur.tab = tab; cur.arg = arg;
        var mem = ss.get('nsko.tab') || {}; mem[p.role] = tab + (arg ? '/' + arg : ''); ss.set('nsko.tab', mem);
        var inMore = false;
        var navTab = isSub(p.role, tab) ? 'more' : tab;
        $$('.nav a').forEach(function (a) {
          var on = a.getAttribute('data-tab') === navTab;
          if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
          if (on && a.parentNode.className === 'x') inMore = true;
        });
        var mb = $('.nav .morebtn button'); if (mb) mb.className = inMore ? 'on' : '';
        var label = TABS[p.role].filter(function (t) { return t[0] === tab; })[0][1];
        var red = p.role === 'admin' ? officeRed() : 0;
        doc.title = (red ? '(' + red + ') ' : '') + label + ' · ' + ROLES[p.role].label + ' · NSKO preview';
        paint(true);
        window.scrollTo(0, 0);
        if (!first && !watch) { var h = $('#stage h1'); if (h) h.focus({ preventScroll: true }); }
      }
      if (watch && !(viewer && viewer.id === watch)) openLive(watch);
    }
    window.addEventListener('hashchange', route);

    function enter(role, fresh) {
      cur.role = role; cur.key = null; ss.set('nsko.role', role);
      show('app'); shell();
      var p = parse();
      if (fresh || p.role !== role) { var mem = (ss.get('nsko.tab') || {})[role]; go(role + '/' + (fresh || !mem ? TABS[role][0][0] : mem)); }
      else route();
    }
    function leave() {
      closeAll(); clearTimers(); cur.role = null; cur.key = null; ss.del('nsko.role');
      try { history.replaceState(null, '', location.pathname); } catch (e) { location.hash = ''; }
      elApp.innerHTML = ''; show('signin');
    }

    /* ---------- shared view parts ---------- */
    function liveCard(s) {
      var c = coach(s.c);
      return '<button type="button" class="vid" data-act="watch" data-id="' + s.id + '" aria-label="Watch live: ' + esc(s.title) + ' with ' + esc(c.name) + '">' + vid(s.m) +
        '<span class="pill live"><i></i>Live</span><span class="cap">' + esc(s.title) + '<small>' + esc(c.name) + ' · ' + s.viewers + ' watching</small></span></button>';
    }
    function postHTML(p) {
      var c = coach(p.c), on = !!S.likes[p.id];
      return '<li><article class="post" aria-label="Post by ' + esc(c.name) + '"><header>' + img(c.m, 'av', '') +
        '<div class="grow"><a class="nm" href="#' + cur.role + '/preview/nsko-181p-188e1b5c/coaches/' + c.id + '">' + cname(c) + '</a><div class="sub">' + p.when + '</div></div>' +
        '<button type="button" class="ib plain" data-act="postmenu" data-id="' + p.id + '" aria-haspopup="dialog" aria-label="More options for this post">' + ic('more') + '</button></header>' +
        '<div class="vid">' + vid(p.m) + '</div><p class="body">' + esc(p.t) + '</p>' +
        '<footer><button type="button" class="like" data-act="like" data-id="' + p.id + '" data-n="' + p.likes + '" aria-pressed="' + on + '" aria-label="Like">' + ic('heart') + '<span>' + (p.likes + (on ? 1 : 0)) + '</span></button><span class="sample">Sample</span></footer></article></li>';
    }
    /* ---------- views ---------- */
    var V = {}, AFTER = {};

    var BARBTN = '<button type="button" class="btn o" data-act="barcode" aria-haspopup="dialog">' + ic('barcode') + 'Scan a barcode <span class="free">Free</span></button>';
    function foodLog() {
      var m = S.meals || []; if (!m.length) return '';
      return sec('food', 'Food logged today', '<span class="fine">' + nfmt(m.reduce(function (a, x) { return a + x.kcal; }, 0)) + ' kcal in all</span>',
        '<ul class="list">' + m.map(function (x, i) { return '<li><div class="grow"><div class="nm">' + esc(x.name) + '</div>' + (x.sub ? '<div class="sub">' + esc(x.sub) + '</div>' : '') + '</div><span class="price">' + nfmt(x.kcal) + ' kcal</span><button type="button" class="ib plain" data-act="unlog" data-i="' + i + '" aria-label="Remove ' + esc(x.name) + ' from today">' + ic('x') + '</button></li>'; }).join('') + '</ul>');
    }
    /* old-design pieces: greeting, readiness dial, metric tiles with sparklines, today's list */
    var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    function dateLine() { var d = new Date(); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }
    function greet() { var h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
    function greetHead(first, sub) {
      return '<header class="vh greet"><p class="dateln">' + dateLine() + '</p><h1 class="h1" tabindex="-1">' + greet() + ',<br>' + esc(first) + '</h1>' + (sub ? '<p class="lede">' + sub + '</p>' : '') + '</header>';
    }
    function dial(p) {
      // 270 degree arc of ticks, filled up to p, with a dot at the end (the old readiness dial)
      var n = 46, out = '', cx = 110, cy = 104, R = 86, a0 = 135, span = 270;
      for (var i = 0; i < n; i++) {
        var a = (a0 + span * i / (n - 1)) * Math.PI / 180, on = i / (n - 1) <= p / 100, l = i % 5 === 0 ? 13 : 9;
        out += '<line x1="' + (cx + R * Math.cos(a)).toFixed(1) + '" y1="' + (cy + R * Math.sin(a)).toFixed(1) + '" x2="' + (cx + (R - l) * Math.cos(a)).toFixed(1) + '" y2="' + (cy + (R - l) * Math.sin(a)).toFixed(1) + '" class="' + (on ? 'on' : '') + '"/>';
      }
      var ae = (a0 + span * p / 100) * Math.PI / 180;
      return '<svg class="dial" viewBox="0 0 220 190" role="img" aria-label="Readiness ' + p + ' percent">' + out +
        '<circle cx="' + (cx + (R - 22) * Math.cos(ae)).toFixed(1) + '" cy="' + (cy + (R - 22) * Math.sin(ae)).toFixed(1) + '" r="5" class="dot"/>' +
        '<text x="' + cx + '" y="' + (cy + 12) + '" text-anchor="middle" class="dv">' + p + '%</text></svg>';
    }
    function todayList(full) {
      var done = S.tasks.filter(function (t) { return t.d; }).length;
      return sec('tdl', "Today's list", '<span class="fine" id="task-count">' + done + ' of ' + S.tasks.length + ' done</span>',
        (full ? '<p class="soft">Lower body strength, then an easy walk. About 45 minutes in all. <span class="sample">Sample AI plan</span></p>' : '') +
        '<ul class="list tasks">' + S.tasks.map(function (t, i) { return '<li><label><input type="checkbox" data-chg="task" data-i="' + i + '"' + (t.d ? ' checked' : '') + '><span>' + esc(t.t) + '</span></label></li>'; }).join('') + '</ul>' +
        (full ? '<div class="rowx"><span class="h3">Reminders</span><span class="fine">A nudge at the times you choose.</span></div>' : '<a class="link" href="#' + cur.role + '/plan">Open your plan</a>'));
    }
    function booked() {
      return sec('next', S.bookings.length > 1 ? 'Your booked sessions' : 'Next booked session', SAMPLE,
        S.bookings.length ? '<ul class="list">' + S.bookings.map(function (b) { var c = coach(b.c); return '<li>' + img(c.m, 'av', '') + '<div class="grow"><div class="nm">' + cname(c) + '</div><div class="sub">' + esc(b.day) + ' at ' + esc(b.time) + ' · ' + esc(c.tag) + '</div></div><a class="btn o sm" href="#' + cur.role + '/preview/nsko-181p-188e1b5c/coaches/' + c.id + '">View coach</a></li>'; }).join('') + '</ul>'
          : '<p class="empty">Nothing booked yet. Find a coach and pick a time.</p>');
    }
    // marker, result, unit, range, status, plain words (sample results, not the member's)
    var BLOODS = [['Vitamin D', '48', 'nmol/L', '50 to 175', 'Low', 'A little low, which is common in UK winters. More daylight helps; ask a pharmacist or your GP about a supplement.'],
      ['Ferritin (iron stores)', '62', 'µg/L', '30 to 400', 'In range', 'Your iron stores are healthy.'],
      ['HbA1c (blood sugar)', '34', 'mmol/mol', 'Below 42', 'In range', 'Your average blood sugar over 3 months is normal.'],
      ['Total cholesterol', '4.6', 'mmol/L', 'Below 5', 'In range', 'Within the healthy range.']];
    V['member.bloods'] = function () {
      return head('Bloods', 'Upload any UK lab result and get each marker explained in plain words. For wellness, not diagnosis.') +
        '<div class="rowx"><button type="button" class="btn a" data-act="bloodup" aria-haspopup="dialog">' + ic('upload') + 'Upload a result</button><span class="demo-badge" style="margin:0">Demo data</span></div>' +
        '<div class="stats c3"><div><span class="k">Biological age</span><span class="num">31<small>years</small></span><span class="fine">Wellness estimate from your markers and activity. Sample, not a medical test.</span></div>' +
        '<div><span class="k">Markers in range</span><span class="num">' + BLOODS.filter(function (b) { return b[4] === 'In range'; }).length + '<small>of ' + BLOODS.length + '</small></span><span class="fine">Sample results</span></div>' +
        '<div><span class="k">Next test</span><span class="num">Feb</span><span class="fine">Every 3 months keeps the trend useful</span></div></div>' +
        sec('bl', 'Your last results', '<span class="sample">Sample · not your results</span>',
          '<ul class="list bloods">' + BLOODS.map(function (b) { return '<li><div class="grow"><div class="nm">' + esc(b[0]) + '</div><div class="sub">' + esc(b[5]) + '</div><div class="sub">Range ' + esc(b[3]) + ' ' + esc(b[2]) + '</div></div><span class="price">' + b[1] + ' <small>' + esc(b[2]) + '</small></span><span class="chip' + (b[4] === 'In range' ? ' ok' : ' warn') + '">' + b[4] + '</span></li>'; }).join('') + '</ul>') +
        '<p class="fine">Not medical advice. If a result worries you, speak to your GP.</p>';
    };

    V['member.feed'] = function () {
      var posts = POSTS.filter(function (p) { return S.follows[p.c] && !isBlocked(p.c); });
      return head('Feed') + '<p class="note">Only coaches you follow post here. It isn\'t a public network.</p>' +
        (S.blocked.length ? '<p class="fine">You have blocked ' + S.blocked.map(function (id) { return esc(coach(id).name); }).join(', ') + '. <button type="button" class="link" data-act="unblock">Unblock</button></p>' : '') +
        (posts.length ? '<ul class="feed">' + posts.map(postHTML).join('') + '</ul>' : '<p class="empty">No posts to show. Follow a coach and their posts appear here.</p>');
    };

    V['member.coaches'] = function (arg) {
      var c = arg && coach(arg);
      if (c) return coachProfile(c);
      var cats = ['All', 'Strength', 'Classes', 'Running'];
      return head('Coaches', 'Every coach on NSKO is checked by the team before they get the verified tick.') +
        '<div class="sec"><label class="search"><span class="sr">Search coaches</span>' + ic('search') + '<input class="in" type="search" id="coach-q" placeholder="Search by name or sport" autocomplete="off"></label>' +
        '<div class="filters" role="group" aria-label="Filter by type">' + cats.map(function (k, i) { return '<button type="button" class="fbtn" data-act="filter" data-cat="' + k + '" aria-pressed="' + (i === 0) + '">' + k + '</button>'; }).join('') + '</div></div>' +
        '<div class="sec"><p class="sample" id="coach-n" aria-live="polite">Sample coaches</p><ul class="list" id="coach-list">' + COACHES.filter(function (x) { return !isBlocked(x.id); }).map(function (x) {
          return '<li data-cat="' + x.cat + '" data-s="' + esc((x.name + ' ' + x.tag + ' ' + x.cat).toLowerCase()) + '"><a class="row" href="#' + cur.role + '/preview/nsko-181p-188e1b5c/coaches/' + x.id + '">' + img(x.m, 'av', '') + '<span class="grow"><span class="nm">' + cname(x) + '</span><span class="sub">' + esc(x.tag) + '</span></span></a></li>';
        }).join('') + '</ul><p class="empty" id="coach-none" hidden>No coaches match that. Try a different name or sport.</p></div>';
    };
    AFTER['member.coaches'] = function (stage) {
      var q = $('#coach-q', stage); if (q) q.addEventListener('input', applyFilter);
    };
    function applyFilter() {
      var q = ($('#coach-q').value || '').trim().toLowerCase(), on = $('.fbtn[aria-pressed=true]'), cat = on ? on.getAttribute('data-cat') : 'All', n = 0;
      $$('#coach-list li').forEach(function (li) {
        var okk = (cat === 'All' || li.getAttribute('data-cat') === cat) && li.getAttribute('data-s').indexOf(q) > -1;
        li.hidden = !okk; if (okk) n++;
      });
      $('#coach-none').hidden = n > 0;
      $('#coach-n').textContent = n + (n === 1 ? ' sample coach' : ' sample coaches');
    }
    V['member.compete'] = function () {
      var you = me().first, rows = BOARD.slice(0, 3).concat([[you + ' (you)', 1180, 1]]).concat(BOARD.slice(3));
      return head('Compete', 'A friendly monthly leaderboard. Move more, climb higher.') +
        sec('comp', 'This month: most active minutes', SAMPLE,
          '<div class="panel"><div class="stats c3"><div><span class="k">Your place</span><span class="num">4th</span></div><div><span class="k">Your active minutes</span><span class="num">' + nfmt(1180) + '</span></div><div><span class="k">Ends in</span><span class="num">10<small>days</small></span></div></div>' +
          '<p class="fine">Every booked session and live class you finish counts. 111 more minutes puts you third.</p></div>') +
        sec('board', 'Leaderboard', SAMPLE,
          '<table class="tbl"><caption class="sr">Monthly leaderboard, sample data</caption><thead><tr><th scope="col">Place</th><th scope="col">Member</th><th scope="col">Active minutes</th></tr></thead><tbody>' +
          rows.map(function (r, i) { return '<tr' + (r[2] ? ' class="me"' : '') + '><td class="n">' + (i + 1) + '</td><td>' + esc(r[0]) + '</td><td class="n">' + nfmt(r[1]) + '</td></tr>'; }).join('') + '</tbody></table>');

    };

    V['member.library'] = function () {
      return head('Library', 'Short videos that show each move with correct form.') +
        '<div class="sec"><p class="sample">Sample clips</p><ul class="lib">' + LIBRARY.map(function (l) { return '<li class="vid">' + vid(l[0]) + '<span class="cap">' + l[1] + '<small>' + l[2] + '</small></span></li>'; }).join('') + '</ul></div>';
    };

    function bubble(m) { return '<li class="bub' + (m.me ? ' me' : '') + '">' + esc(m.t) + (m.s ? '<span class="sample">Sample reply</span>' : '') + '</li>'; }

    V['family.family'] = function () {
      var fam = [['Nadia Okafor', 'Account holder (you)'], ['Tunde Okafor', 'Member'], ['Zara Okafor', 'Member'], ['Kofi Okafor', 'Member']];
      return head('Family', 'One free account for the whole household.') +
        sec('goal', 'Family goal', SAMPLE, '<div class="panel"><p class="h3">Move for 600 minutes together this week</p><div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="600" aria-valuenow="412" aria-label="Family goal"><i style="width:69%"></i></div><p class="fine">412 of 600 minutes. 188 to go by Sunday.</p></div>') +
        sec('mem', 'Members', SAMPLE, '<ul class="list">' + fam.map(function (f) { return '<li>' + avt(f[0]) + '<div class="grow"><div class="nm">' + f[0] + '</div><div class="sub">' + f[1] + '</div></div></li>'; }).join('') + '</ul><p class="fine">NSKO is for adults, 18 and over. Everyone in the family has their own private account.</p>') +
        sec('ffeed', 'Family feed', '',
          '<p class="note">Only your family and your coach can see this.</p>' +
          '<form class="form" data-form="win" style="max-width:560px"><label for="win-in">Share a win<input id="win-in" name="t" maxlength="160" placeholder="A new personal best, a finished plan"></label><p class="msg err" role="alert"></p><div><button type="submit" class="btn w sm">Post win</button></div></form>' +
          '<ul class="feed" id="wins" style="gap:10px">' + S.wins.map(function (w) { return '<li class="win"><div class="rowx"><span class="nm" style="font-weight:600">' + esc(w.who) + (w.coach ? ' ' + TICK : '') + '</span>' + (w.coach ? '<span class="chip">From your coach</span>' : '') + '<span class="sub">' + esc(w.when) + '</span></div><p class="soft">' + esc(w.t) + '</p><div><button type="button" class="btn o sm" data-act="share" data-t="' + esc(w.t) + '" data-who="' + esc(w.who) + '">' + ic('share') + 'Share</button></div></li>'; }).join('') + '</ul>');
    };

    /* coach */
    V['coach.home'] = function () {
      var today = S.cb.filter(function (b) { return b.st === 'accepted' && b.when.indexOf('Today') === 0; }), pend = S.cb.filter(function (b) { return b.st === 'pending'; }).length;
      var c = coach('paige');
      return greetHead(me().first, esc(c.name) + ' ' + TICK + ' · <span class="star" aria-hidden="true">★</span> ' + c.rating + ' · Starter plan: NSKO keeps 15% of each booking · <span class="sample">Demo data</span>') +
        '<div class="rowx">' + (S.coachLive ? '<a class="btn o" href="#coach/live"><span class="pill live"><i></i>Live</span>Back to your live session</a>' : '<a class="btn a" href="#coach/live">' + ic('live') + 'Go live</a>') + (pend ? '<a class="btn o" href="#coach/bookings">' + pend + ' booking ' + (pend === 1 ? 'request' : 'requests') + '</a>' : '') + '</div>' +
        '<div class="stats c4"><div><span class="k">Earnings</span><span class="num">£1,240</span><span class="fine">This month · sample</span></div><div><span class="k">Clients</span><span class="num">52</span><span class="fine">2 new this week · sample</span></div><div><span class="k">Bookings today</span><span class="num">' + today.length + '</span><span class="fine">Sample</span></div><div><span class="k">Followers</span><span class="num">8.4k</span><span class="fine">Sample</span></div></div>' +
        sec('tb', "Today's bookings", SAMPLE, today.length ? '<ul class="list">' + today.map(function (b) { return '<li>' + avt(b.who) + '<div class="grow"><div class="nm">' + esc(b.who) + '</div><div class="sub">' + esc(b.what) + '</div></div><span class="price">' + esc(b.when.replace('Today, ', '')) + '</span></li>'; }).join('') + '</ul>' : '<p class="empty">No sessions today. Enjoy the rest.</p>');
    };

    V['coach.live'] = function () {
      var L = S.coachLive;
      if (!L) return head('Go live', 'Stream a class or a session to the people who follow you.') +
        '<div class="golive"><div class="vid">' + vid('class') + '<span class="pill">Camera preview</span></div>' +
        '<form class="form" data-form="golive" style="max-width:480px"><label for="live-title">Session title<input id="live-title" name="title" maxlength="60" placeholder="Step class: all levels" value="Step class: all levels"></label><p class="msg err" role="alert"></p>' +
        '<div><button type="submit" class="btn a">' + ic('live') + 'Start</button></div><p class="fine">In this preview the camera is a sample clip. In the app it is your own camera and microphone.</p></form></div>';
      return head('You are live', esc(L.title)) +
        '<div class="golive"><div class="vid">' + vid('class') + '<span class="pill live"><i></i>Live</span><span class="pill r">Started ' + L.at + '</span></div>' +
        '<div class="sec"><div class="stats"><div><span class="k">Watching now</span><span class="num" id="cl-view">' + L.viewers + '</span>' + SAMPLE + '</div><div><span class="k">Tips received</span><span class="num" id="cl-tips">£' + (L.tips || 0) + '</span>' + SAMPLE + '</div></div>' +
        '<h2 class="h2">Comments</h2><ol class="lchat" id="cl-chat" aria-live="off" aria-label="Sample comments">' + CHAT.slice(0, 3).map(chatLi).join('') + '</ol>' +
        '<div><button type="button" class="btn end" data-act="endmine">End</button></div></div></div>';
    };
    AFTER['coach.live'] = function () {
      if (!S.coachLive) return;
      var n = 3;
      viewTimers.push(setInterval(function () {
        var ol = $('#cl-chat'), v = $('#cl-view'); if (!ol || !S.coachLive) return;
        if (n % 3 === 2) { var who = ['Kemi', 'Jo', 'Sam', 'Ada'][n % 4], amt = [5, 2, 10, 5][n % 4]; addChat(ol, [who, 'tipped £' + amt], 'tip'); coin($('.golive .vid'), amt); S.coachLive.tips = (S.coachLive.tips || 0) + amt; var tt = $('#cl-tips'); if (tt) { tt.textContent = '£' + S.coachLive.tips; tt.classList.remove('bump'); void tt.offsetWidth; tt.classList.add('bump'); } n++; }
        else addChat(ol, CHAT[n++ % CHAT.length]);
        S.coachLive.viewers = Math.max(8, S.coachLive.viewers + Math.round(Math.random() * 6 - 2)); v.textContent = S.coachLive.viewers;
        var s = stream('mine'); if (s) s.viewers = S.coachLive.viewers; save();
      }, 3200));
    };
    function coin(host, amt) {
      if (!host) return;
      var el = doc.createElement('div'); el.className = 'coin'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = '<i>£</i><b>£' + amt + '</b>';
      host.appendChild(el); setTimeout(function () { el.remove(); }, 2200);
    }
    function chatLi(c) { return '<li><b>' + esc(c[0]) + '</b>' + esc(c[1]) + '</li>'; }
    function addChat(ol, c, cls) {
      var li = doc.createElement('li'); if (cls) li.className = cls; li.innerHTML = '<b>' + esc(c[0]) + '</b>' + esc(c[1]); ol.appendChild(li);
      while (ol.children.length > 30) ol.removeChild(ol.firstChild);
      ol.scrollTop = ol.scrollHeight;
    }

    V['coach.bookings'] = function () {
      function row(b) {
        return '<li>' + avt(b.who) + '<div class="grow"><div class="nm">' + esc(b.who) + '</div><div class="sub">' + esc(b.what) + ' · ' + esc(b.when) + '</div></div>' +
          (b.st === 'pending' ? '<div class="acts"><button type="button" class="btn o sm" data-act="bk" data-id="' + b.id + '" data-to="declined" aria-label="Decline ' + esc(b.who) + '">Decline</button><button type="button" class="btn w sm" data-act="bk" data-id="' + b.id + '" data-to="accepted" aria-label="Accept ' + esc(b.who) + '">Accept</button></div>'
            : '<span class="chip' + (b.st === 'accepted' ? ' ok' : '') + '">' + (b.st === 'accepted' ? 'Accepted' : 'Declined') + '</span>') + '</li>';
      }
      var pend = S.cb.filter(function (b) { return b.st === 'pending'; }), rest = S.cb.filter(function (b) { return b.st !== 'pending'; });
      return head('Bookings', 'Accept or decline requests. Members are told straight away.') +
        sec('req', 'Requests', SAMPLE, pend.length ? '<ul class="list wrap">' + pend.map(row).join('') + '</ul>' : '<p class="empty">No requests waiting. New ones appear here.</p>') +
        sec('conf', 'Answered', SAMPLE, '<ul class="list wrap">' + rest.map(row).join('') + '</ul>');
    };

    V['coach.messages'] = function (arg) {
      var wide = window.matchMedia('(min-width:900px)').matches, th = null;
      S.threads.forEach(function (t) { if (t.id === arg) th = t; });
      if (!th && wide) th = S.threads[0];
      return head('Messages', 'Talk to the people you coach.') +
        '<div class="msgs' + (th ? ' has' : '') + '"><ul class="threads" aria-label="Conversations">' + S.threads.map(function (t) {
          var last = t.msgs[t.msgs.length - 1];
          return '<li><a href="#coach/messages/' + t.id + '"' + (th && th.id === t.id ? ' aria-current="true"' : '') + '>' + avt(t.who) + '<span class="grow"><span class="nm" style="display:block;font-weight:600">' + esc(t.who) + '</span><span class="sub" style="display:block">' + (last.me ? 'You: ' : '') + esc(last.t) + '</span></span></a></li>';
        }).join('') + '</ul>' +
        '<section class="thread" aria-label="' + (th ? 'Conversation with ' + esc(th.who) : 'Conversation') + '">' + (th ?
          '<a class="link backl" href="#coach/messages">' + ic('back') + 'All messages</a><h2 class="h2">' + esc(th.who) + ' <span class="sample">Sample</span></h2>' +
          '<ol class="chatlog" id="msg-log" role="log" aria-live="polite">' + th.msgs.map(bubble).join('') + '</ol>' +
          '<form class="composer" data-form="message" data-id="' + th.id + '" autocomplete="off"><label class="sr" for="msg-in">Message to ' + esc(th.who) + '</label><input class="in" id="msg-in" name="t" placeholder="Write a message" maxlength="300"><button type="submit" class="ib send" aria-label="Send">' + ic('send') + '</button></form>' : '') +
        '</section></div>';
    };

    V['coach.plan'] = function () {
      return head('Plan', 'What NSKO costs you as a coach.') +
        '<div class="grid2"><section class="plan hl" aria-labelledby="h-st"><div class="rowx"><h2 class="h2" id="h-st">Starter</h2><span class="chip role">Your plan</span></div><p class="pr">Free</p><p class="soft">Starter · free. NSKO takes 15% of bookings and store sales.</p><ul><li>Profile, posts and a verified tick</li><li>Bookings and messages</li><li>Go live to your followers</li><li>Your own store</li></ul></section>' +
        '<section class="plan" aria-labelledby="h-pro"><div class="rowx"><h2 class="h2" id="h-pro">Pro</h2></div><p class="pr">£24.99<small>a month</small></p><p class="soft">Pro · £24.99/month. Keep 100% of bookings and store sales.</p><ul><li>Everything in Starter</li><li>Keep 100% of bookings and store sales</li></ul><button type="button" class="btn w sm" data-act="buy" style="margin-top:auto">Switch to Pro</button></section></div>' +
        '<p class="note">There are no tips in this version of NSKO.</p>';
    };

    /* admin */
    /* ---------- admin workstation (demo data, clearly marked) ---------- */
    var DEMO = '<span class="demo-badge">Demo data</span>';
    var ALERTS = [
      ['live', 'Step class with Paige-Jaye is at 92% of its viewer cap', 'Now', '#admin/live', 'warn'],
      ['flag', 'New report: harassment in a live chat', '2 min ago', '#admin/reports', 'prob'],
      ['pound', '3 card payments failed in the last hour', '9 min ago', '#admin/money', 'prob'],
      ['grow', 'Sign-ups are up 38% on last Saturday', '14 min ago', '#admin/signups', ''],
      ['people', '2 coach applications are waiting for approval', '31 min ago', '#admin/coaches', 'warn']
    ];
    var VEINS = [
      ['Live', '214 watching', '#admin/live', [['Step class · Paige-Jaye', '214'], ['Calisthenics · Amara Cole', '96'], ['Brisk walk · Lena Hart', '71'], ['Barbell basics · Dev Kapoor', '58']]],
      ['Bookings', '46 this week', '#admin/money', [['Today', '12'], ['Tomorrow', '19'], ['Rest of the week', '15']]],
      ['Store', '19 sales', '#admin/money', [['Plans', '9'], ['Guides', '7'], ['Video courses', '3']]],
      ['Sign-ups', '63 today', '#admin/signups', [['Instagram', '21'], ['Coach links', '17'], ['Google', '14'], ['Friends', '11']]]
    ];
    function sevTag(k) { return k === 'prob' ? '<span class="sevl prob"><span class="sev prob" aria-hidden="true"></span>Problem</span>' : k === 'warn' ? '<span class="sevl warn"><span class="sev warn" aria-hidden="true"></span>Warning</span>' : ''; }
    function heartFan() {
      var W = 1200, H = 640, cx = 190, cy = 320, catX = 520, leafX = 860, cats = VEINS.length, leaves = [], out = '';
      VEINS.forEach(function (v, k) { v[3].forEach(function (l) { leaves.push([k, l]); }); });
      var cy0 = function (k) { return 90 + k * (H - 180) / (cats - 1); }, ly = function (n) { return 34 + n * (H - 68) / (leaves.length - 1); };
      VEINS.forEach(function (v, k) { var y = cy0(k);
        out += '<path class="v1" id="hv' + k + '" d="M' + (cx + 120) + ' ' + cy + ' C ' + (cx + 260) + ' ' + cy + ', ' + (catX - 140) + ' ' + y + ', ' + catX + ' ' + y + '"/>' +
          '<circle r="4" class="pulse"><animateMotion dur="' + (1.6 + k * .18).toFixed(2) + 's" repeatCount="indefinite"><mpath href="#hv' + k + '"/></animateMotion></circle>'; });
      leaves.forEach(function (l, n) { var y0 = cy0(l[0]) , y = ly(n);
        out += '<path class="v2" d="M' + (catX + 190) + ' ' + y0 + ' C ' + (catX + 260) + ' ' + y0 + ', ' + (leafX - 90) + ' ' + y + ', ' + leafX + ' ' + y + '"/>' +
          '<g class="leaf" transform="translate(' + leafX + ' ' + (y - 15) + ')"><circle cx="0" cy="15" r="3.5"/><text x="14" y="20">' + esc(l[1][0]) + '</text><text x="330" y="20" text-anchor="end" class="n">' + esc(l[1][1]) + '</text></g>'; });
      VEINS.forEach(function (v, k) { var y = cy0(k);
        out += '<a href="' + v[2] + '"><g class="cat" transform="translate(' + catX + ' ' + (y - 30) + ')"><rect width="190" height="60" rx="12"/><text x="16" y="26" class="cn">' + v[0] + '</text><text x="16" y="46" class="cs">' + esc(v[1]) + '</text></g></a>'; });
      return '<div class="heartws"><canvas id="heartcore" aria-hidden="true"></canvas><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The Heart: live activity flowing to everything it powers">' + out +
        '<g class="hcore" transform="translate(' + cx + ' ' + cy + ')"><path d="M0 34C-40 6-58-12-58-32a28 28 0 0 1 58-12 28 28 0 0 1 58 12c0 20-18 38-58 66z"/></g>' +
        '<text x="' + cx + '" y="' + (cy + 168) + '" text-anchor="middle" class="bpmn" id="bpm">72</text><text x="' + cx + '" y="' + (cy + 190) + '" text-anchor="middle" class="bpml">ACTIONS / MIN</text></svg></div>';
    }
    V['admin.heart'] = function () {
      return head('The Heart', 'Everything happening on NSKO right now, in one beat.') + DEMO + heartFan() +
        '<div class="ws"><section class="panel" aria-labelledby="h-al"><div class="sh"><h2 class="h2" id="h-al">Alerts</h2><span class="chip">' + ALERTS.length + ' new</span></div><ul class="alerts">' +
        ALERTS.map(function (a) { return '<li><a href="' + a[3] + '">' + ic(a[0]) + '<span class="grow">' + esc(a[1]) + '</span>' + sevTag(a[4]) + '<span class="fine">' + a[2] + '</span></a></li>'; }).join('') + '</ul></section>' +
        '<div class="stats c3" style="align-self:start"><div><span class="k"><span class="dot" aria-hidden="true"></span> Members in the app now</span><span class="num" id="tick-n">342</span></div>' +
        '<div><span class="k">Classes streaming now</span><span class="num">' + S.streams.length + '</span></div><div><span class="k">Money in today</span><span class="num">£2,486</span></div></div></div>';
    };
    function load3d(fn) { if (!window.WebGLRenderingContext) return; import('/preview/nsko-181p-188e1b5c/vendor/admin3d.js').then(fn).catch(function () {}); }
    AFTER['admin.heart'] = function () {
      var n = 342, b = 72, core = null, ws = $('.heartws');
      load3d(function (m) { var cv = $('#heartcore'); if (cv) core = m.mountCore(cv, { bpm: b, onBeat: function () { if (ws) { ws.classList.remove('thump'); void ws.offsetWidth; ws.classList.add('thump'); } } }); });
      viewTimers.push(setInterval(function () { var el = $('#tick-n'); if (!el) return; n = Math.max(300, Math.min(390, n + Math.round(Math.random() * 6 - 3))); el.textContent = n; }, 2200));
      viewTimers.push(setInterval(function () { var el = $('#bpm'); if (!el) return; b = Math.max(64, Math.min(92, b + Math.round(Math.random() * 6 - 3))); el.textContent = b; if (core) core.setBpm(b); }, 1500));
    };

    /* ---------- admin: overview (the old admin overview, new branding). Every number here is demo and says so. ---------- */
    function ring(on, all) {
      var R = 118, C = 2 * Math.PI * R, f = all ? on / all : 0;
      return '<svg class="ring" viewBox="0 0 260 260" aria-hidden="true"><circle cx="130" cy="130" r="' + R + '" class="tr"/>' +
        '<circle cx="130" cy="130" r="' + R + '" class="ar" stroke-dasharray="' + (C * f).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 130 130)"/></svg>';
    }
    V['admin.overview'] = function () {
      var active = MEMBERS.length, week = MEMBERS.length - 2, fam = MEMBERS.filter(function (m) { return m[1] === 'Family'; }).length;
      var ai = SIGNUPS.filter(function (u) { return u[3] === 'Pocket Coach'; }).length, okd = COACHES.length + S.apps.filter(function (a) { return a.ok; }).length;
      var waiting = S.apps.filter(function (a) { return !a.ok; }).length, ap = STOPS.length - STOPS.filter(function (s) { return S.approvals[s[0]]; }).length, red = officeRed();
      function tier(lbl, n, sub, href) { return '<li><a class="tier" href="' + href + '"><span class="tl">' + lbl + '</span><span class="tn">' + n + '</span><span class="fine">' + sub + '</span></a></li>'; }
      return head('Overview', 'Who is in, what is coming in and what is waiting for you.') +
        '<section class="house" aria-labelledby="h-house"><h2 class="sr" id="h-house">Active members</h2><div class="ringw">' + ring(week, active) +
        '<div class="rin"><i class="rdot" aria-hidden="true"></i><span class="rk">Active members</span><span class="rn">' + active + '</span><span class="rl">Demo · not from the database</span></div></div>' +
        '<p class="fine rcap">The ring shows the ' + week + ' of ' + active + ' who trained this week. In the live build these numbers come straight from the database.</p>' +
        '<ul class="hstats"><li><b>+' + SIGNUPS.length + '</b><span>Joined in 30 days</span></li><li><b>' + money(MONEY_IN[0][1]) + '</b><span>Monthly recurring</span></li><li><b>' + okd + '</b><span>Approved coaches</span></li></ul>' +
        '<p class="hdemo"><span class="demo-badge">Demo data</span></p></section>' +
        '<ul class="tiers">' + tier('Free', active - fam, 'members on the free plan', '#admin/members') + tier('Family', fam, 'family accounts', '#admin/members') + tier('24/7 Pocket Coach', ai, 'new this month', '#admin/signups') + tier('Coaches', okd, 'verified', '#admin/coaches') +
        tier('Applications', waiting, 'waiting for approval', '#admin/coaches') + tier('Reports', S.reports.length, 'open', '#admin/reports') + tier('Approvals', ap, 'hard stops waiting for you', '#admin/todo') + tier('Office', red, red === 1 ? 'desk needs you' : 'desks need you', '#admin/office') + '</ul>' +
        '<section class="panel" aria-labelledby="h-al"><div class="sh"><h2 class="h2" id="h-al">Alerts</h2><span class="chip">' + ALERTS.length + ' new · demo</span></div><ul class="alerts">' +
        ALERTS.map(function (a) { return '<li><a href="' + a[3] + '">' + ic(a[0]) + '<span class="grow">' + esc(a[1]) + '</span>' + sevTag(a[4]) + '<span class="fine">' + a[2] + '</span></a></li>'; }).join('') + '</ul></section>';
    };

    // who, what, amount, how, status, when (demo payments)
    var PAYS = [['Maya R.', '24/7 Pocket Coach · monthly', 9.99, 'Apple', 'Paid', '2 min ago'], ['Jordan P.', '1 to 1 PT session · Paige-Jaye', 35, 'Stripe', 'Paid', '12 min ago'], ['Kwame A.', '5 km plan PDF · Lena Hart store', 12, 'Stripe', 'Paid', '18 min ago'],
      ['Tom W.', '24/7 Pocket Coach · monthly', 9.99, 'Stripe', 'Failed', '41 min ago'], ['Leah M.', '8-week plan · Paige-Jaye store', 39, 'Stripe', 'Paid', '1 hour ago'], ['Chris A.', '1 to 1 session · Lena Hart', 40, 'Stripe', 'Refunded', 'Yesterday'], ['Sam T.', '24/7 Pocket Coach · monthly', 9.99, 'Google', 'Failed', 'Yesterday']];
    var PAYOUTS = [['Paige-Jaye', 612.4, 'Friday'], ['Lena Hart', 188, 'Friday'], ['Amara Cole', 142.5, 'Friday'], ['Dev Kapoor', 96, 'Friday']];
    V['admin.payments'] = function () {
      var paid = PAYS.filter(function (p) { return p[4] === 'Paid'; }), failed = PAYS.filter(function (p) { return p[4] === 'Failed'; });
      return head('Payments', 'Every payment, failed card and coach payout. Stripe on the web, Apple and Google in the app.') + DEMO +
        '<div class="stats c3"><div><span class="k">Paid</span><span class="num">' + money(paid.reduce(function (t, p) { return t + p[2]; }, 0)) + '</span><span class="fine">' + paid.length + ' payments</span></div><div><span class="k">Failed</span><span class="num">' + failed.length + '</span><span class="fine">Need a nudge</span></div><div><span class="k">Next payout</span><span class="num">' + money(PAYOUTS.reduce(function (t, p) { return t + p[1]; }, 0)) + '</span><span class="fine">Friday, Stripe Connect</span></div></div>' +
        sec('fail', 'Failed payments', '<span class="sample">Demo</span>', '<ul class="list wrap">' + failed.map(function (p) { return '<li>' + avt(p[0]) + '<div class="grow"><div class="nm">' + esc(p[0]) + '</div><div class="sub">' + esc(p[1]) + ' · ' + p[3] + ' · ' + p[5] + '</div></div><span class="price">' + money(p[2]) + '</span><button type="button" class="btn o sm" data-act="payremind" data-who="' + esc(p[0]) + '" aria-haspopup="dialog">Send reminder</button></li>'; }).join('') + '</ul>') +
        sec('all', 'Latest payments', '<span class="sample">Demo</span>', '<table class="tbl stack"><caption class="sr">Latest payments, demo data</caption><thead><tr><th scope="col">Who</th><th scope="col">What</th><th scope="col">Amount</th><th scope="col">How</th><th scope="col">Status</th><th scope="col">When</th></tr></thead><tbody>' +
          PAYS.map(function (p) { return '<tr><td data-l="Who">' + esc(p[0]) + '</td><td data-l="What">' + esc(p[1]) + '</td><td data-l="Amount" class="n">' + money(p[2]) + '</td><td data-l="How">' + p[3] + '</td><td data-l="Status"><span class="chip' + (p[4] === 'Paid' ? ' ok' : p[4] === 'Failed' ? ' warn' : '') + '">' + p[4] + '</span></td><td data-l="When" class="n">' + p[5] + '</td></tr>'; }).join('') + '</tbody></table>') +
        sec('po', 'Coach payouts', '<span class="sample">Demo</span>', '<ul class="list">' + PAYOUTS.map(function (p) { return '<li>' + avt(p[0]) + '<div class="grow"><div class="nm">' + esc(p[0]) + '</div><div class="sub">Paid ' + p[2] + ' by Stripe Connect</div></div><span class="price">' + money(p[1]) + '</span></li>'; }).join('') + '</ul>');
    };

    var CITIES = [['London', 51.5, -0.1, 412], ['Manchester', 53.5, -2.2, 96], ['Birmingham', 52.5, -1.9, 81], ['Leeds', 53.8, -1.5, 52], ['Glasgow', 55.9, -4.3, 38], ['Bristol', 51.5, -2.6, 44], ['Dublin', 53.3, -6.3, 96],
      ['Paris', 48.9, 2.4, 71], ['New York', 40.7, -74, 61], ['Toronto', 43.7, -79.4, 27], ['Lagos', 6.5, 3.4, 64], ['Accra', 5.6, -0.2, 41], ['Dubai', 25.2, 55.3, 22], ['Johannesburg', -26.2, 28, 18]];
    V['admin.globe'] = function () {
      var total = CITIES.reduce(function (t, c) { return t + c[3]; }, 0);
      return head('The globe', 'Where members are training from, live.') + DEMO +
        '<div class="globews"><canvas id="earth" role="img" aria-label="Globe with a glowing spike for each city with members online, linked to London"></canvas>' +
        '<div class="hud tl"><span class="k">Members online</span><span class="v">' + total.toLocaleString('en-GB') + '</span><span class="k">in ' + CITIES.length + ' cities · 9 countries</span></div>' +
        '<div class="hud bl"><span class="k">Busiest now</span><span class="v sm">London · 412</span></div>' +
        '<ul class="hud tr">' + CITIES.slice().sort(function (a, b) { return b[3] - a[3]; }).slice(0, 8).map(function (c) { return '<li><span>' + c[0] + '</span><span class="hb"><i style="width:' + Math.round(c[3] / 412 * 100) + '%"></i></span><b>' + c[3] + '</b></li>'; }).join('') + '</ul></div>';
    };
    AFTER['admin.globe'] = function () { load3d(function (m) { var cv = $('#earth'); if (cv) m.mountEarth(cv, { base: '/preview/nsko-181p-188e1b5c/media/admin/', cities: CITIES, hub: [51.5, -0.1] }); }); };

    var MONEY_IN = [['24/7 Pocket Coach subscriptions', 1182], ['Bookings (NSKO takes 15% on Starter)', 612], ['Coach store (NSKO takes 15% on Starter)', 206]];
    var MONEY_OUT = [['Coach payouts (Stripe Connect)', 1043], ['Card and app store fees', 214], ['AI provider spend', 58], ['Streaming (video minutes)', 41], ['Refunds', 24]];
    var WEEK = [['Mon', 1840], ['Tue', 2105], ['Wed', 1990], ['Thu', 2410], ['Fri', 2290], ['Sat', 2870], ['Sun', 2486]];
    function sum(a) { return a.reduce(function (t, x) { return t + x[1]; }, 0); }
    V['admin.money'] = function () {
      var i = sum(MONEY_IN), o = sum(MONEY_OUT), mx = Math.max.apply(null, WEEK.map(function (w) { return w[1]; }));
      var row = function (x) { return '<li><span class="grow">' + esc(x[0]) + '</span><span class="price">' + money(x[1]) + '</span></li>'; };
      return head('Money', 'Money in and money out today. NSKO takes 15% of bookings and store sales from Starter coaches.') + DEMO +
        '<div class="stats c3"><div><span class="k">Money in today</span><span class="num">' + money(i) + '</span></div><div><span class="k">Money out today</span><span class="num">' + money(o) + '</span></div><div><span class="k">Left after money out</span><span class="num acc">' + money(i - o) + '</span></div></div>' +
        '<div class="ws"><section class="panel" aria-labelledby="h-in"><div class="sh"><h2 class="h2" id="h-in">Money in</h2></div><ul class="list">' + MONEY_IN.map(row).join('') + '</ul></section>' +
        '<section class="panel" aria-labelledby="h-out"><div class="sh"><h2 class="h2" id="h-out">Money out</h2></div><ul class="list">' + MONEY_OUT.map(row).join('') + '</ul></section></div>' +
        sec('wk', 'Money in, last 7 days', '', '<div class="bars" role="img" aria-label="Money in each day this week">' + WEEK.map(function (w) { return '<div><i style="height:' + Math.round(w[1] / mx * 100) + '%"></i><span>' + w[0] + '</span></div>'; }).join('') + '</div>');
    };

    var SIGNUPS = [['Maya R.', 'London', 'Instagram', 'Pocket Coach', '2 min ago'], ['Kwame A.', 'Accra', 'Coach link: Paige-Jaye', 'Free', '6 min ago'], ['Sophie L.', 'Dublin', 'Google', 'Free', '11 min ago'],
      ['Daniel O.', 'Lagos', 'TikTok', 'Pocket Coach', '18 min ago'], ['Hannah P.', 'Manchester', 'Friend invite', 'Family', '23 min ago'], ['Leo M.', 'Paris', 'Instagram', 'Free', '37 min ago']];
    var FUNNEL = [['Visited the site', 1284], ['Started sign-up', 312], ['Confirmed 18+', 288], ['Finished the questions', 241], ['Got their first plan', 226]];
    var SU_TASKS = ['Welcome sent', 'Plan built', 'First check-in'];
    function suLeft() { var n = 0; SIGNUPS.forEach(function (u, i) { SU_TASKS.forEach(function (t, k) { if (!S.su[i + '-' + k]) n++; }); }); return n; }
    V['admin.signups'] = function () {
      return head('Sign-ups', 'Who joined today, where they came from, and where people drop off.') + DEMO +
        '<div class="stats c3"><div><span class="k">Joined today</span><span class="num">63</span></div><div><span class="k">This week</span><span class="num">389</span></div><div><span class="k">Chose 24/7 Pocket Coach</span><span class="num">22%</span></div></div>' +
        sec('sut', 'New member to-dos', '<span class="chip" id="su-n">' + suLeft() + ' to do</span>',
          '<ul class="sulist">' + SIGNUPS.map(function (u, i) {
            return '<li>' + avt(u[0]) + '<div class="grow"><div class="nm">' + esc(u[0]) + '</div><div class="sub fine">' + esc(u[1]) + ' · joined ' + u[4] + '</div></div><fieldset class="sutasks"><legend class="sr">To-dos for ' + esc(u[0]) + '</legend>' +
              SU_TASKS.map(function (t, k) { return '<label><input type="checkbox" data-chg="su" data-id="' + i + '-' + k + '"' + (S.su[i + '-' + k] ? ' checked' : '') + '><span>' + t + '</span></label>'; }).join('') + '</fieldset></li>';
          }).join('') + '</ul>') +
        '<div class="ws"><section class="panel" aria-labelledby="h-fn"><div class="sh"><h2 class="h2" id="h-fn">Today\'s funnel</h2></div><ul class="list">' +
        FUNNEL.map(function (f) { return '<li><span style="flex:0 0 190px">' + f[0] + '</span><span class="hbar" aria-hidden="true"><i style="width:' + Math.round(f[1] / 1284 * 100) + '%"></i></span><span class="num sm">' + f[1].toLocaleString('en-GB') + '</span></li>'; }).join('') + '</ul></section>' +
        '<section class="panel" aria-labelledby="h-nw"><div class="sh"><h2 class="h2" id="h-nw">Newest members</h2></div><ul class="list">' +
        SIGNUPS.map(function (u) { return '<li>' + avt(u[0]) + '<div class="grow"><div class="nm">' + esc(u[0]) + ' · ' + esc(u[1]) + '</div><div class="sub fine">' + esc(u[2]) + ' · ' + esc(u[3]) + '</div></div><span class="fine">' + u[4] + '</span></li>'; }).join('') + '</ul></section></div>';
    };

    V['admin.live'] = function () {
      return head('Live control room', 'Every class streaming right now. Drop in to watch, or end a stream that breaks the rules.') +
        '<p class="sample">Sample streams · ' + S.streams.length + ' live</p>' +
        (S.streams.length ? '<div class="room">' + S.streams.map(function (s) {
          var c = coach(s.c);
          return '<article aria-label="' + esc(s.title) + '"><div class="vid">' + vid(s.m) + '<span class="pill live"><i></i>Live</span></div><div class="meta"><h2 class="h3">' + esc(s.title) + '</h2><p class="soft">' + cname(c) + '</p><p class="fine">' + s.viewers + ' watching · started ' + s.at + '</p></div>' +
            '<div class="acts"><button type="button" class="btn o sm" data-act="watch" data-id="' + s.id + '" aria-label="Drop in on ' + esc(s.title) + '">Drop in</button><button type="button" class="btn end sm" data-act="endstream" data-id="' + s.id + '" aria-label="End stream: ' + esc(s.title) + '">End stream</button></div></article>';
        }).join('') + '</div>' : '<p class="empty">No one is live right now. Streams appear here the moment a coach starts.</p>');
    };

    V['admin.reports'] = function () {
      return head('Reports', 'Everything members have reported. We read every report.') +
        '<p class="sample">Sample queue · ' + S.reports.length + ' open' + (S.resolved ? ' · ' + S.resolved + ' handled this session' : '') + '</p>' +
        (S.reports.length ? '<table class="tbl stack"><caption class="sr">Open reports</caption><thead><tr><th scope="col">Reported by</th><th scope="col">What</th><th scope="col">Reason</th><th scope="col">When</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead><tbody>' +
          S.reports.map(function (r) {
            return '<tr><td data-l="By">' + esc(r.who) + '</td><td data-l="What"><div>' + esc(r.what) + '<br><span class="mute">' + esc(r.target) + '</span></div></td><td data-l="Reason">' + esc(r.reason) + '</td><td data-l="When" class="n">' + esc(r.when) + '</td><td data-l="Status"><span class="chip">Open</span></td>' +
              '<td class="a"><div class="acts"><button type="button" class="btn o sm" data-act="rep" data-id="' + r.id + '" data-do="dismiss">Dismiss</button><button type="button" class="btn o sm" data-act="rep" data-id="' + r.id + '" data-do="remove">Remove content</button><button type="button" class="btn o sm" data-act="rep" data-id="' + r.id + '" data-do="suspend">Suspend account</button></div></td></tr>';
          }).join('') + '</tbody></table>' : '<p class="empty">No open reports. New ones appear here as soon as a member sends one.</p>');
    };

    V['admin.inbox'] = function () {
      var mine = S.help.filter(function (m) { return m.me; }).map(function (m) { return { type: 'NSKO chat', from: ROLES[m.role].name, when: 'Just now', t: m.t, full: m.t }; }).reverse();
      return head('Inbox', 'Every message in one place: help chats, coach applications and contact.') +
        '<p class="sample">Sample messages</p><div style="border-top:1px solid var(--line)">' + mine.concat(INBOX).map(function (m) {
          return '<details class="inb"><summary><span class="chip">' + m.type + '</span><span class="nm">' + esc(m.from) + '</span><span class="mute" style="margin-left:auto;font-size:14.5px">' + m.when + '</span><span class="sub">' + esc(m.t) + '</span></summary><div class="full"><p>' + esc(m.full) + '</p><p class="fine">Replying opens in the full build.</p></div></details>';
        }).join('') + '</div>';
    };

    var VCHECKS = ['ID checked', 'Qualification checked', 'Insurance checked'];
    function vok(id) { return VCHECKS.every(function (c, k) { return S.checks[id + '-' + k]; }); }
    V['admin.coaches'] = function () {
      var news = S.apps.filter(function (a) { return !a.ok; }), okd = S.apps.filter(function (a) { return a.ok; });
      var all = COACHES.map(function (c) { return { id: c.id, name: c.name, tag: c.tag }; }).concat(okd);
      return head('Coaches', 'Approve applications and choose who carries the Founding Coach badge.') +
        sec('apps', 'Applications', SAMPLE, '<p class="note">Tick all three checks before you approve. The verified tick is only given once they are done.</p>' + (news.length ? '<ul class="list wrap">' + news.map(function (a) { return '<li>' + avt(a.name) + '<div class="grow"><div class="nm">' + esc(a.name) + '</div><div class="sub">' + esc(a.tag) + ' · ' + esc(a.where) + '</div></div><fieldset class="sutasks vchecks"><legend class="sr">Checks for ' + esc(a.name) + '</legend>' + VCHECKS.map(function (c, k) { return '<label><input type="checkbox" data-chg="vcheck" data-id="' + a.id + '" data-k="' + k + '"' + (S.checks[a.id + '-' + k] ? ' checked' : '') + '><span>' + c + '</span></label>'; }).join('') + '</fieldset>' +
          '<div class="acts"><button type="button" class="btn w sm" data-act="approve" data-id="' + a.id + '"' + (vok(a.id) ? '' : ' disabled') + ' aria-label="Approve and verify ' + esc(a.name) + '">Approve</button></div></li>'; }).join('') + '</ul>' : '<p class="empty">No applications waiting. New ones land here and in the inbox.</p>')) +
        sec('ver', 'Verified coaches', SAMPLE, '<ul class="list wrap">' + all.map(function (c) {
          return '<li>' + avt(c.name) + '<div class="grow"><div class="nm">' + esc(c.name) + ' ' + TICK + (S.founding[c.id] ? ' <span class="badge">Founding Coach</span>' : '') + '</div><div class="sub">' + esc(c.tag) + '</div></div>' +
            '<button type="button" class="sw" role="switch" aria-checked="' + !!S.founding[c.id] + '" data-act="founding" data-id="' + c.id + '" aria-label="Founding Coach badge for ' + esc(c.name) + '"><i></i><span>Founding Coach</span></button></li>';
        }).join('') + '</ul>');
    };

    V['admin.members'] = function () {
      return head('Members', 'Everyone with an NSKO account.') +
        '<label class="search"><span class="sr">Search members</span>' + ic('search') + '<input class="in" type="search" id="mem-q" placeholder="Search by name or country" autocomplete="off"></label>' +
        '<div class="sec"><p class="sample" id="mem-n" aria-live="polite">' + MEMBERS.length + ' sample members</p><ul class="list" id="mem-list">' + MEMBERS.map(function (m) {
          return '<li data-s="' + esc(m.join(' ').toLowerCase()) + '">' + avt(m[0]) + '<div class="grow"><div class="nm">' + m[0] + '</div><div class="sub">' + m[2] + '</div></div><span class="chip">' + m[1] + '</span></li>';
        }).join('') + '</ul><p class="empty" id="mem-none" hidden>No members match that. Check the spelling or try a country.</p></div>';
    };
    AFTER['admin.members'] = function (stage) {
      $('#mem-q', stage).addEventListener('input', function () {
        var q = this.value.trim().toLowerCase(), n = 0;
        $$('#mem-list li').forEach(function (li) { var okk = li.getAttribute('data-s').indexOf(q) > -1; li.hidden = !okk; if (okk) n++; });
        $('#mem-none').hidden = n > 0; $('#mem-n').textContent = n + (n === 1 ? ' sample member' : ' sample members');
      });
    };

    /* ---------- admin: launch to-do and the 5 approvals ---------- */
    // id, name, what it is, where to get it, link, where it goes
    var TODO = [
      ['apple', 'Apple Developer', 'Your Apple account for putting the NSKO app on iPhones.', 'developer.apple.com, enrol as KMG Global Ltd', 'https://developer.apple.com/programs/enroll/', 'Codemagic, as an App Store Connect key. Never in the app.'],
      ['stripe', 'Stripe and Stripe Connect', 'Takes card payments on the website and pays coaches their share.', 'dashboard.stripe.com: Developers, API keys. Then turn on Connect.', 'https://dashboard.stripe.com/apikeys', 'Settings tab: STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.'],
      ['rc', 'RevenueCat', 'Handles 24/7 Pocket Coach subscriptions bought through Apple and Google.', 'app.revenuecat.com: new project, link both app stores', 'https://app.revenuecat.com/', 'Settings tab: RC_WEBHOOK_AUTH. The public app key goes in the app build.'],
      ['anthropic', 'Anthropic API key with a spend limit', 'Powers NSKO: the chat, the daily plan, the meal scanner and the form coach. The limit caps the monthly bill.', 'console.anthropic.com: API keys, then Limits', 'https://console.anthropic.com/settings/keys', 'Settings tab: ANTHROPIC_API_KEY.'],
      ['cf', 'Cloudflare Pages, Stream and the DNS move from Namecheap', 'Hosts the website, carries live video and points the domain at NSKO.', 'dash.cloudflare.com: Pages, Stream, then add the domain', 'https://dash.cloudflare.com/', 'Settings tab: CLOUDFLARE_STREAM_TOKEN. The DNS switch waits for your approval below.'],
      ['sentry', 'Sentry', 'Tells the team when the app or website breaks, before members have to.', 'sentry.io: new project for the app and one for the web', 'https://sentry.io/signup/', 'Settings tab: SENTRY_DSN.'],
      ['email', 'Email provider and DNS records', 'Sends welcome, booking and password emails from an NSKO address.', 'resend.com: API key, plus the SPF, DKIM and DMARC records it gives you', 'https://resend.com/', 'Settings tab: RESEND_API_KEY. The three records go into Cloudflare DNS.'],
      ['cm', 'Codemagic', 'Builds the iPhone and Android app in the cloud. No Mac needed.', 'codemagic.io: sign in with GitHub and pick the NSKO repo', 'https://codemagic.io/start/', 'Apple and Google signing keys are stored inside Codemagic only.'],
      ['ico', 'ICO registration', 'The UK data protection fee every business that holds personal data must pay.', 'ico.org.uk: register KMG Global Ltd and pay the yearly fee', 'https://ico.org.uk/for-organisations/data-protection-fee/', 'The registration number goes on the privacy page.'],
      ['law', 'Solicitor review', 'A solicitor reads the privacy policy, the terms and the coach agreement.', 'A UK solicitor who covers consumer and data protection law', '', 'Their signed-off wording replaces the drafts on Privacy and Terms.'],
      ['ins', 'Insurance', 'Public liability and professional cover for a fitness and coaching business.', 'A UK business insurance broker', '', 'The certificate is filed with the company documents.'],
      ['music', 'Billy Bones and producer licence', 'Written permission to use the Billy Bones music in the films and the app.', 'A signed licence from Billy Bones and from the producer', '', 'Filed with the team. Films stay unpublished until it is signed.'],
      ['voice', 'Voice consent', 'Written consent from every person whose voice is heard in a film or in the app.', 'A signed consent form from each person', '', 'Filed with the licences. No AI voices are used.']
    ];
    var STOPS = [
      ['apple', 'Submit to Apple', 'The app is sent to App Review, then appears on the App Store once Apple says yes.'],
      ['money', 'Real money on', 'Stripe and in-app purchases switch from test mode to live, so cards are really charged.'],
      ['data', "Move existing members' data", 'Current members and their history are copied into the new NSKO accounts.'],
      ['mail', 'Email existing members', 'Every current member gets one email about the new NSKO and how to sign in.'],
      ['dns', 'Change DNS', 'The domain moves from Namecheap to Cloudflare and points at the new website.']
    ];
    function stamp() { var d = new Date(); return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ', ' + nowHM(); }
    function todoDone() { return TODO.filter(function (t) { return S.todo[t[0]]; }).length; }
    function stopCard(s, i) {
      var at = S.approvals[s[0]];
      return '<li class="stop' + (at ? ' okd' : '') + '" id="stop-' + s[0] + '"><p class="tag mute">Hard stop ' + (i + 1) + ' of ' + STOPS.length + '</p><h3 class="h3">' + esc(s[1]) + '</h3><p class="soft">' + esc(s[2]) + '</p>' +
        (at ? '<p class="okline">' + ic('ok') + '<span>Approved by Ernest · ' + esc(at) + '</span></p><button type="button" class="link" data-act="unapprove" data-id="' + s[0] + '" aria-label="Withdraw approval: ' + esc(s[1]) + '">Withdraw approval</button>'
          : '<button type="button" class="btn a" data-act="stop" data-id="' + s[0] + '" aria-haspopup="dialog" aria-label="Approve: ' + esc(s[1]) + '">Approve</button>') + '</li>';
    }
    V['admin.todo'] = function () {
      var n = todoDone(), ap = STOPS.filter(function (s) { return S.approvals[s[0]]; }).length;
      return head('Launch to-do', 'The 13 jobs only you can do before NSKO opens, and the 5 things nothing happens on without your yes.') + DEMO +
        '<section class="panel prog" aria-labelledby="h-pg"><div class="sh"><h2 class="h2" id="h-pg"><span id="todo-n">' + n + '</span> of ' + TODO.length + ' done</h2><span class="fine end">Tick each job when it is finished.</span></div>' +
        '<div class="meter" id="todo-bar" role="progressbar" aria-labelledby="h-pg" aria-valuemin="0" aria-valuemax="' + TODO.length + '" aria-valuenow="' + n + '"><i style="width:' + Math.round(n / TODO.length * 100) + '%"></i></div></section>' +
        sec('todo', 'Your launch list', '',
          '<ol class="todo">' + TODO.map(function (t, i) {
            return '<li' + (S.todo[t[0]] ? ' class="done"' : '') + '><label class="ck"><input type="checkbox" data-chg="todo" data-id="' + t[0] + '"' + (S.todo[t[0]] ? ' checked' : '') + '><span><span class="t"><span class="n">' + ('0' + (i + 1)).slice(-2) + '</span>' + esc(t[1]) + '</span><span class="d">' + esc(t[2]) + '</span></span></label>' +
              '<dl><div><dt>Where to get it</dt><dd>' + esc(t[3]) + (t[4] ? ' <a href="' + t[4] + '" target="_blank" rel="noopener noreferrer">Open<span class="sr"> ' + esc(t[1]) + ' in a new tab</span></a>' : '') + '</dd></div><div><dt>Where it goes</dt><dd>' + esc(t[5]) + '</dd></div></dl></li>';
          }).join('') + '</ol>') +
        sec('stops', 'Approvals', '<span class="chip' + (ap ? ' ok' : '') + '" id="stop-n">' + ap + ' of ' + STOPS.length + ' approved</span>',
          '<p class="note">The team and the agent stop at these five and wait for you. In this demo, approving only changes this screen.</p><ul class="stops">' + STOPS.map(stopCard).join('') + '</ul>');
    };

    /* ---------- admin: secure settings (key names only, never values) ---------- */
    var KEYS = [
      ['Payments', [['STRIPE_SECRET_KEY', 'Stripe: takes card payments on the web'], ['STRIPE_WEBHOOK_SECRET', 'Stripe: proves payment messages really come from Stripe'], ['RC_WEBHOOK_AUTH', 'RevenueCat: proves in-app purchase messages are genuine']]],
      ['AI', [['ANTHROPIC_API_KEY', 'Anthropic: powers NSKO (chat, plans, meal scanner, form coach)']]],
      ['Video, email and safety', [['CLOUDFLARE_STREAM_TOKEN', 'Cloudflare Stream: live classes and replays'], ['RESEND_API_KEY', 'Email provider: welcome, booking and password emails'], ['SENTRY_DSN', 'Sentry: crash and error reports'], ['TURNSTILE_SECRET', 'Cloudflare Turnstile: keeps bots out of the forms']]]
    ];
    var TESTERS = [['Member', 'ashleigh@nsko.co.uk'], ['Family', 'family@nsko.co.uk'], ['Coach', 'pt@nsko.co.uk'], ['Admin', 'ernest@nsko.co.uk'], ['Apple App Review', 'review@nsko.co.uk']];
    function keyRow(k) {
      var saved = !!S.keys[k[0]], id = 'k-' + k[0];
      return '<li><div class="kname"><code>' + k[0] + '</code><span class="fine">' + esc(k[1]) + '</span></div>' +
        '<form class="kform" data-form="key" data-id="' + k[0] + '" autocomplete="off"><label class="sr" for="' + id + '">' + (saved ? 'Replace ' : 'Paste ') + k[0] + '</label>' +
        '<input class="in" id="' + id + '" name="v" type="password" autocomplete="new-password" spellcheck="false" placeholder="' + (saved ? '••••••••••••••••' : 'Paste the key') + '">' +
        '<button type="submit" class="btn w sm">' + (saved ? 'Replace' : 'Save') + '</button><button type="button" class="btn o sm" data-act="keytest" data-id="' + k[0] + '" aria-label="Test ' + k[0] + '">Test</button></form>' +
        '<p class="kstate" id="ks-' + k[0] + '" role="status"><span class="chip' + (saved ? ' ok' : '') + '">' + (saved ? 'Saved in Supabase secrets' : 'Not set') + '</span><span class="msg"></span></p></li>';
    }
    /* ---------- admin + member: what is shared (NSKO 1.1 data review, QA 22 Nov 2026) ---------- */
    // [data type, what is shared, with whom, lawful basis, demo opt-in count or '' when it is not a switch]
    var SHARED = [
      ['Account, profile and plan', 'Stored to run your account', 'Supabase (our database host, a processor). No one else', 'Contract', ''],
      ['Health data (Apple Health, check-ins, injuries)', 'Stored for your plan and progress', 'Supabase. Your own coach only if you book them', 'Explicit consent', ''],
      ['AI chat, meal photos, form videos', 'What you send, to get a reply', 'Anthropic (AI provider, a processor)', 'Contract, plus explicit consent for health', ''],
      ['Payments', 'Amount, plan, receipt', 'Stripe on the web; Apple or Google in the app', 'Contract and legal obligation', '']
    ];
    var SHARE_STEPS = [['Solicitor review of the notice and consent wording', 'Not started'], ['DPIA (data protection impact assessment)', 'Not started'], ['ICO registration', 'Not started'], ['Consent screens in the app', 'Built in the app preview'], ['DPAs signed with every processor (Anthropic and others)', 'Not started']];
    var SWITCH_OFF = 'A member can turn any data choice off at any time in the app (Account, Your data choices). Off works at once: nothing more is shared from that moment, and they are left out of every later report.';
    function sharedTable(admin) {
      return '<table class="tbl stack"><caption class="sr">What is shared, per type of data' + (admin ? ', with demo opt-in counts' : '') + '</caption><thead><tr><th scope="col">Data</th><th scope="col">What is shared</th><th scope="col">With whom</th><th scope="col">Basis</th>' + (admin ? '<th scope="col">Opted in</th>' : '') + '</tr></thead><tbody>' +
        SHARED.filter(function (r) { return admin || !/NSKO Lab|robot|NSKO 1\.1/.test(r[0]); }).map(function (r) { return '<tr><td data-l="Data"><strong>' + esc(r[0]) + '</strong></td><td data-l="Shared">' + esc(r[1]) + '</td><td data-l="With">' + esc(r[2]) + '</td><td data-l="Basis">' + esc(r[3]) + '</td>' + (admin ? '<td data-l="Opted in" class="n">' + (r[4] ? '<span class="chip">Demo · ' + esc(r[4]) + '</span>' : '<span class="fine">Not a switch</span>') + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table>';
    }
    function sharedAdmin() {
      return sec('shared', 'What is shared', '<span class="demo-badge" style="margin:0">Demo data</span>',
        '<p class="note">Per type of data: what leaves NSKO, who gets it and why. The opt-in counts are <strong>demo numbers</strong>, not real members.</p>' +
        '<div class="stats c4"><div><span class="k">Ever shared with a buyer</span><span class="num">0</span></div><div><span class="k">Minimum group size</span><span class="num">50</span></div><div><span class="k">Raw video uploaded</span><span class="num">0</span></div><div><span class="k">Members (demo)</span><span class="num">40</span></div></div>' +
        sharedTable(true) +
        '<section class="panel hl safe" style="margin-top:16px"><div class="sh">' + ic('lock') + '<h3 class="h3" style="margin:0">The switch-off promise</h3></div><p class="soft">' + SWITCH_OFF + '</p></section>' +
        '<h3 class="h3" style="margin-top:18px">Five steps before any data is shared with anyone outside NSKO</h3><ol class="list">' + SHARE_STEPS.map(function (x) { return '<li><div class="grow"><div class="nm">' + esc(x[0]) + '</div></div><span class="chip' + (/Built/.test(x[1]) ? ' ok' : '') + '">' + esc(x[1]) + '</span></li>'; }).join('') + '</ol>');
    }
    function sharedMember() {
      return sec('shared', 'What is shared', '',
        '<p class="note">Who sees your data, and why. Health and workout data is never used for ads and never sold.</p>' + sharedTable(false) +
        '<p class="fine">See the <a href="/preview/nsko-181p-188e1b5c/privacy">privacy notice</a>.</p>');
    }
    V['admin.settings'] = function () {
      var n = 0, all = 0; KEYS.forEach(function (g) { g[1].forEach(function (k) { all++; if (S.keys[k[0]]) n++; }); });
      return head('Secure settings', 'Where NSKO\'s keys are kept. You see the names here, never the values.') + DEMO +
        '<section class="panel hl safe" aria-labelledby="h-safe"><div class="sh">' + ic('lock') + '<h2 class="h2" id="h-safe">Keys never live in the site code</h2></div>' +
        '<p class="soft">A key you save here goes straight to Supabase secrets, which only NSKO\'s server functions can read. It is not kept in the website, the portal or the app, and it can\'t be shown again after saving, only replaced.</p>' +
        '<p class="fine">In this demo nothing is stored or sent. Whatever you type is thrown away the moment you press Save.</p></section>' +
        '<p class="sample" id="key-n">' + n + ' of ' + all + ' keys saved</p>' +
        KEYS.map(function (g, i) { return sec('kg' + i, g[0], '', '<ul class="keys">' + g[1].map(keyRow).join('') + '</ul>'); }).join('') +
        sharedAdmin() +
        sec('test', 'Live test accounts', '', '<p class="note">Sign-ins the team uses to check the live app. Passwords are held by Supabase sign-in and your password manager. They are never shown here.</p>' +
          '<ul class="list wrap">' + TESTERS.map(function (t) { return '<li>' + avt(t[0]) + '<div class="grow"><div class="nm">' + t[0] + '</div><div class="sub">' + t[1] + '</div></div><span class="pwmask" role="img" aria-label="Password hidden">••••••••••</span>' +
            '<button type="button" class="btn o sm" data-act="pwreset" data-who="' + t[0] + '" aria-haspopup="dialog" aria-label="Send a password reset link to the ' + t[0] + ' test account">Send reset link</button></li>'; }).join('') + '</ul>');
    };

    /* ---------- admin: the always-on agent ---------- */
    var AGENT_FEED = [
      ['chat', 'Answered 12 help chats', 'Bookings, plans and sign-in questions. None needed you.', '06:00 to now', '#admin/inbox'],
      ['flag', 'Flagged 1 report for you', 'Harassment in a live chat. It did not remove anything.', '08:51', '#admin/reports'],
      ['send', 'Sent 3 welcome messages', 'To members who joined overnight.', '07:30', '#admin/signups'],
      ['live', 'Checked 4 live classes', 'Viewer caps and chat rules. All fine.', '18:20', '#admin/live'],
      ['lock', 'Stopped and asked you', 'It will not email existing members until you approve it.', '09:02', '#admin/todo']
    ];
    var AGENT_CAN = ['Answer help chats and contact messages', 'Send welcome messages to new members', 'Flag reports and put them at the top of your queue', 'Watch live classes for rule breaks and warn you', 'Write a morning summary of sign-ups and money'];
    V['admin.agent'] = function () {
      var on = !!S.agentOn;
      return head('Agent', 'Claude keeps watch over NSKO day and night. This is what it is doing, and where it stops to ask you.') + DEMO +
        '<section class="panel agentst" aria-labelledby="h-as"><div class="sh"><h2 class="h2" id="h-as">' + (on ? '<span class="dot" aria-hidden="true"></span> Watching' : 'Paused') + '</h2>' +
        '<button type="button" class="sw end" role="switch" aria-checked="' + on + '" data-act="agentsw" aria-label="Agent on"><i></i><span>' + (on ? 'On' : 'Off') + '</span></button></div>' +
        '<p class="soft">' + (on ? 'Running day and night. It checks the inbox, reports, sign-ups and live classes.' : 'The agent is doing nothing until you switch it back on. Messages wait in your inbox.') + '</p></section>' +
        sec('feed', 'What it did today', '<span class="sample">Demo activity · not real</span>', '<ul class="alerts feedlog">' + AGENT_FEED.map(function (f) {
          return '<li><a href="' + f[4] + '">' + ic(f[0]) + '<span class="grow"><b>' + esc(f[1]) + '</b><span class="fine">' + esc(f[2]) + '</span></span><span class="fine t">' + f[3] + '</span><span class="chip">Demo</span></a></li>'; }).join('') + '</ul>') +
        '<div class="ws even"><section class="panel" aria-labelledby="h-can"><div class="sh"><h2 class="h2" id="h-can">Does on its own</h2></div><ul class="ticks">' + AGENT_CAN.map(function (c) { return '<li>' + ic('ok') + '<span>' + c + '</span></li>'; }).join('') + '</ul></section>' +
        '<section class="panel" aria-labelledby="h-ask"><div class="sh"><h2 class="h2" id="h-ask">Always asks you first</h2></div><ul class="ticks asks">' + STOPS.map(function (s) {
          return '<li>' + ic('lock') + '<span>' + esc(s[1]) + '</span><span class="chip' + (S.approvals[s[0]] ? ' ok' : '') + '">' + (S.approvals[s[0]] ? 'Approved' : 'Waiting for you') + '</span></li>'; }).join('') + '</ul><a class="btn o sm" href="#admin/todo">Open approvals</a></section></div>' +
        sec('tell', 'Give it an instruction', '<span class="sample">Demo · replies are samples</span>',
          '<ol class="chatlog" id="agent-log" role="log" aria-live="polite" aria-label="Instructions to the agent">' + (S.agentLog.length ? S.agentLog.map(bubble).join('') : '<li class="bub">Tell me what you need in plain words. For example: “Draft a welcome message for new coaches.”</li>') + '</ol>' +
          '<form class="composer" data-form="agent" autocomplete="off"><label class="sr" for="agent-in">Instruction for the agent</label><input class="in" id="agent-in" name="t" placeholder="Type an instruction" maxlength="300"><button type="submit" class="ib send" aria-label="Send instruction">' + ic('send') + '</button></form>');
    };

    /* ---------- admin: the Live Office (NSKO 1.1, 22 Nov 2026). Replaces the Heart; the Heart stays behind S.flags.heart ----------
       Hub of 12 department desks around a shared brain; each desk opens a room of NSKO workers (lead + specialists).
       In this preview every status is DEMO. In the live build the statuses come from desks / desk_status / desk_events
       (supabase/migrations/drafts/20261122120000_live_office.sql), written by the office-health cron function. */
    var OST = { ok: 'Fine', work: 'Working', red: 'Needs you' };
    // agent: [role, team agent, skills, status, doing now]
    var DESKS = [
      { id: 'marketing', name: 'Marketing', st: 'ok', note: 'Launch plan drafted', tools: ['Canva', 'Gmail', 'Slack'], stop: 'mail',
        agents: [['Marketing lead', 9, ['marketing:campaign-plan', 'marketing-psychology', 'small-business:marketing-monday'], 'ok', 'Drafting the coach recruitment plan'],
          ['Copywriter', 9, ['content-research-writer', 'brand-voice:enforce-voice', 'marketing:draft-content'], 'work', 'Writing three captions for the coach recruitment film'],
          ['SEO and AI search', 9, ['searchfit-seo:ai-visibility', 'seo-rea', 'searchfit-seo:on-page-seo'], 'ok', 'Checking how AI search answers "personal trainer near me"'],
          ['Ads analyst', 2, ['competitive-ads-extractor', 'adspirer-ads-agent:performance-review', 'nimble:competitor-intel'], 'ok', 'Reading public ad libraries for fitness app launches'],
          ['Social', 9, ['small-business:social-content-engine', 'marketing:content-creation'], 'ok', 'Planning a week of posts']],
        events: [['09:40', 'Coach outreach email drafted. Waiting for your approval to send'], ['08:15', 'Three captions written for review'], ['Yesterday', 'Competitor ad notes saved']] },
      { id: 'brand', name: 'Brand', st: 'ok', note: 'Tokens up to date', tools: ['Canva', 'Figma'], stop: null,
        agents: [['Brand lead', 3, ['blueprint-studio:brand-manager', 'logo-design', 'brand-voice:generate-guidelines'], 'ok', 'Checking the new screens against the tokens'],
          ['Identity designer', 3, ['logo-design', 'canva:brand-check'], 'ok', 'Exporting the app icon set'],
          ['Voice keeper', 3, ['brand-voice:brand-voice-enforcement', 'design:ux-copy'], 'ok', 'Reviewing new screen copy'],
          ['Design tokens', 4, ['design:design-system', 'impeccable'], 'ok', 'Syncing design/tokens.css']],
        events: [['10:02', 'Screens checked against the tokens'], ['Yesterday', 'Icon set exported']] },
      { id: 'product', name: 'Product and App', st: 'work', note: 'TestFlight build in test', tools: ['Apple', 'Google Play', 'Codemagic', 'Sentry'], stop: 'apple',
        agents: [['Product lead', 6, ['mobile-native', 'app-store-preflight-skills', 'aso'], 'work', 'Running the App Store preflight checklist'],
          ['UI designer', 4, ['apple-design', 'impeccable', 'emil-design-eng'], 'ok', 'Polishing the tracker share card'],
          ['iOS builder', 6, ['write-swift', 'expo-native-ui', 'anthropic-skills:animate-expo'], 'work', 'Building version 1.7.0 for TestFlight'],
          ['Store listing', 9, ['aso', 'marketing:draft-content'], 'ok', 'Drafting the listing. It is not published until you say so'],
          ['App tester', 10, ['superpowers:verification-before-completion', 'anthropic-skills:break-ui'], 'ok', 'Click-testing sign-in and plans']],
        events: [['11:20', 'TestFlight build started'], ['10:05', 'Preflight: 2 items to fix before review'], ['Yesterday', 'Share card designed']] },
      { id: 'finance', name: 'Finance', st: 'ok', note: 'Payouts on time', tools: ['Stripe', 'Stripe Connect', 'RevenueCat', 'Apple'], stop: 'money',
        agents: [['Finance lead', 7, ['small-business:cash-flow-snapshot', 'agentic-council:finance-reconciliation'], 'ok', 'Matching yesterday\'s payments to bookings'],
          ['Payments', 7, ['backend-design:idempotency-and-side-effects', 'stripe-webhook'], 'ok', 'Watching Stripe webhooks'],
          ['Coach payouts', 7, ['small-business:pay-the-bills', 'agentic-council:finance-controls-audit'], 'ok', 'Checking the Stripe Connect payout schedule'],
          ['In-app purchases', 6, ['app-store-preflight-skills', 'revenuecat-webhook'], 'ok', 'Checking RevenueCat and Apple subscriptions match']],
        events: [['08:00', 'Daily reconciliation done: 0 mismatches'], ['Yesterday', 'Coach payouts sent']] },
      { id: 'support', name: 'Support and reports', st: 'red', note: '2 reports past 24 h', tools: ['Gmail', 'Slack', 'Supabase'], stop: null,
        agents: [['Support lead', 7, ['small-business:ticket-deflector', 'small-business:inbox-manager'], 'work', 'Sorting the inbox by urgency'],
          ['Inbox', 7, ['small-business:inbox-manager', 'design:ux-copy'], 'ok', 'Drafting replies for you to check'],
          ['Safety reviewer', 10, ['legal:compliance-check', 'product-legal:is-this-a-problem'], 'red', '2 reports are past the 24 hour target'],
          ['Help writer', 4, ['design:ux-copy', 'documentation-and-adrs'], 'ok', 'Updating the help answers']],
        events: [['11:31', '2 reports are past the 24 hour target. Open Reports to handle them'], ['10:48', 'Help chat answered: changing a booking time'], ['09:05', 'New coach application passed to Coach approvals']] },
      { id: 'coaches', name: 'Coach approvals', st: 'work', note: '3 applications waiting', tools: ['Supabase', 'Stripe Connect', 'Gmail'], stop: null,
        agents: [['Approvals lead', 7, ['backend-design:auth-and-authorization', 'security-and-hardening'], 'work', 'Lining up 3 applications for you'],
          ['ID checks', 10, ['legal:vendor-check', 'product-legal:cold-start-interview'], 'ok', 'Checking identity documents'],
          ['Qualifications', 10, ['legal:compliance-check', 'legal:review-contract'], 'ok', 'Checking certificates and insurance'],
          ['Coach onboarding', 7, ['small-business:smb-onboard', 'content-research-writer'], 'ok', 'Preparing the welcome pack']],
        events: [['09:05', 'Jonah Price applied: boxing fitness, Manchester'], ['2 days ago', 'Imani Clarke applied: Pilates, Bristol']] },
      { id: 'live', name: 'Live room and video', st: 'ok', note: 'Streams healthy', tools: ['Cloudflare Stream', 'Supabase'], stop: null,
        agents: [['Live lead', 7, ['cloudflare:cloudflare', 'observability-and-instrumentation'], 'ok', 'Watching 4 streams'],
          ['Stream health', 7, ['engineering:incident-response', 'performance-optimization'], 'ok', 'Checking stream start times'],
          ['Chat moderator', 10, ['legal:compliance-check', 'product-legal:is-this-a-problem'], 'ok', 'Reading live chat for reports'],
          ['Replays', 8, ['ffmpeg-llm:ffmpeg', 'remotion:remotion-render'], 'ok', 'Trimming yesterday\'s class replays']],
        events: [['18:02', 'Step class with Paige-Jaye started'], ['Yesterday', '12 replays saved']] },
      { id: 'legal', name: 'Legal and compliance', st: 'work', note: 'DPIA draft in progress', tools: ['Gmail'], stop: null,
        agents: [['Legal lead', 10, ['legal:legal-risk-assessment', 'product-legal:launch-review'], 'work', 'Drafting the DPIA for movement data'],
          ['Privacy', 10, ['agentic-council:guardian-data-classification', 'legal:compliance-check'], 'work', 'Mapping consent screens to UK GDPR'],
          ['Claims checker', 10, ['product-legal:marketing-claims-review', 'brand-voice:enforce-voice'], 'ok', 'Checking film lines for health claims'],
          ['Safety and age', 10, ['accessibility-engineering', 'legal:compliance-check'], 'ok', 'Checking the 18+ gate']],
        events: [['10:30', 'DPIA section 3 drafted. Needs solicitor review later'], ['Yesterday', '2 film lines changed to wellness wording']] },
      { id: 'security', name: 'Security and infrastructure', st: 'work', note: 'Sentry not connected yet', tools: ['Supabase', 'Cloudflare', 'Sentry', 'GitHub'], stop: 'dns',
        agents: [['Infra lead', 7, ['supabase:supabase', 'cloudflare:cloudflare', 'engineering:deploy-checklist'], 'work', 'Waiting for the Sentry key'],
          ['Database', 7, ['supabase:supabase-postgres-best-practices', 'backend-design:migration-safety'], 'ok', 'Reading the security advisors'],
          ['Security', 7, ['security-review', 'backend-design:security-discipline'], 'ok', 'Checking row level security on new tables'],
          ['Monitoring', 7, ['observability-and-instrumentation', 'engineering:incident-response'], 'work', 'Setting error alerts'],
          ['Builds and tests', 10, ['ci-cd-and-automation', 'test-generator:generate-tests'], 'ok', 'Running the click test']],
        events: [['11:05', 'Sentry is not connected yet, so error spikes are not watched'], ['09:30', 'Advisors: 0 critical'], ['Yesterday', 'Click test passed']] },
      { id: 'data', name: 'Data and insights', st: 'ok', note: 'Consent-first', tools: ['Supabase'], stop: 'data',
        agents: [['Data lead', 7, ['data:analyze', 'data:build-dashboard'], 'ok', 'Building the sign-up funnel report'],
          ['Dashboards', 5, ['dataviz', 'data:create-viz'], 'ok', 'Charting weekly active members'],
          ['Consent and privacy', 10, ['agentic-council:guardian-data-classification', 'product-legal:feature-risk-assessment'], 'ok', 'Checking only opted-in, anonymised data is used'],
          ['Research', 2, ['anthropic-skills:deep-research', 'nimble:market-finder'], 'ok', 'Sourcing market numbers for the deck']],
        events: [['09:00', 'Weekly report ready'], ['Yesterday', 'Funnel numbers checked']] },
      { id: 'video', name: 'Video studio', st: 'work', note: 'Coach recruitment film: shot list', tools: ['Cloudflare Stream', 'Canva'], stop: null,
        agents: [['Video lead', 8, ['video-shotcraft', 'remotion:remotion-create'], 'work', 'Writing the coach recruitment shot list'],
          ['Editor', 8, ['ffmpeg-llm:ffmpeg', 'remotion:remotion-render'], 'ok', 'Cutting the 9:16 versions'],
          ['Motion', 5, ['anthropic-skills:motion', 'threejs-animation'], 'ok', 'Animating the end card'],
          ['Music and sound', 8, ['video-cleanup:video-cleanup'], 'work', 'Billy Bones music: licence still pending']],
        events: [['10:40', 'Shot list v1: every shot tagged CONCEPT, PROTOTYPE or LIVE'], ['Yesterday', 'Real footage list sent to the filming to-do']] }
    ];
    var ORDER = ['marketing', 'brand', 'product', 'finance', 'support', 'coaches', 'live', 'legal', 'security', 'data', 'video'];
    var OTOOL_NOTE = 'Not connected yet';
    function desk(id) { for (var i = 0; i < DESKS.length; i++) if (DESKS[i].id === id) return DESKS[i]; return null; }
    function officeRed() { return DESKS.filter(function (d) { return d.st === 'red'; }).length; }
    function oagents(d) { return d.agents.map(function (a, i) { return { id: d.id + '-' + i, role: a[0], team: a[1], skills: a[2], st: a[3], doing: a[4], lead: i === 0 }; }); }
    function oagent(id) { var d = desk(id.split('-')[0]); if (!d) return null; var a = oagents(d)[+id.split('-')[1]]; return a ? { d: d, a: a } : null; }
    function ost(s) { return '<span class="ost ' + s + '"><i aria-hidden="true"></i>' + OST[s] + '</span>'; }
    function obub(m) { return '<li class="bub' + (m.me ? ' me' : '') + '">' + esc(m.t) + (m.s ? '<span class="sample">Demo reply · nothing was done</span>' : '') + '</li>'; }
    function oload(fn) { if (!window.WebGLRenderingContext) return; import('/preview/nsko-181p-188e1b5c/vendor/office3d.js').then(fn).catch(function () {}); }

    function officeHub() {
      var red = officeRed(), work = DESKS.filter(function (d) { return d.st === 'work'; }).length;
      return head('The office', 'Every NSKO desk on one map. White is fine, blue is working, red needs you. Click a desk to go in. Red comes from health checks: payments, reports, errors and builds.') + DEMO +
        '<div class="ofc"><div class="ofc-stage hub"><canvas id="ofc-hub" role="img" aria-label="Map of the 12 NSKO desks around the shared brain. ' + red + ' need you."></canvas></div>' +
        '<aside class="ofc-card sm" aria-label="Office summary"><p class="tag mute">Your whole team</p><p class="ofc-big">' + DESKS.length + ' desks</p>' +
        '<ul class="ofc-sum"><li>' + ost('red') + '<b>' + red + '</b></li><li>' + ost('work') + '<b>' + work + '</b></li><li>' + ost('ok') + '<b>' + (DESKS.length - red - work) + '</b></li></ul>' +
        '<p class="fine">Every light here is demo.</p></aside></div>' +
        sec('ofl', 'All desks', '<span class="sample">Demo status</span>', '<ul class="ofc-list">' + ORDER.map(function (id) { var d = desk(id);
          return '<li><a href="#admin/office/' + d.id + '" class="' + d.st + '"><span class="grow"><b>' + esc(d.name) + '</b><span class="fine">' + esc(d.note) + ' · ' + d.agents.length + ' agents</span></span>' + ost(d.st) + '</a></li>'; }).join('') + '</ul>') +
        '<section class="panel ofc-flag" aria-labelledby="h-hf"><div class="sh"><h2 class="h2" id="h-hf">The old Heart</h2>' +
        '<button type="button" class="sw end" role="switch" aria-checked="' + !!S.flags.heart + '" data-act="heartflag" aria-label="Show the Heart tab"><i></i><span>' + (S.flags.heart ? 'Shown' : 'Hidden') + '</span></button></div>' +
        '<p class="soft">The Office replaces the Heart. It is kept behind this switch so you can still open it.</p></section>';
    }
    function officeRoom(d) {
      var ag = oagents(d), lead = ag[0], log = S.office.desk[d.id] || [], stop = d.stop ? STOPS.filter(function (s) { return s[0] === d.stop; })[0] : null;
      var bad = ag.filter(function (a) { return a.st === 'red'; });
      return '<nav class="crumb" aria-label="Breadcrumb"><a href="#admin/office">' + ic('office') + 'Office</a><span aria-hidden="true">/</span><span aria-current="page">' + esc(d.name) + '</span></nav>' +
        head(esc(d.name), 'A lead and ' + (ag.length - 1) + ' specialists. Click a worker to open that agent.') + DEMO +
        '<div class="ofc"><div class="ofc-stage room"><canvas id="ofc-room" role="img" aria-label="The ' + esc(d.name) + ' room with ' + ag.length + ' desks' + (bad.length ? '. One desk is flashing red' : '') + '"></canvas>' +
        '<a class="btn o sm ofc-back" href="#admin/office">' + ic('back') + 'Back to hub</a></div>' +
        '<aside class="ofc-card" aria-label="' + esc(d.name) + ' desk"><p class="tag mute">Department</p><p class="ofc-big">' + esc(d.name) + '</p>' +
        '<dl class="ofc-dl"><div><dt>Lead</dt><dd>' + esc(lead.role) + '</dd></div><div><dt>Agents</dt><dd>' + ag.length + '</dd></div><div><dt>Status</dt><dd>' + ost(d.st) + '</dd></div></dl>' +
        '<p class="fine">' + esc(d.note) + ' · demo</p></aside></div>' +
        '<ul class="ofc-strip" aria-label="Agents at this desk">' + ag.map(function (a) {
          return '<li><button type="button" class="' + a.st + '" data-act="oagent" data-id="' + a.id + '" aria-haspopup="dialog"><span class="av t" aria-hidden="true">' + initials(a.role) + '</span><span class="grow"><b>' + esc(a.role) + (a.lead ? ' <span class="chip">Lead</span>' : '') + '</b><span class="fine">Team agent ' + a.team + '</span></span>' + ost(a.st) + '</button></li>'; }).join('') + '</ul>' +
        '<div class="ws">' +
        '<section class="panel" aria-labelledby="h-oc"><div class="sh"><h2 class="h2" id="h-oc">Give the ' + esc(d.name) + ' desk a task</h2><span class="sample">Demo replies</span></div>' +
          '<ol class="chatlog" id="odesk-log" role="log" aria-live="polite" aria-label="Tasks for the ' + esc(d.name) + ' desk">' + (log.length ? log.map(obub).join('') : '<li class="bub">Tell the ' + esc(lead.role.toLowerCase()) + ' what you need, in plain words.</li>') + '</ol>' +
          '<form class="composer" data-form="odesk" data-id="' + d.id + '" autocomplete="off"><label class="sr" for="odesk-in">Task for the ' + esc(d.name) + ' desk</label><input class="in" id="odesk-in" name="t" placeholder="Give the ' + esc(d.name) + ' desk a task" maxlength="300"><button type="submit" class="ib send" aria-label="Send task">' + ic('send') + '</button></form></section>' +
        '<div class="ofc-side">' +
          (stop ? '<section class="panel ofc-stop" aria-labelledby="h-os"><div class="sh"><h2 class="h2" id="h-os">Waiting for you</h2>' + ic('lock') + '</div><p class="soft"><b>' + esc(stop[1]) + '.</b> ' + esc(stop[2]) + '</p>' +
            (S.approvals[stop[0]] ? '<p class="okline">' + ic('ok') + '<span>Approved by Ernest · ' + esc(S.approvals[stop[0]]) + '</span></p>' : '<button type="button" class="btn a sm" data-act="stop" data-id="' + stop[0] + '" aria-haspopup="dialog" aria-label="Approve: ' + esc(stop[1]) + '">Approve</button>') + '</section>' : '') +
          '<section class="panel" aria-labelledby="h-oe"><div class="sh"><h2 class="h2" id="h-oe">Last events</h2><span class="chip">Demo</span></div><ul class="ofc-ev">' +
            d.events.map(function (e, i) { return '<li' + (i === 0 && d.st === 'red' ? ' class="red"' : '') + '><span class="fine t">' + esc(e[0]) + '</span><span>' + esc(e[1]) + '</span></li>'; }).join('') + '</ul>' +
            (d.id === 'support' ? '<a class="btn o sm" href="#admin/reports">Open reports</a>' : d.id === 'coaches' ? '<a class="btn o sm" href="#admin/coaches">Open coach approvals</a>' : '') + '</section>' +
          '<section class="panel" aria-labelledby="h-ot"><div class="sh"><h2 class="h2" id="h-ot">Tools this desk uses</h2></div><ul class="ofc-tools">' +
            d.tools.map(function (t) { return '<li><b>' + esc(t) + '</b><span>' + OTOOL_NOTE + '</span></li>'; }).join('') + '</ul><a class="link" href="#admin/settings">Add keys in Settings</a></section>' +
        '</div></div>';
    }
    V['admin.office'] = function (arg) { var d = arg ? desk(arg) : null; return d ? officeRoom(d) : officeHub(); };
    AFTER['admin.office'] = function () {
      var d = cur.arg ? desk(cur.arg) : null;
      oload(function (m) {
        var cv = $(d ? '#ofc-room' : '#ofc-hub'); if (!cv) return;
        if (!d) m.mountHub(cv, { desks: ORDER.map(function (id) { var x = desk(id); return { id: x.id, name: x.name, status: x.st, note: x.note, statusText: OST[x.st] }; }), onOpen: function (id) { go('admin/office/' + id); }, inset: oinset });
        else m.mountRoom(cv, { tint: m.TINTS[ORDER.indexOf(d.id) % m.TINTS.length], workers: oagents(d).map(function (a) { return { id: a.id, role: a.role, lead: a.lead, status: a.st, statusText: OST[a.st] }; }), onWorker: openAgent, inset: oinset });
      });
    };
    function oinset() { return window.innerWidth < 1000 ? 0 : cur.arg ? 285 : 215; }   // room for the floating summary card
    function openAgent(id) {
      var x = oagent(id); if (!x) return; var a = x.a, d = x.d, log = S.office.agent[id] || [];
      var acts = [a.doing].concat(d.events.filter(function (e) { return e[1].indexOf(a.doing) !== 0; }).slice(0, 2).map(function (e) { return e[1] + ' (' + e[0] + ')'; }));
      dlg({ title: a.role, cls: 'agentp', html:
        '<p class="soft">' + esc(d.name) + ' desk · team agent ' + a.team + (a.lead ? ' · desk lead' : '') + '</p>' +
        '<div class="ofc-ast">' + ost(a.st) + '<span class="chip">Demo</span></div>' +
        '<h3 class="h3">Last actions</h3><ul class="ofc-ev">' + acts.map(function (t) { return '<li><span>' + esc(t) + '</span></li>'; }).join('') + '</ul>' +
        '<h3 class="h3">Skills</h3><ul class="ofc-skills">' + a.skills.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' +
        '<h3 class="h3">Chat with this agent</h3>' +
        '<ol class="chatlog" id="oagent-log" role="log" aria-live="polite" aria-label="Chat with ' + esc(a.role) + '">' + (log.length ? log.map(obub).join('') : '<li class="bub">Ask the ' + esc(a.role.toLowerCase()) + ' anything about its work.</li>') + '</ol>' +
        '<form class="composer" data-form="oagent" data-id="' + id + '" autocomplete="off"><label class="sr" for="oagent-in">Message to ' + esc(a.role) + '</label><input class="in" id="oagent-in" name="t" placeholder="Message the ' + esc(a.role.toLowerCase()) + '" maxlength="300"><button type="submit" class="ib send" aria-label="Send message">' + ic('send') + '</button></form>' +
        '<p class="fine">Demo reply in this preview. The real agent runs through the Claude Agent SDK once keys are added.</p>' });
    }
    function ochat(f, store, logSel, who) {
      var t = f.t.value.trim(), id = f.getAttribute('data-id'); if (!t) { toast('Type a message first'); f.t.focus(); return; }
      var list = store[id] || (store[id] = []), a = { me: 1, t: t }, b = { s: 1, t: who + ': got it. In the live build I would start on this and report back here. This preview is a demo, so nothing was done and nothing was sent.' };
      list.push(a); save(); f.t.value = '';
      var log = $(logSel); if (list.length === 1) log.innerHTML = ''; log.insertAdjacentHTML('beforeend', obub(a));
      setTimeout(function () { list.push(b); save(); var l = $(logSel); if (l) { l.insertAdjacentHTML('beforeend', obub(b)); l.lastChild.scrollIntoView({ block: 'nearest' }); } }, 600);
    }

    /* ---------- barcode scan: real lookup against Open Food Facts (free, no key) ---------- */
    var bc = null;
    function openBarcode() {
      var canCam = 'BarcodeDetector' in window && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
      var stream0 = null, raf = 0, found = null, alive = true;
      var d = dlg({ title: 'Scan a barcode', cls: 'bar', onclose: function () { alive = false; stopCam(); bc = null; }, html:
        '<p class="soft">Type the number under the barcode' + (canCam ? ', or point your camera at it' : '') + '. Free for every member.</p>' +
        (canCam ? '<div class="barcam" hidden><video playsinline muted aria-label="Camera view for the barcode"></video><span class="scan-line"></span></div><div><button type="button" class="btn o sm" data-act="barcam">' + ic('camera') + '<span>Use camera</span></button></div>' : '') +
        '<form class="form" data-form="barcode" novalidate><label for="bar-in">Barcode number<input id="bar-in" name="code" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="5000112637922"></label>' +
        '<p class="msg err" role="alert"></p><div><button type="submit" class="btn w">Look up</button></div></form>' +
        '<div class="barres" id="bar-res" aria-live="polite"></div>' +
        '<p class="fine credit">Data: <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</a>, an open database made by volunteers. Check the pack if a number looks wrong.</p>' });
      var form = $('form', d), res = $('#bar-res', d), input = $('#bar-in', d);
      function stopCam() {
        if (raf) { clearTimeout(raf); raf = 0; }
        if (stream0) { stream0.getTracks().forEach(function (t) { t.stop(); }); stream0 = null; }
        var w = $('.barcam', d), b = $('[data-act=barcam] span', d); if (w) w.hidden = true; if (b) b.textContent = 'Use camera';
      }
      function cam() {
        if (stream0) { stopCam(); return; }
        var det; try { det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] }); } catch (e) { fmsg(form, 'This browser can\'t read barcodes with the camera. Type the number instead.'); return; }
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (st) {
          if (!alive) { st.getTracks().forEach(function (t) { t.stop(); }); return; }
          stream0 = st; var w = $('.barcam', d), v = $('video', w); w.hidden = false; v.srcObject = st; v.play().catch(function () {});
          $('[data-act=barcam] span', d).textContent = 'Stop camera'; fmsg(form, '');
          (function loop() {
            if (!stream0) return;
            det.detect(v).then(function (codes) {
              if (!stream0) return;
              if (codes && codes.length && /^\d{8,14}$/.test(codes[0].rawValue)) { input.value = codes[0].rawValue; stopCam(); lookup(input.value); }
              else raf = setTimeout(loop, 250);
            }).catch(function () { raf = setTimeout(loop, 500); });
          })();
        }).catch(function () { fmsg(form, 'We couldn\'t open the camera. Allow camera access, or type the number instead.'); });
      }
      function num(v) { v = Number(v); return isFinite(v) ? v : null; }
      function show1(v, unit) { return v == null ? 'Not listed' : (Math.round(v * 10) / 10) + ' ' + unit; }
      function lookup(code) {
        code = String(code || '').replace(/[\s-]/g, ''); found = null;
        if (!/^\d{8,14}$/.test(code)) { fmsg(form, 'Enter the 8 to 14 digits printed under the barcode.'); input.focus(); return; }
        fmsg(form, ''); res.innerHTML = '<p class="soft barload"><span class="dot" aria-hidden="true"></span> Looking up ' + esc(code) + '</p>';
        var btn = $('button[type=submit]', form); btn.disabled = true;
        fetch('https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(code) + '.json?fields=product_name,brands,nutriments,serving_size,image_front_small_url')
          .then(function (r) {
            if (r.status === 404) return { status: 0 };
            if (!r.ok) throw new Error('http ' + r.status);
            return r.json();
          }).then(function (j) {
            if (!alive) return; btn.disabled = false;
            var p = j && j.product;
            if (!j || j.status === 0 || !p || !(p.product_name || p.nutriments)) {
              res.innerHTML = '<div class="barmsg"><p class="h3">We couldn\'t find that barcode</p><p class="soft">' + esc(code) + ' isn\'t in Open Food Facts yet. Check the number and try again, or use Scan a meal instead.</p></div>'; input.focus(); input.select(); return;
            }
            var n = p.nutriments || {}, kcal = num(n['energy-kcal_100g']);
            if (kcal == null && num(n.energy_100g) != null) kcal = num(n.energy_100g) / 4.184;
            var name = String(p.product_name || 'Unnamed product').slice(0, 80), brand = String(p.brands || '').split(',')[0].trim().slice(0, 60);
            var img0 = /^https:\/\//.test(p.image_front_small_url || '') ? p.image_front_small_url : '';
            found = { name: name, brand: brand, kcal: kcal };
            var rows = [['Energy', kcal == null ? 'Not listed' : Math.round(kcal) + ' kcal'], ['Protein', show1(num(n.proteins_100g), 'g')], ['Carbs', show1(num(n.carbohydrates_100g), 'g')], ['Fat', show1(num(n.fat_100g), 'g')]];
            res.innerHTML = '<div class="barprod"><div class="bp-h">' + (img0 ? '<img src="' + esc(img0) + '" alt="" width="64" height="64" referrerpolicy="no-referrer">' : '') +
              '<div><p class="h3" id="bar-name">' + esc(name) + '</p><p class="fine">' + (brand ? esc(brand) + ' · ' : '') + 'barcode ' + esc(code) + (p.serving_size ? ' · serving ' + esc(String(p.serving_size).slice(0, 30)) : '') + '</p></div></div>' +
              '<p class="tag mute">Per 100 g or 100 ml</p><dl class="nut">' + rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('') + '</dl>' +
              (kcal == null ? '<p class="soft">This product has no calorie figure listed, so it can\'t be logged.</p>'
                : '<div class="barlog"><label for="bar-g">How much did you have?<span class="amt"><input class="in" id="bar-g" inputmode="decimal" value="100" maxlength="5" autocomplete="off"><span>g or ml</span></span></label><button type="button" class="btn a" data-act="barlog">Log it</button></div>') + '</div>';
            var pic = $('.bp-h img', res); if (pic) pic.addEventListener('error', function () { pic.remove(); });
          }).catch(function () {
            if (!alive) return; btn.disabled = false;
            res.innerHTML = '<div class="barmsg"><p class="h3">We couldn\'t reach Open Food Facts</p><p class="soft">Check your internet connection and try again. Nothing was logged.</p><div><button type="button" class="btn o sm" data-act="barretry">Try again</button></div></div>';
          });
      }
      function log() {
        if (!found || found.kcal == null) return;
        var gi = $('#bar-g', d), g = parseFloat(String(gi.value).replace(',', '.'));
        if (!(g > 0) || g > 5000) { fmsg(form, 'Enter how much you had in grams or millilitres, for example 330.'); gi.focus(); return; }
        var k = Math.round(found.kcal * g / 100);
        S.meals = (S.meals || []).concat([{ name: found.name, sub: (found.brand ? found.brand + ' · ' : '') + (Math.round(g * 10) / 10) + ' g · barcode', kcal: k }]); save();
        closeTop(); refresh(); toast('Logged to today · ' + k + ' kcal');
      }
      bc = { cam: cam, log: log, lookup: lookup, retry: function () { lookup(input.value); } };
      input.focus();
    }

    /* ---------- live viewer ---------- */
    function openLive(id) {
      var s = stream(id), base = cur.role + '/' + cur.tab;
      if (!s) { toast('That stream has ended.'); go(base); return; }
      var c = coach(s.c), obs = cur.role === 'admin', mine = (S.chat[id] || []), hearted = !!S.hearts[id];
      var html = '<div class="lv"><div class="lv-vid vid">' + vid(s.m) + '</div><div class="lv-side">' +
        '<div class="lv-top"><div class="t"><div class="rowx"><span class="pill live"><i></i>Live</span><span class="pill">' + s.viewers + ' watching<span class="sample"> · sample</span></span></div>' +
        '<h2 id="%ID%">' + esc(s.title) + '</h2><p class="by">' + cname(c) + '</p></div>' +
        '<button type="button" class="ib" data-act="close" aria-label="Leave the live session">' + ic('x') + '</button></div>' +
        (obs ? '<div class="lv-safe"><span class="pill">Observing as admin</span><button type="button" class="btn end sm" data-act="endstream" data-id="' + id + '">End stream</button></div>'
          : '<div class="lv-safe"><button type="button" class="btn o sm" data-act="report" data-what="Live chat" data-c="' + c.id + '" data-target="' + esc(s.title + ' · ' + c.name) + '">' + ic('flag') + 'Report</button>' +
            '<button type="button" class="btn o sm" data-act="block" data-id="' + c.id + '">' + ic('block') + 'Block</button><button type="button" class="btn a sm" data-act="tip" aria-haspopup="dialog">Tip</button></div>') +
        '<ol class="lchat" id="lv-chat" aria-label="Comments, sample">' + CHAT.slice(0, 3).map(chatLi).join('') + mine.map(function (t) { return chatLi(['You', t]); }).join('') + '</ol>' +
        (obs ? '<p class="fine">Viewers and the coach can\'t see that you are here.</p>'
          : '<form class="composer" data-form="comment" data-id="' + id + '" autocomplete="off"><label class="sr" for="lv-in">Add a comment</label><input class="in" id="lv-in" name="t" placeholder="Add a comment" maxlength="140">' +
            '<button type="submit" class="ib send" aria-label="Send comment">' + ic('send') + '</button>' +
            '<button type="button" class="like" data-act="heart" data-id="' + id + '" aria-pressed="' + hearted + '" aria-label="Send a heart">' + ic('heart') + '</button></form>') +
        '</div></div>';
      var n = 3, timer = setInterval(function () { var ol = $('#lv-chat'); if (ol) addChat(ol, CHAT[n++ % CHAT.length]); }, 3400);
      var d = dlg({ cls: 'full', bare: true, html: html, onclose: function () {
        clearInterval(timer); viewer = null;
        if (parse().tab === 'watch') go(base);
      } });
      viewer = { id: id, d: d };
      var ol = $('#lv-chat', d); ol.scrollTop = ol.scrollHeight;
    }
    function openReport(what, target, cid) {
      dlg({ title: 'Report', html: '<form class="form" data-form="report" data-what="' + esc(what) + '" data-target="' + esc(target) + '" data-c="' + esc(cid || '') + '"><p class="soft">' + esc(target) + '</p>' +
        '<fieldset class="opts"><legend class="lab" style="margin-bottom:8px">What is wrong?</legend>' + REASONS.map(function (r) { return '<label><input type="radio" name="reason" value="' + r + '">' + r + '</label>'; }).join('') + '</fieldset>' +
        '<p class="msg err" role="alert"></p><div class="acts"><button type="button" class="btn o" data-act="close">Cancel</button><button type="submit" class="btn w">Send report</button></div>' +
        '<p class="fine">The person you report is not told who reported them.</p></form>' });
    }
    function endStream(id) {
      S.streams = S.streams.filter(function (s) { return s.id !== id; });
      if (id === 'mine') S.coachLive = null;
      save();
    }

    /* ====================== NSKO 1.8 preview screens (demo data only, every screen tagged Demo) ====================== */
    // sample routes around War Memorial Park, Basingstoke. Distances are measured from the route itself.
    function loopRoute(lat, lng, rx, ry, n, wob, rot) {
      var out = [], kx = 1 / (111320 * Math.cos(lat * Math.PI / 180)), ky = 1 / 110540;
      for (var i = 0; i <= n; i++) {
        var t = i / n * Math.PI * 2, x = rx * Math.cos(t) + wob * Math.sin(3 * t), y = ry * Math.sin(t) + wob * .6 * Math.cos(2 * t), c = Math.cos(rot || 0), s = Math.sin(rot || 0);
        out.push([+(lat + (x * s + y * c) * ky).toFixed(6), +(lng + (x * c - y * s) * kx).toFixed(6)]);
      }
      return out;
    }
    function routeLen(r) { var m = 0; for (var i = 1; i < r.length; i++) m += N.trim ? havM(r[i - 1], r[i]) : 0; return m; }
    function havM(a, b) { var R = 6371000, q = Math.PI / 180, x = Math.sin((b[0] - a[0]) * q / 2), y = Math.sin((b[1] - a[1]) * q / 2), h = x * x + Math.cos(a[0] * q) * Math.cos(b[0] * q) * y * y; return 2 * R * Math.asin(Math.sqrt(h)); }
    function daysAgo(n, h) { var d = new Date(); d.setDate(d.getDate() - n); d.setHours(h || 7, 12, 0, 0); return d.toISOString(); }
    function lastWeek(dow, h) { var d = N.weekRange(-1)[0]; d.setDate(d.getDate() + dow); d.setHours(h || 7, 30, 0, 0); return d.toISOString(); }
    function mkAct(id, sport, when, route, secPerKm, hr, extra) {
      var m = route ? Math.round(routeLen(route)) : 0, km = m / 1000, a = { id: id, sport: sport, started_at: when, route: route, distance_m: m, duration_s: Math.round(km * secPerKm) || 2700 };
      if (route && sport === 'run') { a.splits = []; for (var i = 0; i < Math.floor(km); i++) a.splits.push(Math.round(secPerKm + 9 * Math.sin(i * 1.7) - (i > km - 2 ? 6 : 0))); }
      if (hr) { a.avg_hr = hr[0]; a.max_hr = hr[1]; a.zones = [300, Math.round(a.duration_s * .3), Math.round(a.duration_s * .4), Math.round(a.duration_s * .2), 60]; }
      a.elev_gain_m = route ? Math.round(km * 9) : null; a.kcal = Math.round(a.duration_s / 60 * (sport === 'ride' ? 10 : sport === 'gym' ? 7 : 11));
      for (var k in (extra || {})) a[k] = extra[k];
      return a;
    }
    var BAS = [51.2617, -1.0849];
    var ACTS = [
      mkAct('a1', 'run', daysAgo(1, 7), loopRoute(BAS[0], BAS[1], 820, 560, 420, 120, .3), 318, [152, 174], { title: 'Morning run' }),
      mkAct('a2', 'ride', daysAgo(3, 8), loopRoute(BAS[0] + .01, BAS[1] - .02, 3600, 2500, 700, 600, .8), 128, [138, 166], { title: 'Saturday ride' }),
      mkAct('a3', 'walk', daysAgo(0, 12), loopRoute(BAS[0] - .004, BAS[1] + .006, 420, 300, 220, 50, 1.2), 690, null, { title: 'Lunch walk' }),
      mkAct('a4', 'run', lastWeek(1, 7), loopRoute(BAS[0], BAS[1], 1300, 900, 520, 160, .1), 329, [149, 171], { title: '10K race', race: true, finish_s: 0 }),
      mkAct('a5', 'gym', lastWeek(3, 18), null, 0, [118, 151], { title: 'Strength session', duration_s: 2880 }),
      mkAct('a6', 'hike', lastWeek(5, 10), loopRoute(BAS[0] + .03, BAS[1] + .03, 2100, 1500, 500, 300, .5), 760, null, { title: 'Hike' })
    ];
    ACTS[3].finish_s = ACTS[3].duration_s;
    function act(id) { return ACTS.filter(function (a) { return a.id === id; })[0]; }
    function streakDays() { return ACTS.map(function (a) { return a.started_at; }).concat([daysAgo(0), daysAgo(1), daysAgo(2), daysAgo(4), daysAgo(5)]); }
    var CREW = [['Priya S.', 1420], ['Tom W.', 1365], ['Jordan P.', 1290], ['Leah M.', 1105], ['Chris A.', 980]];
    var CHALS = [{ id: 'c1', title: '100 km in November', desc: 'Run, ride, walk or hike', ends: '30 Nov' }, { id: 'c2', title: '3 live classes this week', desc: 'Any coach, any class', ends: 'Sunday' }];
    function demoPosts() {
      var out = POSTS.filter(function (p) { return S.follows[p.c] && !isBlocked(p.c); }).map(function (p) {
        var c = coach(p.c); return { id: p.id, src: 'coach', by: c.name, verified: true, sport: c.tag, when: p.when, loop: p.m, text: p.t, likes: p.likes + (S.likes[p.id] ? 1 : 0), liked: !!S.likes[p.id], comments: (S.cmts[p.id] || []).length, href: '#' + cur.role + '/preview/nsko-181p-188e1b5c/coaches/' + c.id };
      });
      out.splice(1, 0, { id: 'rp1', src: 'coach', by: 'Paige-Jaye', verified: true, sport: 'Classes', when: '3 hours ago', loop: 'group', text: 'Workout: 4 rounds. 12 squats, 10 push-ups, 30 s plank.', likes: 41, repostBy: 'Zara', comments: 0 });
      S.wins.forEach(function (w, i) { out.push({ id: 'w' + i, src: 'family', by: w.who, when: w.when, text: w.t, likes: S.likes['w' + i] ? 1 : 0, liked: !!S.likes['w' + i], comments: (S.cmts['w' + i] || []).length }); });
      out.push({ id: 'fa1', src: 'family', by: 'Tunde', when: 'Yesterday', text: 'Easy 5 before work.', act: ACTS[0], likes: 2, comments: 0 });
      (S.reposts || []).forEach(function (r) { out.unshift(r); });
      return out;
    }
    function demoCoachStage(c, own) {
      var ig = (c.ig || []).map(function (x, i) { return { img: '/preview/nsko-181p-188e1b5c/media/paige/' + x[0] + '.webp', alt: 'Post by ' + c.name, title: ['Glutes and core', 'Step class', 'Form check', 'Leg day', 'Circuit', 'Warm-up'][i % 6], when: ['Today', '2 days ago', '4 days ago', '1 week ago'][i % 4] }; });
      var g = c.g.map(function (m, i) { return { loop: m, title: c.tag + ' ' + (i + 1), when: ['Today', '3 days ago', '1 week ago'][i % 3] }; });
      var src = ig.length ? ig : g;
      return { id: c.id, name: c.name, sport: c.tag, place: c.place, verified: true, founding: !!S.founding[c.id], lifetime: !!S.lifetime, bio: bioOf(c), heroLoop: c.id === 'paige' ? 'class' : c.m, heroLabel: c.id === 'paige' ? 'Last live: step class' : 'Latest video',
        following: !!S.follows[c.id], url: location.origin + '/preview/nsko-181p-188e1b5c/coaches/', services: c.services.map(function (s) { return { name: s[0], price: s[1] }; }), hours: 'Mon to Fri 07:00 to 20:00, Sat 09:00 to 13:00',
        chapters: { training: src.slice(0, 5), tips: g.slice(0, 3), lives: [{ loop: 'class', title: 'Step class replay', when: 'Thursday' }, { loop: 'group', title: 'Circuit replay', when: 'Last week' }], results: src.slice(5, 9) },
        products: c.id === 'paige' ? S.products18 : [{ id: c.id + '1', name: c.tag + ' starter plan', kind: 'plan', price: 19 }, { id: c.id + '2', name: '4-week ' + c.tag.toLowerCase() + ' videos', kind: 'video', price: 29 }] };
    }
    var DM18 = '<span class="demo-badge">Demo</span>';
    V['member.feed'] = function () {
      return N.feedView(demoPosts(), { filter: S.feedF || 'all', demo: true, hasFamily: cur.role === 'family' || true, findCoaches: '<a class="btn o sm" href="#' + cur.role + '/preview/nsko-181p-188e1b5c/coaches">Find coaches</a>',
        familyForm: (S.feedF === 'family' ? '<form class="form" data-form="win" style="max-width:560px"><label for="win-in">Share a win with your family<input id="win-in" name="t" maxlength="160" placeholder="A new personal best, a finished plan"></label><p class="msg err" role="alert"></p><div><button type="submit" class="btn w sm">Post</button></div></form>' : '') }) +
        (S.blocked.length ? '<p class="fine">You have blocked ' + S.blocked.map(function (id) { return esc(coach(id).name); }).join(', ') + '. <button type="button" class="link" data-act="unblock">Unblock</button></p>' : '');
    };
    V['member.crew'] = function () {
      var you = me().first, b = CREW.slice(0, 3).map(function (r) { return { name: r[0], min: r[1] }; }).concat([{ name: you, min: 1180, me: 1 }]).concat(CREW.slice(3).map(function (r) { return { name: r[0], min: r[1] }; }));
      return N.crewView({ board: b, challenges: CHALS.map(function (c) { return { id: c.id, title: c.title, desc: c.desc, ends: c.ends, joined: !!S.chal[c.id], p: c.id === 'c1' ? .62 : .33 }; }), badges: N.badges(ACTS, 2) }, { demo: true });
    };
    V['member.activity'] = function (arg) {
      var base = '#' + cur.role + '/activity';
      return arg ? N.summaryView(act(arg), { base: base, demo: true }) : N.historyView(ACTS, { base: base, demo: true, canStart: false });
    };
    AFTER['member.activity'] = function () { if (cur.arg && act(cur.arg)) N.mountMap(act(cur.arg), { mapkitToken: null, toast: toast }); };
    V['coach.activity'] = V['member.activity']; AFTER['coach.activity'] = AFTER['member.activity'];
    V['member.messages'] = function (arg) {
      var wide = window.matchMedia('(min-width:900px)').matches, th = null;
      S.mthreads.forEach(function (t) { if (t.id === arg) th = t; });
      if (!th && wide) th = S.mthreads[0];
      return head('Messages', 'Talk to coaches you follow or have booked.') + DM18 +
        '<div class="msgs' + (th ? ' has' : '') + '"><ul class="threads" aria-label="Conversations">' + S.mthreads.map(function (t) {
          var last = t.msgs[t.msgs.length - 1];
          return '<li><a href="#' + cur.role + '/messages/' + t.id + '"' + (th && th.id === t.id ? ' aria-current="true"' : '') + '>' + avt(t.who) + '<span class="grow"><span class="nm" style="display:block;font-weight:600">' + esc(t.who) + '</span><span class="sub" style="display:block">' + (last.me ? 'You: ' : '') + esc(last.t) + '</span></span></a></li>';
        }).join('') + '</ul>' +
        '<section class="thread" aria-label="' + (th ? 'Conversation with ' + esc(th.who) : 'Conversation') + '">' + (th ?
          '<a class="link backl" href="#' + cur.role + '/messages">' + ic('back') + 'All messages</a><div class="rowx"><h2 class="h2">' + esc(th.who) + '</h2><button type="button" class="btn o sm" data-act="report" data-what="Message" data-c="' + th.c + '" data-target="Messages from ' + esc(th.who) + '">' + ic('flag') + 'Report</button><button type="button" class="btn o sm" data-act="block" data-id="' + th.c + '">' + ic('block') + 'Block</button></div>' +
          '<ol class="chatlog" id="msg-log" role="log" aria-live="polite">' + th.msgs.map(bubble).join('') + '</ol>' +
          '<form class="composer" data-form="mmessage" data-id="' + th.id + '" autocomplete="off"><label class="sr" for="msg-in">Message to ' + esc(th.who) + '</label><input class="in" id="msg-in" name="t" placeholder="Write a message" maxlength="300"><button type="submit" class="ib send" aria-label="Send">' + ic('send') + '</button></form>' : '') +
        '</section></div>';
    };
    V['coach.profile'] = function () {
      return N.stageView(demoCoachStage(coach('paige'), true), { own: true, preview: !!S.previewMe, demo: true, base: '#coach' }) +
        (S.previewMe ? '' : sec('bio', 'Edit your bio', '', '<form class="form" data-form="bio"><label for="bio-in">Bio<textarea id="bio-in" name="bio" maxlength="200">' + esc(S.bio) + '</textarea></label><p class="msg err" role="alert"></p><div><button type="submit" class="btn w sm">Save bio</button></div></form>'));
    };
    V['coach.store'] = function () { return N.storeEditor(S.products18, { demo: true }); };
    V['coach.workouts'] = function () { return N.workoutsView(S.workouts, { demo: true }); };
    V['coach.clients'] = function () {
      var cl = [{ id: 't1', name: 'Ashleigh', plan: '8-week glutes, legs and core', next: 'Thursday 18:30', shares: true, acts: ACTS.slice(0, 3) }, { id: 't2', name: 'Nadia Okafor', plan: 'Family sessions', next: 'Saturday 10:00', shares: false }, { id: 't3', name: 'Jordan P.', plan: '1 to 1 PT', shares: true, acts: [] }];
      return N.clientsView(cl, { demo: true, base: '#coach', actBase: '#coach/activity' }).replace(/#coach\/activity\/t\d\//g, '#coach/activity/');
    };
    V['coach.plan'] = function () { return N.earningsView({ week: 312.5, bookings: 9, plan: S.lifetime ? 'free' : 'free', lifetime: !!S.lifetime }, { demo: true, canBuyPro: false }); };
    V['coach.live'] = function () {
      var L = S.coachLive;
      return N.liveView({ enabled: true, on: !!L, title: L ? L.title : '', viewers: L ? L.viewers : 0, preview: vid('class') }, { demo: true }) + '<p class="fine">Demo: in the live portal Go live only shows once NSKO\'s video service is connected. Live classes are free to watch; there are no tips in 1.8.</p>';
    };
    AFTER['coach.live'] = function () {};
    V['admin.inbox'] = function () {
      var items = S.reports.map(function (r) { return { id: r.id, type: 'report', from: r.who, when: r.when, t: r.what + ': ' + r.target + ' · ' + r.reason, full: r.who + ' reported ' + r.what.toLowerCase() + ' (' + r.target + ') for: ' + r.reason + '.' }; })
        .concat(S.apps18.filter(function (a) { return a.status === 'pending'; }).map(function (a) { return { id: a.id, type: 'application', from: a.name, when: a.when, t: a.sports.join(', ') + ' · ' + a.town, full: a.name + ' applied to coach ' + a.sports.join(', ') + ' in ' + a.town + '. Qualifications: ' + a.quals.join(', ') + '. Insurance declared.' }; }))
        .concat(INBOX.filter(function (m) { return m.type !== 'Coach application'; }).map(function (m, i) { return { id: 'i' + i, type: m.type === 'NSKO chat' ? 'help' : 'contact', from: m.from, when: m.when, t: m.t, full: m.full }; }).filter(function (m) { return !S.inbDone[m.id]; }));
      return N.inboxView(items, { filter: S.inboxF || 'all', demo: true, base: '#admin' });
    };
    V['admin.coaches'] = function () {
      var okApps = S.apps18.filter(function (a) { return a.status === 'approved'; });
      var coaches = COACHES.map(function (c, i) { return { id: c.id, name: c.name, sport: c.tag, verified: S.ver[c.id] !== 0, founding: !!S.founding[c.id], signups: [17, 4, 2, 6, 3][i] || 0, active: i < 3, invite: location.origin + '/join?c=' + c.id }; })
        .concat(okApps.map(function (a) { return { id: a.id, name: a.name, sport: a.sports[0], verified: S.ver[a.id] === 1, founding: !!S.founding[a.id], signups: 0, invite: location.origin + '/join?c=' + a.id }; }));
      return N.adminCoachesView({ apps: S.apps18, coaches: coaches, active: 3 }, { demo: true });
    };
    var oldSettings = V['admin.settings'];
    V['admin.settings'] = function () { return oldSettings().replace('<p class="sample" id="key-n">', N.coachCodeView({ code: S.cc.code, on: S.cc.on, used: S.cc.used }, { demo: true }) + '<p class="sample" id="key-n">'); };
    function seed18() {
      if (S.v18) return; S.v18 = 1;
      S.cmts = {}; S.reposts = []; S.chal = { c1: 1 }; S.feedF = 'all'; S.inboxF = 'all'; S.inbDone = {}; S.ver = {}; S.lifetime = 0; S.previewMe = 0;
      S.mthreads = [{ id: 'm1', c: 'paige', who: 'Paige-Jaye', msgs: [{ me: 1, t: 'Could we move Thursday to 19:00?' }, { t: 'Yes, 19:00 works. See you then.' }] }, { id: 'm2', c: 'sofia', who: 'Sofia Lindqvist', msgs: [{ t: 'Nice run on Tuesday. Keep the first km easy next time.' }] }];
      S.products18 = [{ id: 'pr1', name: '8-week glutes, legs and core plan', kind: 'plan', price: 39, sold: 12 }, { id: 'pr2', name: 'Step basics video course', kind: 'video', price: 24, sold: 8 }, { id: 'pr3', name: 'Home workout PDF guide', kind: 'pdf', price: 9, sold: 21 }, { id: 'pr4', name: '5 x 1 to 1 session pack', kind: 'pack', price: 160, sold: 2 }];
      S.workouts = [{ title: 'Glutes, legs and core: 4 rounds', chapterLabel: 'Training', when: 'Today', reposts: 3 }, { title: 'Push through your heels', chapterLabel: 'Tips', when: '3 days ago' }];
      S.apps18 = [{ id: 'ap1', name: 'Jonah Price', sports: ['Boxing fitness'], town: 'Basingstoke', quals: ['Level 3 Personal Trainer'], qual_detail: 'Active IQ, 2019', insured: true, status: 'pending', when: 'Today, 09:05' },
        { id: 'ap2', name: 'Imani Clarke', sports: ['Pilates and yoga'], town: 'Reading', quals: ['Level 3 Personal Trainer', 'Group exercise or class instructor'], qual_detail: 'YMCA Awards, 2021', insured: true, status: 'pending', when: '2 days ago', code_ok: true }];
      S.cc = { code: 'NSKOCOACH', on: 1, used: [{ name: 'Imani Clarke', when: '2 days ago' }] };
    }
    seed18(); save();
    var A18 = {
      feedfilter: function (el) { S.feedF = el.getAttribute('data-f'); save(); refresh(); },
      like18: function (el) { var id = el.getAttribute('data-id'); S.likes[id] = !S.likes[id]; save(); refresh(); },
      comment18: function (el) {
        var id = el.getAttribute('data-id'), list = S.cmts[id] || [];
        dlg({ title: 'Comments', html: (list.length ? '<ul class="list">' + list.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '<p class="fine">No comments yet.</p>') +
          '<form class="form" data-form="cmt18" data-id="' + esc(id) + '"><label for="cmt-in">Your comment<input id="cmt-in" name="t" maxlength="200" required></label><p class="msg err" role="alert"></p><div class="acts"><button type="button" class="btn o" data-act="close">Cancel</button><button type="submit" class="btn w">Post comment</button></div><p class="fine">Demo: comments stay in this preview.</p></form>' });
      },
      repost18: function (el) { var p = demoPosts().filter(function (x) { return x.id === el.getAttribute('data-id'); })[0]; if (p) dlg({ title: 'Repost', html: N.repostDialog(p, true) }); },
      share18: function (el) { dlg({ title: 'Share', html: N.shareGrid(location.origin + '/preview/nsko-181p-188e1b5c/coaches/', 'A workout on NSKO') }); },
      socto: function (el) { N.socialTo(el, toast); },
      postmenu18: function (el) {
        var p = demoPosts().filter(function (x) { return x.id === el.getAttribute('data-id'); })[0]; if (!p) return;
        var cid = (POSTS.filter(function (x) { return x.id === p.id; })[0] || {}).c || 'paige';
        dlg({ title: 'Post options', html: '<div class="menu"><button type="button" data-act="report" data-swap="1" data-what="Post" data-c="' + cid + '" data-target="Post by ' + esc(p.by) + '">' + ic('flag') + 'Report this post</button>' + (p.src === 'coach' ? '<button type="button" data-act="block" data-id="' + cid + '">' + ic('block') + 'Block ' + esc(p.by) + '</button>' : '') + '</div>' });
      },
      units: function (el) { N.setUnits(el.getAttribute('data-u')); refresh(); if (cur.arg && act(cur.arg)) N.mountMap(act(cur.arg), { mapkitToken: null, toast: toast }); },
      mapstyle: function (el) { N.setStyle(el.getAttribute('data-s')); },
      replay: function () { N.replay(); },
      sharecard: function () { var a = act(cur.arg); if (a) dlg({ title: 'Share card', html: N.shareCardHTML(a, true) }); },
      sctog: function (el) { N.scToggle(el); },
      scto: function (el) { N.shareTo(el.getAttribute('data-to'), toast); },
      recapshare: function () { dlg({ title: 'Share my week', html: N.shareGrid(location.origin + '/', 'My week on NSKO') }); },
      trackapp: function () { toast('Tracking runs and rides happens in the NSKO app on iPhone.'); },
      chaljoin: function (el) { var id = el.getAttribute('data-id'); S.chal[id] = S.chal[id] ? 0 : 1; save(); refresh(); toast(S.chal[id] ? 'Joined' : 'Left the challenge'); },
      previewme: function () { S.previewMe = S.previewMe ? 0 : 1; save(); refresh(); },
      shareprofile: function () { dlg({ title: 'Share my profile', html: N.shareProfileDialog({ name: 'Paige-Jaye', url: location.origin + '/preview/nsko-181p-188e1b5c/coaches/' }) }); },
      prod: function (el) { var c = coach(cur.arg) || coach('paige'), list = demoCoachStage(c).products, p = list[+el.getAttribute('data-i')]; if (p) dlg({ title: 'Store', html: N.productDialog(p, { demo: true, canBuy: false }) }); },
      editprod: function (el) { var p = S.products18[+el.getAttribute('data-i')]; if (!p) return; ask('Remove "' + p.name + '"?', 'It comes off your shelf. People who bought it keep their download.', 'Remove', function () { S.products18.splice(+el.getAttribute('data-i'), 1); save(); refresh(); toast('Removed from your shelf'); }, true); },
      vplay: function (el) { N.vplay(el); },
      appdecide: function (el) {
        var id = el.getAttribute('data-id'), to = el.getAttribute('data-to'), a = S.apps18.filter(function (x) { return x.id === id; })[0];
        ask((to === 'approved' ? 'Approve ' : 'Reject ') + a.name + '?', to === 'approved' ? 'They get their coach tabs. Give the verified tick once ID, qualifications and insurance are checked.' : 'They are told the application was not approved.', to === 'approved' ? 'Approve' : 'Reject', function () { a.status = to; save(); refresh(); toast('Demo: ' + a.name + (to === 'approved' ? ' approved' : ' rejected') + '. Nothing was sent.'); });
      },
      verify: function (el) { var id = el.getAttribute('data-id'), on = el.getAttribute('aria-checked') !== 'true'; S.ver[id] = on ? 1 : 0; save(); refresh(); },
      founding18: function (el) { var id = el.getAttribute('data-id'); if (S.founding[id]) delete S.founding[id]; else S.founding[id] = 1; save(); refresh(); },
      invitelink: function (el) { dlg({ title: 'Invite link', html: '<p class="soft">Sign-ups through this link are counted for this coach.</p><p class="h3" style="word-break:break-all">' + esc(el.getAttribute('data-url')) + '</p>' + N.shareGrid(el.getAttribute('data-url'), 'Join me on NSKO') }); },
      ccon: function () { S.cc.on = S.cc.on ? 0 : 1; save(); refresh(); toast(S.cc.on ? 'Code accepted for new coaches' : 'Code switched off for new coaches'); },
      inboxf: function (el) { S.inboxF = el.getAttribute('data-f'); save(); refresh(); },
      inbdone: function (el) { S.inbDone[el.getAttribute('data-id')] = 1; save(); refresh(); toast('Marked done'); },
      rep18: function (el) { var b = doc.createElement('button'); b.setAttribute('data-id', el.getAttribute('data-id')); b.setAttribute('data-do', el.getAttribute('data-do')); A.rep(b); },
      endlive18: function () { A.endmine(); },
      gopro: function () { toast('Demo: nothing is charged'); }
    };
    var F18 = {
      cmt18: function (f) { var t = f.t.value.trim(); if (!t) { fmsg(f, 'Write a comment first.'); return; } var id = f.getAttribute('data-id'); (S.cmts[id] = S.cmts[id] || []).push(t); save(); closeTop(); refresh(); toast('Comment posted'); },
      repost18: function (f) {
        if (!f.crew.checked && !(f.family && f.family.checked)) { fmsg(f, 'Pick at least one place to repost to.'); return; }
        var p = demoPosts().filter(function (x) { return x.id === f.getAttribute('data-id'); })[0];
        if (p) S.reposts.unshift({ id: 'r' + Date.now(), src: 'coach', by: p.by, verified: p.verified, sport: p.sport, when: 'Just now', loop: p.loop, text: p.text, likes: 0, comments: 0, repostBy: 'You' });
        save(); closeTop(); refresh(); toast('Reposted to ' + [f.crew.checked ? 'Crew' : '', f.family && f.family.checked ? 'Family' : ''].filter(Boolean).join(' and '));
      },
      mmessage: function (f) {
        var t = f.t.value.trim(); if (!t) { toast('Type a message first'); f.t.focus(); return; }
        S.mthreads.forEach(function (th) { if (th.id === f.getAttribute('data-id')) th.msgs.push({ me: 1, t: t }); }); save(); refresh(); var i = $('#msg-in'); if (i) i.focus();
      },
      product18: function (f) {
        var name = f.name.value.trim(), price = parseFloat(String(f.price.value).replace(/[£,\s]/g, ''));
        if (name.length < 2) { fmsg(f, 'Give the download a name.'); f.name.focus(); return; }
        if (!(price > 0) || price > 9999) { fmsg(f, 'Enter a price in pounds, for example 19.99.'); f.price.focus(); return; }
        S.products18.push({ id: 'pr' + Date.now(), name: name, kind: f.kind.value, price: Math.round(price * 100) / 100, sold: 0 }); save(); refresh(); toast('Added to your shelf · demo, nothing uploaded');
      },
      workout18: function (f) {
        var t = f.title.value.trim(); if (t.length < 3) { fmsg(f, 'Give the workout a title.'); f.title.focus(); return; }
        S.workouts.unshift({ title: t, chapterLabel: f.level.options[f.level.selectedIndex].text + (f.minutes.value ? ' · ' + parseInt(f.minutes.value, 10) + ' min' : ''), when: 'Just now' }); save(); refresh(); toast('Workout posted · demo');
      },
      coachcode: function (f) {
        var c = f.code.value.trim().toUpperCase();
        if (!S.cc.on || c !== String(S.cc.code).toUpperCase()) { fmsg(f, 'That code isn\'t valid. Check it and try again.'); return; }
        S.lifetime = 1; S.cc.used.unshift({ name: 'Paige-Jaye', when: 'Just now' }); save(); refresh(); toast('Lifetime free is on · demo. In the live portal the code is checked on the server.');
      },
      ccset: function (f) { var c = f.code.value.trim(); if (!/^[A-Za-z0-9]{4,32}$/.test(c)) { fmsg(f, 'Use 4 to 32 letters and numbers, no spaces.'); return; } S.cc.code = c.toUpperCase(); save(); refresh(); toast('Code saved · demo, nothing sent'); },
      golive18: function (f) { F.golive(f); }
    };

    /* ====================== NSKO 1.8.1 purple relaunch: the member, coach and admin screens of the preview (demo data, every number labelled) ====================== */
    var DPLAN = {
      summary: 'Built from your questions and your Apple Health data. Four strength sessions a week around your work, with recovery protected.',
      note: 'Updated from your Apple Health data: step target set from your 7-day average, sessions scaled to your recovery, and bedtime moved 15 minutes earlier as your deep sleep is short.',
      dayN: 9, days: 30,
      sessions: [
        { day: 'Mon', title: 'Lower A', time: '18:30', ex: [['Back squat', '4×6'], ['Romanian deadlift', '3×8'], ['Walking lunge', '3×10 each'], ['Hip thrust', '3×10'], ['Calf raise', '3×15']] },
        { day: 'Tue', title: 'Upper A', time: '18:30', ex: [['Dumbbell bench press', '4×8'], ['Seated cable row', '4×10'], ['Shoulder press', '3×10'], ['Lat pulldown', '3×10']] },
        { day: 'Wed', title: 'Recovery walk', ex: [['Easy walk', '30 min'], ['Hip and shoulder mobility', '10 min']] },
        { day: 'Thu', title: 'Lower B', time: '18:30', ex: [['Trap-bar deadlift', '4×5'], ['Leg press', '3×10'], ['Bulgarian split squat', '3×8 each'], ['Glute bridge', '3×12'], ['Plank', '3×40 s']] },
        { day: 'Fri', title: 'Rest', ex: [['Optional stretch', '15 min']] },
        { day: 'Sat', title: 'Upper B', time: '10:00', ex: [['Incline press', '4×8'], ['Assisted pull-up', '4×6'], ['Arnold press', '3×10'], ['Face pull', '3×15']] },
        { day: 'Sun', title: 'Step class with Paige-Jaye', time: '10:00', minutes: 45 }
      ],
      focus: ['Get stronger in the lower body, steady progress', 'Four strength sessions and one class each week', 'Protein at every meal', '7.5 hours of sleep, lights out 22:45'],
      nutrition: { kcal: 2150, protein_g: 120, water_l: 2.5, notes: ['Protein at every meal, 30 g or more', 'Breakfast within an hour of waking'] },
      habits: ['Lights out by 22:45', 'Stretch for 5 minutes before bed', 'Fill your water bottle twice'],
      milestones: [{ week: 1, goal: 'Train four times', done: 1 }, { week: 2, goal: 'Squat 5 reps at bodyweight' }, { week: 3, goal: '8,500 steps a day on average' }, { week: 4, goal: 'Retest and set the next 30 days' }]
    };
    function ser(a, b, n) { var out = []; for (var i = 0; i < 7; i++) out.push(Math.round((a + (b - a) * i / 6 + n * Math.sin(i * 1.9)) * 10) / 10); return out; }
    var DMET = { steps: { v: 8412, series: ser(7600, 8412, 900), src: 'Apple Health' }, sleep_min: { v: 440, series: ser(410, 440, 25), src: 'Apple Health' }, active_kcal: { v: 540, series: ser(420, 540, 90), src: 'Apple Health' },
      rhr: { v: 58, series: ser(61, 58, 1), src: 'Apple Health' }, hrv: { v: 64, series: ser(55, 64, 6), src: 'Apple Health' }, weight_kg: { v: 71.2, series: ser(71.8, 71.2, .1), src: 'Apple Health' },
      vo2max: { v: 41.2, series: ser(40.6, 41.2, .2), src: 'Apple Health' }, spo2: { v: 97, series: ser(97, 97, .6), src: 'Apple Health' } };
    var VIDEOS = {};   // demo: no exercise has a form video yet, so no ▶ (exercise_videos and coach_exercise_videos fill this in the live portal)
    function seed181() {
      if (S.v181) return; S.v181 = 1;
      S.classes = [{ id: 'k1', title: 'Step class: all levels', when: 'Thursday 18:30', minutes: 45, coach: 'Paige-Jaye', mine: 1 }, { id: 'k2', title: 'Saturday circuit', when: 'Saturday 10:00', minutes: 40, coach: 'Amara Cole' }, { id: 'k3', title: 'Brisk walk: posture and pace', when: 'Sunday 09:00', minutes: 30, coach: 'Lena Hart' }];
      S.cclasses = [{ id: 'c1', title: 'Step class: all levels', when: 'Thursday 18:30', minutes: 45, booked: 14 }, { id: 'c2', title: 'Glutes, legs and core', when: 'Saturday 10:00', minutes: 40, booked: 9 }];
      S.liveUsed = 34; S.vids = [{ title: 'Back squat · side-on', client: 'Ashleigh', when: '2 days ago', status: 'Assigned' }];
      S.ctodo = { 0: 1 };
    }
    seed181(); save();
    var MEMBER_LOG0 = function () { return [{ t: 'Hi ' + me().first + '. I\'m NSKO. Ask me about your plan, bookings, classes or your account.' }]; };
    function nskoTools() {
      return sec('pc', 'Your 24/7 Pocket Coach', '<span class="sample">Demo</span>',
        '<ul class="morel tools181"><li><a href="#' + cur.role + '/plan"><span class="mic">' + ic('cal') + '</span><span class="grow"><b>Daily plan</b><span class="fine">Built by NSKO, updated weekly from Apple Health</span></span><span class="chev" aria-hidden="true">›</span></a></li>' +
        '<li><button type="button" data-act="scan"><span class="mic">' + ic('camera') + '</span><span class="grow"><b>Meal scanner</b><span class="fine">Point your camera at a plate. Estimates, not exact</span></span><span class="chev" aria-hidden="true">›</span></button></li>' +
        '<li><button type="button" data-act="barcode" aria-haspopup="dialog"><span class="mic">' + ic('barcode') + '</span><span class="grow"><b>Scan a barcode</b><span class="fine">Free for every member</span></span><span class="chev" aria-hidden="true">›</span></button></li>' +
        '<li><button type="button" data-act="formcheck"><span class="mic">' + ic('play') + '</span><span class="grow"><b>Form coach</b><span class="fine">Check my form with your camera, in the app</span></span><span class="chev" aria-hidden="true">›</span></button></li></ul>') + foodLog();
    }
    V['member.home'] = function () {
      var live = S.streams.filter(function (s) { return s.pub && !isBlocked(s.c); }), fam = cur.role === 'family';
      var rd = S.ready || N.readinessFrom(DMET);
      return greetHead(me().first, (fam ? 'Family' : 'Free plan') + ' · Day ' + DPLAN.dayN + ' of your 30-day plan · <span class="sample">Demo data</span>') +
        '<form class="ask" data-form="ask" autocomplete="off">' + N.avatar('sm') + '<label class="sr" for="ask-in">Ask NSKO anything</label><input id="ask-in" name="t" placeholder="Ask NSKO anything" maxlength="300"><button type="submit" class="btn a sm">Ask</button></form>' +
        N.readinessCard(rd, { demo: true, checkin: true }) +
        N.homeHealth(DMET, { demo: true, web: true, more: '#' + cur.role + '/health' }) +
        todayList(false) + N.flameCard(N.streak(streakDays()), true) + booked() +
        (fam ? sec('fam', 'Your family', SAMPLE, '<p class="soft">412 of 600 minutes moved together this week. Zara set a new 5K best.</p><a class="btn o sm" href="#family/family">Open the family board</a>') : '') +
        sec('live', 'Coaches live now', SAMPLE, live.length ? '<div class="strip">' + live.map(liveCard).join('') + '</div>' : '<p class="empty">No coach is live right now. Check back this evening.</p>');
    };
    V['member.plan'] = function () { return N.planView(DPLAN, { demo: true, videos: VIDEOS }) + todayList(true); };
    V['member.live'] = function () {
      var live = S.streams.filter(function (s) { return s.pub && !isBlocked(s.c); });
      return head('Live', 'Watch coaches live, free. Book a class and NSKO reminds you 15 minutes before.') +
        sec('lnow', 'Live now', SAMPLE, live.length ? '<div class="strip">' + live.map(liveCard).join('') + '</div>' : '<p class="empty">No coach is live right now.</p>') +
        sec('lcl', 'Live classes', SAMPLE, N.classesList(S.classes, {}));
    };
    V['member.nsko'] = function () {
      var log = MEMBER_LOG0().concat(S.help.filter(function (m) { return m.role === cur.role; }));
      return N.nskoView(log, { demo: true, capLine: 'There is a daily limit on questions; the 24/7 Pocket Coach has a higher one. Refunds and complaints go to a person at NSKO.', tools: nskoTools() });
    };
    V['member.more'] = function () {
      var r = cur.role;
      return N.moreView([
        { title: 'Crew', items: [['#' + r + '/crew', 'Leaderboard and challenges', ic('cup'), 'Your crew, monthly badges'], ['#' + r + '/preview/nsko-181p-188e1b5c/family', 'Family', ic('family'), 'Your family goal and wins'], ['#' + r + '/feed', 'Feed', ic('feed'), 'Coaches you follow and your family']] },
        { title: 'You', items: [['#' + r + '/health', 'Your stats', ic('heart'), 'Apple Health, the last 7 days'], ['#' + r + '/activity', 'Runs and rides', ic('shoe'), 'Tracked in the app, with maps'], ['#' + r + '/photos', 'Photos', ic('camera'), 'Profile and background photo'],
          ['#' + r + '/membership', 'Subscription', ic('card'), 'Free or 24/7 Pocket Coach'], ['#' + r + '/messages', 'Messages', ic('chat'), 'Coaches you follow or booked'], ['#' + r + '/library', 'Workout videos', ic('play'), 'How each move looks'],
          ['#' + r + '/settings', 'Settings', ic('lock'), 'Look, units, your data, delete account'], ['#' + r + '/help', 'Help', ic('help'), 'How NSKO works and how to reach us']] }
      ], { lede: 'Crew, your stats, photos and settings.' });
    };
    V['member.health'] = function () {
      return N.healthView(DMET, { demo: true, web: true, extra: N.recapCard(N.recap(ACTS, 1), true) + N.flameCard(N.streak(streakDays()), true) + '<p class="fine">On the web these numbers come from the NSKO app. Apple Health connects in the app on iPhone.</p>' });
    };
    V['member.photos'] = function () { return N.photosView(PH, { demo: true }); };
    V['member.membership'] = function () { return N.membershipView({ status: 'none' }, { demo: true }); };
    V['member.settings'] = function () {
      var u = N.units();
      return head('Settings', 'How NSKO looks, your units and your data.') +
        sec('look', 'Look', '', '<button type="button" class="sw" role="switch" aria-checked="' + (theme() === 'light') + '" data-act="theme"><i></i><span>Light mode</span></button>') +
        sec('units', 'Units', '', '<div class="rowx" role="group" aria-label="Distance units"><button type="button" class="fbtn" data-act="units" data-u="km" aria-pressed="' + (u === 'km') + '">Kilometres</button><button type="button" class="fbtn" data-act="units" data-u="mi" aria-pressed="' + (u === 'mi') + '">Miles</button></div>') +
        sec('blk', 'Blocked', '', S.blocked.length ? '<p class="soft">You have blocked ' + S.blocked.map(function (id) { return esc(coach(id).name); }).join(', ') + '.</p><div><button type="button" class="btn o sm" data-act="unblock">Unblock everyone</button></div>' : '<p class="fine">You haven\'t blocked anyone. Block from a coach\'s page, a post, a message or a live class.</p>') +
        (cur.role === 'coach' ? '' : sharedMember()) +
        sec('acc', 'Account', '', '<div class="rowx"><button type="button" class="btn o sm" data-act="signout">' + ic('out') + 'Sign out</button><button type="button" class="btn o sm" data-act="delacct" aria-haspopup="dialog">' + ic('trash') + 'Delete my account</button></div>');
    };
    V['member.help'] = function () {
      return head('Help', 'How NSKO works, and how to reach a person.') +
        '<section class="panel hl"><div class="rowx">' + N.avatar('lg') + '<div class="grow"><p class="h3">Ask NSKO</p><p class="fine">NSKO is AI. It answers about NSKO and your plan, any hour, and hands refunds and complaints to the NSKO team.</p></div></div><div><a class="btn a sm" href="#' + cur.role + '/nsko">Ask NSKO anything</a></div></section>' +
        sec('how', 'How NSKO works', '', '<ol class="list howl">' + ['Follow real coaches and watch them live, free.', 'Book a session or a live class with a coach.', 'Your 30-day plan lives in Plan. Tap ▶ next to an exercise to see the move.', 'Apple Health updates your stats on its own, in the NSKO app.', 'The 24/7 Pocket Coach adds NSKO\'s daily plan, the meal scanner and the form coach.'].map(function (x, i) { return '<li><span class="mwk">' + (i + 1) + '</span><span class="grow">' + x + '</span></li>'; }).join('') + '</ol>') +
        sec('reach', 'Talk to a person', '', '<p class="soft">Email <a class="link" href="mailto:hello@nsko.co.uk">hello@nsko.co.uk</a>. We reply within one working day.</p>') +
        '<p class="fine">See the <a href="/preview/nsko-181p-188e1b5c/privacy">privacy notice</a> and the <a href="/preview/nsko-181p-188e1b5c/terms">terms</a>.</p>';
    };
    V['member.family'] = function () { return V['family.family'](); };
    V['member.library'] = function () {
      return head('Workout videos', 'Short clips of real coaches showing each move.') +
        '<div class="sec"><p class="sample">Sample clips · real coaches</p><ul class="lib">' + LIBRARY.map(function (l) { return '<li class="vid">' + vid(l[0]) + '<span class="cap">' + l[1] + '<small>' + l[2] + '</small></span></li>'; }).join('') + '</ul></div>';
    };

    /* coach */
    var CTODO = ['Answer 2 booking requests', 'Reply to Ashleigh', 'Post Saturday\'s workout', 'Upload a squat form video'];
    V['coach.home'] = function () {
      var today = S.cb.filter(function (b) { return b.st === 'accepted' && b.when.indexOf('Today') === 0; }), pend = S.cb.filter(function (b) { return b.st === 'pending'; }).length;
      return greetHead(me().first, 'Paige-Jaye ' + TICK + (S.founding.paige ? ' · <span class="badge">Founding Coach</span>' : '') + ' · Starter plan · <span class="sample">Demo data</span>') +
        '<div class="rowx">' + (S.coachLive ? '<a class="btn o" href="#coach/golive"><span class="pill live"><i></i>Live</span>Back to your live session</a>' : '<a class="btn a" href="#coach/golive">' + ic('live') + 'Go live</a>') + (pend ? '<a class="btn o" href="#coach/bookings">' + pend + ' booking ' + (pend === 1 ? 'request' : 'requests') + '</a>' : '') + '</div>' +
        sec('ctd', 'To-do', '<span class="fine">' + Object.keys(S.ctodo).length + ' of ' + CTODO.length + ' done</span>', '<ul class="list tasks">' + CTODO.map(function (t, i) { return '<li><label><input type="checkbox" data-chg="ctodo" data-i="' + i + '"' + (S.ctodo[i] ? ' checked' : '') + '><span>' + esc(t) + '</span></label></li>'; }).join('') + '</ul>') +
        '<div class="stats c4"><div><span class="k">Earnings</span><span class="num">£1,240</span><span class="fine">This month · sample</span></div><div><span class="k">Clients</span><span class="num">3</span><span class="fine">Sample</span></div><div><span class="k">Bookings today</span><span class="num">' + today.length + '</span><span class="fine">Sample</span></div><div><span class="k">To withdraw</span><span class="num">£312.50</span><span class="fine">Sample · <a class="link" href="#coach/earnings">Payouts</a></span></div></div>' +
        sec('tb', "Today's bookings", SAMPLE, today.length ? '<ul class="list">' + today.map(function (b) { return '<li>' + avt(b.who) + '<div class="grow"><div class="nm">' + esc(b.who) + '</div><div class="sub">' + esc(b.what) + '</div></div><span class="price">' + esc(b.when.replace('Today, ', '')) + '</span></li>'; }).join('') + '</ul>' : '<p class="empty">No sessions today. Enjoy the rest.</p>') +
        sec('tcl', 'Your clients', SAMPLE, '<ul class="list">' + ['Ashleigh', 'Nadia Okafor', 'Jordan P.'].map(function (n) { return '<li>' + avt(n) + '<div class="grow"><div class="nm">' + esc(n) + '</div></div><a class="btn o sm" href="#coach/chat">Message</a></li>'; }).join('') + '</ul><a class="link" href="#coach/clients">All clients</a>');
    };
    function coachDemo(c, own) {
      var posts = (c.ig ? c.ig.map(function (x, i) { return { id: 'g' + i, img: '/preview/nsko-181p-188e1b5c/media/paige/' + x[0] + '.webp', isVideo: x[1] === 'reel', when: ['Today', '2 days ago', '4 days ago', '1 week ago'][i % 4], alt: (x[1] === 'reel' ? 'Video' : 'Photo') + ' post by ' + c.name }; }) : c.g.map(function (m, i) { return { id: 'g' + i, loop: m, isVideo: true, when: ['Today', '3 days ago', '1 week ago'][i % 3] }; }));
      var prods = c.id === 'paige' ? S.products18 : [{ name: c.tag + ' starter plan', kind: 'plan', price: 19 }, { name: '4-week ' + c.tag.toLowerCase() + ' videos', kind: 'video', price: 29 }];
      return { id: c.id, name: c.name, photo: '/preview/nsko-181p-188e1b5c/media/' + c.m + '.webp', verified: S.ver[c.id] !== 0, founding: !!S.founding[c.id], sport: c.tag, place: c.place, from: c.from, bio: bioOf(c), spec: c.spec, following: !!S.follows[c.id],
        url: location.origin + '/preview/nsko-181p-188e1b5c/coaches/', posts: posts, services: c.services.map(function (s) { return { name: s[0], price: s[1] }; }), products: prods, reviews: REVIEWS.map(function (r) { return { who: r[0], t: r[2] }; }) };
    }
    function coachProfile(c) { return N.profileView(coachDemo(c, false), { demo: true, base: '#' + cur.role + '/' }); }
    V['coach.profile'] = function () {
      return '<p class="note">This is your page, as members see it.</p>' + N.profileView(coachDemo(coach('paige'), true), { own: true, demo: true, base: '#coach/' }) +
        sec('bio', 'Edit your bio', '', '<form class="form" data-form="bio"><label for="bio-in">Bio<textarea id="bio-in" name="bio" maxlength="200">' + esc(S.bio) + '</textarea></label><p class="msg err" role="alert"></p><div><button type="submit" class="btn w sm">Save bio</button></div></form>');
    };
    V['coach.golive'] = function () {
      var L = S.coachLive;
      return N.goLiveView({ enabled: true, on: !!L, title: L ? L.title : '', viewers: L ? L.viewers : 0, tips: L ? L.tips : 0, preview: vid('class'), plan: 'starter', used: S.liveUsed, chat: CHAT.slice(0, 3) },
        { demo: true, schedule: N.scheduleSection(S.cclasses, { demo: true }) });
    };
    AFTER['coach.golive'] = function () {
      if (!S.coachLive) return;
      var n = 3;
      viewTimers.push(setInterval(function () {
        var ol = $('#cl-chat'), v = $('#cl-view'); if (!ol || !S.coachLive) return;
        if (n % 3 === 2) { var who = ['Kemi', 'Jo', 'Sam', 'Ada'][n % 4], amt = [5, 2, 10, 5][n % 4]; addChat(ol, [who, 'tipped £' + amt], 'tip'); coin($('.golive .vid'), amt); S.coachLive.tips = (S.coachLive.tips || 0) + amt; var tt = $('#cl-tips'); if (tt) tt.textContent = '£' + S.coachLive.tips; n++; }
        else addChat(ol, CHAT[n++ % CHAT.length]);
        S.coachLive.viewers = Math.max(8, S.coachLive.viewers + Math.round(Math.random() * 6 - 2)); v.textContent = S.coachLive.viewers;
        var s = stream('mine'); if (s) s.viewers = S.coachLive.viewers; save();
      }, 3200));
    };
    V['coach.chat'] = function (arg) { return V['coach.messages'](arg).replace(/#coach\/messages/g, '#coach/chat'); };
    V['coach.earnings'] = function () { return N.earningsView({ week: 312.5, bookings: 9, plan: 'free', lifetime: !!S.lifetime, payout: { state: S.payout || 'none', toWithdraw: 312.5, next: 'Friday' } }, { demo: true, canBuyPro: false }); };
    V['coach.videos'] = function () { return N.coachVideosView({ exercises: N.planExercises(DPLAN), clients: [{ id: 't1', name: 'Ashleigh' }, { id: 't2', name: 'Nadia Okafor' }, { id: 't3', name: 'Jordan P.' }], list: S.vids }, { demo: true }); };
    V['coach.more'] = function () {
      return N.moreView([
        { title: 'Your page and content', items: [['#coach/profile', 'My page', ic('user'), 'Posts, services, store, reviews'], ['#coach/workouts', 'Workouts', ic('play'), 'Post a workout to your followers'], ['#coach/videos', 'Workout videos', ic('up'), 'Upload and assign form videos'], ['#coach/store', 'Store', ic('bag'), 'Digital downloads only']] },
        { title: 'Money', items: [['#coach/earnings', 'Earnings and payouts', ic('pound'), 'Stripe Connect payouts']] },
        { title: 'You', items: [['#coach/activity', 'Runs and rides', ic('shoe'), 'Your own tracked activity'], ['#coach/photos', 'Photos', ic('camera'), 'Profile and background photo'], ['#coach/settings', 'Settings', ic('lock'), 'Look, units, account'], ['#coach/help', 'Help', ic('help'), 'How NSKO works']] }
      ]);
    };
    V['coach.photos'] = V['member.photos']; V['coach.settings'] = V['member.settings']; V['coach.help'] = V['member.help'];

    /* admin */
    function planRows() { var ex = N.planExercises(DPLAN); return Object.keys(ex).map(function (k) { var v = VIDEOS[k]; return { key: k, name: ex[k], has: !!v, title: v && v.title }; }); }
    V['admin.videos'] = function () { return N.adminVideosView(planRows(), { demo: true }) + '<p class="fine">Demo: the exercises are the ones in the sample plan. In the live portal this reads the exercise_videos table.</p>'; };

    /* ---------- actions ---------- */
    var A = {
      close: function () { closeTop(); },
      /* 1.8.1 */
      exvideo: function (el) { var k = el.getAttribute('data-key'), v = VIDEOS[k]; if (!v) return; dlg({ title: el.getAttribute('data-name'), html: N.exerciseSheet({ name: el.getAttribute('data-name'), dose: el.getAttribute('data-dose') }, v, { demo: true }) }); },
      formcheck: function () { toast('Check my form runs in the NSKO app on iPhone, with the 24/7 Pocket Coach. Demo: nothing recorded.'); },
      photodel: function (el) {
        var k = el.getAttribute('data-kind');
        ask('Remove your ' + (k === 'avatar' ? 'profile' : 'background') + ' photo?', 'It is deleted straight away.', 'Remove photo', function () {
          if (PH[k]) URL.revokeObjectURL(PH[k]); PH[k] = null; shell(); cur.key = null; route(); toast('Photo removed · demo');
        }, true);
      },
      clsbook: function (el) { var id = el.getAttribute('data-id'); S.classes.forEach(function (c) { if (c.id === id) c.mine = c.mine ? 0 : 1; }); save(); refresh(); toast(S.classes.filter(function (c) { return c.id === id; })[0].mine ? 'Booked. NSKO reminds you 15 minutes before · demo' : 'Booking cancelled · demo'); },
      clsdel: function (el) { var id = el.getAttribute('data-id'); ask('Cancel this class?', 'Everyone who booked is told straight away.', 'Cancel class', function () { S.cclasses = S.cclasses.filter(function (c) { return c.id !== id; }); save(); refresh(); toast('Class cancelled · demo, nobody was told'); }, true); },
      payoutsetup: function () { S.payout = 'ready'; save(); refresh(); toast('Demo: in the live portal this opens Stripe to set up payouts. Nothing was connected.'); },
      payoutdash: function () { toast('Demo: in the live portal this opens your Stripe Express dashboard.'); },
      confirm: function () { var fn = pending; pending = null; closeTop(); if (fn) fn(); },
      account: function () {
        var r = me();
        dlg({ title: 'Account', html: '<div><p class="h3">' + esc(r.name) + '</p><p class="fine">' + r.email + ' · ' + r.plan + '</p></div>' +
          '<div><p class="tag mute" style="margin-bottom:6px">Switch preview account</p><div class="menu">' + ['member', 'family', 'coach', 'admin'].map(function (k) { return '<button type="button" data-act="switch" data-role="' + k + '"' + (k === cur.role ? ' aria-current="true"' : '') + '>' + ic(k === 'family' ? 'family' : k === 'admin' ? 'chart' : k === 'coach' ? 'live' : 'user') + ROLES[k].label + ' · ' + esc(ROLES[k].name) + '</button>'; }).join('') +
          '<button type="button" data-act="reset">' + ic('reset') + 'Reset the sample data</button></div></div>' +
          '<button type="button" class="sw" role="switch" aria-checked="' + (theme() === 'light') + '" data-act="theme">' + '<i></i><span>Light mode</span></button>' +
          '<button type="button" class="btn o wide" data-act="signout">' + ic('out') + 'Sign out</button>' +
          (cur.role !== 'admin' ? '<button type="button" class="link" data-act="delacct" aria-haspopup="dialog">' + ic('trash') + 'Delete my account</button>' : '') });
      },
      more: function () {
        dlg({ title: 'More', html: '<nav class="menu" aria-label="More sections">' + mainTabs(cur.role).slice(BAR).map(function (t) { return '<a href="#' + cur.role + '/' + t[0] + '"' + (t[0] === cur.tab ? ' aria-current="page"' : '') + '>' + ic(t[2]) + t[1] + '</a>'; }).join('') + '</nav>' });
      },
      'switch': function (el) { closeAll(); enter(el.getAttribute('data-role'), true); },
      reset: function () { S = seed(); seed18(); save(); closeAll(); cur.key = null; route(); toast('Sample data reset.'); },
      signout: function () { leave(); },
      watch: function (el) { go(cur.role + '/watch/' + el.getAttribute('data-id')); },
      heart: function (el) {
        var id = el.getAttribute('data-id'); S.hearts[id] = !S.hearts[id]; save();
        el.setAttribute('aria-pressed', String(!!S.hearts[id]));
      },
      tip: function () {
        return dlg({ title: 'Send a tip', html: '<p class="soft">Say thanks to your coach. NSKO keeps 20% after Apple\'s share and the rest goes to your coach.</p><div class="tips">' + [2, 5, 10].map(function (a) { return '<button type="button" class="btn a" data-act="sendtip" data-amt="' + a + '">£' + a + '</button>'; }).join('') + '</div><p class="fine">On iPhone, tips are paid through your Apple account.</p>' });
      },
      scan: function () {
        var FOOD = [['Grilled chicken breast', '150 g', 248], ['Salmon fillet', '140 g', 290], ['White rice', '150 g', 195], ['Roasted vegetables', '180 g', 79]];
        var d = dlg({ cls: 'full', bare: true, html: '<div class="scan"><div class="scan-cam"><img src="/preview/nsko-181p-188e1b5c/media/meal.jpg" alt="Your plate"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i><span class="scan-line"></span><span class="pill scan-st">Scanning your plate</span></div>' +
          '<div class="scan-res" hidden><p class="tag">Meal scan · estimate</p><p class="scan-k"><span id="sk">0</span><small> kcal</small></p>' +
          '<div class="macros">' + [['Protein', 84, 'p'], ['Carbs', 54, 'c'], ['Fat', 28, 'f']].map(function (m) { return '<div><span class="k">' + m[0] + '</span><b>' + m[1] + ' g</b><span class="bar"><i class="' + m[2] + '" style="--w:' + Math.min(100, m[1] * 1.1) + '%"></i></span></div>'; }).join('') + '</div>' +
          '<ul class="list scan-items">' + FOOD.map(function (f) { return '<li><div class="grow"><div class="nm">' + f[0] + '</div><div class="sub">' + f[1] + '</div></div><span class="price">' + f[2] + ' kcal</span></li>'; }).join('') + '</ul>' +
          '<p class="fine est">These numbers are estimates from a photo, not exact measurements. Not medical advice.</p><div class="acts"><button type="button" class="btn o" data-act="close">Not now</button><button type="button" class="btn a" data-act="scanlog">Log to today</button></div></div>' +
          '<button type="button" class="ib scan-x" data-act="close" aria-label="Close the scanner">' + ic('x') + '</button></div>' });
        setTimeout(function () {
          var r = $('.scan-res', d); if (!r) return; $('.scan', d).classList.add('done'); r.hidden = false;
          var k = $('#sk', d), t0 = performance.now(), total = 812;
          (function tick(t) { var p = Math.min(1, (t - t0) / 900); k.textContent = Math.round(total * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); })(t0);
        }, 1900);
      },
      share: function (el) {
        var t = el.getAttribute('data-t'), who = el.getAttribute('data-who');
        dlg({ title: 'Share your win', html: '<div class="sharecard"><span class="wm">NSKO</span><p class="tag">Win</p><p class="sc-t">' + esc(t) + '</p><p class="sc-by">' + esc(who) + ' · nsko.co.uk</p></div>' +
          '<div class="sharegrid">' + [['ig', 'Instagram Stories'], ['sc', 'Snapchat'], ['copy', 'Copy link'], ['more', 'More']].map(function (o) { return '<button type="button" data-act="shareto" data-to="' + o[0] + '"><span class="si ' + o[0] + '" aria-hidden="true"></span>' + o[1] + '</button>'; }).join('') + '</div>' });
      },
      shareto: function (el) {
        var to = el.getAttribute('data-to'), url = location.origin + '/s/demo';
        if (to === 'more' && navigator.share) { navigator.share({ title: 'My NSKO win', url: url }).catch(function () {}); closeTop(); return; }
        if (to === 'copy') { try { navigator.clipboard.writeText(url); } catch (e) {} closeTop(); toast('Link copied'); return; }
        closeTop(); toast(to === 'ig' ? 'Opening Instagram Stories with your card' : 'Opening Snapchat with your card');
      },
      scanlog: function () {
        S.meals = (S.meals || []).concat([{ name: 'Chicken, salmon, rice and vegetables', sub: 'Meal scan · estimate', kcal: 812 }]); save(); closeTop(); refresh(); toast('Logged to today · about 812 kcal');
      },
      sendtip: function (el) {
        var amt = +el.getAttribute('data-amt'); closeTop();
        var ol = $('#lv-chat'); if (ol) addChat(ol, ['You', 'sent a £' + amt + ' tip'], 'tip');
        coin($('.lv .lv-vid'), amt);
        S.tipsSent = (S.tipsSent || 0) + amt; save(); toast('Tip sent. Thank you!');
      },
      /* admin: approvals, settings, agent */
      stop: function (el) {
        var id = el.getAttribute('data-id'), s = STOPS.filter(function (x) { return x[0] === id; })[0];
        ask('Approve: ' + s[1] + '?', s[2] + ' This is one of the 5 hard stops, so the team only goes ahead once you say yes.', 'Yes, approve', function () {
          S.approvals[id] = stamp(); save(); refresh(); toast('Demo: nothing was sent');
          var b = $('#stop-' + id + ' .link'); if (b) b.focus();
        });
      },
      unapprove: function (el) {
        var id = el.getAttribute('data-id'); delete S.approvals[id]; save(); refresh(); toast('Approval withdrawn. Demo: nothing was sent');
        var b = $('#stop-' + id + ' .btn'); if (b) b.focus();
      },
      keytest: function (el) {
        var m = $('#ks-' + el.getAttribute('data-id') + ' .msg'); if (!m) return;
        m.textContent = ''; setTimeout(function () { m.textContent = 'Not connected yet. Tests run once the live build is switched on.'; }, 30);
      },
      pwreset: function (el) {
        var who = el.getAttribute('data-who');
        ask('Send a reset link?', 'The ' + who + ' test account gets an email with a link to set a new password. The old one stops working.', 'Send link', function () { toast('Demo: nothing was sent'); });
      },
      agentsw: function () {
        S.agentOn = S.agentOn ? 0 : 1; save(); refresh(); toast(S.agentOn ? 'Agent is watching again' : 'Agent paused');
        var b = $('.agentst .sw'); if (b) b.focus();
      },
      /* member: barcode lookup (Open Food Facts) */
      barcode: function () { openBarcode(); },
      barcam: function () { if (bc) bc.cam(); },
      barlog: function () { if (bc) bc.log(); },
      unlog: function (el) { var m = S.meals.splice(Number(el.getAttribute('data-i')), 1)[0]; save(); refresh(); if (m) toast('Removed ' + m.name); },
      theme: function (el) {
        var t = theme() === 'dark' ? 'light' : 'dark'; setTheme(t, true);
        el.setAttribute('aria-checked', String(t === 'light'));
      },
      barretry: function () { if (bc) bc.retry(); },
      report: function (el) { openReport(el.getAttribute('data-what'), el.getAttribute('data-target'), el.getAttribute('data-c')); },
      block: function (el) {
        var c = coach(el.getAttribute('data-id'));
        ask('Block ' + c.name + '?', "You won't see their posts, live sessions or messages. They aren't told.", 'Block', function () {
          if (!isBlocked(c.id)) S.blocked.push(c.id); delete S.follows[c.id]; save(); closeAll();
          if (cur.tab === 'coaches' && cur.arg === c.id) go(cur.role + '/preview/nsko-181p-188e1b5c/coaches'); else { cur.key = null; if (parse().tab === 'watch') go(cur.role + '/' + cur.tab); else route(); }
          toast('Blocked. You won\'t see ' + c.name + ' again.');
        });
      },
      unblock: function () { S.blocked = []; save(); refresh(); toast('Unblocked.'); },
      postmenu: function (el) {
        var p = POSTS.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0], c = coach(p.c);
        dlg({ title: 'Post options', html: '<div class="menu"><button type="button" data-act="report" data-swap="1" data-what="Post" data-c="' + c.id + '" data-target="Post by ' + esc(c.name) + '">' + ic('flag') + 'Report this post</button><button type="button" data-act="block" data-id="' + c.id + '">' + ic('block') + 'Block ' + esc(c.name) + '</button></div>' });
      },
      coachmenu: function (el) {
        var c = coach(el.getAttribute('data-id'));
        dlg({ title: c.name, html: '<div class="menu"><button type="button" data-act="report" data-what="Profile" data-c="' + c.id + '" data-target="Profile of ' + esc(c.name) + '">' + ic('flag') + 'Report this coach</button><button type="button" data-act="block" data-id="' + c.id + '">' + ic('block') + 'Block ' + esc(c.name) + '</button></div>' });
      },
      like: function (el) {
        var id = el.getAttribute('data-id'); S.likes[id] = !S.likes[id]; save();
        el.setAttribute('aria-pressed', String(!!S.likes[id])); $('span', el).textContent = Number(el.getAttribute('data-n')) + (S.likes[id] ? 1 : 0);
      },
      follow: function (el) {
        var id = el.getAttribute('data-id'); if (S.follows[id]) delete S.follows[id]; else S.follows[id] = 1; save();
        el.setAttribute('aria-pressed', String(!!S.follows[id])); el.textContent = S.follows[id] ? 'Following' : 'Follow';
      },
      filter: function (el) { $$('.fbtn[data-act=filter]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === el)); }); applyFilter(); },
      ptab: function (el) {
        var t = el.getAttribute('data-t');
        if (el.getAttribute('aria-pressed') === 'true') { var s0 = $('[data-pt="' + t + '"]'); if (s0) s0.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); return; }
        $$('.fbtn[data-act=ptab]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === el)); });
        $$('[data-pt]').forEach(function (s) { s.hidden = s.getAttribute('data-pt') !== t; });
      },
      seg: function (el) {
        var w = el.closest('.segw'), t = el.getAttribute('data-t'); if (!w) return;
        if (el.getAttribute('aria-pressed') === 'true') { var s0 = $('[data-seg="' + t + '"]', w); if (s0) s0.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); return; }
        $$('.fbtn[data-act=seg]', w).forEach(function (b) { b.setAttribute('aria-pressed', String(b === el)); });
        $$('[data-seg]', w).forEach(function (s) { s.hidden = s.getAttribute('data-seg') !== t; });
      },
      checkin: function () {
        function q(name, lbl, opts) { return '<fieldset class="opts inline"><legend class="lab" style="margin-bottom:8px">' + lbl + '</legend>' + opts.map(function (o, i) { return '<label><input type="radio" name="' + name + '" value="' + i + '"' + (i === 0 ? ' checked' : '') + '>' + o + '</label>'; }).join('') + '</fieldset>'; }
        dlg({ title: 'Check in', html: '<form class="form" data-form="checkin">' + q('sleep', 'How did you sleep?', ['Well', 'OK', 'Badly']) + q('legs', 'How do your legs feel?', ['Fresh', 'A bit sore', 'Very sore']) + q('mood', 'Your energy', ['High', 'Normal', 'Low']) +
          '<p class="fine">Demo: your answers change this screen only. In the app they join your device data.</p><div class="acts"><button type="button" class="btn o" data-act="close">Cancel</button><button type="submit" class="btn w">Update readiness</button></div></form>' });
      },
      bloodup: function () {
        dlg({ title: 'Upload a blood test', html: '<form class="form" data-form="blood"><p class="soft">A PDF or a photo of the results page from any UK lab or your GP.</p><label for="blood-f">Your result<input id="blood-f" name="f" type="file" accept=".pdf,image/*"></label>' +
          '<p class="msg err" role="alert"></p><p class="fine">Demo: the file stays on your device and nothing is uploaded or read. In the app each marker is explained in plain words. Not medical advice.</p>' +
          '<div class="acts"><button type="button" class="btn o" data-act="close">Cancel</button><button type="submit" class="btn w">Read my result</button></div></form>' });
      },
      dm: function (el) {
        var c = coach(el.getAttribute('data-id'));
        dlg({ title: 'Message ' + c.name, html: '<form class="form" data-form="dm" data-id="' + c.id + '"><label for="dm-in">Your message<textarea id="dm-in" name="t" maxlength="300" placeholder="Hi ' + esc(c.name.split(' ')[0]) + ', I would like to start with you."></textarea></label><p class="msg err" role="alert"></p>' +
          '<div class="acts"><button type="button" class="btn o" data-act="close">Cancel</button><button type="submit" class="btn w">Send</button></div><p class="fine">Demo: nothing is sent.</p></form>' });
      },
      payremind: function (el) {
        var who = el.getAttribute('data-who');
        ask('Send ' + who + ' a reminder?', 'They get one message asking them to update their card. Nothing is charged.', 'Send reminder', function () { toast('Demo: nothing was sent'); });
      },
      delacct: function () {
        ask('Delete your account?', 'Your account, plan, health data and messages are removed for good. This cannot be undone.', 'Delete my account', function () { toast('Demo: nothing was deleted'); });
      },
      buy: function () { toast('Preview: nothing is charged'); },
      book: function (el) {
        var c = coach(el.getAttribute('data-id')), days = ['Tomorrow', 'Thursday', 'Friday', 'Saturday', 'Monday'], times = ['07:00', '12:30', '18:30', '19:30'];
        function radios(name, arr) { return arr.map(function (v, i) { return '<label><input type="radio" name="' + name + '" value="' + v + '"' + (i === 0 ? ' checked' : '') + '>' + v + '</label>'; }).join(''); }
        dlg({ title: 'Book ' + c.name, html: '<form class="form" data-form="booking" data-id="' + c.id + '"><fieldset class="opts inline"><legend class="lab" style="margin-bottom:8px">Day</legend>' + radios('day', days) + '</fieldset>' +
          '<fieldset class="opts inline"><legend class="lab" style="margin-bottom:8px">Time</legend>' + radios('time', times) + '</fieldset>' +
          '<p class="fine">Sample times. Preview: nothing is charged.</p><div class="acts"><button type="button" class="btn o" data-act="close">Cancel</button><button type="submit" class="btn w">Confirm booking</button></div></form>' });
      },
      bk: function (el) {
        var to = el.getAttribute('data-to');
        S.cb.forEach(function (b) { if (b.id === el.getAttribute('data-id')) b.st = to; }); save(); refresh();
        toast(to === 'accepted' ? 'Booking accepted' : 'Booking declined');
      },
      endmine: function () {
        ask('End your live session?', 'Everyone watching is disconnected.', 'End', function () { endStream('mine'); refresh(); toast('Stream ended'); var h = $('#stage h1'); if (h) h.focus(); }, true);
      },
      endstream: function (el) {
        var id = el.getAttribute('data-id');
        ask('End this stream?', 'The coach and everyone watching are disconnected.', 'End stream', function () {
          endStream(id); closeAll();
          if (parse().tab === 'watch') { cur.key = null; go('admin/live'); } else refresh();
          toast('Stream ended');
        }, true);
      },
      rep: function (el) {
        var id = el.getAttribute('data-id'), what = el.getAttribute('data-do');
        var T = { dismiss: ['Dismiss this report?', 'Nothing is removed and the report is closed.', 'Dismiss', 'Report dismissed'], remove: ['Remove this content?', 'It is taken down for everyone and the person who posted it is told.', 'Remove content', 'Content removed'], suspend: ['Suspend this account?', "They can't sign in, post or go live until you lift the suspension.", 'Suspend account', 'Account suspended'] }[what];
        ask(T[0], T[1], T[2], function () { S.reports = S.reports.filter(function (r) { return r.id !== id; }); S.resolved++; save(); refresh(); toast(T[3]); var h = $('#stage h1'); if (h) h.focus(); });
      },
      approve: function (el) {
        var id = el.getAttribute('data-id'), nm = ''; if (!vok(id)) { toast('Tick the ID, qualification and insurance checks first.'); return; }
        S.apps.forEach(function (a) { if (a.id === id) { a.ok = 1; nm = a.name; } }); save(); refresh();
        toast(nm + ' approved and verified.');
      },
      oagent: function (el) { openAgent(el.getAttribute('data-id')); },
      heartflag: function () {
        S.flags.heart = S.flags.heart ? 0 : 1; save(); adminTabs(); shell(); cur.key = null; route();
        toast(S.flags.heart ? 'The Heart tab is shown again' : 'The Heart tab is hidden');
        var b = $('[data-act=heartflag]'); if (b) b.focus();
      },
      founding: function (el) {
        var id = el.getAttribute('data-id'); if (S.founding[id]) delete S.founding[id]; else S.founding[id] = 1; save(); refresh();
        var again = $('.sw[data-id="' + id + '"]'); if (again) again.focus();
      }
    };
    doc.addEventListener('click', function (e) {
      if (!cur.role) return;
      var el = e.target.closest ? e.target.closest('[data-act]') : null; if (!el || el.disabled) return;
      var fn = A[el.getAttribute('data-act')]; if (!fn) return;
      if (el.getAttribute('data-swap')) closeTop();
      fn(el, e);
    });
    doc.addEventListener('change', function (e) {
      var el = e.target, k = cur.role && el.getAttribute ? el.getAttribute('data-chg') : null, id, n, c;
      if (k === 'task') {
        S.tasks[Number(el.getAttribute('data-i'))].d = el.checked ? 1 : 0; save();
        n = S.tasks.filter(function (t) { return t.d; }).length; c = $('#task-count');
        if (c) c.textContent = n + ' of ' + S.tasks.length + ' done';
      } else if (k === 'todo') {
        id = el.getAttribute('data-id'); if (el.checked) S.todo[id] = 1; else delete S.todo[id]; save();
        el.closest('li').className = el.checked ? 'done' : '';
        n = todoDone(); $('#todo-n').textContent = n; c = $('#todo-bar'); c.setAttribute('aria-valuenow', n); c.firstChild.style.width = Math.round(n / TODO.length * 100) + '%';
        if (n === TODO.length) toast('All 13 done. The launch list is clear.');
      } else if (k === 'vcheck') {
        id = el.getAttribute('data-id'); c = id + '-' + el.getAttribute('data-k'); if (el.checked) S.checks[c] = 1; else delete S.checks[c]; save();
        n = $('[data-act=approve][data-id="' + id + '"]'); if (n) n.disabled = !vok(id);
      } else if (k === 'photo') {
        var kind = el.getAttribute('data-kind'), f = el.files && el.files[0], msgEl = $('#ph-msg-' + kind); if (!f) return;
        N.compressImage(f, kind === 'avatar' ? 512 : 1600, kind === 'avatar').then(function (b) {
          if (PH[kind]) URL.revokeObjectURL(PH[kind]); PH[kind] = URL.createObjectURL(b);
          shell(); cur.key = null; route(); toast((kind === 'avatar' ? 'Profile' : 'Background') + ' photo set · demo, kept in this tab only');
        }, function (er) { if (msgEl) msgEl.textContent = er.message === 'big' ? 'That photo is over 25 MB. Choose a smaller one.' : 'We couldn\'t read that photo. Try a JPEG or PNG.'; });
      } else if (k === 'ctodo') {
        n = Number(el.getAttribute('data-i')); if (el.checked) S.ctodo[n] = 1; else delete S.ctodo[n]; save();
      } else if (k === 'su') {
        id = el.getAttribute('data-id'); if (el.checked) S.su[id] = 1; else delete S.su[id]; save();
        n = suLeft(); $('#su-n').textContent = n + ' to do';
      }
    });

    /* ---------- forms ---------- */
    function fmsg(f, t) { var m = $('.msg', f); if (m) m.textContent = t; }
    var F = {
      clsadd: function (f) {
        var t = f.title.value.trim(); if (t.length < 3) { fmsg(f, 'Give the class a title.'); f.title.focus(); return; }
        if (!f.date.value) { fmsg(f, 'Pick a day.'); f.date.focus(); return; }
        var d = new Date(f.date.value + 'T' + (f.time.value || '18:30'));
        S.cclasses.push({ id: 'c' + Date.now(), title: t, when: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }) + ' ' + (f.time.value || '18:30'), minutes: parseInt(f.minutes.value, 10) || 45, booked: 0 }); save(); refresh(); toast('Class scheduled · demo');
      },
      vupload: function (f) {
        var file = f.file.files && f.file.files[0]; if (!file) { fmsg(f, 'Choose a video first.'); f.file.focus(); return; }
        if (!/^video\//.test(file.type || '')) { fmsg(f, 'That isn\'t a video file.'); return; }
        S.vids.unshift({ title: f.ex.options[f.ex.selectedIndex].text, client: f.client.value ? f.client.options[f.client.selectedIndex].text : 'All my clients', when: 'Just now', status: 'Demo · not uploaded' }); save(); refresh(); toast('Demo: the video stays on your device. Nothing was uploaded.');
      },
      ask: function (f) {
        var t = f.t.value.trim(); if (!t) { toast('Type a question first'); f.t.focus(); return; }
        S.help.push({ role: cur.role, me: 1, t: t }, { role: cur.role, s: 1, t: 'Thanks. In the full app you get a real answer here in a few seconds. This is a demo reply.' }); save();
        go(cur.role + '/nsko');
      },
      checkin: function (f) {
        var v = ['sleep', 'legs', 'mood'].reduce(function (a, k) { return a + Number($('input[name=' + k + ']:checked', f).value); }, 0);
        S.ready = Math.max(35, 92 - v * 9); save(); closeTop(); refresh(); toast('Readiness updated · ' + S.ready + '% · demo');
      },
      blood: function (f) {
        if (!f.f.files || !f.f.files.length) { fmsg(f, 'Choose the PDF or photo of your result first.'); f.f.focus(); return; }
        closeTop(); toast('Demo: nothing was uploaded');
      },
      dm: function (f) {
        var t = f.t.value.trim(); if (!t) { fmsg(f, 'Write a message first.'); f.t.focus(); return; }
        closeTop(); toast('Demo: message not sent');
      },
      comment: function (f) {
        var t = f.t.value.trim(); if (!t) { toast('Type a message first'); f.t.focus(); return; } var id = f.getAttribute('data-id');
        (S.chat[id] = S.chat[id] || []).push(t); save(); addChat($('#lv-chat'), ['You', t]); f.t.value = '';
      },
      report: function (f) {
        var r = $('input[name=reason]:checked', f);
        if (!r) { fmsg(f, 'Choose a reason so we know what to look at.'); return; }
        S.reports.unshift({ id: 'r' + (++S.rn), who: me().name, what: f.getAttribute('data-what'), target: f.getAttribute('data-target'), reason: r.value, when: 'Today, ' + nowHM() }); save();
        closeTop(); toast('Report sent. We read every report.');
      },
      booking: function (f) {
        var c = coach(f.getAttribute('data-id')), day = $('input[name=day]:checked', f).value, time = $('input[name=time]:checked', f).value;
        S.bookings.push({ c: c.id, day: day, time: time });
        if (c.id === 'paige') S.cb.unshift({ id: 'b' + (++S.bn), who: me().name, what: '1 to 1 session', when: day + ', ' + time, st: 'pending' });
        save(); closeTop(); toast('Booked. ' + c.name + ', ' + day + ' at ' + time + '.');
      },
      win: function (f) {
        var t = f.t.value.trim(); if (!t) { fmsg(f, 'Write a few words about the win first.'); f.t.focus(); return; }
        S.wins.unshift({ who: me().first, t: t, when: 'Just now' }); save(); refresh(); toast('Win posted to your family feed');
        var i = $('#win-in'); if (i) i.focus();
      },
      help: function (f) {
        var t = f.t.value.trim(); if (!t) { toast('Type a message first'); f.t.focus(); return; }
        var a = { role: cur.role, me: 1, t: t }, b = { role: cur.role, s: 1, t: 'Thanks. In the full app you get a real answer here in a few seconds. For bookings, open Coaches, pick a coach and choose Book.' };
        S.help.push(a); save(); f.t.value = '';
        var log = $('#help-log'); log.insertAdjacentHTML('beforeend', bubble(a));
        setTimeout(function () { S.help.push(b); save(); var l = $('#help-log'); if (l) l.insertAdjacentHTML('beforeend', bubble(b)); }, 600);
      },
      bio: function (f) {
        var t = f.bio.value.trim(); if (t.length < 10) { fmsg(f, 'Write at least a sentence so members know who you are.'); f.bio.focus(); return; }
        fmsg(f, ''); S.bio = t; save(); toast('Bio saved');
      },
      product: function (f) {
        var name = f.name.value.trim(), price = parseFloat(String(f.price.value).replace(/[£,\s]/g, ''));
        if (name.length < 2) { fmsg(f, 'Give the product a name.'); f.name.focus(); return; }
        if (!(price > 0) || price > 9999) { fmsg(f, 'Enter a price in pounds, for example 19.99.'); f.price.focus(); return; }
        S.products.push({ name: name, type: f.type.value, price: Math.round(price * 100) / 100 }); save(); refresh(); toast('Product added');
        var i = $('#p-name'); if (i) i.focus();
      },
      message: function (f) {
        var t = f.t.value.trim(); if (!t) { toast('Type a message first'); f.t.focus(); return; }
        S.threads.forEach(function (th) { if (th.id === f.getAttribute('data-id')) th.msgs.push({ me: 1, t: t }); }); save(); refresh();
        var i = $('#msg-in'); if (i) i.focus();
      },
      key: function (f) {
        var id = f.getAttribute('data-id'), m = $('#ks-' + id + ' .msg'), v = f.v.value;
        f.v.value = '';   // the value is never kept, not even in this demo
        if (v.trim().length < 8) { m.textContent = ''; setTimeout(function () { m.textContent = 'Paste the full key first. Keys are at least 8 characters.'; }, 30); f.v.focus(); return; }
        S.keys[id] = 1; save(); refresh(); toast('Demo: nothing was sent');
        var i = $('#k-' + id); if (i) i.focus();
      },
      agent: function (f) {
        var t = f.t.value.trim(); if (!t) { toast('Type an instruction first'); f.t.focus(); return; }
        var a = { me: 1, t: t }, b = { s: 1, t: 'Understood. In the live build I would start on this now and report back here. This is a demo, so nothing was done and nothing was sent.' };
        S.agentLog.push(a); save(); f.t.value = '';
        var log = $('#agent-log'); if (S.agentLog.length === 1) log.innerHTML = ''; log.insertAdjacentHTML('beforeend', bubble(a));
        setTimeout(function () { S.agentLog.push(b); save(); var l = $('#agent-log'); if (l) l.insertAdjacentHTML('beforeend', bubble(b)); }, 600);
      },
      odesk: function (f) { var d = desk(f.getAttribute('data-id')); ochat(f, S.office.desk, '#odesk-log', d ? d.name + ' desk' : 'Desk'); },
      oagent: function (f) { var x = oagent(f.getAttribute('data-id')); ochat(f, S.office.agent, '#oagent-log', x ? x.a.role : 'Agent'); },
      barcode: function (f) { if (bc) bc.lookup(f.code.value); },
      golive: function (f) {
        var t = f.title.value.trim(); if (t.length < 3) { fmsg(f, 'Give your session a title so people know what it is.'); f.title.focus(); return; }
        S.coachLive = { title: t, viewers: 12, at: nowHM() };
        S.streams = S.streams.filter(function (s) { return s.id !== 'mine'; });
        S.streams.push({ id: 'mine', c: 'paige', title: t, m: 'class', viewers: 12, at: S.coachLive.at, pub: 1 }); save(); refresh(); toast('You are live');
        var h = $('#stage h1'); if (h) h.focus();
      }
    };
    Object.keys(A18).forEach(function (k) { A[k] = A18[k]; }); Object.keys(F18).forEach(function (k) { F[k] = F18[k]; });
    doc.addEventListener('submit', function (e) {
      var f = e.target, k = f.getAttribute && f.getAttribute('data-form'); if (!k || !F[k]) return;
      e.preventDefault(); if (cur.role) F[k](f);
    });

    return { accounts: ACCOUNTS, roles: ROLES, enter: enter, parse: parse };
  })();
  /*/DEMO*/

  var demoOn = CFG.demo && !!DEMO;

  /* ---------- sign-in ---------- */
  var form = $('#f-signin'), email = $('#email'), pass = $('#password'), msg = $('#signin-msg'), btn = $('#signin-btn'), pwt = $('#pw-toggle');
  var demoBlock = $('#demo-block'), token = null;
  var BAD = "That email and password don't match. Check them and try again.";
  function say(t) { msg.textContent = ''; if (t) setTimeout(function () { msg.textContent = t; }, 30); }
  pwt.addEventListener('click', function () {
    var on = pass.type === 'password'; pass.type = on ? 'text' : 'password';
    pwt.textContent = on ? 'Hide' : 'Show'; pwt.setAttribute('aria-pressed', String(on)); pwt.setAttribute('aria-label', on ? 'Hide password' : 'Show password');
  });

  // NSKO 1.8: real accounts get the live portal (live.js). The old "being rebuilt" page is only a fallback if it can't load.
  function realIn(who) {
    var ses = ss.get('nsko.real') || { email: who, token: token };
    function go() { if (window.NSKO_LIVE && window.NSKO_LIVE.start(ses)) return; $('#real-who').textContent = who ? 'Signed in as ' + who + '.' : ''; show('real'); elReal.focus(); }
    if (window.NSKO_LIVE) go(); else doc.addEventListener('DOMContentLoaded', go);
  }
  function realSignIn(em, pw) {
    btn.disabled = true; btn.textContent = 'Signing in…'; say('');
    fetch(CFG.url.replace(/\/+$/, '') + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { apikey: CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: em, password: pw })
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j || {} }; }); }).then(function (r) {
      btn.disabled = false; btn.textContent = 'Sign in';
      if (r.ok && r.j.access_token) {
        token = r.j.access_token; ss.set('nsko.real', { email: em, token: token, refresh: r.j.refresh_token, exp: Date.now() + (r.j.expires_in || 3600) * 1000, uid: r.j.user && r.j.user.id });
        pass.value = ''; realIn(em); return;
      }
      var code = String(r.j.error_code || r.j.error || r.j.code || ''), text = String(r.j.msg || r.j.error_description || r.j.message || '');
      if (r.status === 429) say('Too many tries. Wait a minute, then try again.');
      else if (/not.?confirmed/i.test(code + text)) say('Confirm your email first. Open the link we sent you, then sign in.');
      else if (r.status === 400 || r.status === 401 || /invalid/i.test(code + text)) { say(BAD); pass.focus(); pass.select(); }
      else say("We couldn't sign you in just now. Try again in a minute.");
    }).catch(function () {
      btn.disabled = false; btn.textContent = 'Sign in';
      say('No connection. Check your internet and try again.');
    });
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var em = email.value.trim().toLowerCase(), pw = pass.value;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { say('Enter your email address. It needs an @ and a domain.'); email.focus(); return; }
    if (!pw) { say('Enter your password.'); pass.focus(); return; }
    if (demoOn && DEMO.accounts[em]) {
      if (DEMO.accounts[em].pw !== pw) { say(BAD); pass.focus(); pass.select(); return; }
      say(''); pass.value = ''; clearFills(); DEMO.enter(DEMO.accounts[em].role, true); return;
    }
    if (UNBUILT) { say(demoOn ? "Real sign-in isn't switched on in this preview. Use one of the preview accounts below." : "Sign-in isn't set up on this copy of the page. Open it from the NSKO website."); return; }
    realSignIn(em, pw);
  });
  $('#real-out').addEventListener('click', function () {
    var t = token || (ss.get('nsko.real') || {}).token;
    if (t && !UNBUILT) { try { fetch(CFG.url.replace(/\/+$/, '') + '/auth/v1/logout', { method: 'POST', headers: { apikey: CFG.key, Authorization: 'Bearer ' + t } }).catch(function () {}); } catch (e) {} }
    token = null; ss.del('nsko.real'); show('signin'); email.focus();
  });

  // preview accounts: first tap fills the form, second tap (or Sign in) signs in
  function clearFills() { $$('.fill').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); }); }
  if (demoBlock) {
    if (!demoOn) demoBlock.hidden = true;
    else {
      demoBlock.hidden = false;
      $$('.fill', demoBlock).forEach(function (b) {
        b.addEventListener('click', function () {
          var role = b.getAttribute('data-fill'), em = null;
          Object.keys(DEMO.accounts).forEach(function (k) { if (DEMO.accounts[k].role === role) em = k; });
          if (!em) return;
          if (b.getAttribute('aria-pressed') === 'true' && email.value === em) { clearFills(); pass.value = ''; DEMO.enter(role, true); return; }
          clearFills(); b.setAttribute('aria-pressed', 'true');
          email.value = em; pass.value = DEMO.accounts[em].pw; say('');
        });
      });
    }
  }

  /* ---------- password reset ----------
     Same calls as supabase-js, with no library: auth.resetPasswordForEmail(email, { redirectTo }) is POST /auth/v1/recover?redirect_to=...,
     and auth.updateUser({ password }) is PUT /auth/v1/user with the recovery session's access token.
     The email link comes back to this page as #access_token=...&type=recovery (what supabase-js reports as the PASSWORD_RECOVERY event).
     Only the publishable key is used. The redirect URL must be in Supabase Auth > URL configuration > Redirect URLs. */
  var paneSign = $('#pane-signin'), paneForgot = $('#pane-forgot'), paneReset = $('#pane-reset');
  var fForgot = $('#f-forgot'), fpEmail = $('#fp-email'), fpMsg = $('#fp-msg'), fpBtn = $('#fp-btn'), fpDone = $('#fp-done');
  var fReset = $('#f-reset'), rpPw = $('#rp-pw'), rpPw2 = $('#rp-pw2'), rpMsg = $('#rp-msg'), rpBtn = $('#rp-btn'), rpDone = $('#rp-done'), rpBad = $('#rp-bad'), rpDemo = $('#rp-demo');
  var REC = null;   // { token } from a recovery link, or { err } when the link was rejected
  (function () {
    var h = location.hash.replace(/^#/, ''), q = location.search;
    if (/(^|&)(access_token|error|error_code|error_description)=/.test(h) && (/type=recovery/.test(h) || /[?&]reset=1/.test(q))) {
      var p = {}; h.split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) p[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); });
      REC = p.access_token && p.type === 'recovery' ? { token: p.access_token } : { err: p.error_description || p.error || 'expired' };
      // keep the token out of the address bar and history
      try { history.replaceState(null, '', location.pathname + '#reset'); } catch (e) { location.hash = 'reset'; }
    }
  })();
  function resetUrl() { return location.origin + location.pathname + '?reset=1'; }
  function sayIn(el, t) { el.textContent = ''; if (t) setTimeout(function () { el.textContent = t; }, 30); }
  function pane(n) {
    if (!paneSign) return;
    paneSign.hidden = n !== 'signin'; paneForgot.hidden = n !== 'forgot'; paneReset.hidden = n !== 'reset';
    doc.title = (n === 'forgot' ? 'Reset password' : n === 'reset' ? 'Set a new password' : 'Sign in') + ' · NSKO';
    if (n === 'forgot') { fForgot.hidden = false; fpDone.hidden = true; if (email.value && !fpEmail.value) fpEmail.value = email.value; }
    if (n === 'reset') {
      var bad = REC && REC.err, can = (REC && REC.token) || demoOn;
      rpBad.hidden = !(bad || !can); fReset.hidden = !!(bad || !can); rpDone.hidden = true;
      rpDemo.hidden = !(demoOn && !(REC && REC.token)) || !!bad;
    }
    var h = $('#pane-' + n + ' h1'); if (h && n !== 'signin') h.focus({ preventScroll: true });
  }
  function authRoute() {
    if (!elSign || elSign.hidden) return;
    var h = location.hash.replace(/^#\/?/, '');
    pane(h === 'forgot' ? 'forgot' : h === 'reset' ? 'reset' : 'signin');
  }
  window.addEventListener('hashchange', authRoute);
  function isEmail(v) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v); }
  function doneBox(box, html) { box.innerHTML = html; box.hidden = false; box.setAttribute('tabindex', '-1'); box.focus({ preventScroll: true }); }

  fForgot.addEventListener('submit', function (e) {
    e.preventDefault();
    var em = fpEmail.value.trim().toLowerCase();
    if (!isEmail(em)) { sayIn(fpMsg, 'Enter your email address. It needs an @ and a domain.'); fpEmail.focus(); return; }
    sayIn(fpMsg, '');
    if (demoOn) {
      fForgot.hidden = true;
      doneBox(fpDone, '<p><b>Demo: no email sent.</b></p><p>In the live portal a link goes to <b>' + esc(em) + '</b> if it has an NSKO account. It opens the page to set a new password.</p><p><a class="btn o sm" href="#reset">See the set-a-new-password page</a></p>');
      return;
    }
    if (UNBUILT) { sayIn(fpMsg, "Password reset isn't set up on this copy of the page. Open it from the NSKO website."); return; }
    fpBtn.disabled = true; fpBtn.textContent = 'Sending…';
    fetch(CFG.url.replace(/\/+$/, '') + '/auth/v1/recover?redirect_to=' + encodeURIComponent(resetUrl()), {
      method: 'POST', headers: { apikey: CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: em })
    }).then(function (r) {
      fpBtn.disabled = false; fpBtn.textContent = 'Send reset link';
      if (r.ok) {
        fForgot.hidden = true;
        // the same answer whether or not the email has an account, so nobody can use this to find out who is a member
        doneBox(fpDone, '<p><b>Check your email.</b></p><p>If <b>' + esc(em) + '</b> has an NSKO account, a link to set a new password is on its way. It works once, for one hour. Check your spam folder too.</p>');
      } else if (r.status === 429) sayIn(fpMsg, 'Too many requests. Wait a minute, then try again.');
      else sayIn(fpMsg, "We couldn't send the link just now. Try again in a minute.");
    }).catch(function () {
      fpBtn.disabled = false; fpBtn.textContent = 'Send reset link';
      sayIn(fpMsg, 'No connection. Check your internet and try again.');
    });
  });

  function pwRules(v) { return { len: v.length >= 10, let: /[A-Za-z]/.test(v), num: /\d/.test(v) }; }
  function paintRules() { var r = pwRules(rpPw.value); $$('#rp-rules li').forEach(function (li) { li.className = r[li.getAttribute('data-r')] ? 'ok' : ''; }); }
  rpPw.addEventListener('input', paintRules);
  $$('.pwt').forEach(function (b) {
    b.addEventListener('click', function () {
      var i = $('#' + b.getAttribute('data-for')), on = i.type === 'password'; i.type = on ? 'text' : 'password';
      if (i === rpPw) rpPw2.type = i.type;
      b.textContent = on ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Hide password' : 'Show password');
    });
  });
  fReset.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = rpPw.value, r = pwRules(v); paintRules();
    if (!r.len || !r.let || !r.num) { sayIn(rpMsg, 'Use at least 10 characters, with a letter and a number.'); rpPw.focus(); return; }
    if (rpPw2.value !== v) { sayIn(rpMsg, "The two passwords don't match. Type the new one again."); rpPw2.focus(); return; }
    sayIn(rpMsg, '');
    if (!(REC && REC.token)) {
      if (demoOn) { fReset.hidden = true; rpPw.value = rpPw2.value = ''; doneBox(rpDone, '<p><b>Demo: nothing saved.</b></p><p>In the live portal your new password works straight away and the old one stops working.</p><p><a class="btn w" href="#signin">Back to sign in</a></p>'); }
      else { fReset.hidden = true; rpBad.hidden = false; }
      return;
    }
    rpBtn.disabled = true; rpBtn.textContent = 'Saving…';
    fetch(CFG.url.replace(/\/+$/, '') + '/auth/v1/user', {
      method: 'PUT', headers: { apikey: CFG.key, Authorization: 'Bearer ' + REC.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: v })
    }).then(function (res) { return res.json().catch(function () { return {}; }).then(function (j) { return { ok: res.ok, status: res.status, j: j || {} }; }); }).then(function (res) {
      rpBtn.disabled = false; rpBtn.textContent = 'Save new password';
      var code = String(res.j.error_code || res.j.code || '') + ' ' + String(res.j.msg || res.j.message || '');
      if (res.ok) {
        // end the one-off recovery session, then ask them to sign in with the new password
        var tk = REC.token; REC = null; rpPw.value = rpPw2.value = '';
        fetch(CFG.url.replace(/\/+$/, '') + '/auth/v1/logout', { method: 'POST', headers: { apikey: CFG.key, Authorization: 'Bearer ' + tk } }).catch(function () {});
        fReset.hidden = true; doneBox(rpDone, '<p><b>Password changed.</b></p><p>Sign in with your new password.</p><p><a class="btn w" href="#signin">Sign in</a></p>');
      } else if (/same_password|should be different/i.test(code)) { sayIn(rpMsg, "That's your current password. Choose a new one."); rpPw.focus(); }
      else if (/weak_password|weak/i.test(code)) { sayIn(rpMsg, 'Choose a stronger password: longer, with letters and numbers.'); rpPw.focus(); }
      else if (res.status === 401 || res.status === 403) { REC = { err: 'expired' }; fReset.hidden = true; rpBad.hidden = false; rpBad.setAttribute('tabindex', '-1'); rpBad.focus(); }
      else if (res.status === 429) sayIn(rpMsg, 'Too many tries. Wait a minute, then try again.');
      else sayIn(rpMsg, "We couldn't save your new password just now. Try again in a minute.");
    }).catch(function () {
      rpBtn.disabled = false; rpBtn.textContent = 'Save new password';
      sayIn(rpMsg, 'No connection. Check your internet and try again.');
    });
  });

  /* ---------- start ---------- */
  // invite links: /join?coach=CODE or /i/CODE land here; the code is kept until the member signs in (live.js claims it)
  (function () { var m = /[?&]coach=([A-Za-z0-9_-]{3,40})/.exec(location.search); if (m) { try { localStorage.setItem('nsko-invite', m[1]); } catch (e) {} } })();
  watchVideos(doc);
  var started = false, authHash = /^#(forgot|reset)$/.test(location.hash) || !!REC;
  if (demoOn && !authHash) {
    var as = (/[?&]as=([a-z]+)/.exec(location.search) || [])[1], hashRole = DEMO.parse().role, saved = ss.get('nsko.role');
    var role = DEMO.roles[as] ? as : DEMO.roles[hashRole] ? hashRole : DEMO.roles[saved] ? saved : null;
    if (role) {
      if (as) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {} }
      DEMO.enter(role, false); started = true;
    }
  }
  if (!started) {
    var real = ss.get('nsko.real');
    if (real && real.token && !UNBUILT) { token = real.token; realIn(real.email); } else show('signin');
  }
})();
