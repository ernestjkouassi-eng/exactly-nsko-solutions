// House of Kairos: private until its owner opens it. This repository is public, so the site's files are kept encrypted
// (AES-256-GCM, renamed) and are opened here, per request, with the code the visitor typed. No code, key or readable file lives in the repository.
// Files come from house-of-kairos/host/lock.mjs in the private repo. To take the site down: remove this file, its two lines in worker.js and the folder.
// Old versions stay in git history, so anyone who has had a code can always open what was pushed while it was in use. A new code (new folder, run
// lock.mjs again) protects later versions only. Safety rests on the code being 16 or more random characters; the limit on tries is only a courtesy.
const PREFIX = '/preview/kairos-e14fc46751';
// On its own domain the house stands at the top of the address; on nskosolutions.co.uk it stays under PREFIX. The files are the same.
const HOST = 'houseofkairoslondon.com', own = h => h === HOST || h === 'www.' + HOST;
const COOKIE = 'hok_pass', MAX_TRIES = 10, DAYS = 30;
const OPEN = { 'k.svg': 'image/svg+xml', 'text.woff2': 'font/woff2', 'display.woff2': 'font/woff2', 'icon.png': 'image/png' };
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', glb: 'model/gltf-binary', bin: 'application/octet-stream' };
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' data: blob:; frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";
const PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
const te = new TextEncoder(), sub = crypto.subtle;
const clean = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 64);
// no-transform: Cloudflare must not add its visitor-counting script to these pages
const head = (o = {}) => new Headers({ 'x-robots-tag': 'noindex, nofollow, noarchive', 'cache-control': 'private, no-store, no-transform', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()', 'strict-transport-security': 'max-age=31536000; includeSubDomains', ...o });
const hkdf = info => ({ name: 'HKDF', hash: 'SHA-256', salt: te.encode('hok-gate-1'), info: te.encode(info) });
const raw = async (env, url, path) => { const r = await env.ASSETS.fetch(new Request(url.origin + PREFIX + path)); if (r.status === 404) return null; if (!r.ok) throw new Error('store ' + r.status); return new Uint8Array(await r.arrayBuffer()); };

// The code opens key.bin; key.bin opens the files. A wrong code fails the cipher's own check, so there is nothing to compare or leak.
let seen = null;
async function keys(env, url, code) {
  if (code.length < 16) return null;
  if (seen && seen.code === code) return seen;
  const k = await raw(env, url, '/key.bin'); if (!k) return null;
  const kek = await sub.deriveKey(hkdf('wrap'), await sub.importKey('raw', te.encode(code), 'HKDF', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  let data; try { data = await sub.decrypt({ name: 'AES-GCM', iv: k.subarray(0, 12) }, kek, k.subarray(12)); } catch { return null; }
  const base = await sub.importKey('raw', data, 'HKDF', false, ['deriveKey']);
  const [files, names] = await Promise.all([sub.deriveKey(hkdf('files'), base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']), sub.deriveKey(hkdf('names'), base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign'])]);
  return seen = { code, files, names };
}

function page(msg, status, B) {
  const o = B + '/open/';
  return new Response(`<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#181818"><title>House of Kairos</title><link rel="icon" href="${o}icon.png">
<style>
@font-face{font-family:D;src:url(${o}display.woff2) format("woff2");font-display:swap}@font-face{font-family:T;src:url(${o}text.woff2) format("woff2");font-display:swap}
*{box-sizing:border-box}html,body{height:100%}body{margin:0;background:#181614;color:#EFE6D8;font:17px/1.45 T,Georgia,serif;display:grid;place-items:center;padding:24px;-webkit-font-smoothing:antialiased}
main{width:100%;max-width:340px;text-align:center}img{width:104px;height:auto;display:block;margin:0 auto 34px}
h1{font:400 34px/1.1 D,Georgia,serif;margin:0 0 10px}p{margin:0 0 30px;color:#B9AE9E}
label{display:block;text-align:left;font-size:14px;color:#B9AE9E;margin:0 0 7px}
input{width:100%;height:52px;border:1px solid #6B5C46;border-radius:0;background:#211E1B;color:#EFE6D8;font:inherit;padding:0 14px;letter-spacing:.08em;text-transform:uppercase}
button{width:100%;height:52px;margin-top:14px;border:0;border-radius:0;background:#C9A66B;color:#181614;font:inherit;cursor:pointer}
input:focus-visible,button:focus-visible{outline:2px solid #EFE6D8;outline-offset:3px}button:active{background:#B8955B}
.err{color:#F0A48F;font-size:15px;margin:14px 0 0;min-height:22px}
</style></head><body><main><img src="${o}k.svg" alt=""><h1>House of Kairos</h1><p>The house is closed for now.</p>
<form method="post" action="${B}/_enter" autocomplete="off"><label for="c">Your code</label><input id="c" name="code" required autofocus autocapitalize="characters" autocorrect="off" spellcheck="false"><button>Open the door</button><div class="err" role="alert">${msg}</div></form></main></body></html>`, { status, headers: head({ 'content-type': 'text/html; charset=utf-8', 'content-security-policy': PAGE_CSP }) });
}

export const isKairos = (p, h) => own(h) || p === PREFIX || p.startsWith(PREFIX + '/');

// a hiccup in the file store is not a wrong code: say so, count nothing, and let the browser try again
export async function kairosGate(req, env, url) {
  if (own(url.hostname) && (url.protocol === 'http:' || url.hostname !== HOST)) return Response.redirect('https://' + HOST + url.pathname + url.search, 301);
  const B = own(url.hostname) ? '' : PREFIX;
  try { return await gate(req, env, url, B); } catch { return req.method === 'POST' ? page('Please try again in a moment.', 503, B) : new Response('Please try again in a moment.', { status: 503, headers: head({ 'content-type': 'text/plain; charset=utf-8', 'retry-after': '5' }) }); }
}

async function gate(req, env, url, B) {
  const go = (to, status, cookie) => { const h = head({ location: to }); if (cookie) h.append('set-cookie', cookie); if (to === B + '/' && cookie && cookie.includes('Max-Age=0')) h.set('clear-site-data', '"cache"'); return new Response(null, { status, headers: h }); };
  const set = (v, age) => `${COOKIE}=${v}; Path=${B || '/'}; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`, plain = (t, status) => new Response(t, { status, headers: head({ 'content-type': 'text/plain; charset=utf-8' }) });
  if (B && url.pathname === B) return go(B + '/', 302);
  let p; try { p = decodeURIComponent(url.pathname.slice(B.length + 1)); } catch { return plain('Not found', 404); }
  if (p === '_leave') return go(B + '/', 302, set('', 0));
  if (p.startsWith('open/')) {
    const f = p.slice(5); if (!Object.hasOwn(OPEN, f)) return plain('Not found', 404);
    const b = await raw(env, url, '/open/' + f); return b ? new Response(b, { headers: head({ 'content-type': OPEN[f], 'cache-control': 'public, max-age=86400' }) }) : plain('Not found', 404);
  }
  if (p === '_enter') {
    if (req.method !== 'POST') return go(B + '/', 302);
    const kv = env.HQ || env.BRIEFS, k = 'hok:' + (req.headers.get('cf-connecting-ip') || 'x'); let n = 0;
    if (kv) { try { n = +(await kv.get(k) || 0); } catch {} if (n >= MAX_TRIES) return page('Too many tries. Please wait an hour.', 429, B); }
    let code = ''; try { code = clean((await req.formData()).get('code')); } catch {}
    if (await keys(env, url, code)) return go(B + '/', 303, set(code, 86400 * DAYS));
    if (kv) { try { await kv.put(k, String(n + 1), { expirationTtl: 3600 }); } catch {} }
    return page('That code does not open the door.', 401, B);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return plain('Not allowed', 405);
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)hok_pass=([A-Z0-9]{16,64})(?:;|$)/), k = m && await keys(env, url, m[1]);
  if (!k) return (req.headers.get('accept') || '').includes('text/html') ? page('', 401, B) : plain('Private', 401);
  const rel = p || 'index.html', name = [...new Uint8Array(await sub.sign('HMAC', k.names, te.encode('name\0' + rel)))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
  const b = await raw(env, url, `/f/${name}.bin`); if (!b) return plain('Not found', 404);
  let body; try { body = await sub.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: te.encode(rel) }, k.files, b.subarray(12)); } catch { return plain('Could not be opened', 500); }
  // built files carry a fingerprint in their name, so the visitor's own browser may keep them
  const kept = /^(a|assets)\//.test(rel);
  return new Response(req.method === 'HEAD' ? null : body, { headers: head({ 'content-type': TYPES[rel.split('.').pop()] || 'application/octet-stream', 'content-security-policy': CSP, ...(kept ? { 'cache-control': 'private, max-age=31536000, immutable' } : {}) }) });
}
