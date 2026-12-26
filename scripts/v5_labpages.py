"""The NSKO Lab pages: the bays of home stop 7, /lab/ and /lab/<name>/ (one page per demo).

Called by scripts/build_v5.py (bay() while building the home page, write() at the end), using its shared
pieces (head, top, FOOT, page, img, MEDIA). Words, labels and credits: site-src/v5/lab.json.
The demos themselves are static copies made by scripts/v5_lab.py in public/lab/<name>/app/; the looping bay
clips come from `python3 scripts/v5_lab.py --previews` (listed in public/media/v5/lab/previews.json).
"""
import html, json, pathlib

R = pathlib.Path(__file__).resolve().parent.parent
LABJ = json.loads((R / 'site-src/v5/lab.json').read_text())
_pv = R / 'public/media/v5/lab/previews.json'
PREVIEWS = json.loads(_pv.read_text()) if _pv.exists() else {}
e = html.escape


def bay(d, g, h='h3'):
    """One lit bay: picture (with a muted looping clip on wider screens), name, one line, labels, Open."""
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


def _page(g, path, title, desc, inner, cls, script=''):
    out = g['page'](path, title, desc, inner)
    out = out.replace('<main id="main" class="page">', f'<main id="main" class="{cls}">', 1)
    if script:
        out = out.replace('</body></html>', f'<script src="{script}" defer></script></body></html>', 1)
    return out


def index_page(g):
    bays = ''.join(bay(d, g, 'h2') for d in LABJ)
    inner = f'''<p class="k">The NSKO Lab</p><h1 class="t s">The NSKO Lab</h1>
<p class="lede">Ten working demos, one for each Lab product. Each one opens in a few seconds, works on a phone and has one clear thing to try.</p>
<p class="note">Built by NSKO on open source. Every demo plays saved example runs or simulated data on your device: no keys, no accounts, nothing sent anywhere. The original projects and their licences are credited on each demo’s page.</p>
<ul class="lab lab-all">{bays}</ul>
<div class="row"><a class="btn" href="/start/">Start a project</a><a class="btn o" href="/#lab">Walk to the Lab hall</a></div>'''
    return _page(g, '/lab/', 'The NSKO Lab · NSKO Solutions',
                 'Ten working NSKO Lab demos: robotics, factories, flood checks, 3D parts, security reports, buildings, scans, pump faults, circuit boards and rovers. Built by NSKO on open source.',
                 inner, 'page wide', g['LABJS'])


def demo_page(g, i, d):
    key, name = d['key'], d['name']
    frame = d.get('frame', f'/lab/{key}/app/')
    tags = ''.join(f'<li class="chip">{e(x)}</li>' for x in d['tags'])
    notes = ''.join(f'<li>{e(n)}</li>' for n in d['notes'])
    creds = ''.join(f'<dt>{e(a)}</dt><dd>{e(b)}</dd>' for a, b in d['credits'])
    creds += '<dt>Type</dt><dd>D-DIN and Inter, SIL Open Font Licence 1.1.</dd>'
    alt = d.get('alt_link')
    full = (f'<a class="btn o" href="{alt[0]}">{e(alt[1])}</a>' if alt else '') + f'<a class="btn o" href="{frame}">Open full screen</a>'
    prv, nxt = LABJ[i - 1], LABJ[(i + 1) % len(LABJ)]
    # the demo loads only when asked (a still and a Start button first): its 3D engine and data are 1 to 5 MB, which
    # every visitor paid on arrival, phones too. Without JavaScript, Start opens the demo full screen.
    concept = any('concept picture' in x for x in g['MEDIA'].get('lab/' + key, []))
    poster = g['img']('lab/' + key, name + (' concept picture' if concept else ' 3D model'), '(min-width: 760px) 640px, 92vw', 'demo-pic')
    poster = poster.replace('loading="lazy"', 'loading="eager" fetchpriority="high"')
    inner = f'''<div class="page-in">
<p class="crumb"><a href="/lab/"><span aria-hidden="true">←</span> Back to the Lab hall</a></p>
<p class="k">The NSKO Lab · {i + 1:02d} of {len(LABJ)}</p><h1 class="t s pname">{e(name)}</h1>
<p class="lede">{e(d["line"])} {e(d["one"])}</p>
<ul class="tags big" aria-label="Labels">{tags}</ul></div>
<div class="demo" data-frame="{frame}" data-title="{e(d.get('frame_title', name + ' demo'))}"><div class="demo-start">{poster}
<a class="btn demo-go" href="{frame}">Start the demo<span class="vh">: {e(name)}</span></a><p class="note">The working demo loads here when you start it. It runs on your device.</p></div></div>
<div class="page-in">
<div class="row demo-row">{full}</div>
<section aria-labelledby="h-try"><h2 class="din" id="h-try">Try this</h2><p>{e(d["try"])}</p></section>
<section aria-labelledby="h-know"><h2 class="din" id="h-know">Good to know</h2><ul class="notes">{notes}</ul></section>
<section aria-labelledby="h-credits" id="credits"><h2 class="din" id="h-credits">Credits</h2>
<p>Built by NSKO on open source. We did not write the original projects; their makers and licences are below.</p>
<dl class="credits">{creds}</dl></section>
<nav class="pager" aria-label="Other Lab demos"><a href="/lab/{prv["key"]}/"><span>Previous</span>{e(prv["name"])}</a><a href="/lab/{nxt["key"]}/"><span>Next</span>{e(nxt["name"])}</a></nav>
<div class="row"><a class="btn" href="/start/">Start a project</a><a class="btn o" href="/lab/">All ten demos</a></div></div>'''
    return _page(g, f'/lab/{key}/', f'{name} · The NSKO Lab', f'{name}: {d["one"]} A working NSKO Lab demo, built by NSKO on open source.', inner, 'page labpage', g['LABJS'])


def write(g):
    pub, site = g['PUB'], g['SITE']
    pages = {'lab': index_page(g)}
    for i, d in enumerate(LABJ):
        pages['lab/' + d['key']] = demo_page(g, i, d)
    for r, h in pages.items():
        out = pub / r / 'index.html'
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(h)
    missing = [d['key'] for d in LABJ if not (pub / 'lab' / d['key'] / 'app/index.html').exists()]
    if missing:
        print('WARNING: Lab demos not copied yet, run scripts/v5_lab.py:', ', '.join(missing))
    sm = pub / 'sitemap.xml'
    t = sm.read_text()
    add = ''.join(f'<url><loc>{site}/{r}/</loc></url>\n' for r in pages if f'{site}/{r}/<' not in t)
    sm.write_text(t.replace('</urlset>', add + '</urlset>'))
    print('lab pages:', len(pages), '| clips:', len(PREVIEWS))
