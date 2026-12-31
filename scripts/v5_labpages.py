"""The NSKO Lab pages in the v6 "street" chrome: /lab/ (the hub) and /lab/<name>/ (one page per demo).

    python3 scripts/v5_labpages.py        # builds the eleven Lab pages on their own, then the sitemap

scripts/build_v5.py also imports this file: bay() for its old home stop 7 and write(globals()) at the end. write()
reads nothing from build_v5's globals (never g['page'] or g['LABJS']): it has its own copies of MEDIA and img().
The page shell (head, header, menu, footer, banned-word guard) comes from site-src/v6/chrome.py (see CHROME.md);
the Lab look is site-src/v6/pages/lab.css and the demo loader site-src/v6/pages/lab.js.
Words, labels and credits: site-src/v5/lab.json (read by the homepage and /warehouse/ too: do not rename its fields).
The demos themselves are static copies made by scripts/v5_lab.py in public/lab/<name>/app/; the looping card clips
come from `python3 scripts/v5_lab.py --previews` (listed in public/media/v5/lab/previews.json).
"""
import html, json, pathlib, re, sys

R = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(R / 'site-src/v6'))
import chrome as C  # noqa: E402  (the shared v6 page chrome)

LABJ = json.loads((R / 'site-src/v5/lab.json').read_text())
_pv = R / 'public/media/v5/lab/previews.json'
PREVIEWS = json.loads(_pv.read_text()) if _pv.exists() else {}
_mj = R / 'public/media/v5/media.json'
MEDIA = json.loads(_mj.read_text()) if _mj.exists() else {}
e = html.escape
# Four demos (robotics, factory, scan, pulse) have existing credits in lab.json that name an AI model. The brief keeps
# that copy word for word, so only those pages may carry the word; no new copy uses it.
KEEP_AI = {'robotics', 'factory', 'scan', 'pulse'}


def img(key, alt, sizes, cls='', w=None, media=None):
    """Same output as scripts/build_v5.py img(): the 480/800 stills from media.json, lazy by default."""
    files = [f for f in (media or MEDIA).get(key, []) if f.startswith('media/')]
    if not files: return ''
    srcset = ', '.join(f'/{f} {re.search(r"-(\d+)\.webp", f).group(1)}w' for f in files)
    return f'<img class="{cls}" src="/{files[0]}" srcset="{srcset}" sizes="{sizes}" width="16" height="9" alt="{e(alt)}" loading="lazy" decoding="async">'


def bay(d, g, h='h3'):
    """v5 only (scripts/build_v5.py home stop 7): one lit bay. The v6 Lab pages use card() below."""
    key, name = d['key'], d['name']
    concept = any('concept picture' in x for x in g['MEDIA'].get('lab/' + key, []))
    alt = name + (' concept picture' if concept else ' 3D model')
    pic = g['img']('lab/' + key, alt, '(min-width: 1100px) 220px, (min-width: 760px) 45vw, 112px')
    pv = PREVIEWS.get(key)
    clip = (f'<video class="loop" muted loop playsinline preload="none" aria-hidden="true" tabindex="-1" width="480" height="270" data-src="/{pv["mp4"]}"></video>'
            if pv else '')
    chip = '<span class="chip">Concept</span>' if concept else ''
    tags = ''.join(f'<li>{e(x)}</li>' for x in d['tags'])
    return (f'<li data-lab="{key}"><div class="pic">{pic}{clip}{chip}</div><div class="bay-t"><{h} class="din pname">{e(name)}</{h}>'
            f'<p>{e(d["one"])}</p><ul class="tags" aria-label="Labels">{tags}</ul>'
            f'<a class="btn o open" href="/lab/{key}/">Open<span class="vh"> {e(name)}</span></a></div></li>')


# ---------------------------------------------------------------------------------------------------- v6 pages
def _is_concept(key, media):
    return any('concept picture' in x for x in media.get('lab/' + key, []))


def _split(name):
    """'NSKO Robotics' -> ('NSKO', 'Robotics'): the product word gets the blackletter accent, as on the homepage."""
    a, _, b = name.partition(' ')
    return (a, b) if b else ('', name)


