#!/usr/bin/env python3
"""Publish the ten NSKO Lab demos as static pages under public/lab/<name>/app/.

  python3 scripts/v5_lab.py              # copy the demos (fast; re-run after any demo changes)
  python3 scripts/v5_lab.py --previews   # also record the short looping bay clips (slow: a few minutes)
  python3 scripts/build_v5.py            # then build the pages (/lab/, /lab/<name>/ and the home Lab hall)

Source: nsko-solutions/lab/<name>/app/ (each demo's own static app; saved example runs, no keys, no network).
What this does to each copy:
  - leaves the demo's own fonts out and points its CSS at the site's woff2 files in /fonts/v5/
    (Inter 300 is served as Inter 400: no thin type on dark backgrounds);
  - strips source maps and dev files; keeps every licence file that ships with a demo;
  - NSKO Land: before/after satellite pictures turned into WebP (the maps stay PNG, they are tiny);
    NSKO Vigie opens it in its Land panel (/vigie/?layer=land, see scripts/v5_vigie.py);
  - NSKO Breach: only the report and fix viewer of the example run on our practice app. No upstream (Shannon,
    AGPL) code exists in that viewer, and its upstream licence file is left out because no upstream code ships.
  - adds /lab/fit.js and /lab/fit.css (written here, next to readable.js): on phones the panels, buttons, notices
    and footer at the bottom of a demo are stacked in order with 8px gaps so nothing covers anything; every
    Credits link and Simulated data chip sits on a solid Obsidian backing (contrast on light scenes); a few
    per-demo fixes (Factory's Bottleneck tag, line under the name and clock; Land's before/after tags in a narrow
    panel; Breach's notice, severity pills and Before/After labels; Orbit's map lifted clear of the rover card).
    Film capture (?record=1) is left exactly as designed: fit.js does nothing there and fit.css only acts on
    html[data-live], which fit.js sets;
  - canvas chart labels: NSKO Pulse draws its chart text at 14px or more (10px in film capture, as designed);
  - NSKO Build: no orange anywhere, including the paint presets (Burnt orange is now Stone grey; Terracotta, Clay,
    Ochre, Peach and the red-orange Tomato are now Slate grey, Steel grey, Moss, Mist and Heather).
Each demo folder must stay under 15 MB.

Bay clips (--previews): each demo's record mode (?record=1, window.__recordFrame(t)) drawn at 1280x720 CSS,
saved at 480x270, 12 fps for 6 s, encoded to H.264 MP4 (muted). Written to public/media/v5/lab/<name>-loop.mp4
and listed in public/media/v5/lab/previews.json. A demo whose recording fails keeps its still.
"""
import http.server, json, os, pathlib, re, shutil, socketserver, subprocess, sys, tempfile, threading
from PIL import Image

R = pathlib.Path(__file__).resolve().parent.parent
LAB = pathlib.Path('/home/user/nsko/nsko-solutions/lab')
PUB = R / 'public'
OUT = PUB / 'lab'
MEDIA = PUB / 'media/v5/lab'
KEYS = [d['key'] for d in json.loads((R / 'site-src/v5/lab.json').read_text())]
LIMIT = 15 * 1024 * 1024

FONTS = {'D-DIN-Bold': 'D-DIN-Bold', 'D-DIN': 'D-DIN', 'Inter-300': 'Inter-400', 'Inter-400': 'Inter-400',
         'Inter-500': 'Inter-500', 'Inter-600': 'Inter-600'}
SKIP = shutil.ignore_patterns('fonts', '*.map', '.DS_Store', 'node_modules', '*.log', '*.md', 'Thumbs.db')
TEXT = {'.html', '.css', '.js', '.mjs'}

