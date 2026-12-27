// Intake: the "Start a project" enquiry form (POST /api/brief) and portfolio-pack requests (POST /api/portfolio).
// Enquiries are always saved in KV (binding HQ) so they show in the /hq Inbox; they are also copied to the NSKO admin
// Supabase project when the Worker secret SUPABASE_SERVICE_KEY is set (never sent to browsers). Ernest is emailed through
// Resend (RESEND_API_KEY + CONTACT_TO) and pushed through ntfy (NTFY_TOPIC) when those are set.
// Turnstile is checked whenever TURNSTILE_SECRET is set. Honeypot field: "website". Rate limit: 5 sends per hour per IP.
//
// The v5 enquiry form (site-src/v5/enquiry.js) posts multipart form data with form=enquiry:
//   name, email, company (optional), service, idea, budget (bands below), source, step.
// step=review (only used by the no-JavaScript fallback) answers with a "Check your details" page and saves nothing.
// step=send (or no step: older clients) validates, saves and answers {ok:true, ref:"NSKO-XXXXXX"}.
// Browsers that post the form without JavaScript (Accept: text/html) get plain HTML pages instead of JSON.
import {briefStore} from './hq/api.js';
const SB = 'https://rluiyojdvkahfjuugqzt.supabase.co';
const SITE = 'https://nskosolutions.co.uk';
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json', 'cache-control': 'no-store'}});
const clip = (v, n) => String(v ?? '').trim().slice(0, n);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const MIME = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];

// Keep these lists in step with site-src/v5/enquiry.js and scripts/build_v5.py.
export const SERVICES = ['Machine Intelligence', 'Prototype Lab', 'NSKO Secure', 'Platforms', 'Not sure yet'];
export const BUDGETS = ['Under £2k', '£2k to £5k', '£5k to £15k', '£15k to £50k', '£50k+', 'Not sure'];
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

// NSKO- plus six letters and digits, without look-alikes (0/O, 1/I/L).
const REF_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newRef() {
  const b = crypto.getRandomValues(new Uint8Array(6));
  return 'NSKO-' + [...b].map(x => REF_ABC[x % REF_ABC.length]).join('');
}

async function limited(env, ip, kind) {
  const kv = briefStore(env); if (!kv) return false;
  const k = `rl:${kind}:${ip}`, n = +(await kv.get(k) || 0);
  if (n >= 5) return true; await kv.put(k, String(n + 1), {expirationTtl: 3600}); return false;
}
async function human(env, fd, ip) {
  if (!env.TURNSTILE_SECRET) return true;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {method: 'POST', body: new URLSearchParams({secret: env.TURNSTILE_SECRET, response: String(fd.get('cf-turnstile-response') || ''), remoteip: ip})});
    return !!(await r.json()).success;
  } catch { return false; }
}
const sb = (env, path, init = {}) => fetch(SB + path, {...init, headers: {apikey: env.SUPABASE_SERVICE_KEY, authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY, ...(init.headers || {})}});

// Email (Resend) and phone push (ntfy). Returns true when the email was accepted by Resend.
async function notify(env, subject, lines, replyTo) {
  let emailed = false;
  const jobs = [];
  if (env.RESEND_API_KEY && env.CONTACT_TO) jobs.push(fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'},
    body: JSON.stringify({from: env.FROM_EMAIL || 'NSKO Solutions <hello@nskosolutions.co.uk>', to: [env.CONTACT_TO], ...(replyTo ? {reply_to: replyTo} : {}), subject, text: lines.join('\n') + '\n\nOpen the HQ inbox: ' + SITE + '/hq'})})
    .then(r => { emailed = r.ok; }));
  if (env.NTFY_TOPIC) jobs.push(fetch('https://ntfy.sh/' + encodeURIComponent(env.NTFY_TOPIC), {method: 'POST', headers: {Title: subject.replace(/[^\x20-\x7e]/g, '-'), Click: SITE + '/hq'}, body: lines.slice(0, 3).join(' · ')}));
  await Promise.allSettled(jobs);
  return emailed;
}

// Plain-English checks for the v5 enquiry form. Returns {field: message} (empty when all is well).
export function checkEnquiry(f) {
  const e = {};
  if (!f.name) e.name = 'Please tell us your name.';
  if (!f.email) e.email = 'Please add your email address so we can reply.';
  else if (!EMAIL_RE.test(f.email)) e.email = 'That email address does not look right. Check it has an @ and a dot, like name@company.co.uk.';
  if (!SERVICES.includes(f.service)) e.service = 'Please choose a service, or pick “Not sure yet”.';
  if (!f.idea) e.idea = 'Please tell us a little about your idea.';
  else if (f.idea.length < 10) e.idea = 'A few more words would help: what is it, and who is it for?';
  if (!BUDGETS.includes(f.budget)) e.budget = 'Please choose a rough budget, or pick “Not sure”.';
  return e;
}
const LABELS = {name: 'Name', email: 'Email', company: 'Company', service: 'Service', idea: 'Your idea', budget: 'Rough budget'};