def card(i, d, media, imgf):
    """One Lab card on /lab/: still (a muted clip plays on wider screens), number, name, line, one, labels, Open.
    The Open link stretches over the whole card, so the card is one big tap target."""
    key, name = d['key'], d['name']
    concept = _is_concept(key, media)
    pic = imgf('lab/' + key, name + (' concept picture' if concept else ' 3D model'),
               '(min-width: 1280px) 260px, (min-width: 640px) 46vw, 92vw')
    pic = pic.replace('width="16" height="9"', 'width="800" height="450"')
    pv = PREVIEWS.get(key)
    clip = (f'<video class="loop" muted loop playsinline preload="none" aria-hidden="true" tabindex="-1" width="480" height="270" data-src="/{pv["mp4"]}"></video>'
            if pv else '')
    chip = '<span class="chip chip-pw lc-concept">Concept</span>' if concept else ''
    tags = ''.join(f'<li class="chip chip-sm chip-lt">{e(x)}</li>' for x in d['tags'])
    return f'''
<li class="lc" data-lab="{key}">
  <div class="lc-pic">{pic}{clip}{chip}</div>
  <div class="lc-b">
    <p class="mono lc-n">Lab {i + 1:02d} / {len(LABJ)}</p>
    <h2 class="lc-h">{e(name)}</h2>
    <p class="lc-line">{e(d["line"])}</p>
    <p class="lc-one">{e(d["one"])}</p>
    <ul class="lc-tags" aria-label="Labels">{tags}</ul>
    <a class="lc-open" href="/lab/{key}/">Open<span class="vh"> {e(name)}</span></a>
  </div>
</li>'''


def end_band(second):
    """The closing band on every Lab page: the site's own lines, Start a project, and one more link."""
    return f'''
<section class="lab-end" aria-labelledby="lab-end-h">
  <p class="kicker mono"><span>Start</span> Built by NSKO.</p>
  <h2 class="lab-end-h" id="lab-end-h">Bring us the hard <span class="goth">problem.</span></h2>
  <p class="lab-end-p">Start a project. Free 20-minute intro call.</p>
  <div class="btn-row"><a class="pill pill-xl" href="/start/">Start a project</a>{second}</div>
</section>'''


def index_page(css, js, media, imgf):
    cards = ''.join(card(i, d, media, imgf) for i, d in enumerate(LABJ))
    inner = f'''
<section class="pg lab-top" aria-labelledby="lab-h">
  <div class="pg-top">
    <p class="kicker mono"><span>The NSKO Lab</span> {len(LABJ)} working demos</p>
    <h1 class="pg-h1" id="lab-h">The NSKO <span class="goth">Lab</span></h1>
    <p class="pg-lede">Ten working demos, one for each Lab product. Each one opens in a few seconds, works on a phone and has one clear thing to try.</p>
    <p class="note lab-top-note">Built by NSKO on open source. Every demo plays saved example runs or simulated data on your device: no keys, no accounts, nothing sent anywhere. The original projects and their licences are credited on each demo’s page.</p>
  </div>
</section>
<section class="lab-band" aria-label="The ten Lab demos">
  <ul class="lab-cards">{cards}
  </ul>
</section>{end_band('<a class="txt-link" href="/warehouse/">Walk the warehouse</a>')}'''
    return C.page('/lab/', 'The NSKO Lab · NSKO Solutions',
                  'Ten working NSKO Lab demos: robotics, factories, flood checks, 3D parts, security reports, buildings, scans, pump faults, circuit boards and rovers. Built by NSKO on open source.',
                  inner, css=[css], scripts=[js], body_cls='lab-hub', current='/lab/')