# NSKO Build paint presets: no orange anywhere (brand). Each orange-family swatch keeps its id but gets a new
# name, description and colour; the hex swap also covers the lap siding that was "painted clay".
BUILD_PAINTS = {
    'label:`Terracotta`,category:`colors`,description:`Warm terracotta painted finish`':
        'label:`Slate grey`,category:`colors`,description:`Slate grey painted finish`',
    'label:`Clay`,category:`colors`,description:`Deep clay painted finish`':
        'label:`Steel grey`,category:`colors`,description:`Steel grey painted finish`',
    'label:`Ochre`,category:`colors`,description:`Warm ochre painted finish`':
        'label:`Moss`,category:`colors`,description:`Muted moss green painted finish`',
    'label:`Peach`,category:`colors`,description:`Soft peach painted finish`':
        'label:`Mist`,category:`colors`,description:`Pale mist grey painted finish`',
    'label:`Tomato`,category:`colors`,description:`Warm tomato red painted finish`':
        'label:`Heather`,category:`colors`,description:`Muted heather painted finish`',
    'lap siding, painted clay`': 'lap siding, painted steel grey`',
}
BUILD_HEX = {'c86f4c': '6b7480', '8f4a2e': '858d96', 'b8852f': '7a8259', 'f0c3a0': 'dfe3e6', 'c0594f': '8e8299'}


def rewrite(p):
    t = p.read_text(encoding='utf-8')
    t2 = re.sub(r"(?:\.\.?/)*fonts/(D-DIN-Bold|D-DIN|Inter-300|Inter-400|Inter-500|Inter-600)\.ttf",
                lambda m: f'/fonts/v5/{FONTS[m.group(1)]}.woff2', t)
    t2 = re.sub(r"format\((['\"])truetype\1\)", r"format(\1woff2\1)", t2)
    t2 = t2.replace('type="font/ttf"', 'type="font/woff2"')
    t2 = re.sub(r'\n?//# sourceMappingURL=\S+', '', t2)
    t2 = re.sub(r'/\*# sourceMappingURL=\S+ \*/', '', t2)
    if t2 != t:
        p.write_text(t2, encoding='utf-8')


