#!/usr/bin/env python3
"""Build the v6 "street" pages that Agent 3 (web lead) owns:

  /               the homepage            site-src/v6/index.html + home.css + home.js
  /warehouse/     the warehouse walk      site-src/v6/warehouse.json + warehouse.css + warehouse.js
  /vigie/         NSKO Vigie (chrome)     vigie.css + vigie.js; the globe app itself moves to /vigie/globe/
  /lagune/        NSKO Lagune             site-src/v6/lagune.json + vigie.css + product.css
  /prototype/     NSKO Prototype          site-src/v6/prototype.json + vigie.css + product.css

  python3 site-src/v6/tools/media_v6.py       # homepage media into public/media/v6/ (once, or when sources change)
  python3 site-src/v6/tools/media_changes.py  # NSKO Lagune and NSKO Prototype stills (31 Dec 2026)
  bash scripts/encode_ads.sh                  # the 30 s ads (drone, Vigie): mp4s and posters into public/media/v6/
  python3 site-src/v6/build_v6.py             # the pages above, the sitemap, the manifest and the Lab redirects

The shared chrome (header, menu sheet, footer, form, ad player) is site-src/v6/chrome.py + site.css + site.js
(see site-src/v6/CHROME.md). Content comes from the live site's own sources: site-src/v5/lab.json (the Lab demos
and their honest labels; chrome.LAB_SHOW says which are shown), site-src/v5/services.json (prices, checked below),
site-src/v6/vigie_features.json, lagune.json and prototype.json.
Every page runs the banned-word guard (chrome.guard) before it is written.

Site changes of 31 Dec 2026 (Ernest; films/docs/SITE-CHANGES-31DEC.md): five services, Factory, Land, Parts, Build,
Scan, Pulse, Circuit and Nightjar retired (their /lab/<key>/ addresses answer 301 to /services/), NSKO Orbit shown as
the NSKO Carrier drone's mission-control screen, NSKO Lagune (the floating bin, OBJECT 003) and NSKO Prototype added.
The Lagune and Prototype films are not final yet: their slots show a still until the Media step adds the files
(chrome.ad_ready).
"""
import hashlib, json, os, pathlib, re, shutil, sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import chrome as C  # noqa: E402

e = C.e
ROOT, PUB = C.R, C.PUB
MEDIA = PUB / 'media/v6'

SVC = json.loads((ROOT / 'site-src/v5/services.json').read_text())
LAB = json.loads((ROOT / 'site-src/v5/lab.json').read_text())
LABK = {x['key']: x for x in LAB}
VF = json.loads((HERE / 'vigie_features.json').read_text())
LG = json.loads((HERE / 'lagune.json').read_text())
PT = json.loads((HERE / 'prototype.json').read_text())

# the five services (chrome.FIVE, in the order of /services/) and the window on each homepage tile: a muted clip from
# an NSKO-made film, or a still where there is none. Prices come from site-src/v5/services.json, so the homepage can
# never drift from /services/.
WINDOWS = {
    'NSKO Prototype': dict(clip='parts', bar=('Example build', '3D product render'), aria='Clip of a 3D product render made by NSKO',
                           tags=['Example build', '3D visualisation']),
    'Drones and robots': dict(clip='robotics', lab='robotics', bar=('Lab feed', 'NSKO Robotics')),
    'NSKO Vigie': dict(img='/media/v5/prod/vigie-960.webp', w=960, h=720, bar=('Live globe', 'NSKO Vigie'),
                       alt='The NSKO Vigie globe with planes, ships and weather, on simulated data', tags=['Real software', 'Simulated data']),
    'NSKO Secure': dict(clip='breach', lab='breach', bar=('Lab feed', 'NSKO Breach')),
    'Platforms': dict(img='/media/v6/tile-platforms.webp', w=1280, h=720, bar=('This website', 'Built by NSKO'),
                      alt='The NSKO Solutions homepage, a website NSKO built', tags=['Real software']),
}
assert list(WINDOWS) == [n for n, _ in C.FIVE], 'homepage tiles and chrome.FIVE differ'


def sid(name):
    """The /services/ anchor of a price list (same as scripts/build_v5.py sid())."""
    return re.sub(r'[^a-z]+', '-', name.lower()).strip('-')


def consult_from(name):
    """The group's lowest consultation price, or None (NSKO Vigie has no consultation of its own)."""
    s = next(x for x in SVC if x['service'] == name)
    p = [i['price_from_gbp'] for i in s['items'] if i['name'].startswith('Consultation') and i['price_from_gbp']]
    return min(p) if p else None


CONSULT_MIN = min(c for c in (consult_from(n) for n, _ in C.FIVE) if c)


def tile_price(name):
    c = consult_from(name)
    if c:
        return 'Consultation from', c, '60 minutes'
    s = next(x for x in SVC if x['service'] == name)
    i = min((i for i in s['items'] if i['price_from_gbp']), key=lambda i: i['price_from_gbp'])
    return 'From', i['price_from_gbp'], i['unit']


