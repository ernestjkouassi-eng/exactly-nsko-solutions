// NSKO Land demo: ask whether a place flooded, get yes / no / can't tell with before and after pictures.
// Plays saved example runs made by the original project's measuring code on real Copernicus Sentinel-2 images.
// URL: ?q=<question id>  ?record=1 (film: window.__recordFrame(t), t = 0..7 s)  ?embed=1 (panel inside Vigie)  ?credits=1
(() => {
  const C = window.NSKO_CONFIG;
  const D = window.NSKO_LAND;
  const Q = new URLSearchParams(location.search);
  const RECORD = Q.get('record') === '1';
  const EMBED = Q.get('embed') === '1';
  const $ = (id) => document.getElementById(id);
  const byId = Object.fromEntries(D.questions.map((q) => [q.id, q]));

  document.title = C.NAME;
  document.querySelectorAll('[data-name]').forEach((e) => (e.textContent = C.NAME));
  document.querySelectorAll('[data-site]').forEach((e) => (e.textContent = C.SITE));
  $('line').textContent = C.LINE;
  if (RECORD) document.body.classList.add('record');
  if (EMBED) document.body.classList.add('embed');
  const tall = () => innerHeight > innerWidth * 1.2;
  // ?band=1: the tall film take laid out inside the phone's safe band only (1080x1280, placed at y 220 of a 1080x1920
  // frame by the film kit), so nothing important sits under Instagram's top bar or caption
  const BAND = RECORD && Q.get('band') === '1';
  if (BAND) document.body.classList.add('band');
  const fit = () => document.body.classList.toggle('tall', RECORD && !BAND && tall());
  fit();
  addEventListener('resize', fit);

  // ---------- timeline ----------
  const STEP_AT = [0.15, 0.45, 0.8, 1.15, 1.5];
  const WIPE = [1.5, 3.2];          // slider moves from before-only to mostly after
  const WIPE_TO = 32;               // % of the picture left showing "before"
  const MAP_AT = [2.9, 3.5];        // the purple new-water map fades in
  const ANSWER_AT = 3.4;
  const DONE = 3.6;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const smooth = (x) => x * x * (3 - 2 * x);

  let cur = null;
  let split = 100;                  // slider position, % from the left
  let showMap = true;
  let mapOp = 0;

  const els = {
    before: $('imgBefore'), after: $('imgAfter'), map: $('imgNew'), wrap: $('afterWrap'), handle: $('handle'),
    tagB: $('tagBefore'), tagA: $('tagAfter'), legend: $('legend'), legendTxt: $('legendTxt'), toggle: $('toggleNew'),
    steps: [...document.querySelectorAll('#steps li')], answer: $('answer'), word: $('ansWord'), why: $('ansWhy'), specs: $('specs'),
    prompt: $('prompt'), ask: $('ask'), msg: $('msg'), compare: $('compare'),
  };

  function setSplit(p) {
    split = clamp(p, 0, 100);
    els.wrap.style.clipPath = `inset(0 0 0 ${split}%)`;
    els.handle.style.left = `${split}%`;
    els.handle.style.opacity = split >= 99.5 ? '0' : '1';
  }
  function setMap(op) {
    mapOp = op;
    els.map.style.opacity = String(showMap ? op : 0);
  }

  const WORD = { yes: 'Yes', no: 'No', cannot_tell: "Can't tell" };
  function load(q) {
    cur = q;
    els.before.src = q.before.img;
    els.after.src = q.after.img;
    els.map.src = q.map.img;
    els.tagB.textContent = q.before.tag;
    els.tagA.textContent = q.after.tag;
    els.legendTxt.textContent = q.map.legend;
    els.legend.classList.toggle('cloud', q.map.kind === 'cloud');
    els.word.textContent = WORD[q.answer];
    els.why.textContent = q.why;
    els.specs.textContent = '';
    for (const [k, v] of q.specs) {
      const d = document.createElement('div');
      d.className = 'spec';
      const s = document.createElement('span');
      s.textContent = k;
      const b = document.createElement('b');
      b.textContent = v;
      d.append(s, b);
      els.specs.append(d);
    }
    document.querySelectorAll('#examples button').forEach((b) => b.classList.toggle('on', b.dataset.id === q.id));
  }

  function applyTimeline(tl) {
    els.steps.forEach((li, i) => li.classList.toggle('done', tl >= STEP_AT[i]));
    const w = smooth(clamp((tl - WIPE[0]) / (WIPE[1] - WIPE[0])));
    setSplit(100 - w * (100 - WIPE_TO));
    els.tagB.classList.toggle('hidden', tl < 0.3);
    els.tagA.classList.toggle('hidden', tl < WIPE[0] + 0.5);
    setMap(smooth(clamp((tl - MAP_AT[0]) / (MAP_AT[1] - MAP_AT[0]))));
    els.legend.classList.toggle('hidden', tl < MAP_AT[0]);
    els.answer.classList.toggle('hidden', tl < ANSWER_AT);
    els.toggle.hidden = tl < DONE || RECORD;
  }

  // ---------- running a question (real time) ----------
  let runStart = null;
  let raf = 0;
  function run(q, instant = false) {
    els.msg.hidden = true;
    load(q);
    els.prompt.value = q.ask;
    showMap = true;
    els.toggle.textContent = q.map.kind === 'cloud' ? 'Hide cloud map' : 'Hide new water';
    if (instant) {
      applyTimeline(99);
      return;
    }
    cancelAnimationFrame(raf);
    runStart = performance.now();
    const tick = () => {
      const tl = (performance.now() - runStart) / 1000;
      applyTimeline(tl);
      if (tl < DONE + 0.1) raf = requestAnimationFrame(tick);
      else runStart = null;
    };
    applyTimeline(0);
    raf = requestAnimationFrame(tick);
  }

  // free text: the saved run only knows its three questions
  function match(text) {
    const t = text.toLowerCase();
    if (t.includes('medicina')) return byId.medicina;
    if (t.includes('conselice')) return /\b(7|13|between|seven|thirteen)\b/.test(t) ? byId['conselice-cloud'] : byId.conselice;
    return null;
  }
  function ask() {
    const q = match(els.prompt.value);
    els.ask.classList.add('pressed');
    setTimeout(() => els.ask.classList.remove('pressed'), 160);
    if (q) return run(q);
    els.msg.hidden = false;
    els.msg.textContent = 'This saved run knows the three questions below. Asking about any place and date needs live mode, '
      + 'which runs on our server with a business AI key.';
  }

  // ---------- UI ----------
  const ex = $('examples');
  for (const q of D.questions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = q.id;
    b.textContent = q.ask;
    b.addEventListener('click', () => run(q));
    ex.append(b);
  }
  els.ask.addEventListener('click', ask);
  els.prompt.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      ask();
    }
  });
  els.toggle.addEventListener('click', () => {
    showMap = !showMap;
    setMap(mapOp);
    const cloud = cur && cur.map.kind === 'cloud';
    els.toggle.textContent = showMap ? (cloud ? 'Hide cloud map' : 'Hide new water') : (cloud ? 'Show cloud map' : 'Show new water');
  });
  // drag the slider
  let drag = false;
  const toSplit = (e) => {
    const r = els.compare.getBoundingClientRect();
    setSplit(((e.clientX - r.left) / r.width) * 100);
  };
  els.compare.addEventListener('pointerdown', (e) => {
    if (RECORD) return;
    drag = true;
    cancelAnimationFrame(raf);
    if (runStart !== null) applyTimeline(99);
    runStart = null;
    els.compare.setPointerCapture(e.pointerId);
    toSplit(e);
  });
  els.compare.addEventListener('pointermove', (e) => drag && toSplit(e));
  els.compare.addEventListener('pointerup', () => (drag = false));
  els.compare.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') setSplit(split - 5);
    if (e.key === 'ArrowRight') setSplit(split + 5);
  });
  els.compare.tabIndex = 0;
  // width of the line under the picture follows the picture
  const syncUnder = () => document.querySelector('.under').style.setProperty('--cw', `${els.compare.getBoundingClientRect().width}px`);
  addEventListener('resize', syncUnder);

  const dlg = $('credits');
  $('creditsBtn').addEventListener('click', () => (dlg.hidden = false));
  $('creditsClose').addEventListener('click', () => (dlg.hidden = true));
  dlg.addEventListener('click', (e) => e.target === dlg && (dlg.hidden = true));
  addEventListener('keydown', (e) => e.key === 'Escape' && (dlg.hidden = true));
  if (Q.get('credits') === '1') dlg.hidden = false;

  // ---------- recording: t = 0..7 s, deterministic ----------
  const first = byId[Q.get('q')] || byId[C.DEFAULT_QUESTION] || D.questions[0];
  window.__recordFrame = (t) => {
    const text = first.ask;
    load(first);
    showMap = true;
    const n = Math.round(clamp(t / 1.6) * text.length);
    els.prompt.value = text.slice(0, n);
    els.ask.classList.toggle('pressed', t >= 1.65 && t < 1.85);
    applyTimeline(t - 1.9);
  };

  // ---------- start ----------
  const imgs = [...new Set(D.questions.flatMap((q) => [q.before.img, q.after.img, q.map.img]))];
  const decode = imgs.map((src) => {
    const i = new Image();
    i.src = src;
    return i.decode().catch(() => {});
  });
  load(first);
  if (RECORD) window.__recordFrame(0);
  else run(first, EMBED);
  Promise.all([document.fonts.ready, ...decode]).then(() => {
    syncUnder();
    if (RECORD) window.__recordFrame(0);
    window.__ready = true;
  });
})();
