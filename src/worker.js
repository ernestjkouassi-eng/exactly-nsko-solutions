// NSKO Solutions: serves the static site, handles POST /api/contact, and runs HQ (/hq and /api/hq/*).
// Settings (Cloudflare dashboard, Variables and Secrets): SUPABASE_SERVICE_KEY (admin project), NTFY_TOPIC (phone push), TURNSTILE_SITEKEY at build, CONTACT_TO (where briefs are emailed), RESEND_API_KEY, TURNSTILE_SECRET, HQ_PASSWORD.
// Storage: KV binding HQ (briefs, decisions, sign-ins, rate limits). The older binding name BRIEFS still works. Optional: FROM_EMAIL.
import {hqApi, briefStore} from './hq/api.js';
import {hqPage} from './hq/page.js';
import {intake} from './intake.js';
import {isPreview, previewGate} from './preview-gate.js';
import {isKairos, kairosGate} from './kairos-gate.js';

const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json', 'cache-control': 'no-store'}});
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const clip = (s, n) => String(s ?? '').slice(0, n);

async function contact(req, env) {
  if (req.method !== 'POST') return json({ok: false, error: 'method'}, 405);
  let d; try { d = await req.json(); } catch { return json({ok: false, error: 'bad json'}, 400); }
  if (!d || typeof d !== 'object') return json({ok: false, error: 'bad json'}, 400);
  if (d.website) return json({ok: true});                       // honeypot: pretend success
  const f = {name: clip(d.name, 120), company: clip(d.company, 160), email: clip(d.email, 200), phone: clip(d.phone, 40), sector: clip(d.sector, 80), project: clip(d.project, 160), budget: clip(d.budget, 40), timeline: clip(d.timeline, 120), message: clip(d.message, 5000), nda: !!d.nda};
  if (!f.name || !/^\S+@\S+\.\S+$/.test(f.email) || !f.message) return json({ok: false, error: 'missing fields'}, 400);
  const ip = req.headers.get('cf-connecting-ip') || 'x';
  const kv = briefStore(env);
  if (kv) { const k = 'rl:' + ip, n = +(await kv.get(k) || 0); if (n >= 5) return json({ok: false, error: 'slow down'}, 429); await kv.put(k, String(n + 1), {expirationTtl: 3600}); }
  if (env.TURNSTILE_SECRET) {
    const tok = d['cf-turnstile-response'] || d.turnstile || '';
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {method: 'POST', body: new URLSearchParams({secret: env.TURNSTILE_SECRET, response: tok, remoteip: ip})});
    if (!(await r.json()).success) return json({ok: false, error: 'captcha'}, 400);
  }
  // Save first, so a brief is never lost even if email is off or fails. HQ shows these in its Inbox.
  const at = new Date().toISOString(), key = 'brief:' + at + ':' + crypto.randomUUID();
  const rec = {...f, ip, at, state: 'new', emailed: false};
  let saved = false;
  if (kv) { try { await kv.put(key, JSON.stringify(rec)); saved = true; } catch {} }
  const subject = `New NSKO brief: ${f.company || f.name} · ${f.sector} · ${f.budget}`;
  const html = `<h2>${esc(subject)}</h2>` + Object.entries(f).map(([k, v]) => `<p><b>${esc(k)}:</b> ${esc(v)}</p>`).join('');
  let sent = false;
  if (env.RESEND_API_KEY && env.CONTACT_TO) {
    try {
      const r = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'}, body: JSON.stringify({from: env.FROM_EMAIL || 'NSKO Solutions <hello@nskosolutions.co.uk>', to: [env.CONTACT_TO], reply_to: f.email, subject, html})});
      sent = r.ok;
    } catch {}
    if (sent && saved) { try { await kv.put(key, JSON.stringify({...rec, emailed: true})); } catch {} }
  }
  if (!sent && !saved) return json({ok: false, error: 'not configured'}, 503);
  return json({ok: true});
}