NUM = {1: 'One', 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten'}


def chips(tags, cls='chip chip-sm'):
    return ''.join(f'<span class="{cls}">{e(t)}</span>' for t in tags)


def marquee(words):
    one = ''.join(f'<span class="mq-w{" mq-ol" if i % 2 else ""}">{e(w)}</span><i class="mq-n"></i>' for i, w in enumerate(words))
    return f'<div class="mq-seq">{one}</div>' * 2


def vigie_feats():
    return ''.join(f'<li data-rv="up"><span class="n mono">{i + 1:02d}</span><b>{e(f["title"])}</b><p>{e(f["line"])}</p>'
                   f'<span class="chip chip-sm">{e(f["status"])}</span></li>' for i, f in enumerate(VF['features']))


def vigie_who():
    return ''.join(f'<li data-rv="up"><span class="mono">{e(w["kicker"])}</span><b>{e(w["title"])}</b><p>{e(w["line"])}</p></li>' for w in VF['who'])


# v6 QA fix round 1: the ops room, trading room, port and close-protection scenes (G2, G4, G6, G7) were made with
# generation credits (LAUNCH-LOG, 31 Dec 01:50), so they are computer-made people and places, never "live action"
VIGIE_NOTE = ('Real software, simulated data. People and rooms in the film are computer-made: Concept. Face match runs only '
              'on a client&#39;s own cameras, against an opt-in list; unknown faces are blurred.')

def vigie_ad(lazy=True):
    return C.adp('vigie', 'NSKO Vigie ad, 30 seconds, with sound', 'NSKO Vigie · 30 s ad', VIGIE_NOTE, tag='Concept film', lazy=lazy)


# the NSKO Lagune ad and the NSKO Prototype reel: a still from the current renders until the Media step adds the films
LAGUNE_ALT = ('NSKO Lagune, a floating bin with a purple collar and a dark body, on calm water with floating litter. '
              'A 3D visualisation of a concept.')
PROTO_ALT = 'The NSKO Robotics four-legged robot, an example build made by NSKO in 3D software.'

def lagune_ad(lazy=True):
    return C.adp('lagune', 'NSKO Lagune ad, 30 seconds, with sound', 'NSKO Lagune · 30 s ad', e(LG['film_note']), tag='Concept film',
                 lazy=lazy, poster_alt=LAGUNE_ALT, still_tag='Concept · 3D visualisation', still_bar='Still')


def proto_ad(lazy=True):
    return C.adp('prototype', 'NSKO Prototype reel, 30 seconds, with sound', 'NSKO Prototype · 30 s reel', e(PT['film_note']),
                 tag='Example builds', play='Play the 30 s reel', lazy=lazy, poster_alt=PROTO_ALT,
                 still_tag='Example build · 3D visualisation', still_bar='Still')


def lagune_feats(items, n0=0):
    return ''.join(f'<li><span class="n mono">{n0 + i + 1:02d}</span><b>{e(f["title"])}</b><p>{e(f["line"])}</p>'
                   f'<span class="chip chip-sm">Planned</span></li>' for i, f in enumerate(items))


def lagune_packs():
    """The add-on packs as bolt-on modules: one body, three packs that fit it (Ernest, 31 Dec 2026: "Add on")."""
    return ''.join(f'''<li class="pack pack-{k["key"]}">
  <span class="pack-plug" aria-hidden="true"></span>
  <p class="mono pack-n">Add-on · {e(k["name"])}</p>
  <b class="pack-t">{e(k["title"])}</b>
  <p class="pack-l">{e(k["line"])}</p>
  <p class="pack-p">{e(k["parts"])}</p>
  <span class="chip chip-ol pack-lab">{e(k["label"])}</span>
</li>''' for k in LG['packs'])


def apart_fig(cls=''):
    return (f'<figure class="lg-apart {cls}"><img src="{C.media_v("/media/v6/lagune-apart-1600.webp")}" srcset="{C.media_v("/media/v6/lagune-apart-960.webp")} 960w, '
            f'{C.media_v("/media/v6/lagune-apart-1600.webp")} 1600w" sizes="(max-width: 900px) 100vw, 50vw" alt="NSKO Lagune pulled apart: '
            f'solar roof, purple float collar, catch bag frame, sensors and the dark body. A 3D visualisation of a concept." width="1600" height="900" '
            f'loading="lazy" decoding="async"><span class="chip chip-pw lg-apart-tag">Concept · 3D visualisation</span>'
            f'<figcaption class="mono">The base bin, pulled apart. The packs bolt on to the same body.</figcaption></figure>')


def proto_asks(cls='pt-asks'):
    return f'<ul class="{cls}">' + ''.join(f'<li><b>{e(a["title"])}</b><p>{e(a["line"])}</p></li>' for a in PT['asks']) + '</ul>'


def proto_steps():
    return '<ol class="pt-steps">' + ''.join(f'<li><span class="mono">{i + 1:02d}</span><b>{e(s["title"])}</b><p>{e(s["line"])}</p></li>'
                                             for i, s in enumerate(PT['steps'])) + '</ol>'


def proto_stages():
    """The same robot as wire, clay and finished model: what "we model it" looks like."""
    li = ''.join(f'<li><img src="{C.media_v(s["src"])}" alt="{e(s["alt"])}" width="640" height="360" loading="lazy" decoding="async">'
                 f'<span class="mono">{i + 1:02d} · {e(s["label"])}</span></li>' for i, s in enumerate(PT['stages']))
    return f'<figure class="pt-stages"><ol>{li}</ol><figcaption class="mono">We model it: the NSKO Robotics robot as wire, clay and finished model · 3D visualisation</figcaption></figure>'


def case_poster_s():
    """The phone poster of the case clip (960 px), made from the 1600 px one whenever that one is newer."""
    big, small = MEDIA / 'case-poster-1600.webp', MEDIA / 'case-poster-960.webp'
    if not small.exists() or small.stat().st_mtime < big.stat().st_mtime:
        from PIL import Image
        im = Image.open(big).convert('RGB')
        im.resize((960, round(im.height * 960 / im.width)), Image.LANCZOS).save(small, 'WEBP', quality=78, method=6)
    return '/media/v6/case-poster-960.webp'


def noscript_posters(html):
    """v6 QA fix round 1: the homepage clips carry data-poster (home.js sets the poster as you scroll near, so the
    first load no longer fetches every poster). Without JavaScript the same pictures show on the box around each video:
    Chrome forces native controls onto every video when scripting is off and paints a posterless one opaque grey, so a
    background on the video itself never shows. The video is hidden (it has no src without JavaScript anyway)."""
    urls = sorted(set(re.findall(r'<video[^>]*\sdata-poster="([^"]+)"', html)))
    rules = ''.join(f':has(> video[data-poster="{u}"]){{background:#000 url("{u}") center/cover no-repeat}}' for u in urls)
    rules += 'video[data-poster]{visibility:hidden}' if urls else ''
    return f'<noscript><style>{rules}</style></noscript>\n' if rules else ''


# ------------------------------------------------------------------------------------------------ the homepage
def home():
    geo = json.loads((MEDIA / 'v6media.json').read_text())
    tpl = (HERE / 'index.html').read_text()
    tpl = re.sub(r'^<!--.*?-->\s*', '', tpl, count=1, flags=re.S)

    tiles = ''
    for i, (name, line) in enumerate(C.FIVE):
        w = WINDOWS[name]
        L = LABK.get(w.get('lab'))
        tags = chips(L['tags'] if L else w['tags'])
        # dark and light alternate down the grid; the fifth tile is the wide one across both columns
        tone = 'wtile-dk' if i in (0, 3, 4) else 'wtile-lt'
        wide = ' wtile-wide' if i == len(C.FIVE) - 1 and len(C.FIVE) % 2 else ''
        if w.get('clip'):
            k = w['clip']
            aria = w.get('aria') or f'Clip from the {L["name"]} demo film, a simulation'
            win = (f'<video class="wtile-v" muted playsinline loop preload="none" data-fps="24" data-poster="/media/v6/tile-{k}.webp" '
                   f'data-src="/media/v6/tile-{k}.mp4" aria-label="{e(aria)}"></video>')
        else:
            win = (f'<img class="wtile-v" src="{C.media_v(w["img"])}" alt="{e(w["alt"])}" width="{w["w"]}" height="{w["h"]}" loading="lazy" decoding="async">')
        lab, price, unit = tile_price(name)
        tiles += f'''
    <article class="wtile {tone}{wide}" data-rv="tile">
      <div class="wtile-top"><span class="wtile-n">0{i + 1}</span><span class="mono wtile-price"><span>{e(lab)}</span><b>£{price:,}</b><span>{e(unit)}</span></span></div>
      <h3 class="wtile-h">{e(name)}</h3>
      <p class="wtile-p">{e(line)}</p>
      <figure class="wtile-win">
        <div class="win-bar mono"><span>{e(w['bar'][0])}</span><span>{e(w['bar'][1])}</span></div>
        {win}
        <figcaption>{tags}</figcaption>
      </figure>
      <a class="txt-link" href="/services/#h-{sid(name)}">Prices for {e(name)}</a>
    </article>'''

    cards = ''
    show = C.LAB_SHOW
    for i, L in enumerate(show):
        tags = ''.join(f'<span class="chip chip-sm chip-lt">{e(t)}</span>' for t in L['tags'])
        cards += f'''
      <article class="card">
        <a class="card-a" href="/lab/{L['key']}/" aria-label="Open {e(L['name'])}">
          <div class="card-img"><img src="/media/v5/lab/{L['key']}-800.webp" srcset="/media/v5/lab/{L['key']}-480.webp 480w, /media/v5/lab/{L['key']}-800.webp 800w" sizes="(max-width: 760px) 80vw, 420px" alt="{e(L['name'])}, product render" width="800" height="450" loading="lazy" decoding="async"></div>
          <div class="card-b">
            <p class="mono card-n">Lab {i + 1:02d} / {len(show):02d}</p>
            <h3 class="card-h">{e(L['name'])}</h3>
            <p class="card-line">{e(L['line'])}</p>
            <p class="card-one">{e(L['one'])}</p>
            <p class="card-tags">{tags}</p>
            <span class="card-open">Open</span>
          </div>
        </a>
      </article>'''

    h, d = geo['hero'], geo['drop']
    g = dict(hero=dict(w=h['w'], h=h['h'], eye=h['eye']),
             drop=dict(w=d['w'], h=d['h'], callouts=d['callouts'],
                       layers=[{k: L[k] for k in ('src', 'x', 'y', 'w', 'h', 'cy', 'cx', 'edge')} for L in d['layers']]))
    # the camera on the flight computer (fifth planned feature: flown through a headset), plate px at 2040 wide
    c = g['drop']['callouts']                     # media order: shell, flight computer, enclosed lift, payload bay
    cam = dict(layer=1, x=815.0, y=556.0, label='Flown through a headset')
    lift = dict(c[2], x=1066.0, y=689.0)          # anchor on the right lift fan, clear of the other leader lines
    g['drop']['callouts'] = [c[0], c[1], cam, c[3], lift]   # top to bottom on the drawing = spec list order

    rep = {
        '{{HERO_W}}': str(h['w']), '{{HERO_H}}': str(h['h']),
        '{{PIPE_IN}}': h['piping'][0], '{{PIPE_MID}}': h['piping'][1], '{{PIPE_OUT}}': h['piping'][2],
        '{{EYE_X}}': f"{100 * h['eye'][0] / h['w']:.3f}", '{{EYE_Y}}': f"{100 * h['eye'][1] / h['h']:.3f}",
        '{{MQ_HERO}}': marquee(['Software', 'Apps', 'Hardware', 'Robotics', 'Built by NSKO']),
        '{{MQ_START}}': marquee(['Bring us the hard problem', 'Free 20-minute intro call', 'Built by NSKO']),
        '{{TILES}}': tiles, '{{LAB_CARDS}}': cards, '{{LAB_N}}': f'{len(show):02d}', '{{LAB_WORDS}}': NUM[len(show)],
        '{{VIGIE_AD}}': vigie_ad(), '{{VIGIE_FEATS}}': vigie_feats(), '{{VIGIE_WHO}}': vigie_who(),
        '{{LAGUNE_AD}}': lagune_ad(), '{{LAGUNE_LINE}}': e(LG['line']), '{{LAGUNE_INTRO}}': e(LG['intro']), '{{LAGUNE_CONCEPT}}': e(LG['concept']),
        '{{LAGUNE_FEATS}}': lagune_feats(LG['features']), '{{LAGUNE_PACKS}}': lagune_packs(), '{{LAGUNE_PACKS_INTRO}}': e(LG['packs_intro']),
        '{{LAGUNE_APART}}': apart_fig(),
        '{{PROTO_AD}}': proto_ad(), '{{PROTO_PROMISE}}': e(PT['promise']), '{{PROTO_ASKS}}': proto_asks(), '{{PROTO_HARD}}': e(PT['hard']),
        '{{PROTO_STEPS}}': proto_steps(), '{{PROTO_STAGES}}': proto_stages(), '{{CONSULT_MIN}}': str(CONSULT_MIN),
        '{{ORBIT_L}}': C.media_v('/media/v6/tile-orbit.webp'), '{{ORBIT_S}}': C.media_v('/media/v5/lab/orbit-800.webp'),
        # QA fix 8: the case clip, re-cut at 1600 px from the 1920 px master (was 1280 px, cropped to 4:5 and soft)
        '{{CASE_L}}': C.media_v('/media/v6/case-1600.mp4'), '{{CASE_S}}': C.media_v('/media/v6/case-960.mp4'),
        '{{CASE_POSTER}}': C.media_v('/media/v6/case-poster-1600.webp'), '{{CASE_POSTER_S}}': C.media_v(case_poster_s()),
        '{{DOOR_L}}': C.media_v('/media/v6/warehouse-door-1920.webp'), '{{DOOR_S}}': C.media_v('/media/v6/warehouse-door-960.webp'),
        '{{ENQUIRY}}': C.enquiry_block('/#start'),
    }
    for k, v in rep.items():
        tpl = tpl.replace(k, v)
    assert '{{' not in tpl, 'unfilled placeholder: ' + re.search(r'\{\{\w+\}\}', tpl).group(0)

    css = C.css_asset(HERE / 'home.css', 'home')
    js = C.js_asset(HERE / 'home.js', 'home')
    # crossorigin on the preload and the <img> (index.html): home.js reuses the drone as the outline's CSS mask, and a
    # mask is always fetched in CORS mode, so without it the same 150 KB file was downloaded twice (v6 QA fix round 1)
    extra = ('<link rel="preload" as="image" href="/media/v6/hero-drone-2400.webp" imagesrcset="/media/v6/hero-drone-1280.webp 1280w, '
             '/media/v6/hero-drone-2400.webp 2400w" imagesizes="(max-width: 760px) 190vw, min(100vw, 1560px)" fetchpriority="high" crossorigin>\n'
             + noscript_posters(tpl))
    ld = [{'@context': 'https://schema.org', '@type': 'Organization', 'name': 'NSKO Solutions', 'url': C.SITE + '/',
           'logo': C.SITE + '/media/v5/logo/icon-512.png', 'email': C.MAIL, 'slogan': 'Complex made real.', 'areaServed': 'GB'},
          {'@context': 'https://schema.org', '@type': 'WebSite', 'name': 'NSKO Solutions', 'url': C.SITE + '/'}]
    desc = ('NSKO Solutions builds software, apps and hardware concepts in the UK: 3D prototypes, drones and robots, NSKO Vigie, '
            f'cyber security and platforms. Bring us the hard problem. Free 20-minute intro call; consultations from £{CONSULT_MIN}, ex VAT.')
    geo_tag = f'<script type="application/json" id="v6-geo">{json.dumps(g, separators=(",", ":"))}</script>\n'
    return C.page('/', 'NSKO Solutions · Complex made real.', desc, tpl, css=[css], scripts=[js, C.ENQ_JS], body_cls='home',
                  extra_head=extra, skip_start='#start', after_main=geo_tag, ld=ld)


# ------------------------------------------------------------------------------------------------ /vigie/ (chrome)
def vigie_page():
    css = C.css_asset(HERE / 'vigie.css', 'vigie')
    js = C.js_asset(HERE / 'vigie.js', 'vigie')
    inner = f'''
<section class="vp-top" aria-labelledby="vp-h">
  <div class="vp-bgword" aria-hidden="true">Object 002</div>
  <p class="kicker mono"><span>NSKO Vigie</span> Object 002</p>
  <h1 class="vp-h" id="vp-h">NSKO Vigie</h1>
  <div class="vp-row">
    <div>
      <p class="vp-sub">One live view of the world.</p>
      <p class="vp-chips"><span class="chip chip-pw chip-lg">Real software</span> <span class="chip chip-ol chip-lg">Simulated data</span></p>
    </div>
    <div class="vp-side">
      <p class="vp-p">A live 3D globe that shows <b>planes, ships, satellites and weather in one place</b>. Ask it a question, rewind the last 24 hours, watch a zone, or put one picture on every screen in the room. We can build one for any company, on its own data.</p>
      <div class="btn-row"><a class="pill pill-lg" href="#try">Try the live globe</a><a class="txt-link" href="/start/">Ask about one for you</a></div>
    </div>
  </div>
  <div class="vp-ad">{vigie_ad(lazy=False)}</div>
</section>

<section class="vp-try" id="try" aria-labelledby="try-h">
  <div class="vp-try-head">
    <div><p class="kicker mono"><span>Try it</span> The live globe</p><h2 class="pg-h2" id="try-h">Turn the world.</h2></div>
    <p class="note">The real NSKO Vigie software in your browser, on simulated data. Drag to turn the globe; the buttons switch views.</p>
  </div>
  <div class="vp-screen" data-globe="/vigie/globe/?embed=1">
    <img src="/media/v5/prod/vigie-960.webp" srcset="/media/v5/prod/vigie-640.webp 640w, /media/v5/prod/vigie-960.webp 960w" sizes="(max-width: 760px) 100vw, 1200px" alt="The NSKO Vigie globe, before it loads" width="960" height="540" loading="lazy" decoding="async">
    <span class="chip chip-pw vp-tag">Simulated data</span>
    <button class="pill pill-lg vp-load" type="button">Load the live globe</button>
  </div>
  <div class="vp-under">
    <p class="note">Real NSKO Vigie software on simulated data · <a href="/vigie/globe/#credits">Data and imagery credits</a></p>
    <a class="txt-link" href="/vigie/globe/">Open it full screen</a>
  </div>
</section>

<section class="vp-sec" aria-labelledby="feat-h">
  <div class="vp-sec-head"><h2 class="pg-h2" id="feat-h">Eleven things it does</h2><p class="note">Every feature is built in the NSKO Vigie software and shown on simulated data.</p></div>
  <ol class="vg-feats">{vigie_feats().replace(' data-rv="up"', '')}</ol>
</section>

<section class="vp-sec" aria-labelledby="who-h">
  <div class="vp-sec-head"><h2 class="pg-h2" id="who-h">Who it is for</h2><p class="note">The same globe, set up for the work in front of you.</p></div>
  <ul class="vg-who">{vigie_who().replace(' data-rv="up"', '')}</ul>
</section>

<section class="vp-end" aria-labelledby="end-h">
  <h2 class="vp-end-h" id="end-h">One for your company?</h2>
  <p class="vp-p">Tell us what you need to see. Free 20-minute intro call; a 60-minute consultation from £{consult_from("Platforms")}, ex VAT. A live map or 3D globe dashboard from £{tile_price("NSKO Vigie")[1]:,}.</p>
  <div class="btn-row"><a class="pill pill-xl" href="/start/">Start a project</a><a class="txt-link" href="/warehouse/">Walk the warehouse</a></div>
</section>'''
    desc = ('NSKO Vigie: one live 3D globe that shows planes, ships, satellites and weather in one place. Real software, '
            'simulated data. NSKO Solutions can build one for any company.')
    # vigie.js goes in <head> without defer: an old address with a query or #credits (the Lab's Land panel, the
    # globe's own Credits button) is forwarded to /vigie/globe/ before anything paints
    return C.page('/vigie/', 'NSKO Vigie · One live view of the world · NSKO Solutions', desc, inner, css=[css], body_cls='vigie',
                  current='/vigie/', extra_head=f'<script src="{js}"></script>\n')


# ------------------------------------------------------------------------------------------------ /lagune/
STATUS_ICON = {   # spec 3b.2: each level has its own word, icon and chip, so the status never depends on colour alone
    'st-n': '<circle cx="8" cy="8" r="5.2" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    'st-c': '<circle cx="7" cy="7" r="4.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10.2 10.2 14 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    'st-w': '<path d="M5 14V7.5a1 1 0 0 1 2 0V6a1 1 0 0 1 2 0v1a1 1 0 0 1 2 0v1.2a1 1 0 0 1 2 0V11c0 2-1.4 3-3.2 3z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>',
}


def lagune_page():
    css = [C.css_asset(HERE / 'vigie.css', 'vigie'), C.css_asset(HERE / 'product.css', 'product')]
    status = ''.join(f'<li class="st {s["chip"]}"><span class="st-chip"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">'
                     f'{STATUS_ICON[s["chip"]]}</svg>{e(s["word"])}</span><p>{e(s["line"])}</p></li>' for s in LG['status'])
    who = ''.join(f'<li><b>{e(w["title"])}</b><p>{e(w["line"])}</p></li>' for w in LG['who'])
    inner = f'''
<section class="vp-top lgp-top" aria-labelledby="lgp-h">
  <div class="vp-bgword" aria-hidden="true">Object 003</div>
  <p class="kicker mono"><span>NSKO Lagune</span> Object 003</p>
  <h1 class="vp-h" id="lgp-h">NSKO Lagune</h1>
  <div class="vp-row">
    <div>
      <p class="vp-sub">{e(LG["line"])}</p>
      <p class="vp-chips"><span class="chip chip-pw chip-lg">Concept</span> <span class="chip chip-ol chip-lg">3D visualisation</span></p>
    </div>
    <div class="vp-side">
      <p class="vp-p">{e(LG["intro"])} <b>{e(LG["concept"])}</b></p>
      <div class="btn-row"><a class="pill pill-lg" href="/start/">Ask about NSKO Lagune</a><a class="txt-link" href="#packs">The add-on packs</a></div>
    </div>
  </div>
  <div class="vp-ad">{lagune_ad(lazy=False)}</div>
</section>

<section class="vp-sec" aria-labelledby="lgp-do">
  <div class="vp-sec-head"><h2 class="pg-h2" id="lgp-do">What it does</h2><p class="note">Planned features of a concept design. Nothing here is built or tested yet.</p></div>
  <ol class="vg-feats">{lagune_feats(LG["features"])}</ol>
  <h3 class="lgp-h3">More planned features</h3>
  <ol class="vg-feats lgp-more">{lagune_feats(LG["more"], len(LG["features"]))}</ol>
</section>

<section class="vp-sec lgp-packs" id="packs" aria-labelledby="lgp-pk">
  <div class="vp-sec-head"><h2 class="pg-h2" id="lgp-pk">Add-on packs</h2><p class="note">{e(LG["packs_intro"])}</p></div>
  <div class="lg-pk">
    {apart_fig()}
    <ul class="packs">{lagune_packs()}</ul>
  </div>
</section>

<section class="vp-sec" aria-labelledby="lgp-st">
  <div class="vp-sec-head"><h2 class="pg-h2" id="lgp-st">Water status, with the Water pack</h2><p class="note">Three plain words, each with its own icon. Shown here as an example: simulated data.</p></div>
  <ul class="sts">{status}</ul>
  <p class="lgp-foot"><span class="chip chip-pw">Warnings only. Not a safety test.</span> {e(LG["status_foot"])}</p>
</section>

<section class="vp-sec" aria-labelledby="lgp-who">
  <div class="vp-sec-head"><h2 class="pg-h2" id="lgp-who">Who it is for</h2><p class="note">One floating bin, set up for the water in front of you.</p></div>
  <ul class="lgp-who">{who}</ul>
</section>

<section class="vp-sec" aria-labelledby="lgp-hn">
  <div class="vp-sec-head"><h2 class="pg-h2" id="lgp-hn">Honest notes</h2><p class="note">What the labels on this page mean.</p></div>
  <ul class="pr-notes">
    <li><b>Concept</b> means designed but not built. NSKO Lagune is not built, tested or proven, and no capture figures are claimed.</li>
    <li><b>3D visualisation</b> means made in 3D software, not filmed. Every picture of NSKO Lagune is computer-made.</li>
    <li><b>Simulated data</b> marks every reading, count, map pin and impact page shown here.</li>
    <li>Brand figures, if you add the Brand pack, would only ever show where packaging was caught, never who dropped it. Any brand shown in an example is invented (Brand A, Brand B).</li>
    <li>Weather readings come from the bin itself: local readings, not official warnings.</li>
    <li>Permissions, the people who live and fish on the water, and an ecologist's review come before any real pilot.</li>
    <li>Price: quoted after a call. <a href="/services/#nsko-prototype">See it on the price list</a>.</li>
  </ul>
</section>

<section class="vp-end" aria-labelledby="lgp-end">
  <h2 class="vp-end-h" id="lgp-end">A bin for your water?</h2>
  <p class="vp-p">Charity, village, canal trust, school or council: tell us about the water. Free 20-minute intro call.</p>
  <div class="btn-row"><a class="pill pill-xl" href="/start/">Start a project</a><a class="txt-link" href="/warehouse/#lagune">See it in the warehouse</a></div>
</section>'''
    desc = ('NSKO Lagune: a floating bin for charities, villages and canals. It runs on sunlight, rides the water level and texts '
            'you when it is full, with Brand, Water and Weather add-on packs. A concept design by NSKO Solutions.')
    return C.page('/lagune/', 'NSKO Lagune · A floating bin for charities, villages and canals · NSKO Solutions', desc, inner, css=css,
                  body_cls='vigie lagune', current='/lagune/')


# ------------------------------------------------------------------------------------------------ /prototype/
def prototype_page():
    css = [C.css_asset(HERE / 'vigie.css', 'vigie'), C.css_asset(HERE / 'product.css', 'product')]
    gets = ''.join(f'<li><b>{e(g["title"])}</b><p>{e(g["line"])}</p></li>' for g in PT['gets'])
    who = ''.join(f'<li><b>{e(w["title"])}</b> {e(w["line"])}</li>' for w in PT['who'])
    ex = ''
    for x in PT['examples']:
        img = (f'<img src="{C.media_v(x["img"])}" alt="{e(x["alt"])}" width="{x["w"]}" height="{x["h"]}" loading="lazy" decoding="async">')
        more = f'<a class="txt-link" href="{x["href"]}">See it</a>' if x.get('href') else ''
        ex += (f'<li class="ex"><div class="ex-pic">{img}</div><div class="ex-b"><p class="ex-tags">{chips(x["tags"], "chip chip-sm")}</p>'
               f'<b class="ex-t">{e(x["title"])}</b><p class="ex-l">{e(x["line"])}</p>{more}</div></li>')
    notes = ''.join(f'<li>{e(n)}</li>' for n in PT['notes'])
    inner = f'''
<section class="pr-top" aria-labelledby="pr-h">
  <div class="pr-in">
    <p class="kicker mono"><span>NSKO Prototype</span> A service</p>
    <h1 class="pr-h" id="pr-h">NSKO Prototype</h1>
    <div class="pr-row">
      <p class="pr-sub">{e(PT["short"])}</p>
      <div class="pr-side">
        <p class="pr-p">{e(PT["promise"])}</p>
        <div class="btn-row"><a class="pill pill-lt pill-lg" href="/start/">Start a project</a><a class="txt-link" href="/services/#nsko-prototype">Prices for NSKO Prototype</a></div>
      </div>
    </div>
    <div class="pr-ad">{proto_ad(lazy=False)}</div>
  </div>
</section>

<section class="vp-sec" aria-labelledby="pr-ask">
  <div class="vp-sec-head"><h2 class="pg-h2" id="pr-ask">What you can ask for</h2><p class="note">{e(PT["hard"])}</p></div>
  {proto_asks("pr-asks")}
</section>

<section class="vp-sec" aria-labelledby="pr-get">
  <div class="vp-sec-head"><h2 class="pg-h2" id="pr-get">What you get</h2><p class="note">{e(PT["gets_intro"])}</p></div>
  <ul class="pr-gets">{gets}</ul>
</section>

<section class="vp-sec" aria-labelledby="pr-how">
  <div class="vp-sec-head"><h2 class="pg-h2" id="pr-how">How it works</h2><p class="note">Four steps, from a sketch to a model you can walk round.</p></div>
  {proto_steps()}
  {proto_stages()}
</section>

<section class="vp-sec" aria-labelledby="pr-who">
  <div class="vp-sec-head"><h2 class="pg-h2" id="pr-who">Who it is for</h2><p class="note">Anyone who needs people to see a thing before it is made.</p></div>
  <ul class="pr-who">{who}</ul>
</section>

<section class="vp-sec" aria-labelledby="pr-ex">
  <div class="vp-sec-head"><h2 class="pg-h2" id="pr-ex">Example builds</h2><p class="note">All made by NSKO in Blender and three.js. None of them is a client&#39;s project.</p></div>
  <ul class="exs">{ex}</ul>
</section>

<section class="vp-sec" aria-labelledby="pr-hn">
  <div class="vp-sec-head"><h2 class="pg-h2" id="pr-hn">Honest notes</h2><p class="note">Small print, in plain words.</p></div>
  <ul class="pr-notes">{notes}</ul>
</section>

<section class="vp-end" aria-labelledby="pr-end">
  <h2 class="vp-end-h" id="pr-end">Bring us the hard problem.</h2>
  <p class="vp-p">Start a project. Free 20-minute intro call.</p>
  <div class="btn-row"><a class="pill pill-xl" href="/start/">Start a project</a><a class="txt-link" href="/services/#nsko-prototype">Prices for NSKO Prototype</a></div>
</section>'''
    desc = ('NSKO Prototype: bring us the idea and we build it in 3D, so you can see it, walk round it and take it apart before '
            'anything is made. Robots, vehicles, products, buildings and walk-throughs. NSKO Solutions, UK.')
    return C.page('/prototype/', 'NSKO Prototype · Your idea, built in 3D · NSKO Solutions', desc, inner, css=css,
                  body_cls='vigie prototype', current='/prototype/')


def move_globe():
    """The globe app (scripts/v5_vigie.py) lives at /vigie/globe/ now; /vigie/ is the chrome page. The app's own paths
    are absolute (/vigie/assets/..., /vigie/textures/...), so its files stay where they are."""
    shell, globe = PUB / 'vigie/index.html', PUB / 'vigie/globe/index.html'
    if shell.exists() and 'id="credits-open"' in shell.read_text():
        globe.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(shell), str(globe))
    assert globe.exists() and 'id="credits-open"' in globe.read_text(), 'vigie: globe app missing (run scripts/v5_vigie.py)'


