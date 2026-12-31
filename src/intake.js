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
// The five services (31 Dec 2026). 'Machine Intelligence' and 'Prototype Lab' (the old names) stay valid, so a form on a
// page cached before the change still sends.
export const SERVICES = ['NSKO Prototype', 'Drones and robots', 'NSKO Vigie', 'NSKO Secure', 'Platforms', 'Not sure yet', 'Machine Intelligence', 'Prototype Lab'];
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
// the NSKO Solutions logo (black lockup, public/media/v5/logo/nsko-lockup-black.svg, inlined so it shows even if
// the page is saved or opened offline), at the top of every no-JavaScript page
const LOGO = '<a class="logo" href="/" aria-label="NSKO Solutions home"><svg role="img" aria-label="NSKO Solutions" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 7531.4 1467.28"><g fill="#0B0B0D" fill-rule="evenodd"><path d="M933.25 136.91L928.6 145.38L927.18 368.02L925.92 871.81C925.84 904.41 880.14 911.44 866.34 882.22L496.46 98.96C489.22 83.63 451.2 89.73 437.65 91.7C379.58 100.12 323.3 110.56 268.28 131.67C220.06 150.17 176.35 182.16 141.08 219.44C60.93 304.16 25.92 412.73 11.07 526.4C7.34 554.94 3.34 583.96 2.95 612.78L0 829.29C-1.87 966.3 15.18 1155.33 96.99 1269.79C131.41 1317.94 175.12 1362.1 228.03 1389.58C242.43 1397.06 271.68 1419.61 286.48 1402.59C288.34 1400.45 290.88 1396.67 290.88 1393.69L293.17 670.09C293.27 638.52 338.33 630.16 351.59 658.27L721.58 1442.16C728.51 1456.83 764.33 1451.75 777.33 1450.16C836.2 1442.96 882.18 1431.73 938.41 1413.69C963.23 1405.72 986.36 1392.83 1008.33 1379.02C1134.21 1299.94 1189.68 1156.75 1206.64 1015.03C1209.21 993.56 1214.44 971.92 1214.78 950.25L1218.07 745C1220.76 577.33 1209.1 367.65 1092.62 235.97C1060.9 200.11 1024.08 167.8 980.86 146.53C968.33 140.36 946.27 124.11 933.25 136.91Z"/><path d="M1899.6 1.54L1899.6 937.36L2018.55 937.36L2018.55 115.54L2905.96 937.36L3077.05 937.36L3077.05 1.54L2958.31 1.54L2958.31 823.1L2071.01 1.54L1899.6 1.54Z M4560.67 1.12L3668.11 1.12C3519.16 1.12 3398.42 120.22 3398.42 267.12C3398.42 414.03 3519.16 533.12 3668.11 533.12L4315.8 533.12C4393.47 533.12 4456.42 596.7 4456.42 675.12C4456.42 753.55 4393.47 817.12 4315.8 817.12L3415.67 817.12L3415.67 938.12L4319.93 938.12C4462.6 938.12 4578.25 820.38 4578.25 675.12C4578.25 529.87 4462.6 412.12 4319.93 412.12L3670.79 412.12C3587.55 412.12 3520.08 347.43 3520.08 267.62C3520.08 187.82 3587.55 123.12 3670.79 123.12L4560.67 123.12L4560.67 1.12Z M5018.17 409.73L5018.17 1.54L4899.35 1.54L4899.35 937.36L5018.17 937.36L5018.17 535.15L5124.44 535.15L5830.45 937.36L6025.47 937.36L5257.34 470.28L6029.28 1.54L5832.4 1.54L5123.79 409.73L5018.17 409.73Z M6724.64 1.64L7157.42 1.64C7364.47 1.64 7531.4 169.8 7531.4 378.38L7531.4 561.66C7531.4 770.24 7364.47 938.39 7157.42 938.39L6724.64 938.39C6517.58 938.39 6350.65 770.24 6350.65 561.66L6350.65 378.38C6350.65 169.8 6517.58 1.64 6724.64 1.64Z M6770.65 121.89L7111.4 121.89C7274.84 121.89 7411.65 261.57 7411.65 428.44L7411.65 511.6C7411.65 678.47 7274.84 818.14 7111.4 818.14L6770.65 818.14C6607.21 818.14 6470.4 678.47 6470.4 511.6L6470.4 428.44C6470.4 261.57 6607.21 121.89 6770.65 121.89Z"/><path d="M2058.51 1311.2C2070.4 1301.15 2057.21 1281.09 2049.42 1272.9C2029.52 1251.95 1997.85 1241.25 1969.06 1249.07C1888.68 1270.92 1913.74 1345.62 1940.04 1353.81L2002.71 1373.34C2047.14 1387.17 2050.34 1427.42 2011.68 1437.7C2003.19 1439.96 1995.27 1438.7 1986.7 1438.33C1946.2 1436.57 1954.12 1416.89 1939.41 1401.65C1933.69 1395.73 1920.74 1393.95 1914.42 1400.14C1899.34 1414.86 1933.92 1463.8 1951.96 1463.8L2010.66 1463.8C2069.44 1463.8 2096.35 1374.31 2035.88 1354.35L1956.02 1328C1936.91 1321.69 1943.11 1274.63 1989.5 1275.04C2032.37 1275.41 2035.58 1330.6 2058.51 1311.2Z M2692.82 1247.96L2692.82 1247.96C2751.14 1247.96 2790.69 1292.26 2790.69 1357.59L2790.69 1357.59C2790.69 1422.91 2751.14 1467.21 2692.82 1467.21L2692.82 1467.21C2634.5 1467.21 2594.94 1422.91 2594.94 1357.59L2594.94 1357.59C2594.94 1292.26 2634.5 1247.96 2692.82 1247.96Z M2692.82 1275.96L2692.82 1275.96C2732.98 1275.96 2760.44 1309.11 2760.44 1357.59L2760.44 1357.59C2760.44 1406.06 2732.98 1439.21 2692.82 1439.21L2692.82 1439.21C2652.65 1439.21 2625.19 1406.06 2625.19 1357.59L2625.19 1357.59C2625.19 1309.11 2652.65 1275.96 2692.82 1275.96Z M3321.65 1251.12L3321.65 1463.8L3452.34 1463.8L3452.34 1436.59L3352.44 1436.59L3352.44 1251.12L3321.65 1251.12Z M3978.67 1249.12L3978.67 1393.32C3978.67 1434.75 4017.18 1468.34 4064.67 1468.34C4112.17 1468.34 4150.67 1434.75 4150.67 1393.32L4150.67 1249.12L4117.67 1249.12L4117.67 1381.08C4117.67 1412.35 4093.94 1437.69 4064.67 1437.69C4035.4 1437.69 4011.67 1412.35 4011.67 1381.08L4011.67 1249.12L3978.67 1249.12Z M4772.54 1463.8L4772.54 1281.02L4840.77 1281.02L4840.77 1251.12L4673.1 1251.12L4673.1 1281.02L4740.92 1281.02L4740.92 1463.8L4772.54 1463.8Z M5369.8 1251.12L5369.8 1463.8L5396.99 1463.8L5396.99 1251.12L5369.8 1251.12Z M6029.44 1248.03L6029.44 1248.03C6087.76 1248.03 6127.32 1292.33 6127.32 1357.65L6127.32 1357.65C6127.32 1422.97 6087.76 1467.28 6029.44 1467.28L6029.44 1467.28C5971.12 1467.28 5931.57 1422.97 5931.57 1357.65L5931.57 1357.65C5931.57 1292.33 5971.12 1248.03 6029.44 1248.03Z M6029.44 1276.03L6029.44 1276.03C6069.61 1276.03 6097.07 1309.17 6097.07 1357.65L6097.07 1357.65C6097.07 1406.13 6069.61 1439.28 6029.44 1439.28L6029.44 1439.28C5989.28 1439.28 5961.82 1406.13 5961.82 1357.65L5961.82 1357.65C5961.82 1309.17 5989.28 1276.03 6029.44 1276.03Z M6690.08 1463.8L6690.08 1307.11L6795.16 1460.61L6827.78 1460.61L6827.78 1252.26L6797.01 1252.26L6797.01 1406.72L6692.3 1252.26L6659.18 1252.26L6659.18 1463.8L6690.08 1463.8Z M7507.33 1311.3C7519.22 1301.25 7506.03 1281.19 7498.24 1273C7478.34 1252.05 7446.67 1241.35 7417.88 1249.17C7337.5 1271.02 7362.56 1345.72 7388.86 1353.91L7451.53 1373.43C7495.96 1387.27 7499.16 1427.52 7460.5 1437.8C7452.02 1440.05 7444.09 1438.79 7435.52 1438.42C7395.02 1436.67 7402.94 1416.98 7388.23 1401.75C7382.51 1395.83 7369.57 1394.05 7363.24 1400.23C7348.16 1414.96 7382.74 1463.8 7400.78 1463.8L7459.48 1463.8C7518.27 1463.8 7545.17 1374.41 7484.7 1354.45L7404.84 1328.1C7385.73 1321.79 7391.93 1274.73 7438.32 1275.13C7481.19 1275.51 7484.4 1330.69 7507.33 1311.3Z"/></g></svg></a>';
function page(title, inner, status = 200) {
  const body = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · NSKO Solutions</title><meta name="robots" content="noindex"><meta name="color-scheme" content="light"><meta name="theme-color" content="#F0F0FA"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
@font-face{font-family:"D-DIN";src:url(/fonts/v5/D-DIN-Bold.woff2) format("woff2");font-weight:700;font-display:swap}
@font-face{font-family:"Inter";src:url(/fonts/v5/Inter-400.woff2) format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:"Inter";src:url(/fonts/v5/Inter-600.woff2) format("woff2");font-weight:600;font-display:swap}
*{box-sizing:border-box}html{color-scheme:light}body{margin:0;background:#F0F0FA;color:#1A1C20;font:400 17px/1.6 Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
@media(min-width:900px){body{font-size:18px}}
main{max-width:720px;margin:0 auto;padding:28px 20px 72px}
.logo{display:inline-block;margin:0 0 24px;line-height:0}.logo svg{display:block;height:34px;width:auto}@media(min-width:900px){.logo svg{height:40px}}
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
</style></head><body><main>${LOGO}<div class="panel">${inner}</div></main></body></html>`;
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