// v4.2 URLs -> where that content lives in v5 (home stops are #door ... #start, see scripts/build_v5.py).
// /start is a real page again (the enquiry form on its own, built by scripts/build_v5.py), so it is not redirected.
const MOVED = [
  [/^\/capabilities(\/(intelligent-systems|robotics|secure-platforms|cyber-security))?\/?$/, '/services/'],
  [/^\/lab\/portfolio\/?$/, '/#start'],
  [/^\/lab\/(quadruped|architecture|watch|pendant)\/?$/, '/#lab'],   // only the old v4.2 pages: new Lab demo URLs stay free
  [/^\/projects(\/(nsko|wellspring|pure))?\/?$/, '/'],
  [/^\/impact\/?$/, '/'],
];
const movedTo = p => { for (const [re, to] of MOVED) if (re.test(p)) return to; return null; };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (isPreview(p)) return previewGate(req, env, url);                  // private, invite-only demo
    if (isKairos(p)) return kairosGate(req, env, url);                    // House of Kairos, private until its owner opens it
    if (p === '/api/contact') return contact(req, env);
    if (p === '/api/brief') return intake(req, env, 'brief');
    if (p === '/api/portfolio') return intake(req, env, 'portfolio');
    if (p.startsWith('/api/hq/')) return hqApi(req, env, url);
    if (p === '/hq') return hqPage(req, env);
    if (p.startsWith('/hq/')) return Response.redirect(url.origin + '/hq', 302);
    // NSKO QUANT and GN BETS pages were removed from this site (Ernest, 26 Dec 2026).
    if (/^\/(nsko-quant|gnbets)(\/|$)/.test(p)) return Response.redirect(url.origin + '/', 301);
    // v5 (the warehouse walk) replaced the v4.2 pages: their old URLs go to the right stop or page.
    const moved = movedTo(p);
    if (moved) return Response.redirect(url.origin + moved, 301);
    // Private client demo (TSB app): single-page app under an unguessable path. Deep links load the app shell. Never indexed.
    if (p === '/demo/tsb-efee2628') return Response.redirect(url.origin + '/demo/tsb-efee2628/' + url.search, 301);
    if (p.startsWith('/demo/tsb-efee2628/')) {
      let r = await env.ASSETS.fetch(req);
      if (r.status === 404 && (req.method === 'GET' || req.method === 'HEAD') && !/\.[a-z0-9]{2,5}$/i.test(p)) {
        const u = new URL(req.url); u.pathname = '/demo/tsb-efee2628/'; u.search = '';
        r = await env.ASSETS.fetch(new Request(u, {method: 'GET', headers: req.headers}));
      }
      const h = new Headers(r.headers);
      h.set('x-robots-tag', 'noindex, nofollow, noarchive'); h.set('referrer-policy', 'no-referrer');
      if ((h.get('content-type') || '').includes('text/html')) { h.delete('location'); h.set('cache-control', 'no-cache'); }
      return new Response(req.method === 'HEAD' ? null : r.body, {status: r.status, statusText: r.statusText, headers: h});
    }
    const r = await env.ASSETS.fetch(req);
    if (r.status === 404 && (req.method === 'GET' || req.method === 'HEAD')) return notFound(req, env, r);
    return r;
  },
};

// Any address with no page: the branded NSKO page (public/404.html, built by scripts/build_v5.py) with status 404,
// so people get a way back to the site instead of the browser's own error. wrangler.jsonc also sets
// not_found_handling "404-page"; if Cloudflare has already served that page, it is passed straight through.
async function notFound(req, env, r) {
  if ((r.headers.get('content-type') || '').includes('text/html')) return r;
  let page;
  try {
    const u = new URL(req.url); u.pathname = '/404'; u.search = '';   // html_handling auto-trailing-slash serves 404.html at /404
    page = await env.ASSETS.fetch(new Request(u, {method: 'GET'}));
  } catch { return r; }
  if (!page.ok) return r;
  const h = new Headers(page.headers);
  h.set('content-type', 'text/html; charset=utf-8'); h.set('cache-control', 'no-store'); h.set('x-robots-tag', 'noindex');
  h.delete('location'); h.delete('etag');
  return new Response(req.method === 'HEAD' ? null : page.body, {status: 404, headers: h});
}
