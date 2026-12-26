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
    idx.write_text(h)
    if key == 'build':
        # brand: no orange anywhere. The editor's Tailwind orange selection colours become the one purple and
        # light neutrals; amber (zones, queued) becomes Steel. Bare hex is replaced too (the code compares hex strings).
        swap = {'f97316': '7b3ff0', 'fed7aa': 'e9eaec', 'ffedd5': 'f0f0fa', 'c2410c': '6a2bdb', 'f59e0b': '8c95a0'}
        rx = re.compile(r'(?<![0-9a-fA-F])(' + '|'.join(swap) + r')(?![0-9a-fA-F])', re.I)
        for f in dst.rglob('*.js'):
            t = f.read_text(encoding='utf-8')
            t2 = rx.sub(lambda m: swap[m.group(1).lower()], t)
            if t2 != t:
                f.write_text(t2, encoding='utf-8')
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


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    shutil.copy2(R / 'site-src/v5/lab-readable.js', OUT / 'readable.js')
    shutil.copy2(R / 'site-src/v5/lab-readable.css', OUT / 'readable.css')
    for key in KEYS:
        print(f'{key}: {copy_demo(key) / 1e6:.1f} MB')
    if '--previews' in sys.argv:
        previews()


if __name__ == '__main__':
    main()
