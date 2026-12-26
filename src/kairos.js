// House of Kairos (houseofkairoslondon.com): a site of its own that shares this Worker. Opened to the public by its owner on 26 Dec 2026.
// Its files are in public/house-of-kairos, put there by house-of-kairos/host/public.sh in the kairos repo. Do not edit them here.
// To close it again: go back to src/kairos-gate.js and public/preview/kairos-e14fc46751 in git history (the commit before this file).
const HOST = 'houseofkairoslondon.com', DIR = '/house-of-kairos', OLD = '/preview/kairos-e14fc46751';
const under = (p, d) => p === d || p.startsWith(d + '/'), own = h => h === HOST || h === 'www.' + HOST;
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' data: blob:; frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";
const LOST = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>House of Kairos</title><style>html,body{height:100%}body{margin:0;background:#181614;color:#EFE6D8;font:18px/1.5 Georgia,serif;display:grid;place-items:center;text-align:center}a{color:#D2B885}</style></head><body><main><h1 style="font-weight:400">That room is not here.</h1><p><a href="/">Back to the front door</a></p></main></body></html>`;
const dress = (r, cache) => {
  const h = new Headers(r.headers);
  for (const [k, v] of Object.entries({ 'cache-control': cache, 'content-security-policy': CSP, 'referrer-policy': 'strict-origin-when-cross-origin', 'x-content-type-options': 'nosniff', 'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()', 'strict-transport-security': 'max-age=31536000' })) h.set(k, v);
  return new Response(r.body, { status: r.status, headers: h });
};

export const isKairos = (p, h) => own(h) || under(p, DIR) || under(p, OLD);

export async function kairos(req, env, url) {
  const home = 'https://' + HOST, p = url.pathname;
  if (!own(url.hostname)) return Response.redirect(home + '/', 302);                 // the old preview address, and the files' own folder
  if (url.protocol === 'http:' || url.hostname !== HOST) return Response.redirect(home + p + url.search, 301);
  if (req.method !== 'GET' && req.method !== 'HEAD') return Response.redirect(home + '/', 303);
  if (p === '/index.html' || p === '/_enter' || p === '/_leave') return Response.redirect(home + '/', 302);
  const r = await env.ASSETS.fetch(new Request(home + DIR + p, { method: req.method, headers: req.headers }));
  if (r.status !== 200 && r.status !== 206 && r.status !== 304) return dress(new Response(req.method === 'HEAD' ? null : LOST, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } }), 'no-store');
  // built files carry a fingerprint in their name. no-transform: Cloudflare must not add its visitor-counting script to the page
  return dress(r, /^\/(a|assets)\//.test(p) ? 'public, max-age=31536000, immutable' : p.startsWith('/share/') ? 'public, max-age=86400' : 'public, max-age=0, must-revalidate, no-transform');
}