// ---------- the no-JavaScript fallback: small HTML pages in the site's look ----------
const wantsHtml = req => { const a = (req.headers.get('accept') || '').toLowerCase(); return a.includes('text/html') && !a.includes('application/json'); };
function page(title, inner, status = 200) {
  const body = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · NSKO Solutions</title><meta name="robots" content="noindex"><meta name="color-scheme" content="light"><meta name="theme-color" content="#F0F0FA"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
@font-face{font-family:"D-DIN";src:url(/fonts/v5/D-DIN-Bold.woff2) format("woff2");font-weight:700;font-display:swap}
@font-face{font-family:"Inter";src:url(/fonts/v5/Inter-400.woff2) format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:"Inter";src:url(/fonts/v5/Inter-600.woff2) format("woff2");font-weight:600;font-display:swap}
*{box-sizing:border-box}html{color-scheme:light}body{margin:0;background:#F0F0FA;color:#1A1C20;font:400 17px/1.6 Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
@media(min-width:900px){body{font-size:18px}}
main{max-width:720px;margin:0 auto;padding:48px 20px 72px}
.panel{background:#FFFFFF;border:1px solid rgba(11,11,13,.12);border-radius:18px;padding:24px 20px;box-shadow:0 1px 2px rgba(11,11,13,.05),0 12px 32px rgba(11,11,13,.08)}
@media(min-width:900px){.panel{padding:40px 44px}}
.k{font:500 14px/1.4 Inter,system-ui,sans-serif;color:#1A1C20;margin:0 0 10px}
h1{font:700 clamp(28px,7vw,44px)/1.06 "D-DIN","Arial Narrow",Arial,sans-serif;text-transform:uppercase;letter-spacing:.06em;margin:0 0 14px;color:#0B0B0D}
p,li{color:#1A1C20}a{color:#0B0B0D;text-underline-offset:3px}b{color:#0B0B0D}
dl{margin:20px 0;display:grid;gap:0}dl div{padding:12px 0;border-top:1px solid rgba(11,11,13,.12)}
dt{font-size:16px;color:#1A1C20}dd{margin:2px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;color:#0B0B0D;font-weight:500}
.ref{font:700 30px/1.1 "D-DIN",Arial,sans-serif;letter-spacing:.08em;margin:6px 0 18px;color:#0B0B0D}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:12px 22px;border-radius:999px;font:600 17px/1.2 Inter,system-ui,sans-serif;text-decoration:none;cursor:pointer;border:1px solid #6A2BDB;background:#6A2BDB;color:#FFFFFF}
.btn:hover{background:#5A22C2;border-color:#5A22C2}
.btn.o{background:#FFFFFF;border-color:rgba(11,11,13,.2);color:#0B0B0D}.btn.o:hover{border-color:#0B0B0D}.row{display:flex;flex-wrap:wrap;gap:12px;margin-top:22px}
:focus-visible{outline:2px solid #0B0B0D;outline-offset:3px}.note{font-size:16px;color:#1A1C20}
</style></head><body><main><div class="panel">${inner}</div></main></body></html>`;
  return new Response(body, {status, headers: {'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
}
const back = `<p class="note">Use your browser’s Back button to return to the form: it keeps what you typed. Or <a href="/start/">open a fresh form</a>.</p>`;
const dl = f => '<dl>' + Object.keys(LABELS).map(k => `<div><dt>${LABELS[k]}</dt><dd>${esc(f[k] || (k === 'company' ? 'Not given' : ''))}</dd></div>`).join('') + '</dl>';
const PROBLEMS = {
  'slow down': ['Please wait a little', 'You have sent several enquiries from here in the last hour. Please try again later, or email us at <a href="mailto:hello@nskosolutions.co.uk">hello@nskosolutions.co.uk</a>.'],
  captcha: ['The spam check did not pass', 'This form needs JavaScript for its spam check. Please turn JavaScript on and try again, or email us at <a href="mailto:hello@nskosolutions.co.uk">hello@nskosolutions.co.uk</a>.'],
  'not configured': ['We could not save it', 'Something went wrong on our side and your enquiry was not saved. Please email us at <a href="mailto:hello@nskosolutions.co.uk">hello@nskosolutions.co.uk</a>.'],
};
function htmlProblem(code, status) {
  const [t, p] = PROBLEMS[code] || ['Something went wrong', 'Please try again, or email us at <a href="mailto:hello@nskosolutions.co.uk">hello@nskosolutions.co.uk</a>.'];
  return page(t, `<p class="k">Start a project</p><h1>${t}</h1><p>${p}</p>${back}`, status);
}
function htmlErrors(errs) {
  return page('Please check the form', `<p class="k">Start a project</p><h1>Please check the form</h1><p>A few things need fixing before we can send it:</p>
<ul>${Object.entries(errs).map(([k, m]) => `<li><b>${LABELS[k]}:</b> ${esc(m)}</li>`).join('')}</ul>${back}`, 400);
}
function htmlReview(f) {
  const hidden = Object.entries({...f, form: 'enquiry', step: 'send'}).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('');
  return page('Check your details', `<p class="k">Step 2 of 3 · Start a project</p><h1>Check your details</h1><p>This is what we will receive. Is it right?</p>${dl(f)}
<form method="post" action="/api/brief">${hidden}<p class="note">By pressing Confirm and send you agree that we use these details to reply to you. Read our <a href="/privacy/">privacy notice</a>.</p>
<div class="row"><button class="btn" type="submit">Confirm and send</button><a class="btn o" href="/start/">Edit</a></div></form>
<p class="note" style="margin-top:18px">To edit without losing what you typed, use your browser’s Back button.</p>`);
}
function htmlDone(ref, email) {
  return page('Thank you', `<p class="k">Step 3 of 3 · Sent</p><h1>Thank you. Your enquiry is in.</h1><p>Your reference:</p><p class="ref">${esc(ref)}</p>
<p>What happens next:</p><ol><li>We read every enquiry and reply within 2 working days${email ? `, to ${esc(email)}` : ''}.</li><li>If it looks like a fit, we book a free 20-minute intro call.</li><li>If you want to go further, we agree a paid consultation and a written plan.</li></ol>
<p class="note">Quote your reference if you email us at <a href="mailto:hello@nskosolutions.co.uk">hello@nskosolutions.co.uk</a>.</p><div class="row"><a class="btn o" href="/">Back to the site</a></div>`);
}

// ---------- POST /api/brief and /api/portfolio ----------
export async function intake(req, env, kind) {
  const html = wantsHtml(req);
  const fail = (code, status, extra = {}) => html ? (extra.fields ? htmlErrors(extra.fields) : htmlProblem(code, status)) : json({ok: false, error: code, ...extra}, status);
  if (req.method !== 'POST') return json({ok: false, error: 'method'}, 405);
  let fd; try { fd = await req.formData(); } catch { return fail('bad form', 400); }
  const v5 = kind === 'brief' && fd.get('form') === 'enquiry';
  const step = clip(fd.get('step'), 10);
  if (fd.get('website')) return html ? htmlDone(newRef(), '') : json({ok: true, ref: newRef()});      // honeypot: look like success, save nothing
  const ip = req.headers.get('cf-connecting-ip') || 'x';

  const email = clip(fd.get('email'), 200), name = clip(fd.get('name'), 120);
  let row, table, subject, lines, rec, f;
  if (v5) {
    f = {name, email, company: clip(fd.get('company'), 160), service: clip(fd.get('service'), 40), idea: clip(fd.get('idea') ?? fd.get('message'), 5000), budget: clip(fd.get('budget'), 40)};
    const errs = checkEnquiry(f);
    if (Object.keys(errs).length) return fail('missing fields', 400, {fields: errs});
    if (step === 'review') return html ? htmlReview(f) : json({ok: true, review: true});   // nothing saved yet
  } else if (!name || !EMAIL_RE.test(email) || !fd.get('consent')) return fail('missing fields', 400);

  if (await limited(env, ip, kind)) return fail('slow down', 429);
  if (!(await human(env, fd, ip))) return fail('captcha', 400);

  const at = new Date().toISOString();
  const ref = kind === 'brief' ? newRef() : '';
  const source = clip(fd.get('source'), 120);
  if (v5) {
    // KV record (what /hq shows). `message` and `budget` keep the names older HQ code reads.
    rec = {ref, name, email, company: f.company, service: f.service, budget: f.budget, message: f.idea, source: source || '/start', form: 'enquiry-v5'};
    row = {sector: '', need: f.service, message: f.idea, budget: f.budget, timeline: '', nda: false, name, company: f.company, email, phone: '', source: `${source || '/start'} · ${ref}`};
    table = 'briefs';
    subject = `New enquiry ${ref}: ${f.company || name} · ${f.service} · ${f.budget}`;
    lines = [`${name} (${f.company || 'no company given'})`, email, `Reference: ${ref}`, `Service: ${f.service}`, `Rough budget: ${f.budget}`, '', 'Their idea:', f.idea];
  } else if (kind === 'brief') {
    const message = clip(fd.get('message'), 5000); if (!message) return fail('missing fields', 400);
    row = {sector: clip(fd.get('sector'), 80), need: clip(fd.get('type'), 200), message, budget: clip(fd.get('budget'), 40), timeline: clip(fd.get('timeline'), 60), nda: !!fd.get('nda'),
      name, company: clip(fd.get('company'), 160), email, phone: clip(fd.get('phone'), 40), source};
    rec = {ref, ...row};
    table = 'briefs'; subject = `New brief ${ref}: ${row.company || name} · ${row.sector || 'no sector'} · ${row.budget || 'budget open'}`;
    lines = [`${name} (${row.company || 'no organisation'})`, email, `Reference: ${ref}`, message.slice(0, 2000)];
    const file = fd.get('file');
    if (file && typeof file === 'object' && file.size) {
      if (file.size > 10 * 1024 * 1024) return fail('file too large', 413);
      if (!MIME.includes(file.type)) return fail('file type', 415);
      const head = new Uint8Array(await file.slice(0, 8).arrayBuffer()), hex = [...head].map(b => b.toString(16).padStart(2, '0')).join('');
      const SIG = {'application/pdf': ['25504446'], 'image/png': ['89504e47'], 'image/jpeg': ['ffd8ff'], 'image/webp': ['52494646'], 'application/msword': ['d0cf11e0'], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['504b0304']};
      if (SIG[file.type] && !SIG[file.type].some(x => hex.startsWith(x))) return fail('file type', 415);
      if (env.SUPABASE_SERVICE_KEY) {
        const path = `${at.slice(0, 10)}/${crypto.randomUUID()}-${clip(file.name, 80).replace(/[^\w.-]/g, '_')}`;
        const up = await sb(env, '/storage/v1/object/briefs/' + path, {method: 'POST', headers: {'content-type': file.type}, body: file.stream()});
        if (up.ok) { row.file_path = path; rec.file_path = path; }
      }
    }
  } else {
    row = {name, company: clip(fd.get('company'), 160), email, interest: clip(fd.get('interest'), 60)};
    table = 'portfolio_requests'; subject = `Portfolio pack request: ${row.company || name}`;
    lines = [`${name} (${row.company || 'no organisation'})`, email, 'Interested in: ' + row.interest];
  }

  // Briefs: always into KV so the HQ Inbox lists them; Supabase gets a copy when its key is set.
  // Portfolio requests: Supabase first, KV only as the fallback (as before).
  const kv = briefStore(env);
  let kvKey = null, saved = false;
  const toKv = async (prefix, value) => { if (!kv) return false; const k = `${prefix}:${at}:${crypto.randomUUID()}`; try { await kv.put(k, JSON.stringify(value)); kvKey = k; return true; } catch { return false; } };
  if (kind === 'brief') {
    rec = {...rec, ip, at, state: 'new', emailed: false};
    saved = await toKv('brief', rec);
    if (env.SUPABASE_SERVICE_KEY) { try { const r = await sb(env, '/rest/v1/' + table, {method: 'POST', headers: {'content-type': 'application/json', prefer: 'return=minimal'}, body: JSON.stringify(row)}); saved = r.ok || saved; } catch {} }
  } else {
    if (env.SUPABASE_SERVICE_KEY) { try { const r = await sb(env, '/rest/v1/' + table, {method: 'POST', headers: {'content-type': 'application/json', prefer: 'return=minimal'}, body: JSON.stringify(row)}); saved = r.ok; } catch {} }
    if (!saved) saved = await toKv(kind, {...row, at, state: 'new'});
  }
  if (!saved) return fail('not configured', 503);

  const emailed = await notify(env, subject, lines, email);
  if (emailed && kvKey && kind === 'brief') { try { await kv.put(kvKey, JSON.stringify({...rec, emailed: true})); } catch {} }
  if (html) return v5 || kind === 'brief' ? htmlDone(ref, email) : page('Thank you', '<h1>Thank you</h1><p>We check each request by hand and will reply.</p>');
  return json(kind === 'brief' ? {ok: true, ref} : {ok: true});
}
