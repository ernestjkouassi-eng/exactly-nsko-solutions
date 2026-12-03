// Private preview gate. Everything under PREFIX is served only to a visitor holding a guest code.
// Only SHA-256 fingerprints of the codes live here; the codes themselves are given to guests by hand.
// To remove a guest, delete their line and deploy. Attempts are limited per visitor address (KV binding HQ).
const PREFIX = '/preview/rtw-c25ee8362f';
const GUESTS = {
  ce351eb04a1c71d89ec73263386aaa56d7a6800ab7b18033bcd676f407cdfcc2: 'owner',
  aa9e37a1784d13d68a3bd39a4389af3ddf1ba7573d1e94b3d3e36ffc56e8cf3e: 'guest-1',
  cbe31799faeccd47778b94c43c0331efbbcc7d402a5d1ed986df4affffe3844e: 'guest-2',
};
const COOKIE = 'rtw_pass';
const MAX_TRIES = 8;
const API = 'https://rluiyojdvkahfjuugqzt.supabase.co';
const CSP = `default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://challenges.cloudflare.com; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ${API}; media-src 'self' blob: mediastream:; font-src 'self' data:; connect-src 'self' data: blob: ${API}; frame-src 'self' https://challenges.cloudflare.com; frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`;            // per address per hour

const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const clean = s => String(s || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40);
const cookieOf = req => { const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)rtw_pass=([A-Z0-9-]{1,40})/); return m ? m[1] : ''; };
const priv = h => { h.set('x-robots-tag', 'noindex, nofollow, noarchive'); h.set('cache-control', 'private, no-store'); h.set('referrer-policy', 'no-referrer'); return h; };

function page(msg, status) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><title>Private preview</title>
<style>
:root{color-scheme:light dark;--bg:#f5f5f7;--card:#fff;--ink:#1d1d1f;--mute:#6e6e73;--line:rgba(0,0,0,.1);--bad:#ff3b30}
@media(prefers-color-scheme:dark){:root{--bg:#000;--card:#1c1c1e;--ink:#f5f5f7;--mute:#98989d;--line:rgba(255,255,255,.14)}}
*{box-sizing:border-box}html,body{height:100%}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.4 -apple-system,BlinkMacSystemFont,"SF Pro Text","Inter","Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased;display:grid;place-items:center;padding:24px}
main{width:100%;max-width:380px;background:var(--card);border-radius:28px;padding:32px 28px;box-shadow:0 20px 60px rgba(0,0,0,.12)}
h1{font-size:28px;line-height:1.1;letter-spacing:-.02em;margin:0 0 8px;font-weight:700}
p{margin:0 0 20px;color:var(--mute);font-size:15px}
label{display:block;font-size:13px;color:var(--mute);margin:0 0 6px}
input{width:100%;height:50px;border-radius:12px;border:1px solid var(--line);background:transparent;color:var(--ink);font:inherit;padding:0 14px;letter-spacing:.06em;text-transform:uppercase}
input:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
button{width:100%;height:50px;margin-top:14px;border:0;border-radius:999px;background:var(--ink);color:var(--bg);font:inherit;font-weight:600;cursor:pointer;transition:transform .15s cubic-bezier(.32,.72,0,1)}
button:active{transform:scale(.97)}button:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.err{color:var(--bad);font-size:14px;margin:12px 0 0;min-height:20px}
small{display:block;margin-top:22px;font-size:11px;letter-spacing:.04em;color:var(--mute);text-align:center}
@media(prefers-reduced-motion:reduce){button{transition:none}}
</style></head><body><main>
<h1>Private preview</h1><p>This demo is invite only. Enter the guest code you were sent.</p>
<form method="post" action="${PREFIX}/_enter" autocomplete="off">
<label for="c">Guest code</label><input id="c" name="code" required autofocus autocapitalize="characters" spellcheck="false" inputmode="text">
<button type="submit">Open the demo</button>
<div class="err" role="alert">${msg || ''}</div>
</form>
<small>CONCEPT BY NSKO SOLUTIONS — NOT AFFILIATED WITH CORTEIZ.</small>
</main></body></html>`;
  return new Response(html, {status, headers: priv(new Headers({'content-type': 'text/html; charset=utf-8'}))});
}

export const isPreview = p => p === PREFIX || p.startsWith(PREFIX + '/');

export async function previewGate(req, env, url) {
  const p = url.pathname;
  if (p === PREFIX) return Response.redirect(url.origin + PREFIX + '/', 302);
  if (p === PREFIX + '/_leave') {
    const h = priv(new Headers({location: PREFIX + '/'}));
    h.append('set-cookie', `${COOKIE}=; Path=${PREFIX}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
    return new Response(null, {status: 302, headers: h});
  }
  if (p === PREFIX + '/_enter') {
    if (req.method !== 'POST') return Response.redirect(url.origin + PREFIX + '/', 302);
    const kv = env.HQ || env.BRIEFS, ip = req.headers.get('cf-connecting-ip') || 'x', k = 'pvrl:' + ip;
    let n = 0;
    if (kv) { n = +(await kv.get(k) || 0); if (n >= MAX_TRIES) return page('Too many tries. Please wait an hour.', 429); }
    let code = '';
    try { code = clean((await req.formData()).get('code')); } catch {}
    if (!code || !GUESTS[await sha(code)]) {
      if (kv) { try { await kv.put(k, String(n + 1), {expirationTtl: 3600}); } catch {} }
      return page('That code is not on the guest list.', 401);
    }
    const h = priv(new Headers({location: PREFIX + '/'}));
    h.append('set-cookie', `${COOKIE}=${code}; Path=${PREFIX}; Max-Age=${60 * 60 * 24 * 14}; HttpOnly; Secure; SameSite=Lax`);
    return new Response(null, {status: 303, headers: h});
  }
  const c = cookieOf(req);
  if (!c || !GUESTS[await sha(c)]) {
    // Pages get the code screen; files (images, scripts, models) get a plain refusal.
    const wantsPage = (req.headers.get('accept') || '').includes('text/html');
    return wantsPage ? page('', 401) : new Response('Private preview', {status: 401, headers: priv(new Headers({'content-type': 'text/plain'}))});
  }
  const r = await env.ASSETS.fetch(req);
  const h = priv(new Headers(r.headers));
  // The static demo needs inline bootstrap scripts, WebAssembly (3D model decoder) and blob workers.
  h.set('content-security-policy', CSP);
  // Build files never change under the same name, so the guest's browser may keep them.
  if (r.ok && /\/_next\/static\/|\/app-demo\/_expo\//.test(p)) h.set('cache-control', 'private, max-age=31536000, immutable');
  else if (r.ok && /\/garments\/|\/draco\//.test(p)) h.set('cache-control', 'private, max-age=86400');
  return new Response(r.body, {status: r.status, statusText: r.statusText, headers: h});
}