def demo_page(i, d, css, js, media, imgf):
    key, name = d['key'], d['name']
    frame = d.get('frame', f'/lab/{key}/app/')
    a, b = _split(name)
    h1 = (f'{e(a)} <span class="goth">{e(b)}</span>' if a else e(b))
    tags = ''.join(f'<li class="chip chip-lg {"chip-pw" if j == 0 else "chip-ol"}">{e(x)}</li>' for j, x in enumerate(d['tags']))
    notes = ''.join(f'<li>{e(n)}</li>' for n in d['notes'])
    creds = ''.join(f'<div><dt>{e(x)}</dt><dd>{e(y)}</dd></div>' for x, y in d['credits'])
    creds += '<div><dt>Type</dt><dd>D-DIN and Inter, SIL Open Font Licence 1.1.</dd></div>'
    alt = d.get('alt_link')
    full = (f'<a class="pill pill-ol" href="{alt[0]}">{e(alt[1])}</a>' if alt else '') + f'<a class="pill pill-ol" href="{frame}">Open full screen</a>'
    prv, nxt = LABJ[i - 1], LABJ[(i + 1) % len(LABJ)]
    # the demo loads only when asked (a still and a Start button first): its 3D engine and data are 1 to 5 MB, which
    # every visitor paid on arrival, phones too. Without JavaScript, Start opens the demo full screen.
    concept = _is_concept(key, media)
    poster = imgf('lab/' + key, name + (' concept picture' if concept else ' 3D model'), '(min-width: 760px) 680px, 92vw', 'demo-pic')
    poster = poster.replace('loading="lazy"', 'loading="eager" fetchpriority="high"').replace('width="16" height="9"', 'width="800" height="450"')
    inner = f'''
<section class="pg lab-pg" aria-labelledby="h-name">
  <div class="pg-top">
    <a class="crumb" href="/lab/">Back to the Lab hall</a>
    <p class="kicker mono"><span>The NSKO Lab</span> {i + 1:02d} of {len(LABJ)}</p>
    <h1 class="pg-h1 lab-h1" id="h-name">{h1}</h1>
    <p class="lab-line">{e(d["line"])}</p>
    <p class="pg-lede">{e(d["one"])}</p>
    <ul class="lab-tags" aria-label="Labels">{tags}</ul>
  </div>
</section>
<div class="lab-demo">
  <div class="demo-bar mono"><span>{e(name)} · working demo</span><span>Runs on your device</span></div>
  <div class="demo" data-frame="{frame}" data-title="{e(d.get('frame_title', name + ' demo'))}"><div class="demo-start">{poster}
    <a class="pill pill-lg demo-go" href="{frame}">Start the demo<span class="vh">: {e(name)}</span></a>
    <p class="note">The working demo loads here when you start it. It runs on your device.</p></div></div>
  <div class="btn-row demo-row">{full}</div>
</div>
<section class="pg lab-info">
  <div class="lab-two">
    <section class="lab-try" aria-labelledby="h-try"><h2 class="pg-h3" id="h-try">Try this</h2><p>{e(d["try"])}</p></section>
    <section class="lab-know" aria-labelledby="h-know"><h2 class="pg-h3" id="h-know">Good to know</h2><ul class="lab-notes">{notes}</ul></section>
  </div>
  <section class="lab-credits" aria-labelledby="h-credits" id="credits">
    <h2 class="pg-h2" id="h-credits">Credits</h2>
    <p class="lab-credits-p">Built by NSKO on open source. We did not write the original projects; their makers and licences are below.</p>
    <dl class="credits">{creds}</dl>
  </section>
  <nav class="pager" aria-label="Other Lab demos"><a href="/lab/{prv["key"]}/"><span class="mono">Previous</span><b>{e(prv["name"])}</b></a><a href="/lab/{nxt["key"]}/"><span class="mono">Next</span><b>{e(nxt["name"])}</b></a></nav>
</section>{end_band('<a class="txt-link" href="/lab/">All ten demos</a>')}'''
    ld = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'NSKO Solutions', 'item': C.SITE + '/'},
        {'@type': 'ListItem', 'position': 2, 'name': 'The NSKO Lab', 'item': C.SITE + '/lab/'},
        {'@type': 'ListItem', 'position': 3, 'name': name, 'item': f'{C.SITE}/lab/{key}/'}]}
    return C.page(f'/lab/{key}/', f'{name} · The NSKO Lab', f'{name}: {d["one"]} A working NSKO Lab demo, built by NSKO on open source.',
                  inner, css=[css], scripts=[js], body_cls='lab-demo-page', current='/lab/', ld=ld,
                  allow=(' AI ',) if key in KEEP_AI else ())


def write(g=None):
    """Write /lab/ and the ten /lab/<name>/ pages. g: build_v5.py's globals, accepted for its call but not read: this
    file keeps its own copies of MEDIA and img(), so a standalone run and a build_v5 run write the same pages."""
    media, imgf = MEDIA, img
    css = C.css_asset(R / 'site-src/v6/pages/lab.css', 'lab')
    js = C.js_asset(R / 'site-src/v6/pages/lab.js', 'lab')
    pages = {'lab/index.html': index_page(css, js, media, imgf)}
    for i, d in enumerate(LABJ):
        pages[f'lab/{d["key"]}/index.html'] = demo_page(i, d, css, js, media, imgf)
    for r, h in pages.items():
        C.write(r, h)
    missing = [d['key'] for d in LABJ if not (C.PUB / 'lab' / d['key'] / 'app/index.html').exists()]
    if missing:
        print('WARNING: Lab demos not copied yet, run scripts/v5_lab.py:', ', '.join(missing))
    C.write_sitemap()
    print('lab pages:', len(pages), '| clips:', len(PREVIEWS), '|', css, js)


if __name__ == '__main__':
    write()
