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
    credit sits on a solid strip at 16px (a condition of using the data; a full sentence, so body size), the wordmark sits on a solid panel, the
    Simulated data chip is 14px, and the film-only words and logo ending are hidden (the page has its own heading);
  - adds readable text everywhere else too (the full-screen globe and /vigie/?layer=land inside /lab/land/), film
    capture (?record=1) left exactly as designed: buttons and notices 16px, short labels 14px or more, the imagery
    credit on a solid Obsidian strip at the bottom at 16px (fit.js keeps the buttons and the Land panel above it),
    Credits in Shell, the Land panel fitted to a phone, and on phones the two button rows wrap onto more lines
    (centred) instead of running off the edge, so every view and layer is on screen;
  - light (Ernest, 26 Dec 2026): the day look is the default (the Earth's day side on a pearl backdrop), every word on
    a white pill or strip, the Obsidian N beside the name, the Credits dialog white;
  - brand (Ernest's item 9): the tab and the wordmark say 'NSKO Vigie' (shown in capitals by the CSS), and the tab
    icon is the site's /favicon.svg;
  - the licence notices live in the Credits dialog: in the embed (bay one) the Credits button stays visible, alone,
    bottom right on solid Obsidian at 14px, and opens the full NSKO Vigie in a new tab with Credits open
    (/vigie/#credits opens the dialog once the controls are ready);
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

EMBED_CSS = """/* NSKO site: readable text when the globe is embedded in bay one (?embed=1). Never smaller than 14px. Light. */
body.embed #brand { top: 8px; left: 8px; transform: none; gap: 8px; padding: 6px 12px 6px 9px; border-radius: 999px; }
body.embed #logo { height: 16px; }
body.embed .wordmark { font-size: 14px; letter-spacing: 0.18em; }
body.embed #status { top: 8px; right: 8px; left: auto; transform: none; font-size: 14px; line-height: 1.2; padding: 6px 10px; }
body.embed #credit { left: 0; right: 0; bottom: 0; top: auto; transform: none; padding: 6px 12px; text-align: left;
  font-size: 16px; line-height: 1.4; letter-spacing: 0; white-space: normal; }
body.embed #credit:empty { display: none; }
body.embed #word, body.embed #sub, body.embed #ending { display: none; }
/* the licence notices are in Credits: in the embed only the Credits button shows, bottom right above the credit strip */
body.embed #ui { display: flex; left: auto; right: 8px; bottom: calc(var(--credit-h, 0px) + 8px); align-items: flex-end; gap: 0; }
body.embed #views, body.embed #layers { display: none; }
body.embed #ui button.link { font-size: 14px; line-height: 1.2; min-height: 32px; padding: 6px 12px; border-radius: 999px; }
@media (max-width: 420px) { body.embed .wordmark { letter-spacing: 0.12em; } }
"""


READ_CSS = """/* NSKO site: readable Vigie everywhere (Ernest's rule 8d), light (Ernest, 26 Dec 2026: "not dark ... the apple
   website feel"). The globe shows its day side on a pearl backdrop (look=day, the default on the site); every word sits
   on a white pill or strip in Obsidian or Graphite. body.record (film capture) is left as designed. */
body:not(.record) { background: #ECEDF1; color: #1A1C20; }
body:not(.record) #scrim { display: none; }
body:not(.record) #brand { padding: 7px 14px 7px 10px; border-radius: 999px; background: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(11, 11, 13, 0.12); box-shadow: 0 4px 14px rgba(11, 11, 13, 0.08); }
body:not(.record) .wordmark { font-size: 16px; letter-spacing: 0.24em; color: #0B0B0D; text-shadow: none; }
body:not(.record) #status { font-size: 16px; line-height: 1.2; padding: 7px 14px; color: #1A1C20;
  background: rgba(255, 255, 255, 0.94); border-color: rgba(11, 11, 13, 0.14); box-shadow: 0 4px 14px rgba(11, 11, 13, 0.08); }
body:not(.record) #credit { left: 0; right: 0; bottom: 0; top: auto; transform: none; z-index: 5; padding: 8px 16px;
  text-align: center; font-size: 16px; line-height: 1.4; letter-spacing: 0; white-space: normal; color: #1A1C20;
  background: #FFFFFF; border-top: 1px solid rgba(11, 11, 13, 0.12); text-shadow: none; opacity: 1 !important; }
body:not(.record) #credit:empty { display: none; }
body:not(.record) #ui { bottom: calc(var(--credit-h, 0px) + 12px); gap: 10px; }
body:not(.record) #ui .row { gap: 8px; }
body:not(.record) #layers { opacity: 1; }
body:not(.record) #ui button, body:not(.record) #land-open { font: 500 16px/1.2 Inter, system-ui, sans-serif; padding: 9px 15px;
  min-height: 40px; color: #1A1C20; background: rgba(255, 255, 255, 0.94); border: 1px solid rgba(11, 11, 13, 0.16);
  box-shadow: 0 2px 8px rgba(11, 11, 13, 0.06); }
body:not(.record) #ui button:hover, body:not(.record) #land-open:hover { border-color: #0B0B0D; }
body:not(.record) #ui button[aria-pressed=true] { background: #0B0B0D; border-color: #0B0B0D; color: #FFFFFF; }
/* layers are switches, several on at once: on = white with an Obsidian ring and a tick (one black pill, the view) */
body:not(.record) #layers button[aria-pressed=true] { background: #FFFFFF; color: #0B0B0D; border-color: #0B0B0D;
  box-shadow: inset 0 0 0 1px #0B0B0D, 0 2px 8px rgba(11, 11, 13, 0.06); }
body:not(.record) #layers button[aria-pressed=true]::before { content: "\\2713\\00a0"; }
body:not(.record) #ui button:focus-visible, body:not(.record) #credits button:focus-visible,
body:not(.record) #land-open:focus-visible { outline: 2px solid #0B0B0D; outline-offset: 2px; }
body:not(.record) #ui button.link { color: #1A1C20; background: rgba(255, 255, 255, 0.94); border: 1px solid rgba(11, 11, 13, 0.16);
  border-radius: 999px; min-height: 0; padding: 6px 12px; text-decoration: underline; }
body:not(.record) #land-panel { bottom: max(136px, var(--land-bottom, 136px)); background: rgba(255, 255, 255, 0.96);
  border-color: rgba(11, 11, 13, 0.12); box-shadow: 0 12px 32px rgba(11, 11, 13, 0.12); }
body:not(.record) #land-panel .land-head { border-bottom-color: rgba(11, 11, 13, 0.1); }
body:not(.record) #land-panel .land-chip { font-size: 14px; color: #1A1C20; border-color: rgba(11, 11, 13, 0.18); padding: 4px 10px; white-space: nowrap; }
body:not(.record) #land-panel .land-head .wordmark { font-size: 16px; letter-spacing: 0.2em; white-space: nowrap; }
body:not(.record) #land-panel .land-close { color: #1A1C20; font-size: 26px; min-width: 40px; min-height: 40px; }
body:not(.record) #credits { background: rgba(236, 237, 241, 0.86); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
body:not(.record) #credits .panel { font-size: 16px; line-height: 1.55; max-width: min(820px, 100%); background: #FFFFFF; color: #1A1C20;
  border: 1px solid rgba(11, 11, 13, 0.12); border-radius: 22px; box-shadow: 0 12px 32px rgba(11, 11, 13, 0.12); }
body:not(.record) #credits h2 { font-size: 16px; color: #0B0B0D; }
body:not(.record) #credits h3 { font-size: 16px; color: #0B0B0D; }
body:not(.record) #credits li { color: #1A1C20; }
body:not(.record) #credits a { color: #0B0B0D; }
body:not(.record) #credits pre { font-size: 16px; line-height: 1.5; color: #1A1C20; background: #F0F0FA; white-space: pre-wrap; overflow-wrap: anywhere; }
body:not(.record) #credits button { font-size: 16px; padding: 10px 20px; color: #FFFFFF; background: #0B0B0D; }
@media (max-width: 760px) {
  /* the name and the Simulated data chip side by side at the top (stacked in the middle they touched once on pills) */
  body:not(.record):not(.embed) #brand { left: 10px; right: auto; top: calc(12px + env(safe-area-inset-top)); transform: none;
    gap: 8px; padding: 6px 12px 6px 9px; }
  body:not(.record):not(.embed) #logo { height: 16px; }
  body:not(.record):not(.embed) .wordmark { font-size: 14px; letter-spacing: 0.16em; }
  body:not(.record):not(.embed) #status { left: auto; right: 10px; top: calc(12px + env(safe-area-inset-top)); transform: none;
    font-size: 14px; padding: 7px 11px; }
  body:not(.record) #ui { gap: 8px; }
  /* phones: both button rows wrap onto as many lines as they need, centred, so every view and layer is on screen
     (a sideways-scrolling row hid City, Cockpit, Your company, Film and Land with no sign that it scrolled) */
  body:not(.record) #ui .row { flex-wrap: wrap; justify-content: center; width: 100%; overflow: visible; padding: 0 8px;
    row-gap: 6px; column-gap: 6px; }
  body:not(.record) #ui button { flex: none; padding: 7px 12px; min-height: 40px; }
  body:not(.record) #land-panel { top: 104px; left: 8px; right: 8px; bottom: var(--land-bottom, 200px); }
  body:not(.record) #land-panel .land-head { gap: 8px; padding: 8px 8px 8px 12px; }
  body:not(.record) #land-panel iframe { padding: 10px 8px 0 10px; }
}
@media (max-width: 360px) {
  body:not(.record) #land-panel .land-head .wordmark { letter-spacing: 0.12em; }
}
"""

FIT_JS = """// NSKO site: keeps the Vigie buttons (and the Land panel above them) clear of the imagery credit strip.
(function () {
  function go() {
    var c = document.getElementById('credit'), root = document.documentElement;
    if (!c) return;
    function set() {
      var h = c.textContent.trim() && getComputedStyle(c).display !== 'none' ? c.getBoundingClientRect().height : 0;
      root.style.setProperty('--credit-h', Math.round(h) + 'px');
    }
    set();
    if ('ResizeObserver' in window) new ResizeObserver(set).observe(c);
    new MutationObserver(set).observe(c, { childList: true, characterData: true, subtree: true });
    addEventListener('resize', set);
  }
  // Credits: in the embed (bay one) the button opens the full NSKO Vigie in a new tab with Credits open;
  // the full page opens Credits itself when the address ends in #credits
  function credits() {
    var b = document.getElementById('credits-open');
    if (!b) return;
    if (/[?&]embed=1/.test(location.search)) {
      b.addEventListener('click', function () { window.open('/vigie/globe/#credits', '_blank', 'noopener'); });
    } else if (location.hash === '#credits') {
      var tries = 0;
      (function wait() {
        var body = document.getElementById('credits-body');
        if (body && body.children.length) b.click(); else if (tries++ < 60) setTimeout(wait, 200);
      })();
    }
  }
  function both() { go(); credits(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', both); else both();
})();
"""


def main():
    # v6 (Dec 2026): /vigie/ is a page in the site's chrome (site-src/v6/build_v6.py) and the globe app lives at
    # /vigie/globe/. Keep the chrome page across a rebuild; the app's shell goes to globe/index.html (its paths are
    # absolute, so its assets stay in /vigie/assets, /vigie/textures ...).
    keep = None
    if (OUT / 'index.html').exists() and 'id="credits-open"' not in (OUT / 'index.html').read_text():
        keep = (OUT / 'index.html').read_text()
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
    html = html.replace('</head>', f'<link rel="stylesheet" href="{BASE}/embed.css">\n  <script src="{BASE}/fit.js" defer></script>\n  </head>', 1)
    (OUT / 'index.html').write_text(html)
    # brand: 'NSKO Vigie' in the tab and the wordmark (capitals come from the CSS); the site's favicon
    html = (OUT / 'index.html').read_text()
    html = html.replace('<title>NSKO VIGIE</title>', '<title>NSKO Vigie</title>')
    html = html.replace('<span class="wordmark">NSKO VIGIE</span>', '<span class="wordmark">NSKO Vigie</span>')
    html = re.sub(r'\s*<link rel="icon"[^>]*>', '', html)
    html = html.replace('</title>', '</title>\n    <link rel="icon" href="/favicon.svg" type="image/svg+xml">', 1)
    assert '<title>NSKO Vigie</title>' in html and '<span class="wordmark">NSKO Vigie</span>' in html, 'vigie: name'
    assert html.count('rel="icon"') == 1 and 'id="credits-open"' in html, 'vigie: favicon or Credits button'
    (OUT / 'index.html').write_text(html)
    (OUT / 'embed.css').write_text(READ_CSS + EMBED_CSS)
    (OUT / 'fit.js').write_text(FIT_JS)
    (OUT / 'pause.js').write_text(PAUSE_JS)
    (OUT / 'brand').mkdir(exist_ok=True)
    shutil.copy2(LOGO, OUT / 'brand/nsko-n.svg')
    # the wordmark pill is white now: the Obsidian N beside the name (films/logo, never redrawn)
    shutil.copy2(LOGO.with_name('nsko-n-black.svg'), OUT / 'brand/nsko-n-black.svg')
    html = (OUT / 'index.html').read_text()
    html2 = html.replace('<img id="logo" src="/vigie/brand/nsko-n.svg"', '<img id="logo" src="/vigie/brand/nsko-n-black.svg"', 1)
    assert html2 != html, 'vigie: logo img'
    (OUT / 'index.html').write_text(html2)
    for f in ['earth-day.jpg', 'earth-night.jpg']:
        p = OUT / 'textures' / f
        im = Image.open(p).convert('RGB')
        if im.width > 2048:
            im.resize((2048, 1024), Image.LANCZOS).save(p, 'JPEG', quality=82, optimize=True, progressive=True)
    # light site (Ernest, 26 Dec 2026): the day look (?look=day: day side of the Earth on a pearl backdrop) is the
    # default on the site; ?look=night still shows the night globe
    n = 0
    for p in (OUT / 'assets').glob('*.js'):
        t = p.read_text()
        m = re.search(r'([\w$]+)=([\w$]+)\.get\(`look`\)===`day`', t)
        if not m:
            continue
        day = m.group(1)
        t2 = t.replace(m.group(0), f'{day}=({m.group(2)}.get(`look`)||`day`)===`day`', 1)
        # the film applies the day look (director.js dayLook) only on its own timeline; the interactive globe gets it
        # here, at the top of applyState: the globe's day side faces you on the pearl backdrop
        rx = re.compile(r'function ([\w$]+)\(e,t\)\{([\w$]+)\.fov=e\.fov;')
        assert len(rx.findall(t2)) == 1, 'vigie: applyState not found'
        t2 = rx.sub(lambda a: a.group(0) + f'{day}&&(e.mode===`global`||e.mode===`hall`)&&(e.dayFace=!0,e.earth={{...e.earth,'
                    'day:e.earth.op>0?Math.max(e.earth.day,1):0,night:0,atmo:e.earth.atmo});', t2, count=1)
        p.write_text(t2); n += 1
    assert n == 1, f'vigie: look=day switch not found ({n}); rebuild nsko-solutions/vigie (npm run build)'
    left = [l for l in (OUT / 'assets').glob('*.js') if re.search(r'[`\'"]/(textures|brand|fonts|assets)/', l.read_text())]
    (OUT / 'globe').mkdir(exist_ok=True)
    shutil.move(str(OUT / 'index.html'), str(OUT / 'globe/index.html'))
    if keep:
        (OUT / 'index.html').write_text(keep)
    else:
        print('vigie: no chrome page yet at /vigie/ (run python3 site-src/v6/build_v6.py)')
    size = sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file())
    print(f'vigie -> {OUT} ({size / 1e6:.1f} MB); unrewritten root paths: {left or "none"}')


if __name__ == '__main__':
    main()
