// NSKO Solutions v5: the "Start a project" enquiry form (stop 8 on the home page, and /start/ on its own).
// Three steps on the page: 1 your details, 2 check your details (Edit or Confirm and send), 3 sent, with the reference
// the server returns (NSKO-XXXXXX). It posts to the existing /api/brief (src/intake.js). Without JavaScript the same
// form still works: the server answers with its own "Check your details" page.
// Checks and wording match checkEnquiry() in src/intake.js.
(() => {
  'use strict';
  const form = document.querySelector('form.enq');
  if (!form || !window.fetch || !window.FormData) return;
  const $ = (s, r = form) => r.querySelector(s), $$ = (s, r = form) => [...r.querySelectorAll(s)];
  const mount = form.closest('[data-endpoint]');
  const endpoint = (mount && mount.dataset.endpoint) || form.getAttribute('action') || '/api/brief';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tsKey = (document.querySelector('meta[name="nsko-ts"]') || {}).content || '';
  const MAIL = 'hello@nskosolutions.co.uk';
  // the five services (31 Dec 2026); the two old names stay valid for pages cached before the change
  const SERVICES = ['NSKO Prototype', 'Drones and robots', 'NSKO Vigie', 'NSKO Secure', 'Platforms', 'Not sure yet', 'Machine Intelligence', 'Prototype Lab'];
  const BUDGETS = ['Under £2k', '£2k to £5k', '£5k to £15k', '£15k to £50k', '£50k+', 'Not sure'];
  const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
  const LABELS = {name: 'Your name', email: 'Email', company: 'Company', service: 'Service', idea: 'Your idea', budget: 'Rough budget'};
  const ORDER = ['name', 'email', 'service', 'idea', 'budget'];

  form.noValidate = true;   // our own plain-English messages replace the browser's bubbles
  const step1 = $('[data-part="1"]');
  const summary = $('.enq-sum', step1);

  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const k in attrs || {}) { if (k === 'text') n.textContent = attrs[k]; else if (attrs[k] !== null && attrs[k] !== false) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]); }
    kids.flat().forEach((c) => c != null && n.append(c));
    return n;
  }

  // ---------- step 2: check your details ----------
  const review = el('dl', {class: 'enq-review'});
  const sendBtn = el('button', {class: 'btn enq-btn', type: 'button'}, 'Confirm and send');
  const editBtn = el('button', {class: 'btn o', type: 'button'}, 'Edit');
  const status = el('p', {class: 'enq-status', role: 'alert', hidden: true});
  const tsBox = tsKey ? el('div', {class: 'enq-ts'}) : null;
  const step2 = el('div', {class: 'enq-step', 'data-part': '2', hidden: true},
    el('p', {class: 'enq-k', text: 'Step 2 of 3'}),
    el('h3', {class: 'enq-h', tabindex: '-1', text: 'Check your details'}),
    el('p', {class: 'enq-lead', text: 'This is what we will receive. Is it right?'}),
    review, tsBox,
    el('p', {class: 'note'}, 'By pressing Confirm and send you agree that we use these details to reply to you. Read our ', el('a', {href: '/privacy/', text: 'privacy notice'}), '.'),
    el('div', {class: 'enq-go'}, sendBtn, editBtn),
    status);

  // ---------- step 3: sent ----------
  const refOut = el('p', {class: 'enq-ref'});
  const copyBtn = el('button', {class: 'btn o enq-copy', type: 'button'}, 'Copy reference');
  const copied = el('span', {class: 'enq-copied', 'aria-live': 'polite'});
  const toAddr = el('span');
  const againBtn = el('button', {class: 'btn o', type: 'button'}, 'Send another enquiry');
  const step3 = el('div', {class: 'enq-step', 'data-part': '3', hidden: true},
    el('p', {class: 'enq-k', text: 'Step 3 of 3'}),
    el('h3', {class: 'enq-h', tabindex: '-1', text: 'Thank you. Your enquiry is in.'}),
    el('div', {class: 'enq-refbox'}, el('p', {class: 'enq-reflabel', text: 'Your reference'}), refOut, el('div', {class: 'enq-refrow'}, copyBtn, copied)),
    el('h4', {class: 'enq-sub', text: 'What happens next'}),
    el('ol', {class: 'enq-next'},
      el('li', null, el('b', {text: 'We reply within 2 working days'}), el('span', null, 'We read every enquiry ourselves and write back', toAddr, '.')),
      el('li', null, el('b', {text: 'A free 20-minute intro call'}), el('span', {text: 'If it looks like a fit, we book a short call to talk it through. No charge.'})),
      el('li', null, el('b', {text: 'Then, only if you want to'}), el('span', {text: 'A paid consultation (from £150, ex VAT) and a written plan with a fixed quote.'}))),
    el('p', {class: 'note'}, 'Quote your reference if you email us at ', el('a', {href: 'mailto:' + MAIL, text: MAIL}), '.'),
    el('div', {class: 'enq-go'}, againBtn));
  form.append(step2, step3);

  // ---------- values and checks ----------
  const val = (name) => {
    const f = form.elements[name]; if (!f) return '';
    if (f instanceof RadioNodeList || (f.length && f[0] && f[0].type === 'radio')) { const c = $$(`input[name="${name}"]`).find((r) => r.checked); return c ? c.value : ''; }
    return String(f.value || '').trim();
  };
  const values = () => ({name: val('name'), email: val('email'), company: val('company'), service: val('service'), idea: val('idea'), budget: val('budget')});
  function check(f, only) {
    const e = {};
    const want = (k) => !only || only === k;
    if (want('name') && !f.name) e.name = 'Please tell us your name.';
    if (want('email')) {
      if (!f.email) e.email = 'Please add your email address so we can reply.';
      else if (!EMAIL_RE.test(f.email)) e.email = 'That email address does not look right. Check it has an @ and a dot, like name@company.co.uk.';
    }
    if (want('service') && !SERVICES.includes(f.service)) e.service = 'Please choose a service, or pick “Not sure yet”.';
    if (want('idea')) {
      if (!f.idea) e.idea = 'Please tell us a little about your idea.';
      else if (f.idea.length < 10) e.idea = 'A few more words would help: what is it, and who is it for?';
    }
    if (want('budget') && !BUDGETS.includes(f.budget)) e.budget = 'Please choose a rough budget, or pick “Not sure”.';
    return e;
  }

  // ---------- showing and clearing errors ----------
  const controls = (name) => $$(`[name="${name}"]`).filter((n) => n.type !== 'hidden');
  const errNode = (name) => document.getElementById('enq-' + name + '-err');
  function describe(n, id, on) {
    const ids = (n.getAttribute('aria-describedby') || '').split(/\s+/).filter((x) => x && x !== id);
    if (on) ids.push(id);
    ids.length ? n.setAttribute('aria-describedby', ids.join(' ')) : n.removeAttribute('aria-describedby');
  }
  function setErr(name, msg) {
    const p = errNode(name); if (!p) return;
    p.textContent = msg || ''; p.hidden = !msg;
    const box = p.closest('.fld'); box && box.classList.toggle('bad', !!msg);
    controls(name).forEach((n) => { msg ? n.setAttribute('aria-invalid', 'true') : n.removeAttribute('aria-invalid'); describe(n, p.id, !!msg); });
  }
  function showAll(errs) {
    ORDER.forEach((k) => setErr(k, errs[k]));
    const keys = ORDER.filter((k) => errs[k]);
    summary.textContent = '';
    if (!keys.length) { summary.hidden = true; return; }
    summary.append(el('p', {class: 'enq-sum-h', text: keys.length === 1 ? 'Please fix one thing before you go on:' : `Please fix ${keys.length} things before you go on:`}),
      el('ul', null, keys.map((k) => el('li', null, el('a', {href: '#enq-' + k, 'data-k': k, text: `${LABELS[k]}: ${errs[k]}`})))));
    summary.hidden = false;
    summary.focus();
  }
  summary.addEventListener('click', (ev) => {
    const a = ev.target.closest('a[data-k]'); if (!a) return;
    ev.preventDefault();
    const c = controls(a.dataset.k); const t = c.find((n) => n.checked) || c[0];
    t && t.focus();
  });
  let tried = false;   // after the first "Check your details", every change re-checks its own field
  const touched = new Set();
  form.addEventListener('focusout', (ev) => {
    const n = ev.target; if (!n.name || !ORDER.includes(n.name) || n.type === 'radio') return;
    if (!n.value.trim() && !tried) return;   // do not scold an empty field someone just tabbed past
    touched.add(n.name);
    setErr(n.name, check(values(), n.name)[n.name]);
  });
  const recheck = (ev) => {
    const n = ev.target; if (!n.name || !ORDER.includes(n.name)) return;
    if (n.type === 'radio' || tried || touched.has(n.name) || (errNode(n.name) && !errNode(n.name).hidden)) {
      const msg = check(values(), n.name)[n.name];
      if (!msg || n.type === 'radio' || tried) setErr(n.name, msg);
    }
    if (tried && !summary.hidden && !Object.keys(check(values())).length) summary.hidden = true;
  };
  form.addEventListener('input', recheck);
  form.addEventListener('change', recheck);

  // ---------- moving between steps ----------
  function show(part) {
    [step1, step2, step3].forEach((s, i) => { s.hidden = i + 1 !== part; });
    const s = [step1, step2, step3][part - 1], h = $('.enq-h', s);
    const top = (mount || form).getBoundingClientRect().top;
    if (top < 60 || top > innerHeight * 0.6) (mount || form).scrollIntoView({block: 'start', behavior: reduced ? 'auto' : 'smooth'});
    h && h.focus({preventScroll: true});
  }
  function fillReview(f) {
    review.textContent = '';
    ['name', 'email', 'company', 'service', 'idea', 'budget'].forEach((k) => {
      review.append(el('div', null, el('dt', {text: LABELS[k]}), el('dd', {class: k === 'idea' ? 'long' : null, text: f[k] || (k === 'company' ? 'Not given' : '')})));
    });
  }

  // Turnstile spam check (only when the site was built with a public site key)
  let tsWidget = null, tsLoading = false;
  function turnstile() {
    if (!tsBox) return;
    if (window.turnstile) { if (tsWidget === null) tsWidget = window.turnstile.render(tsBox, {sitekey: tsKey, theme: 'light', size: 'flexible'}); return; }
    if (tsLoading) return; tsLoading = true;
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true;
    s.onload = turnstile;
    document.head.appendChild(s);
  }
  const tsReset = () => { try { if (window.turnstile && tsWidget !== null) window.turnstile.reset(tsWidget); } catch (e) { /* ignore */ } };

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (!step1.hidden) {
      tried = true;
      const f = values(), errs = check(f);
      showAll(errs);
      if (Object.keys(errs).length) return;
      fillReview(f); status.hidden = true; show(2); turnstile();
    }
  });
  editBtn.addEventListener('click', () => { show(1); });
  const problem = (msg, mailLine = true) => {
    status.textContent = '';
    status.append(msg + (mailLine ? ' Your details are still here. You can also email us at ' : ''), mailLine ? el('a', {href: 'mailto:' + MAIL, text: MAIL}) : '', mailLine ? '.' : '');
    status.hidden = false;
  };
  let sending = false;
  sendBtn.addEventListener('click', async () => {
    if (sending) return;
    const f = values(), errs = check(f);
    if (Object.keys(errs).length) { show(1); showAll(errs); return; }
    sending = true; status.hidden = true;
    sendBtn.disabled = true; editBtn.disabled = true; sendBtn.setAttribute('aria-busy', 'true'); sendBtn.textContent = 'Sending…';
    const fd = new FormData(form); fd.set('step', 'send');
    let r = null, j = {};
    try {
      r = await fetch(endpoint, {method: 'POST', body: fd, headers: {accept: 'application/json'}, credentials: 'same-origin'});
      try { j = await r.json(); } catch (e) { j = {}; }
    } catch (e) { r = null; }
    sending = false; sendBtn.disabled = false; editBtn.disabled = false; sendBtn.removeAttribute('aria-busy'); sendBtn.textContent = 'Confirm and send';
    if (r && r.ok && j.ok && j.ref) {
      refOut.textContent = j.ref;
      toAddr.textContent = f.email ? ' to ' + f.email : '';
      copied.textContent = '';
      show(3);
      return;
    }
    tsReset();
    if (j.fields) { show(1); showAll(j.fields); return; }
    if (!r) return problem('We could not reach our server. Check your internet connection and press Confirm and send again.');
    if (j.error === 'slow down') return problem('You have sent several enquiries from here in the last hour. Please wait a little and try again.');
    if (j.error === 'captcha') return problem('The spam check did not finish. Please wait for it to show a tick, then press Confirm and send again.', false);
    problem('Sorry, something went wrong on our side and your enquiry was not sent. Please try again in a minute.');
  });
  copyBtn.addEventListener('click', async () => {
    const t = refOut.textContent;
    try { await navigator.clipboard.writeText(t); copied.textContent = 'Copied'; }
    catch (e) { const rng = document.createRange(); rng.selectNodeContents(refOut); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(rng); copied.textContent = 'Selected: press copy on your device'; }
  });
  againBtn.addEventListener('click', () => {
    form.reset(); tried = false; touched.clear(); ORDER.forEach((k) => setErr(k, '')); summary.hidden = true; tsReset();
    show(1);
  });
})();
