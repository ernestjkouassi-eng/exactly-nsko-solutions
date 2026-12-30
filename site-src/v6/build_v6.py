#!/usr/bin/env python3
"""Build the v6 "street" homepage prototype: site-src/v6/ -> public/preview/v6/.

  python3 site-src/v6/tools/media_v6.py   # media into public/media/v6/ (once, or when sources change)
  python3 site-src/v6/build_v6.py         # page

Content comes from the live site's own sources: site-src/v5/lab.json (the ten Lab demos and their labels) and the
live homepage's service lines and prices (kept below, word for word). Tile clips: tools/media_v6.py tiles.
"""
import base64, hashlib, html, json, os, shutil

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
SRC = os.path.join(ROOT, 'site-src/v6')
OUT = os.path.join(ROOT, 'public/preview/v6')
MEDIA = os.path.join(ROOT, 'public/media/v6')

# the four services exactly as on the live homepage (stop 6), with the Lab demo that shows each kind of work
SERVICES = [
    ('Machine Intelligence', 'Software brains for robots, drones and machines.', '£195', 'robotics',
     'h-machine-intelligence'),
    ('Prototype Lab', 'Your product in 3D before it exists.', '£150', 'parts', 'h-prototype-lab'),
    ('NSKO Secure', 'Cyber security and bug sweeps.', '£195', 'breach', 'h-nsko-secure'),
    ('Platforms', 'Websites, apps and dashboards.', '£195', 'orbit', 'h-platforms'),
]


def esc(s):
    return html.escape(s, quote=True)


def vhash(path):
    return hashlib.sha1(open(path, 'rb').read()).hexdigest()[:10]


def marquee(words, sep_n=True):
    one = ''
    for i, w in enumerate(words):
        cls = 'mq-w' + (' mq-ol' if i % 2 else '')
        one += f'<span class="{cls}">{esc(w)}</span><i class="mq-n"></i>'
    return f'<div class="mq-seq">{one}</div>' * 2


def main():
    geo = json.load(open(os.path.join(MEDIA, 'v6media.json')))
    lab = json.load(open(os.path.join(ROOT, 'site-src/v5/lab.json')))
    labk = {x['key']: x for x in lab}
    tpl = open(os.path.join(SRC, 'index.html')).read()

    tiles = ''
    for i, (name, line, price, key, anchor) in enumerate(SERVICES):
        L = labk[key]
        tags = ''.join(f'<span class="chip chip-sm">{esc(t)}</span>' for t in L['tags'])
        tone = 'tile-dk' if i in (0, 3) else 'tile-lt'
        tiles += f'''
    <article class="tile {tone}" data-rv="tile">
      <div class="tile-top"><span class="tile-n">0{i + 1}</span><span class="mono tile-price"><span>Consultation from</span><b>{price}</b><span>60 minutes</span></span></div>
      <h3 class="tile-h">{esc(name)}</h3>
      <p class="tile-p">{esc(line)}</p>
      <figure class="tile-win">
        <div class="win-bar mono"><span>Lab feed</span><span>{esc(L['name'])}</span></div>
        <video class="tile-v" muted playsinline loop preload="none" data-fps="24" poster="/media/v6/tile-{key}.webp" data-src="/media/v6/tile-{key}.mp4" aria-label="Clip from the {esc(L['name'])} demo film, a simulation"></video>
        <figcaption>{tags}</figcaption>
      </figure>
      <a class="txt-link" href="/services/#{anchor}">Prices for {esc(name)}</a>
    </article>'''

    cards = ''
    for i, L in enumerate(lab):
        tags = ''.join(f'<span class="chip chip-sm chip-lt">{esc(t)}</span>' for t in L['tags'])
        cards += f'''
      <article class="card">
        <a class="card-a" href="/lab/{L['key']}/" aria-label="Open {esc(L['name'])}">
          <div class="card-img"><img src="/media/v5/lab/{L['key']}-800.webp" srcset="/media/v5/lab/{L['key']}-480.webp 480w, /media/v5/lab/{L['key']}-800.webp 800w" sizes="(max-width: 760px) 80vw, 420px" alt="{esc(L['name'])}, product render" width="800" height="450" loading="lazy" decoding="async"></div>
          <div class="card-b">
            <p class="mono card-n">Lab {i + 1:02d} / 10</p>
            <h3 class="card-h">{esc(L['name'])}</h3>
            <p class="card-line">{esc(L['line'])}</p>
            <p class="card-one">{esc(L['one'])}</p>
            <p class="card-tags">{tags}</p>
            <span class="card-open">Open</span>
          </div>
        </a>
      </article>'''

    h = geo['hero']
    d = geo['drop']
    g = dict(hero=dict(w=h['w'], h=h['h'], eye=h['eye']),
             drop=dict(w=d['w'], h=d['h'], callouts=d['callouts'],
                       layers=[{k: L[k] for k in ('src', 'x', 'y', 'w', 'h', 'cy', 'cx', 'edge')} for L in d['layers']]))
    # the camera on the flight computer (fifth planned feature: flown through a headset), plate px at 2040 wide
    c = g['drop']['callouts']                     # media order: shell, flight computer, enclosed lift, payload bay
    cam = dict(layer=1, x=815.0, y=556.0, label='Flown through a headset')
    lift = dict(c[2], x=1066.0, y=689.0)          # anchor on the right lift fan, clear of the other leader lines
    g['drop']['callouts'] = [c[0], c[1], cam, c[3], lift]   # top to bottom on the drawing = spec list order

    css = os.path.join(SRC, 'v6.css')
    js = os.path.join(SRC, 'v6.js')
    rep = {
        '{{CSS_V}}': vhash(css), '{{JS_V}}': vhash(js),
        '{{HERO_W}}': str(h['w']), '{{HERO_H}}': str(h['h']),
        '{{PIPE_IN}}': h['piping'][0], '{{PIPE_MID}}': h['piping'][1], '{{PIPE_OUT}}': h['piping'][2],
        '{{EYE_X}}': f"{100 * h['eye'][0] / h['w']:.3f}", '{{EYE_Y}}': f"{100 * h['eye'][1] / h['h']:.3f}",
        '{{MQ_HERO}}': marquee(['Software', 'Apps', 'Hardware', 'Robotics', 'Built by NSKO']),
        '{{MQ_START}}': marquee(['Bring us the hard problem', 'Free 20-minute intro call', 'Built by NSKO']),
        '{{TILES}}': tiles, '{{LAB_CARDS}}': cards,
        '{{GEO}}': json.dumps(g, separators=(',', ':')),
    }
    for k, v in rep.items():
        tpl = tpl.replace(k, v)
    assert '{{' not in tpl, 'unfilled placeholder'
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, 'index.html'), 'w').write(tpl)
    shutil.copy(css, os.path.join(OUT, 'v6.css'))
    shutil.copy(js, os.path.join(OUT, 'v6.js'))
    # words the brief keeps off the page (other brands' names, "coming soon", "AI", unseeded randomness), base64 so
    # the names themselves are not written in the repo
    for banned in base64.b64decode('S2FueWV8VHJhcHN0YXJ8VmlyZ2lsfE9mZi1XaGl0ZXxZZWV6eXxDb21pbmcgc29vbnxjb21pbmcgc29vbnwgQUkgfE1hdGgucmFuZG9t').decode().split('|'):
        for f in ('index.html', 'v6.css', 'v6.js'):
            assert banned not in open(os.path.join(OUT, f)).read(), f'banned word {banned!r} in {f}'
    print('built', OUT, len(tpl), 'bytes')


if __name__ == '__main__':
    main()