def copy_demo(key):
    src, dst = LAB / key / 'app', OUT / key / 'app'
    if dst.exists():
        shutil.rmtree(dst)
    ignore = SKIP
    if key == 'breach':
        base = SKIP
        ignore = lambda d, names: set(base(d, names)) | {n for n in names if n.startswith('LICENSE-AGPL')}
    shutil.copytree(src, dst, ignore=ignore)
    for p in dst.rglob('*'):
        if p.is_file() and p.suffix in TEXT:
            rewrite(p)
    drop_importmap(dst)
    # readable text on every screen size (Ernest's rule): site-src/v5/lab-readable.js, shared by all ten demos
    idx = dst / 'index.html'
    h = idx.read_text()
    h = re.sub(r'<html(?![^>]*data-lab)([^>]*)>', lambda m: f'<html{m.group(1)} data-lab="{key}">', h, count=1)
    if '/lab/readable.js' not in h:
        h = h.replace('</head>', '<link rel="stylesheet" href="/lab/readable.css">\n<script src="/lab/readable.js" defer></script>\n</head>', 1)
    if '/lab/fit.js' not in h:
        h = h.replace('</head>', '<link rel="stylesheet" href="/lab/fit.css">\n<script src="/lab/fit.js"></script>\n</head>', 1)
    idx.write_text(h)
    if key == 'build':
        # brand: no orange anywhere. The editor's Tailwind orange selection colours become the one purple and
        # light neutrals; amber (zones, queued) becomes Steel. Bare hex is replaced too (the code compares hex strings).
        swap = {'f97316': '7b3ff0', 'fed7aa': 'e9eaec', 'ffedd5': 'f0f0fa', 'c2410c': '6a2bdb', 'f59e0b': '8c95a0'}
        rx = re.compile(r'(?<![0-9a-fA-F])(' + '|'.join(swap) + r')(?![0-9a-fA-F])', re.I)
        for f in dst.rglob('*.js'):
            t = f.read_text(encoding='utf-8')
            t2 = rx.sub(lambda m: swap[m.group(1).lower()], t)
            # the Burnt orange paint preset becomes a neutral Stone grey
            t2 = t2.replace('label:`Burnt orange`', 'label:`Stone grey`').replace('`Burnt orange painted finish`', '`Stone grey painted finish`')
            t2 = re.sub(r'(?<![0-9a-fA-F])b25a2c(?![0-9a-fA-F])', '9a958f', t2, flags=re.I)
            # the other orange-family paint presets (and the red-orange Tomato) become cool, muted colours
            for old, new in BUILD_PAINTS.items():
                t2 = t2.replace(old, new)
            t2 = re.sub(r'(?<![0-9a-fA-F])(' + '|'.join(BUILD_HEX) + r')(?![0-9a-fA-F])',
                        lambda m: BUILD_HEX[m.group(1).lower()], t2, flags=re.I)
            if t2 != t:
                f.write_text(t2, encoding='utf-8')
    if key == 'build':
        js = ''.join(f.read_text(encoding='utf-8', errors='ignore') for f in dst.rglob('*.js'))
        assert 'Burnt orange' not in js and 'b25a2c' not in js.lower(), 'build: orange paint preset left in'
        left = [w for w in ('label:`Terracotta`', 'label:`Clay`', 'label:`Ochre`', 'label:`Peach`', 'label:`Tomato`', 'painted clay')
                if w in js] + [h for h in BUILD_HEX if h in js.lower()]
        assert not left, f'build: orange-family paint presets left in: {left}'
    if key == 'pulse':
        # chart labels drawn on the canvas: at least 14px (Ernest's rule); film capture keeps its own scale
        f = dst / 'app.js'
        s = f.read_text(encoding='utf-8')
        s2 = s.replace('const fpx = () => Math.max(10, Math.round(',
                       'const fpx = () => Math.max(/[?&]record=1/.test(location.search) ? 10 : 14, Math.round(')
        assert s2 != s, 'pulse: chart font rule not found'
        f.write_text(s2, encoding='utf-8')
    if key == 'breach':
        idx = dst / 'index.html'
        t = idx.read_text()
        t = t.replace('AGPL 3.0. Not for sale. Legal advice pending before any offer. Full text in vendor/.',
                      'The original is AGPL 3.0 (gnu.org/licenses/agpl-3.0). None of its code is in this viewer. Not for sale.')
        # honest credits, the same as the page around it: inspired by Shannon, none of its code here
        t = t.replace('<dt>Original project</dt>', '<dt>Inspired by</dt>')
        t = t.replace(' Kept in its own folder, unchanged.', ' None of its code is in this viewer, and it was not run.')
        assert 'unchanged' not in t and 'Original project' not in t, 'breach credits must say Inspired by'
        idx.write_text(t)
        assert not any('shannon' in p.read_text(errors='ignore').lower() and p.suffix == '.js' for p in dst.rglob('*.js')), 'breach viewer must not hold upstream code'
    if key == 'land':
        data = dst / 'data'
        for png in data.glob('*.png'):
            im = Image.open(png)
            if png.stem.endswith('_map'):
                continue
            im.convert('RGB').save(png.with_suffix('.webp'), 'WEBP', quality=82, method=6)
            png.unlink()
        run = data / 'run.js'
        t = run.read_text()
        t = re.sub(r'(_(?:before|after))\.png', r'\1.webp', t)
        run.write_text(t)
        missing = [m for m in re.findall(r'data/[\w-]+\.(?:png|webp)', t + (dst / 'app.js').read_text()) if not (dst / m).exists()]
        assert not missing, f'land: missing {missing}'
    size = sum(p.stat().st_size for p in dst.rglob('*') if p.is_file())
    big = [p for p in dst.rglob('*.png') if p.stat().st_size > 500 * 1024]
    assert size < LIMIT, f'{key}: {size / 1e6:.1f} MB is over the 15 MB limit'
    assert not big, f'{key}: PNG over 500 KB: {big}'
    return size


def drop_importmap(dst):
    """An inline import map is blocked by the site's CSP (no inline scripts). Resolve its bare imports
    ('three', 'three/addons/...') to relative paths in every module file, then remove the map."""
    idx = dst / 'index.html'
    h = idx.read_text()
    m = re.search(r'<script type="importmap">(.*?)</script>\s*', h, re.S)
    if not m:
        return
    imports = json.loads(m.group(1))['imports']
    def resolve(spec, f):
        for k in sorted(imports, key=len, reverse=True):
            if spec == k or (k.endswith('/') and spec.startswith(k)):
                target = (dst / (imports[k] + spec[len(k):])).resolve()
                rel = os.path.relpath(target, f.parent.resolve()).replace(os.sep, '/')
                return rel if rel.startswith('.') else './' + rel
        return spec
    rx = re.compile(r"""(\bfrom\s*|\bimport\s*\(?\s*)(['"])([^'"./][^'"]*)\2""")
    for f in dst.rglob('*.js'):
        s = f.read_text(encoding='utf-8')
        s2 = rx.sub(lambda mm: mm.group(1) + mm.group(2) + resolve(mm.group(3), f) + mm.group(2), s)
        if s2 != s:
            f.write_text(s2, encoding='utf-8')
    idx.write_text(h.replace(m.group(0), ''))