# ------------------------------------------------------------------------------------------------ /warehouse/
def warehouse_page():
    W = json.loads((HERE / 'warehouse.json').read_text())
    M = json.loads((PUB / W['manifest'].lstrip('/')).read_text())
    walk_json = W['manifest'] + '?v=' + hashlib.sha1((PUB / W['manifest'].lstrip('/')).read_bytes()).hexdigest()[:10]
    q = lambda k: ('?v=' + M['sets'][k]['v']) if M['sets'][k].get('v') else ''
    first = lambda k: M['sets'][k]['dir'] + M['sets'][k]['files'][0] + q(k)
    POSTER_H, POSTER_V = first('h'), first('v')
    POSTER_P = first('p') if 'p' in M['sets'] else POSTER_V
    MQ_P, MQ_V = '(max-aspect-ratio: 4/5) and (max-width: 759.98px)', '(max-aspect-ratio: 4/5) and (min-width: 760px)'
    LD = W.get('lab_defaults', {})
    stops = W['stops']
    n = len(stops)
    out, prev_leave, lab_i = [], 1, 0
    lab_n = sum(1 for s in stops if s.get('lab'))
    for i, s in enumerate(stops):
        walk = s.get('walk')
        # a stop without walk frames (a panel only): the camera stands still on the frame the last stop left on
        a, r, l = (walk['arrive'], walk['rep'], walk['leave']) if walk else (prev_leave, prev_leave, prev_leave)
        prev_leave = l
        if s.get('lab'):
            L = LABK[s['lab']]; lab_i += 1
            h, gap = s.get('h', LD.get('h', '140vh')), s.get('gap', LD.get('gap', '34vh'))
            chips = ''.join(f'<span class="chip chip-sm">{e(t)}</span>' for t in L['tags'])
            body = f'''<p class="wp-k mono">The Lab · {lab_i:02d} / {lab_n:02d}</p>
<h2 class="wp-t" id="t-{s['id']}"><span class="pname">{e(L['name'])}</span></h2>
<p class="wp-line">{e(L['one'])}</p>
<div class="wp-media wp-img"><img src="/media/v5/lab/{L['key']}-800.webp" srcset="/media/v5/lab/{L['key']}-480.webp 480w, /media/v5/lab/{L['key']}-800.webp 800w" sizes="(max-width: 760px) 90vw, 560px" alt="{e(L['name'])}, product render" width="800" height="450" loading="lazy" decoding="async"></div>
<p class="wp-chips">{chips}</p>
<div class="btn-row"><a class="pill" href="/lab/{L['key']}/">Open {e(L['name'])}</a></div>'''
            cls = 'wp wp-lab'
        else:
            h, gap = s.get('h', '170vh'), s.get('gap', '75vh')
            chips = ''.join(f'<span class="chip {"chip-pw" if k == 0 else "chip-ol"}">{e(t)}</span>' for k, t in enumerate(s.get('status', [])))
            code = f'<p class="wp-code mono">{e(s.get("code_name", s["title"])).upper()} / {e(s["code"])}</p>' if s.get('code') else ''
            media = ''
            m = s.get('media')
            if m and m['type'] == 'ad':
                player = C.adp(m['name'], m['label'], m['bar'], e(m['note']), tag='Concept film', poster_alt=m.get('poster_alt'),
                               still_tag=m.get('still_tag'), still_bar='Still')
                media = f'<div class="wp-media">{player}</div>'
            elif m and m['type'] == 'image':
                def pic(src, srcset, alt, cls=''):
                    ss = f' srcset="{e(srcset)}" sizes="(max-width: 760px) 90vw, 560px"' if srcset else ''
                    return (f'<img{" class=" + chr(34) + cls + chr(34) if cls else ""} src="{e(src)}"{ss} alt="{e(alt)}" '
                            f'width="{m.get("w", 1600)}" height="{m.get("h", 900)}" loading="lazy" decoding="async">')
                ap = m.get('apart')
                if ap:   # NSKO Nightjar: a toggle shows it broken apart (warehouse.js; hidden without JavaScript)
                    media = (f'<div class="wp-media wp-img wp-apart" id="ap-{s["id"]}">{pic(m["src"], m.get("srcset"), m["alt"], "whole")}'
                             f'{pic(ap["src"], ap.get("srcset"), ap["alt"], "apart")}</div>')
                else:
                    media = f'<div class="wp-media wp-img">{pic(m["src"], m.get("srcset"), m["alt"])}</div>'
            links = s.get('links') or ([s['link']] if s.get('link') else [])
            ap = m.get('apart') if m else None
            tog = (f'<button class="pill pill-ol" type="button" data-apart aria-controls="ap-{s["id"]}" aria-pressed="false" hidden>'
                   f'{e(ap.get("button", "Tap to break it apart"))}</button>') if ap else ''
            lnk = ''.join(f'<a class="pill{" pill-ol" if k else ""}" href="{e(L["href"])}">{e(L["label"])}</a>' for k, L in enumerate(links))
            btn = f'<div class="btn-row">{tog}{lnk}</div>' if (tog or lnk) else ''
            tag = 'h1' if s.get('kind') == 'intro' else 'h2'
            title = f'<span class="pname">{e(s["title"])}</span>' if s['title'].startswith('NSKO ') else e(s['title'])
            if s.get('title2'):   # NSKO Carrier + NSKO Orbit mission control (one stop, OBJECT 001)
                title += f' <span class="wp-t2">{e(s["title2"])}</span>'
            packs = (f'<p class="wp-packs"><span class="mono">Add-on packs</span>{"".join(f'<span class="chip chip-sm">{e(x)}</span>' for x in s["packs"])}</p>' if s.get('packs') else '')
            note2 = f'<p class="wp-note2">{e(s["note2"])}</p>' if s.get('note2') else ''
            hint = '<p class="hint mono">Scroll to walk in</p>' if s.get('kind') == 'intro' else ''
            extra = ''
            if s.get('kind') == 'end':
                extra = f'<p class="wp-mail">Prefer email? <a href="mailto:{C.MAIL}">{C.MAIL}</a></p>'
            kick = '' if code else f'<p class="wp-k mono">{e(s.get("kicker", ""))}</p>'
            body = f'''{kick}{code}
<{tag} class="wp-t{" wp-t-xl" if tag == "h1" else ""}" id="t-{s['id']}">{title}</{tag}>
<p class="wp-line">{e(s.get("line", ""))}</p>
{f'<p class="wp-chips">{chips}</p>' if chips else ''}{media}{packs}{note2}{btn}{extra}{hint}'''
            # wp-more: a stop with a second title line, small print or add-on packs under its film (NSKO Carrier + NSKO
            # Orbit, NSKO Lagune) keeps more room for words, so its player is a little smaller on short screens
            # (wp-two: the Carrier + Orbit stop, whose Orbit line and note step aside on short phones, where the
            # OBJECT line above the title still names NSKO Orbit and its button stays)
            two = bool(s.get('title2') or s.get('note2'))
            more = two or bool(s.get('packs'))
            cls = ('wp' + (' wp-ad' if m and m['type'] == 'ad' else '') + (' wp-more' if more else '') + (' wp-two' if two else '')
                   + (' wp-intro' if s.get('kind') == 'intro' else ''))
        if i > 0:
            out.append(f'<div class="gap" style="--g:{gap}" aria-hidden="true"></div>')
        out.append(f'<section class="stop hold" id="{s["id"]}" data-stop="{i + 1}" data-f="{a},{r},{l}" style="--h:{h}" aria-labelledby="t-{s["id"]}">'
                   f'<div class="cap"><div class="{cls}">{body}</div></div></section>')
    stepper = (f'<nav class="stepper" aria-label="Stops of the walk" hidden><button class="st-prev" type="button" aria-label="Previous stop">Prev</button>'
               f'<span class="st-num" aria-hidden="true">01 / {n:02d}</span><button class="st-next" type="button" aria-label="Next stop">Next</button>'
               '<span class="vh" aria-live="polite"></span></nav>')
    film = (f'<div class="film" data-manifest="{walk_json}" aria-hidden="true"><picture><source media="{MQ_P}" srcset="{POSTER_P}">'
            f'<source media="(max-aspect-ratio: 4/5)" srcset="{POSTER_V}"><img src="{POSTER_H}" alt="" width="1280" height="720" fetchpriority="high"></picture><canvas></canvas></div>')
    extra = (f'<link rel="preload" as="image" href="{POSTER_P}" media="{MQ_P}" fetchpriority="high">'
             f'<link rel="preload" as="image" href="{POSTER_V}" media="{MQ_V}" fetchpriority="high">'
             f'<link rel="preload" as="image" href="{POSTER_H}" media="(min-aspect-ratio: 4/5)" fetchpriority="high">'
             f'<link rel="preload" as="fetch" href="{walk_json}" crossorigin="anonymous">\n')
    css = C.css_asset(HERE / 'warehouse.css', 'warehouse')
    js = C.js_asset(HERE / 'warehouse.js', 'warehouse')
    desc = ('Walk through the NSKO Solutions warehouse: the NSKO Carrier drone concept and its NSKO Orbit mission control, NSKO Vigie, '
            f'the NSKO Lagune floating bin concept and {NUM[lab_n].lower()} NSKO Lab demos, one stop at a time. A rendered scene.')
    return C.page('/warehouse/', 'The warehouse · NSKO Solutions', desc, film + ''.join(out), css=[css], scripts=[js],
                  body_cls='wh', current='/warehouse/', extra_head=extra, after_main=stepper + '\n')


