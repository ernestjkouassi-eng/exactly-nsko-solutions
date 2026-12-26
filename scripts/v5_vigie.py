#!/usr/bin/env python3
"""Copy the built NSKO Vigie globe into public/vigie/ for bay one of the home page.

  python3 scripts/v5_vigie.py      # re-run after every new Vigie build (nsko-solutions/vigie: npm run build)

The Vigie build expects to sit at the site root (/assets, /textures, /fonts, /brand). This copies it under
/vigie/ and rewrites those paths, so nothing else on the site is touched. It also:
  - halves the two earth textures (4096 -> 2048 wide): the globe sits in a panel, phones load far less;
  - adds the NSKO N the build looks for at /brand/nsko-n.svg (missing from dist/brand);
  - adds pause.js, so the home page can stop the globe drawing when bay one is off screen
    (the page posts {vigie: 'pause'} / {vigie: 'play'}; same origin only);
  - adds embed.css: in embed mode (?embed=1, bay one) text no longer shrinks with the frame. The imagery and data
    credit sits on a solid strip at 14px (a condition of using the data), the wordmark sits on a solid panel, the
    Simulated data chip is 14px, and the film-only words and logo ending are hidden (the page has its own heading);
  - leaves out Land (dist/land, 5 MB of satellite pictures): /vigie/?layer=land opens NSKO Land from
    /lab/land/app/ instead (published, with WebP pictures, by scripts/v5_lab.py). The embed hides the controls.
"""
import pathlib, re, shutil
from PIL import Image

R = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path('/home/user/nsko/nsko-solutions/vigie/dist')
LOGO = pathlib.Path('/home/user/nsko/nsko-solutions/films/logo/nsko-n.svg')
OUT = R / 'public/vigie'
BASE = '/vigie'

PAUSE_JS = """// Lets the NSKO home page pause this globe when bay one is off screen (saves battery on phones).
(function () {
  var raf = window.requestAnimationFrame.bind(window), paused = false, queue = [];
  window.requestAnimationFrame = function (cb) {
    if (!paused) return raf(cb);
    queue.push(cb); return 0;
  };
  function play() { if (!paused) return; paused = false; var q = queue; queue = []; q.forEach(function (cb) { raf(cb); }); }
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.vigie === 'pause') paused = true;
    if (e.data.vigie === 'play') play();
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) play(); });
})();
"""

EMBED_CSS = """/* NSKO site: readable text when the globe is embedded in bay one (?embed=1). Never smaller than 14px. */
body.embed #brand { top: 8px; left: 8px; transform: none; gap: 8px; padding: 6px 10px; border-radius: 8px;
  background: rgba(11, 11, 13, 0.92); border: 1px solid rgba(140, 149, 160, 0.35); }
body.embed #logo { height: 16px; }
body.embed .wordmark { font-size: 14px; letter-spacing: 0.18em; text-shadow: none; }
body.embed #status { top: 8px; right: 8px; left: auto; transform: none; font-size: 14px; line-height: 1.2; padding: 6px 10px;
  background: rgba(11, 11, 13, 0.92); color: #F0F0FA; border-color: rgba(140, 149, 160, 0.6); }
body.embed #credit { left: 0; right: 0; bottom: 0; top: auto; transform: none; padding: 6px 10px; text-align: left;
  font-size: 14px; line-height: 1.4; letter-spacing: 0; white-space: normal; color: #E9EAEC; background: #0B0B0D;
  border-top: 1px solid rgba(140, 149, 160, 0.35); text-shadow: none; opacity: 1 !important; }
body.embed #credit:empty { display: none; }
body.embed #word, body.embed #sub, body.embed #ending { display: none; }
@media (max-width: 420px) { body.embed .wordmark { letter-spacing: 0.12em; } }
"""


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(SRC, OUT, ignore=shutil.ignore_patterns('land'))
    for p in list(OUT.rglob('*.js')) + list(OUT.rglob('*.css')) + [OUT / 'index.html']:
        t = p.read_text()
        t2 = re.sub(r'([`\'"(])/(assets|textures|fonts|brand)/', lambda m: f'{m.group(1)}{BASE}/{m.group(2)}/', t)
        t2 = re.sub(r'([`\'"(])/land/', lambda m: f'{m.group(1)}/lab/land/app/', t2)
        if t2 != t:
            p.write_text(t2)
    html = (OUT / 'index.html').read_text()
    html = html.replace('<script type="module"', f'<script src="{BASE}/pause.js"></script>\n    <script type="module"', 1)
    (OUT / 'index.html').write_text(html)
    html = (OUT / 'index.html').read_text()
    html = html.replace('</head>', f'<link rel="stylesheet" href="{BASE}/embed.css">\n  </head>', 1)
    (OUT / 'index.html').write_text(html)
    (OUT / 'embed.css').write_text(EMBED_CSS)
    (OUT / 'pause.js').write_text(PAUSE_JS)
    (OUT / 'brand').mkdir(exist_ok=True)
    shutil.copy2(LOGO, OUT / 'brand/nsko-n.svg')
    for f in ['earth-day.jpg', 'earth-night.jpg']:
        p = OUT / 'textures' / f
        im = Image.open(p).convert('RGB')
        if im.width > 2048:
            im.resize((2048, 1024), Image.LANCZOS).save(p, 'JPEG', quality=82, optimize=True, progressive=True)
    left = [l for l in (OUT / 'assets').glob('*.js') if re.search(r'[`\'"]/(textures|brand|fonts|assets)/', l.read_text())]
    size = sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file())
    print(f'vigie -> {OUT} ({size / 1e6:.1f} MB); unrewritten root paths: {left or "none"}')


if __name__ == '__main__':
    main()