# ---------- bay clips ----------
CAPTURE = r"""
const { chromium } = require(process.env.PW || 'playwright');
const fs = require('fs');
(async () => {
  const [base, out, keys] = [process.argv[2], process.argv[3], process.argv[4].split(',')];
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const key of keys) {
    const dir = `${out}/${key}`; fs.mkdirSync(dir, { recursive: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 0.375 });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    try {
      await page.goto(`${base}/lab/${key}/app/index.html?record=1`, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction('window.__ready === true && typeof window.__recordFrame === "function"', null, { timeout: 60000 });
      for (let i = 0; i < 72; i++) {
        await page.evaluate((t) => window.__recordFrame(t), 0.4 + i / 12);
        await page.screenshot({ path: `${dir}/f_${String(i).padStart(3, '0')}.png` });
      }
      console.log('ok', key, errs.length ? 'errors: ' + errs.join(' | ') : '');
    } catch (e) { console.log('fail', key, e.message.split('\n')[0]); }
    await page.close();
  }
  await browser.close();
})();
"""


def serve(root):
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k): super().__init__(*a, directory=str(root), **k)
        def log_message(self, *a): pass
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def previews():
    httpd = serve(PUB)
    base = f'http://127.0.0.1:{httpd.server_address[1]}'
    tmp = pathlib.Path(tempfile.mkdtemp(prefix='nsko-lab-loops-'))
    js = tmp / 'capture.cjs'
    js.write_text(CAPTURE)
    env = dict(os.environ)   # needs the normal HOME so Playwright finds its browser
    keys = [k for k in KEYS if k != 'land'] + ['land']
    # land records inside its own app (the Vigie panel is the live view)
    r = subprocess.run(['node', str(js), base, str(tmp), ','.join(keys)], capture_output=True, text=True, env=env, timeout=3600)
    print(r.stdout.strip(), r.stderr.strip()[-800:])
    httpd.shutdown()
    MEDIA.mkdir(parents=True, exist_ok=True)
    listed = {}
    for key in keys:
        frames = sorted((tmp / key).glob('f_*.png')) if (tmp / key).exists() else []
        if len(frames) < 72:
            print('no clip for', key); continue
        mp4 = MEDIA / f'{key}-loop.mp4'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '12', '-i', str(tmp / key / 'f_%03d.png'),
                        '-vf', 'scale=480:270:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '28',
                        '-profile:v', 'main', '-movflags', '+faststart', '-an', str(mp4)], check=True)
        poster = MEDIA / f'{key}-loop.webp'
        Image.open(frames[36]).convert('RGB').resize((480, 270), Image.LANCZOS).save(poster, 'WEBP', quality=72, method=6)
        listed[key] = {'mp4': f'media/v5/lab/{mp4.name}', 'poster': f'media/v5/lab/{poster.name}', 'bytes': mp4.stat().st_size}
        print(f'clip {key}: {mp4.stat().st_size / 1024:.0f} KB')
    old = json.loads((MEDIA / 'previews.json').read_text()) if (MEDIA / 'previews.json').exists() else {}
    old.update(listed)
    (MEDIA / 'previews.json').write_text(json.dumps(old, indent=1))
    shutil.rmtree(tmp, ignore_errors=True)