# ------------------------------------------------------------------------------------------------ retired Lab demos
RED_START, RED_END = '# retired NSKO Lab demos (31 Dec 2026): built by site-src/v6/build_v6.py', '# end retired NSKO Lab demos'


def lab_redirects(rules):
    """public/_redirects: the retired Lab demos' old addresses answer 301 to /services/ (Ernest, 31 Dec 2026). A "keep_app"
    demo keeps its app (NSKO Land's app is the NSKO Vigie globe's Land panel), so only its page address is sent on.
    The block is rewritten whole on every build, so it follows lab.json."""
    exact, splat = [], []   # exact rules first: Cloudflare matches those faster than any rule after a splat
    for d in LAB:
        if not d.get('retired'):
            continue
        k = d['key']
        exact += [f'/lab/{k} /services/ 301']
        if d.get('keep_app'):
            exact += [f'/lab/{k}/ /services/ 301', f'/lab/{k}/index.html /services/ 301']
        else:
            splat += [f'/lab/{k}/* /services/ 301']
    lines = [RED_START] + exact + splat + [RED_END]
    block = '\n'.join(lines) + '\n'
    rules = re.sub(re.escape(RED_START) + r'.*?' + re.escape(RED_END) + r'\n?', '', rules, flags=re.S)
    return rules.rstrip('\n') + '\n' + block


