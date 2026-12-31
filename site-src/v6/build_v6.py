#!/usr/bin/env python3
"""Build the v6 "street" pages that Agent 3 (web lead) owns:

  /               the homepage            site-src/v6/index.html + home.css + home.js
  /warehouse/     the warehouse walk      site-src/v6/warehouse.json + warehouse.css + warehouse.js
  /vigie/         NSKO Vigie (chrome)     vigie.css + vigie.js; the globe app itself moves to /vigie/globe/

  python3 site-src/v6/tools/media_v6.py   # homepage media into public/media/v6/ (once, or when sources change)
  bash scripts/encode_ads.sh              # the 30 s ads (drone, Vigie): mp4s and posters into public/media/v6/
  python3 site-src/v6/build_v6.py         # the pages above, the sitemap and the manifest

The shared chrome (header, menu sheet, footer, form, ad player) is site-src/v6/chrome.py + site.css + site.js
(see site-src/v6/CHROME.md). Content comes from the live site's own sources: site-src/v5/lab.json (the ten Lab demos
and their honest labels), site-src/v5/services.json (prices, checked below) and site-src/v6/vigie_features.json.
Every page runs the banned-word guard (chrome.guard) before it is written.
"""
import hashlib, json, os, pathlib, re, shutil, sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import chrome as C  # noqa: E402

e = C.e
ROOT, PUB = C.R, C.PUB
MEDIA = PUB / 'media/v6'

# the four services exactly as on the live site, with the Lab demo that shows each kind of work. The consultation
# price is checked against site-src/v5/services.json below, so the homepage can never drift from /services/.
SERVICES = [
    ('Machine Intelligence', 'Software brains for robots, drones and machines.', 'robotics', 'h-machine-intelligence'),
    ('Prototype Lab', 'Your product in 3D before it exists.', 'parts', 'h-prototype-lab'),
    ('NSKO Secure', 'Cyber security and bug sweeps.', 'breach', 'h-nsko-secure'),
    ('Platforms', 'Websites, apps and dashboards.', 'orbit', 'h-platforms'),
]
SVC = json.loads((ROOT / 'site-src/v5/services.json').read_text())

def consult_from(name):
    s = next(x for x in SVC if x['service'] == name)
    return min(i['price_from_gbp'] for i in s['items'] if i['name'].startswith('Consultation') and i['price_from_gbp'])