# ---------- phone layout and contrast on top of readable.js (Ernest's rule 8d) ----------
FIT_JS = r"""// NSKO Lab demos: phone layout and contrast, on top of /lab/readable.js. Written by scripts/v5_lab.py.
//   - phones: the boxes at the bottom of a demo (footer, notice, buttons, panel) are stacked in order, 8px apart,
//     so the larger text never makes one cover another;
//   - every Credits link and Simulated data chip sits on solid Obsidian, so it reads on light scenes too.
// Film capture (?record=1) is left exactly as designed.
(() => {
  'use strict';
  if (/[?&]record=1/.test(location.search)) return;
  const root = document.documentElement;
  root.dataset.live = '';
  const key = root.dataset.lab;
  // bottom first; each box sits 8px above the one before it
  const STACK = {
    build: ['.foot', '.cta', '.stats'],
    circuit: ['.foot', '#notice', '#panel'],
    orbit: ['.foot', '.action', '#team'],
    pulse: ['.foot', '#panel'],
    factory: ['#cta', '#stats'],
    scan: ['#stats'],
  };
  // [box, what sits 8px under it]: the message line and the toast both go under the status bar
  const TOP = {
    orbit: [['.status', '#toast'], ['.status', '.log']],
  };
  const GAP = 8;
  const phone = () => innerWidth <= 600 || matchMedia('(orientation: portrait)').matches;
  const shown = (el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
  // only boxes placed at a fixed distance from the bottom; boxes already in normal flow (readable.css) are left alone
  const placed = (el) => /^(absolute|fixed)$/.test(getComputedStyle(el).position);
  function stack() {
    const list = (STACK[key] || []).map((s) => document.querySelector(s)).filter(Boolean);
    if (!phone()) for (const [, s] of TOP[key] || []) { const el = document.querySelector(s); if (el && el.dataset.fitTop != null) { el.style.removeProperty('top'); delete el.dataset.fitTop; } }
    if (!phone()) { for (const el of list) if (el.dataset.fitStack != null) { el.style.removeProperty('bottom'); el.style.removeProperty('top'); delete el.dataset.fitStack; } return; }
    let prev = null;
    for (const el of list) {
      if (!shown(el)) continue;
      if (!placed(el) && el.dataset.fitStack != null) { el.style.removeProperty('bottom'); el.style.removeProperty('top'); delete el.dataset.fitStack; }
      if (prev && placed(el)) {
        const box = el.offsetParent ? el.offsetParent.getBoundingClientRect() : { bottom: innerHeight };
        const want = Math.round(box.bottom - prev.getBoundingClientRect().top + GAP);
        if (Math.abs(parseFloat(getComputedStyle(el).bottom) - want) > 0.5) {
          el.style.setProperty('bottom', want + 'px', 'important');
          el.style.setProperty('top', 'auto', 'important');
          el.dataset.fitStack = '';
        }
      }
      prev = el;
    }
    for (const [a, b] of TOP[key] || []) {
      const top = document.querySelector(a), el = document.querySelector(b);
      if (!top || !el || !shown(top) || !placed(el)) continue;
      const box = el.offsetParent ? el.offsetParent.getBoundingClientRect() : { top: 0 };
      const want = Math.round(top.getBoundingClientRect().bottom - box.top + GAP);
      if (Math.abs(parseFloat(getComputedStyle(el).top) - want) > 0.5) { el.style.setProperty('top', want + 'px', 'important'); el.dataset.fitTop = ''; }
    }
  }
  // Orbit, short phones: the lowest map targets fell under the rover card. The map and its labels move up together
  // (never into the status bar) until every target and its ring clear the card by 8px. Taps still land right: the
  // app reads the canvas position from getBoundingClientRect.
  // Worked out once per screen size (so the map never jumps while the rovers drive), then kept.
  let lift = 0, liftFor = '', liftSeen = null;
  function liftMap() {
    if (key !== 'orbit') return;
    const size = innerWidth + 'x' + innerHeight;
    if (liftFor === size) return;
    const gl = document.getElementById('gl'), layer = document.getElementById('labels');
    const card = document.querySelector('.team'), bar = document.querySelector('.status');
    if (!gl || !layer || !card || !bar) return;
    let want = 0;
    if (phone() && shown(card)) {
      const objs = [...layer.querySelectorAll('.lbl.obj')].filter((e) => e.getBoundingClientRect().height > 0);
      const all = [...layer.querySelectorAll('.lbl')].filter((e) => e.getBoundingClientRect().height > 0 && getComputedStyle(e).opacity !== '0');
      // before the camera is set the labels sit off the screen: wait for real positions
      const placedOk = all.length && all.every((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + lift * 2; });
      if (objs.length && placedOk) {
        // positions as if not lifted; the target ring sits about 12px under its label
        const low = Math.max(...objs.map((e) => e.getBoundingClientRect().bottom)) + lift + 12;
        const high = Math.min(...all.map((e) => e.getBoundingClientRect().top)) + lift;
        const need = low - (card.getBoundingClientRect().top - GAP);
        const room = high - (bar.getBoundingClientRect().bottom + GAP);
        want = Math.max(0, Math.min(Math.ceil(need + 4), Math.floor(room)));
        // kept once readings 0.6 s apart agree (labels settle as the fonts load and readable.js resizes them)
        const now = performance.now();
        if (!liftSeen || liftSeen.size !== size || Math.abs(liftSeen.want - want) > 2) { liftSeen = { size, want, t: now }; return; }
        if (now - liftSeen.t < 600) return;
        want = Math.max(want, liftSeen.want);
        liftFor = size;
      }
    }
    if (Math.abs(want - lift) < 2) return;
    lift = want;
    // the canvas grows upwards by twice the lift and the app re-frames the map in it (its own resize handler), so
    // the map sits higher by the lift with nothing stretched and no gap at the foot; the labels layer follows
    if (lift) {
      gl.style.setProperty('top', -2 * lift + 'px');
      gl.style.setProperty('height', `calc(100% + ${2 * lift}px)`);
      layer.style.setProperty('translate', `0 ${-2 * lift}px`);
    } else for (const [el, p] of [[gl, 'top'], [gl, 'height'], [layer, 'translate']]) el.style.removeProperty(p);
    dispatchEvent(new Event('resize'));
  }
  const CHIP = /^(simulated data|simulation only|research demo|concept|saved example run|sample designs made by nsko)$/i;
  const INDIALOG = '[role="dialog"], dialog, .sheet, .overlay-panel, .credits, #credits, .card';
  function mark() {
    for (const el of document.body.querySelectorAll('span, a, button, div, p, li')) {
      if (el.children.length || el.closest(INDIALOG)) continue;
      const t = el.textContent.replace(/\s+/g, ' ').trim();
      if (t === 'Credits') el.classList.add('fit-credits');
      else if (CHIP.test(t)) {
        const bg = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
        if (bg && bg.length === 4 && +bg[3] > 0) el.classList.add('fit-chip');   // a translucent pill: make it solid
      }
    }
  }
  let queued = false;
  const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; mark(); stack(); liftMap(); }); };
  const start = () => {
    later();
    setTimeout(later, 600); setTimeout(later, 2000);
    if (key === 'orbit') setInterval(liftMap, 300);   // the map labels move with the camera, not the DOM (cheap once kept)
    new MutationObserver(later).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'data-rd'] });
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(later);
      for (const s of [...(STACK[key] || []), ...(TOP[key] || []).flat()]) { const el = document.querySelector(s); if (el) ro.observe(el); }
    }
    addEventListener('resize', later);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
"""