# ------------------------------------------------------------------------------------------------ main
def main():
    move_globe()
    C.write('index.html', home())
    C.write('vigie/index.html', vigie_page())
    C.write('warehouse/index.html', warehouse_page())
    C.write('lagune/index.html', lagune_page())
    C.write('prototype/index.html', prototype_page())
    # the prototype is gone: /preview/v6/* answers 301 to / (public/_redirects)
    if (PUB / 'preview/v6').is_dir():
        shutil.rmtree(PUB / 'preview/v6')
    if (PUB / 'preview').is_dir() and not any((PUB / 'preview').iterdir()):
        (PUB / 'preview').rmdir()
    red = PUB / '_redirects'
    rules = red.read_text() if red.exists() else ''
    if '/preview/v6/*' not in rules:
        rules = rules.rstrip('\n') + ('\n' if rules.strip() else '') + '/preview/v6/* / 301\n/preview/v6 / 301\n'
    red.write_text(lab_redirects(rules))
    C.write_manifest()
    urls = C.write_sitemap()
    films = {n: ('film' if C.ad_ready(n) else 'still') for n in ('vigie', 'lagune', 'prototype')}
    print('built / (home), /vigie/ (chrome; globe at /vigie/globe/), /warehouse/, /lagune/, /prototype/ | sitemap:', len(urls),
          'urls | film slots:', films, '|', C.SITE_CSS, C.SITE_JS)


if __name__ == '__main__':
    main()