LAB = json.loads((ROOT / 'site-src/v5/lab.json').read_text())
LABK = {x['key']: x for x in LAB}
VF = json.loads((HERE / 'vigie_features.json').read_text())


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
    for i, (name, line, key, anchor) in enumerate(SERVICES):
        L = LABK[key]
        tags = ''.join(f'<span class="chip chip-sm">{e(t)}</span>' for t in L['tags'])
        tone = 'wtile-dk' if i in (0, 3) else 'wtile-lt'
        tiles += f'''
    <article class="wtile {tone}" data-rv="tile">
      <div class="wtile-top"><span class="wtile-n">0{i + 1}</span><span class="mono wtile-price"><span>Consultation from</span><b>£{consult_from(name)}</b><span>60 minutes</span></span></div>
      <h3 class="wtile-h">{e(name)}</h3>
      <p class="wtile-p">{e(line)}</p>
      <figure class="wtile-win">
        <div class="win-bar mono"><span>Lab feed</span><span>{e(L['name'])}</span></div>
        <video class="wtile-v" muted playsinline loop preload="none" data-fps="24" data-poster="/media/v6/tile-{key}.webp" data-src="/media/v6/tile-{key}.mp4" aria-label="Clip from the {e(L['name'])} demo film, a simulation"></video>
        <figcaption>{tags}</figcaption>
      </figure>
      <a class="txt-link" href="/services/#{anchor}">Prices for {e(name)}</a>
    </article>'''

    cards = ''
    for i, L in enumerate(LAB):
        tags = ''.join(f'<span class="chip chip-sm chip-lt">{e(t)}</span>' for t in L['tags'])
        cards += f'''
      <article class="card">
        <a class="card-a" href="/lab/{L['key']}/" aria-label="Open {e(L['name'])}">
          <div class="card-img"><img src="/media/v5/lab/{L['key']}-800.webp" srcset="/media/v5/lab/{L['key']}-480.webp 480w, /media/v5/lab/{L['key']}-800.webp 800w" sizes="(max-width: 760px) 80vw, 420px" alt="{e(L['name'])}, product render" width="800" height="450" loading="lazy" decoding="async"></div>
          <div class="card-b">
            <p class="mono card-n">Lab {i + 1:02d} / 10</p>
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
        '{{TILES}}': tiles, '{{LAB_CARDS}}': cards,
        '{{VIGIE_AD}}': vigie_ad(), '{{VIGIE_FEATS}}': vigie_feats(), '{{VIGIE_WHO}}': vigie_who(),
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
    desc = ('NSKO Solutions builds software, apps and hardware concepts in the UK: machine intelligence, prototypes, cyber '
            'security and platforms. Bring us the hard problem. Free 20-minute intro call; consultations from £150, ex VAT.')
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
  <p class="vp-p">Tell us what you need to see. Free 20-minute intro call; consultations from £{consult_from("Platforms")}, ex VAT.</p>
  <div class="btn-row"><a class="pill pill-xl" href="/start/">Start a project</a><a class="txt-link" href="/warehouse/">Walk the warehouse</a></div>
</section>'''
    desc = ('NSKO Vigie: one live 3D globe that shows planes, ships, satellites and weather in one place. Real software, '
            'simulated data. NSKO Solutions can build one for any company.')
    # vigie.js goes in <head> without defer: an old address with a query or #credits (the Lab's Land panel, the
    # globe's own Credits button) is forwarded to /vigie/globe/ before anything paints
    return C.page('/vigie/', 'NSKO Vigie · One live view of the world · NSKO Solutions', desc, inner, css=[css], body_cls='vigie',
                  current='/vigie/', extra_head=f'<script src="{js}"></script>\n')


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
    for i, s in enumerate(stops):
        walk = s.get('walk')
        # a stop without walk frames (a panel only): the camera stands still on the frame the last stop left on
        a, r, l = (walk['arrive'], walk['rep'], walk['leave']) if walk else (prev_leave, prev_leave, prev_leave)
        prev_leave = l
        if s.get('lab'):
            L = LABK[s['lab']]; lab_i += 1
            h, gap = s.get('h', LD.get('h', '140vh')), s.get('gap', LD.get('gap', '34vh'))
            chips = ''.join(f'<span class="chip chip-sm">{e(t)}</span>' for t in L['tags'])
            body = f'''<p class="wp-k mono">The Lab · {lab_i:02d} / 10</p>
<h2 class="wp-t" id="t-{s['id']}"><span class="pname">{e(L['name'])}</span></h2>
<p class="wp-line">{e(L['one'])}</p>
<div class="wp-media wp-img"><img src="/media/v5/lab/{L['key']}-800.webp" srcset="/media/v5/lab/{L['key']}-480.webp 480w, /media/v5/lab/{L['key']}-800.webp 800w" sizes="(max-width: 760px) 90vw, 560px" alt="{e(L['name'])}, product render" width="800" height="450" loading="lazy" decoding="async"></div>
<p class="wp-chips">{chips}</p>
<div class="btn-row"><a class="pill" href="/lab/{L['key']}/">Open {e(L['name'])}</a></div>'''
            cls = 'wp wp-lab'
        else:
            h, gap = s.get('h', '170vh'), s.get('gap', '75vh')
            chips = ''.join(f'<span class="chip {"chip-pw" if k == 0 else "chip-ol"}">{e(t)}</span>' for k, t in enumerate(s.get('status', [])))
            code = f'<p class="wp-code mono">{e(s["title"]).upper()} / {e(s["code"])}</p>' if s.get('code') else ''
            media = ''
            m = s.get('media')
            if m and m['type'] == 'ad':
                media = f'<div class="wp-media">{C.adp(m["name"], m["label"], m["bar"], e(m["note"]), tag="Concept film")}</div>'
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
            link = s.get('link')
            ap = m.get('apart') if m else None
            tog = (f'<button class="pill pill-ol" type="button" data-apart aria-controls="ap-{s["id"]}" aria-pressed="false" hidden>'
                   f'{e(ap.get("button", "Tap to break it apart"))}</button>') if ap else ''
            lnk = f'<a class="pill" href="{e(link["href"])}">{e(link["label"])}</a>' if link else ''
            btn = f'<div class="btn-row">{tog}{lnk}</div>' if (tog or lnk) else ''
            tag = 'h1' if s.get('kind') == 'intro' else 'h2'
            title = f'<span class="pname">{e(s["title"])}</span>' if s['title'].startswith('NSKO ') else e(s['title'])
            hint = '<p class="hint mono">Scroll to walk in</p>' if s.get('kind') == 'intro' else ''
            extra = ''
            if s.get('kind') == 'end':
                extra = f'<p class="wp-mail">Prefer email? <a href="mailto:{C.MAIL}">{C.MAIL}</a></p>'
            kick = '' if code else f'<p class="wp-k mono">{e(s.get("kicker", ""))}</p>'
            body = f'''{kick}{code}
<{tag} class="wp-t{" wp-t-xl" if tag == "h1" else ""}" id="t-{s['id']}">{title}</{tag}>
<p class="wp-line">{e(s.get("line", ""))}</p>
{f'<p class="wp-chips">{chips}</p>' if chips else ''}{media}{btn}{extra}{hint}'''
            cls = 'wp' + (' wp-ad' if m and m['type'] == 'ad' else '') + (' wp-intro' if s.get('kind') == 'intro' else '')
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
    desc = ('Walk through the NSKO Solutions warehouse: the NSKO Carrier drone concept, NSKO Vigie, the NSKO Lagune and NSKO '
            'Nightjar concepts and the ten NSKO Lab demos, one stop at a time. A rendered scene.')
    return C.page('/warehouse/', 'The warehouse · NSKO Solutions', desc, film + ''.join(out), css=[css], scripts=[js],
                  body_cls='wh', current='/warehouse/', extra_head=extra, after_main=stepper + '\n')


# ------------------------------------------------------------------------------------------------ main
def main():
    move_globe()
    C.write('index.html', home())
    C.write('vigie/index.html', vigie_page())
    C.write('warehouse/index.html', warehouse_page())
    # the prototype is gone: /preview/v6/* answers 301 to / (public/_redirects)
    if (PUB / 'preview/v6').is_dir():
        shutil.rmtree(PUB / 'preview/v6')
    if (PUB / 'preview').is_dir() and not any((PUB / 'preview').iterdir()):
        (PUB / 'preview').rmdir()
    red = PUB / '_redirects'
    rules = red.read_text() if red.exists() else ''
    if '/preview/v6/*' not in rules:
        red.write_text(rules.rstrip('\n') + ('\n' if rules.strip() else '') + '/preview/v6/* / 301\n/preview/v6 / 301\n')
    C.write_manifest()
    urls = C.write_sitemap()
    print('built / (home), /vigie/ (chrome; globe at /vigie/globe/), /warehouse/ | sitemap:', len(urls), 'urls |', C.SITE_CSS, C.SITE_JS)


if __name__ == '__main__':
    main()