FIT_CSS = """/* NSKO Lab demos: phone layout and contrast (scripts/v5_lab.py). Acts only when fit.js has set html[data-live]. */
[data-live] .fit-credits { color: #E9EAEC !important; background: #0B0B0D !important; border-radius: 999px !important;
  padding: 4px 12px !important; text-decoration: underline !important; text-underline-offset: 3px; opacity: 1 !important; }
[data-live] .fit-chip { background: #0B0B0D !important; color: #F0F0FA !important; opacity: 1 !important; }
/* Factory: the Bottleneck tag drawn after the machine name */
html[data-lab="factory"][data-live] .lab.bn::before { font-size: max(14px, 0.875rem); color: #F0F0FA; }
/* Factory, wide screens: at 16px the line under the name ran under the prompt box, so it sits on its own row
   under the name. The clock (Simulated day 1, 07:30) sat across the foot of the taller Your line panel: it moves
   to the top right, level with the prompt, over the panel; on narrow landscape screens it stays at the foot and
   the panel stops short of it (and scrolls) */
@media (orientation: landscape) {
  html[data-lab="factory"][data-live] .brand { display: grid; grid-template-columns: auto auto; justify-content: start;
    align-items: center; column-gap: 0.8rem; row-gap: 2px; max-width: calc(50% - min(22rem, 26%) - 3rem); }
  html[data-lab="factory"][data-live] .brand .sub { grid-column: 2; margin-left: 0; white-space: normal; line-height: 1.3; }
}
@media (orientation: landscape) and (min-width: 900px) {
  html[data-lab="factory"][data-live] .clock { top: 2.4rem; bottom: auto; line-height: 1.25; }
  /* on shorter laptop screens (1024x768) the Your line panel ran off the bottom of the demo: it stops 1.5rem short
     and scrolls instead (at 1440x900 it still fits whole) */
  html[data-lab="factory"][data-live] .stats { max-height: calc(100% - 6.2rem - 1.5rem); overflow-y: auto;
    scrollbar-width: thin; scrollbar-color: #8C95A0 transparent; }
}
@media (orientation: landscape) and (max-width: 899.98px) {
  html[data-lab="factory"][data-live] .stats { max-height: calc(100% - 6.2rem - 1.9rem - 36px); overflow-y: auto;
    scrollbar-width: thin; scrollbar-color: #8C95A0 transparent; }
}
/* Breach: the example-run notice under the name */
html[data-lab="breach"][data-live] #label { font-size: 16px !important; }
/* Breach: the severity pills are 16px now; their column is as wide as the widest (Medium, about 80px), so every
   title starts at the same place and none runs under a pill */
html[data-lab="breach"][data-live] .fd { grid-template-columns: minmax(84px, max-content) minmax(0, 1fr); }
/* Breach, phones: the Before and After labels over the code (pseudo-element text, so readable.js cannot see it) */
html[data-lab="breach"][data-live] .cols pre::before { font-size: 14px !important; color: #C9CDD3; }
/* Build: room names on the floor plan were white with a thin outline, unreadable on the light floor */
html[data-lab="build"][data-live] [id^="zone_"][id$="-label"] > div:first-child { color: #F0F0FA !important; background: #0B0B0D;
  text-shadow: none !important; padding: 2px 8px; border-radius: 6px; }
/* Factory, narrow phones: the two buttons wrap instead of running off the edge */
@media (max-width: 380px) {
  html[data-lab="factory"][data-live] .cta { flex-wrap: wrap; justify-content: center; }
  html[data-lab="factory"][data-live] .cta .btn { white-space: normal; }
}
/* Parts, phones: the page keeps to the screen width (the header row pushed it 26px wider at 360) */
@media (max-width: 820px), (max-aspect-ratio: 3/4) {
  html[data-lab="parts"][data-live] .app { grid-template-columns: minmax(0, 1fr); }
  html[data-lab="parts"][data-live] main, html[data-lab="parts"][data-live] aside { min-width: 0; }
}
@media (max-width: 400px) {
  html[data-lab="parts"][data-live] header { padding: 0 10px; gap: 6px; }
  html[data-lab="parts"][data-live] header .fit-credits { padding: 4px 8px !important; }
}
/* Orbit: the mission log sat straight on the light moon surface; each line gets a solid backing */
html[data-lab="orbit"][data-live] .log .ln { grid-template-columns: auto 1fr; justify-self: start; width: fit-content; max-width: 100%;
  padding: 4px 10px; border-radius: 8px; background: rgba(11, 11, 13, 0.92); }
html[data-lab="orbit"][data-live] .log .ln b { color: #C9CDD3; }
/* Pulse: room for 14px chart labels; on phones the panel scrolls rather than squashing the charts */
html[data-lab="pulse"][data-live] #cTrend { min-height: 84px; }
@media (orientation: portrait) { html[data-lab="pulse"][data-live] .panel > * { flex-shrink: 0; } }
/* Land in a narrow panel (inside Vigie, or a phone): before and after tags each keep to their own half */
@media (max-width: 600px) {
  html[data-lab="land"][data-live] .tagb, html[data-lab="land"][data-live] .taga { max-width: calc(50% - 22px); white-space: normal;
    line-height: 1.3; border-radius: 12px; background: rgba(11, 11, 13, 0.9); }
  html[data-lab="land"][data-live] .scale { background: rgba(11, 11, 13, 0.9); }
  html[data-lab="land"][data-live] .prov { white-space: normal; max-width: 100%; }
  html[data-lab="land"][data-live] body.embed .warn { font-size: 16px; }
}
"""


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    shutil.copy2(R / 'site-src/v5/lab-readable.js', OUT / 'readable.js')
    shutil.copy2(R / 'site-src/v5/lab-readable.css', OUT / 'readable.css')
    (OUT / 'fit.js').write_text(FIT_JS)
    (OUT / 'fit.css').write_text(FIT_CSS)
    for key in KEYS:
        print(f'{key}: {copy_demo(key) / 1e6:.1f} MB')
    if '--previews' in sys.argv:
        previews()


if __name__ == '__main__':
    main()
