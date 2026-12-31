"""NSKO Solutions v6 "street": the SHARED page chrome, one source for every page generator.

    import sys; sys.path.insert(0, 'site-src/v6'); import chrome as C
    html = C.page('/trust/', 'Trust · NSKO Solutions', 'How we work ...', inner_html, css=[C.css_asset(SRC/'pages.css', 'pages')])

What it gives you (see site-src/v6/CHROME.md for the full guide):
  C.SITE, C.PUB, C.e            site URL, public/ folder, html.escape
  C.SITE_CSS, C.SITE_JS         hashed /css/v6-site.<h>.css and /js/v6-site.<h>.js (header, menu, footer, type, form,
                                ad player). Every v6 page links both.
  C.ENQ_JS                      hashed /js/v6-enquiry.<h>.js (site-src/v5/enquiry.js: the three-step enquiry form)
  C.css_asset(path, stem)       hash any page CSS into /css/v6-<stem>.<h>.css (old copies deleted); same for js_asset
  C.head(...), C.header(...), C.menu(...), C.footer(), C.page(...)   the page shell
  C.enquiry_form(source)        the enquiry form markup (posts to /api/brief; lists match src/intake.js)
  C.adp(...)                    the ad player (silent teaser loop, full ad with sound on tap)
  C.write_sitemap()             public/sitemap.xml with every public route (call it from any generator; order free)
  C.LAB_SHOW, C.LAB_PAGES, C.LAB_RETIRED   which Lab demos the site shows (site-src/v5/lab.json "retired", "part_of")
  C.ad_ready(name)              True once the 30 s ad's three mp4s are in public/media/v6/ (else adp() shows a still)
  C.guard(text, where)          the banned-word check every generator runs on what it writes
No secrets here: the only key a page can carry is the public Turnstile site key (env TURNSTILE_SITEKEY).
"""
import base64, hashlib, html, json, os, pathlib, re

R = pathlib.Path(__file__).resolve().parents[2]
V6 = R / 'site-src' / 'v6'
PUB = R / 'public'
SITE = 'https://nskosolutions.co.uk'
TS = os.environ.get('TURNSTILE_SITEKEY', '').strip()
MAIL = 'hello@nskosolutions.co.uk'
e = html.escape

# ---------- banned words (brand rules). Kept encoded so this file never trips its own check. ----------
_BANNED = base64.b64decode('S2FueWV8VHJhcHN0YXJ8VmlyZ2lsfE9mZi1XaGl0ZXxZZWV6eXxDb21pbmcgc29vbnxjb21pbmcgc29vbnwgQUkgfE1hdGgucmFuZG9t').decode().split('|')
_BANNED += [base64.b64decode(x).decode() for x in ('R29kJ3MgRXll', 'TlNLTyBRVUFOVA==', 'R04gQkVUUw==', 'RGVsaXZlcm9v', 'VUVGQQ==')]
def guard(text, where, allow=()):
    """allow: words this one page may keep because they are in EXISTING copy the brief says to leave alone and report
    (today only ' AI ' in four Lab notes from site-src/v5/lab.json). Never use it for new copy."""
    hits = [w for w in _BANNED if w in text and w not in allow]
    assert not hits, f'banned words in {where}: {hits}'
    return text


# ---------- hashed assets ----------
def _hashed(src, sub, stem, ext):
    data = pathlib.Path(src).read_bytes()
    h = hashlib.sha1(data).hexdigest()[:8]
    d = PUB / sub; d.mkdir(parents=True, exist_ok=True)
    out = d / f'v6-{stem}.{h}.{ext}'
    for old in d.glob(f'v6-{stem}.*.{ext}'):
        if old != out and re.fullmatch(rf'v6-{re.escape(stem)}\.[0-9a-f]{{8}}\.{ext}', old.name): old.unlink()
    if not out.exists() or out.read_bytes() != data: out.write_bytes(data)
    return f'/{sub}/{out.name}'

def css_asset(src, stem):
    guard(pathlib.Path(src).read_text(), str(src))
    return _hashed(src, 'css', stem, 'css')

def js_asset(src, stem):
    guard(pathlib.Path(src).read_text(), str(src))
    return _hashed(src, 'js', stem, 'js')

def media_v(path):
    """?v=<content hash> for a file under public/ (media is cached for a week, or 30 days for /media/v6/*.mp4)."""
    p = PUB / path.lstrip('/')
    st = p.stat()
    return f'{path}?v=' + hashlib.sha1(f'{st.st_size}:{int(st.st_mtime)}'.encode()).hexdigest()[:8]

SITE_CSS = css_asset(V6 / 'site.css', 'site')
SITE_JS = js_asset(V6 / 'site.js', 'site')
ENQ_JS = _hashed(R / 'site-src/v5/enquiry.js', 'js', 'enquiry', 'js')


# ---------- the page shell ----------
OG_IMAGE = '/media/v6/og.jpg' if (PUB / 'media/v6/og.jpg').exists() else '/media/v5/og.jpg'
OG_ALT = 'NSKO Solutions: Complex made real. The NSKO drone concept over big street type.' if OG_IMAGE.endswith('v6/og.jpg') \
    else 'The NSKO Solutions warehouse in pearl-white light, with the NSKO Solutions logo'

def head(title, desc, path, extra='', css=(), robots=None, og_type='website'):
    """<!doctype> to </head>. css: extra page stylesheets (hashed URLs) after the shared one. robots: e.g. 'noindex'."""
    ts = f'<meta name="nsko-ts" content="{e(TS)}">' if TS else ''
    rb = f'<meta name="robots" content="{e(robots)}">' if robots else ''
    links = ''.join(f'<link rel="stylesheet" href="{c}">' for c in css)
    return f'''<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{e(title)}</title><meta name="description" content="{e(desc)}"><link rel="canonical" href="{SITE}{path}">{rb}
<meta name="theme-color" content="#0A0A0B"><meta name="color-scheme" content="dark">
<meta property="og:type" content="{og_type}"><meta property="og:site_name" content="NSKO Solutions"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{SITE}{path}"><meta property="og:image" content="{SITE}{OG_IMAGE}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="{e(OG_ALT)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="{SITE}{OG_IMAGE}">
<link rel="icon" href="/favicon.ico" sizes="32x32 48x48"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest">
<link rel="preload" href="/fonts/v6/Anton-Regular.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/fonts/v6/Archivo-Condensed-VF.woff2" as="font" type="font/woff2" crossorigin>
{extra}<link rel="stylesheet" href="{SITE_CSS}">{links}{ts}</head>'''

# main navigation. current: the path of the page you are on (gets aria-current). hdr-x items hide under 1100 px (the
# menu sheet still has them)
NAV = [('/#work', 'Work', ''), ('/vigie/', 'Vigie', 'hdr-x'), ('/prototype/', 'Prototype', 'hdr-x'), ('/warehouse/', 'Warehouse', ''),
       ('/lab/', 'Lab', ''), ('/services/', 'Services', '')]
MENU = [('/#work', 'Work'), ('/vigie/', 'NSKO Vigie'), ('/lagune/', 'NSKO Lagune'), ('/prototype/', 'NSKO Prototype'), ('/warehouse/', 'Warehouse'),
        ('/lab/', 'Lab'), ('/services/', 'Services'), ('/trust/', 'Trust')]

def _cur(href, current):
    return ' aria-current="page"' if current and href == current else ''

def header(current=None, start_href='/start/'):
    nav = ''.join(f'<a href="{h}"{" class=" + chr(34) + c + chr(34) if c else ""}{_cur(h, current)}>{e(t)}</a>' for h, t, c in NAV)
    return f'''<header class="hdr" id="hdr">
  <a class="hdr-logo" href="/" aria-label="NSKO Solutions, home"><img src="/media/v5/logo/nsko-lockup-white.svg" alt="NSKO Solutions" width="154" height="30"></a>
  <nav class="hdr-nav" aria-label="Main">{nav}<a class="pill" href="{start_href}">Start a project</a></nav>
  <div class="hdr-phone"><a class="pill pill-sm" href="{start_href}">Start</a><button class="menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="menu">Menu</button></div>
</header>'''

def menu(current=None, start_href='/start/'):
    items = ''.join(f'<a href="{h}"{_cur(h, current)}>{e(t)}</a>' for h, t in MENU)
    return f'''<div class="menu" id="menu" hidden>
  <img class="menu-logo" src="/media/v5/logo/nsko-lockup-white.svg" alt="" width="124" height="24">
  <nav aria-label="Menu">{items}<a class="pill pill-lg" href="{start_href}">Start a project</a></nav>
  <p class="menu-foot mono">Free 20-minute intro call · {MAIL}</p>
  <button class="menu-close" id="menu-close" type="button">Close</button>
</div>'''

def footer():
    return f'''<footer class="foot">
  <div class="foot-cols">
    <div><p class="mono">Work</p><a href="/services/">Services and prices</a><a href="/#work">What we build</a><a href="/vigie/">NSKO Vigie</a><a href="/lagune/">NSKO Lagune</a><a href="/prototype/">NSKO Prototype</a><a href="/warehouse/">The warehouse</a><a href="/lab/">The NSKO Lab</a><a href="/start/">Start a project</a></div>
    <div><p class="mono">Company</p><a href="/trust/">Trust</a><a href="/privacy/">Privacy</a><a href="/security/">Security</a><a href="/trust/#accessibility">Accessibility</a></div>
    <div><p class="mono">Contact</p><a href="mailto:{MAIL}">{MAIL}</a><a href="/start/">Free 20-minute intro call</a></div>
    <div class="foot-sign"><p class="foot-slogan">Complex made real.</p><p class="mono">Built by NSKO.</p></div>
  </div>
  <div class="foot-logo" aria-hidden="true" data-rv="slide"><img src="/media/v5/logo/nsko-lockup-white.svg" alt="" width="1600" height="312" loading="lazy"></div>
  <div class="foot-legal">
    <p>© 2026 NSKO Solutions, United Kingdom. Prices on this site are starting prices in pounds, ex VAT.</p>
    <p>Fonts: Anton, Archivo, UnifrakturCook, Big Shoulders Stencil, Inter and JetBrains Mono, <a class="lic" href="/fonts/v6/Anton-OFL.txt">SIL Open Font Licence</a>.</p>
  </div>
</footer>'''

def page(path, title, desc, inner, css=(), scripts=(), body_cls='', current=None, robots=None, extra_head='', skip_start=True,
         after_main='', ld=None, allow=()):
    """A whole v6 page: head, skip links, grain, header, menu sheet, <main id="main">inner</main>, footer, scripts.
    scripts: extra script URLs (deferred, external only: the CSP allows no inline scripts). skip_start: True for a
    skip link to /start/, a string for another target (the homepage uses '#start'), False for none.
    ld: a JSON-LD dict or list. allow: see guard() (existing copy only)."""
    sh = skip_start if isinstance(skip_start, str) else '/start/'
    skips = '<a class="skip" href="#main">Skip to content</a>' + (f'<a class="skip" href="{sh}">Skip to start a project</a>' if skip_start else '')
    js = ''.join(f'<script src="{s}" defer></script>' for s in (SITE_JS, *scripts))
    ldj = f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>\n' if ld else ''
    if 'data-adp' in inner:   # ad players: without JavaScript their <noscript> player (with a poster) is the one shown
        extra_head = extra_head + '<noscript><style>.adp-ad{display:none}</style></noscript>\n'
    out = head(title, desc, path, extra_head, css, robots) + f'''
<body class="v6 {e(body_cls)}">{skips}
<div class="grain" aria-hidden="true"></div>
{header(current)}
{menu(current)}
<main id="main">{inner}</main>
{after_main}{footer()}
{ldj}{js}
</body></html>
'''
    return guard(out, path, allow)

def write(path_in_pub, text):
    """Write a page under public/ (folders made as needed). Returns the file."""
    f = PUB / path_in_pub
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(text)
    return f


# ---------- the enquiry form (homepage #start and /start/). Lists match src/intake.js (SERVICES, BUDGETS). ----------
# The five services, in the order of /services/ (site-src/v5/services.json; agreed with Ernest, 31 Dec 2026)
FIVE = [('NSKO Prototype', 'Your idea, built in 3D.'),
        ('Drones and robots', 'Software brains for robots, drones and machines.'),
        ('NSKO Vigie', 'One live view of the world: maps and 3D globes.'),
        ('NSKO Secure', 'Cyber security and bug sweeps.'),
        ('Platforms', 'Websites, apps and dashboards.')]
ENQ_SERVICES = [n for n, _ in FIVE] + ['Not sure yet']
ENQ_BUDGETS = ['Under £2k', '£2k to £5k', '£5k to £15k', '£15k to £50k', '£50k+', 'Not sure']

def enquiry_form(source):
    """Works without JavaScript: the server answers step=review with a "Check your details" page.
    site-src/v5/enquiry.js (C.ENQ_JS) turns it into three steps on the page: details, check, confirmation.
    Wrap it in <div id="enquiry-mount" data-endpoint="/api/brief"> (enquiry_block does that)."""
    sub = {n: line for n, line in FIVE}
    sub['Not sure yet'] = 'Tell us the problem and we will point you to the right one.'
    def tiles(name, opts, sub=None):
        return ''.join(f'<label class="tile"><input type="radio" name="{name}" value="{e(o)}" required><span><b>{e(o)}</b>'
                       + (f'<small>{e(sub[o])}</small>' if sub and sub.get(o) else '') + '</span></label>' for o in opts)
    return f'''<form class="enq" method="post" action="/api/brief" accept-charset="utf-8">
<input type="hidden" name="form" value="enquiry"><input type="hidden" name="step" value="review"><input type="hidden" name="source" value="{e(source)}">
<div class="enq-step" data-part="1">
<p class="enq-k">Step 1 of 3</p>
<h3 class="enq-h" tabindex="-1">Your details</h3>
<div class="enq-sum" tabindex="-1" hidden></div>
<div class="fld"><label for="enq-name">Your name</label><input id="enq-name" name="name" type="text" autocomplete="name" maxlength="120" required><p class="err" id="enq-name-err" hidden></p></div>
<div class="fld"><label for="enq-email">Email</label><p class="fhint" id="enq-email-hint">We reply to this address.</p><input id="enq-email" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="200" required aria-describedby="enq-email-hint"><p class="err" id="enq-email-err" hidden></p></div>
<div class="fld"><label for="enq-company">Company <span class="opt">(optional)</span></label><input id="enq-company" name="company" type="text" autocomplete="organization" maxlength="160"></div>
<fieldset class="fld" id="enq-service"><legend>Which service?</legend><div class="tiles two">{tiles('service', ENQ_SERVICES, sub)}</div><p class="err" id="enq-service-err" hidden></p></fieldset>
<div class="fld"><label for="enq-idea">Your idea</label><p class="fhint" id="enq-idea-hint">A few lines is plenty: what it is, who it is for, and any deadline.</p><textarea id="enq-idea" name="idea" rows="6" maxlength="5000" required aria-describedby="enq-idea-hint"></textarea><p class="err" id="enq-idea-err" hidden></p></div>
<fieldset class="fld" id="enq-budget"><legend>Rough budget</legend><p class="fhint" id="enq-budget-hint">In pounds, ex VAT. A rough idea helps us suggest the right first step.</p><div class="tiles three">{tiles('budget', ENQ_BUDGETS)}</div><p class="err" id="enq-budget-err" hidden></p></fieldset>
<div class="hp" aria-hidden="true"><label for="enq-website">Leave this empty</label><input id="enq-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
<div class="enq-go"><button class="btn enq-btn" type="submit">Check your details</button></div>
<p class="note enq-foot">Nothing is sent until you confirm on the next step.</p>
</div>
</form>'''

def enquiry_block(source):
    return f'<div id="enquiry-mount" data-endpoint="/api/brief">{enquiry_form(source)}</div>'


# ---------- the ad player ----------
def ad_ready(name):
    """The 30 s ad is wired once its three web files are in public/media/v6/ (the Media step copies them there)."""
    return all((PUB / f'media/v6/{name}-{s}.mp4').exists() for s in ('ad-1080', 'ad-720', 'teaser-720'))


def adp(name, label, bar, note, tag='Concept film', play='Play the 30 s ad', poster_alt=None, lazy=True, still_tag=None, still_bar='Still'):
    """A 30 s ad from public/media/v6/<name>-ad-1080.mp4 / -720.mp4 with its posters and the silent 8 s teaser
    <name>-teaser-720.mp4 (scripts/encode_ads.sh makes them). The teaser loops muted while on screen, only once the
    page has loaded and gone idle (never with reduced motion or Save-Data); the full ad loads only when someone taps
    Play, with sound and its own controls, 720p on phones. Without JavaScript the native player shows (controls,
    poster). No data-src: the homepage film (?capture=1) never fetches it.
    The poster is a <picture> under the two videos (v6 QA fix round 1): phones (760 px and under) fetch only the 720 px
    poster, wider screens only the 1600 px one, and below the fold it waits (loading=lazy) until you scroll near it.
    The videos carry no poster attribute (a poster is fetched at once, wherever the player is); site.js hands the
    picture's own file to them once it has loaded. lazy=False for a player in the first screen (/vigie/).
    Without JavaScript a <noscript> player with the 720 px poster takes the place of .adp-ad (Chrome paints an opaque
    grey panel over a posterless <video controls>, so the picture under it would not show); page() hides .adp-ad then.
    Until the film is wired (ad_ready() is False: NSKO Lagune and NSKO Prototype on 31 Dec 2026) the same slot shows its
    poster as a plain still: no <video>, no Play button, no media request. poster_alt describes it; still_tag is its chip.
    The next build after the Media step copies the files in turns it into the player by itself."""
    v = lambda f: media_v(f'/media/v6/{f}')
    if not ad_ready(name):
        pl, ps = v(f'{name}-ad-poster.jpg'), v(f'{name}-ad-poster-720.jpg')
        ld = 'loading="lazy" decoding="async"' if lazy else 'decoding="async" fetchpriority="high"'
        return f'''<figure class="adp adp-still">
  <div class="adp-bar mono"><span>{e(' · '.join(x for x in bar.split(' · ') if not x.lower().startswith('30 s')))}</span><span>{e(still_bar)}</span></div>
  <div class="adp-box">
    <picture class="adp-pos"><source media="(max-width: 760px)" srcset="{ps}" width="720" height="405"><img src="{pl}" alt="{e(poster_alt or '')}" width="1600" height="900" {ld}></picture>
    <span class="adp-tag chip chip-pw">{e(still_tag or tag)}</span>
  </div>
  <figcaption class="adp-note">{note}</figcaption>
</figure>'''
    big, small = v(f'{name}-ad-1080.mp4'), v(f'{name}-ad-720.mp4')
    pl, ps = v(f'{name}-ad-poster.jpg'), v(f'{name}-ad-poster-720.jpg')
    tz = v(f'{name}-teaser-720.mp4')
    ld = 'loading="lazy" decoding="async"' if lazy else 'decoding="async" fetchpriority="high"'
    return f'''<figure class="adp" data-adp>
  <div class="adp-bar mono"><span>{e(bar)}</span><span>Sound on tap</span></div>
  <div class="adp-box">
    <picture class="adp-pos"><source media="(max-width: 760px)" srcset="{ps}" width="720" height="405"><img src="{pl}" alt="" width="1600" height="900" {ld}></picture>
    <video class="adp-ad" controls playsinline preload="none" data-src-l="{big}" data-src-s="{small}" aria-label="{e(label)}">
      <source src="{small}" type="video/mp4" media="(max-width: 760px)"><source src="{big}" type="video/mp4">
    </video>
    <video class="adp-tz" muted loop playsinline preload="none" data-tz="{tz}" aria-hidden="true" tabindex="-1"></video>
    <noscript><video class="adp-nojs" controls playsinline preload="none" poster="{ps}" aria-label="{e(label)}"><source src="{small}" type="video/mp4" media="(max-width: 760px)"><source src="{big}" type="video/mp4"></video></noscript>
    <span class="adp-tag chip chip-pw">{e(tag)}</span>
    <button class="adp-go" type="button" aria-label="{e(play)}, with sound">{e(play)}<small>Sound on</small></button>
  </div>
  <figcaption class="adp-note">{note}</figcaption>
</figure>'''


# ---------- sitemap: every public route, from any generator ----------
def _disallowed():
    """Path prefixes public/robots.txt keeps crawlers out of (the sitemap never lists them)."""
    try:
        return [l.split(':', 1)[1].strip() for l in (PUB / 'robots.txt').read_text().splitlines()
                if l.lower().startswith('disallow:') and l.split(':', 1)[1].strip()]
    except OSError:
        return []

def write_sitemap():
    # every listed route must exist and must not be disallowed in robots.txt (since 31 Dec 2026 robots.txt keeps only
    # /vigie/globe/ out, so /vigie/ is listed). Retired Lab demos have no page and are not listed.
    urls = ['/', '/warehouse/', '/vigie/', '/lagune/', '/prototype/', '/start/', '/services/', '/trust/', '/privacy/', '/security/', '/lab/']
    urls += [f'/lab/{d["key"]}/' for d in LAB_PAGES]
    # only pages that exist (a generator that has not run yet adds nothing broken)
    urls = [u for u in urls if (PUB / u.lstrip('/') / 'index.html').exists() or u == '/']
    no = _disallowed()
    urls = [u for u in urls if not any(u.startswith(p) for p in no)]
    (PUB / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                     + ''.join(f'<url><loc>{SITE}{u}</loc></url>\n' for u in urls) + '</urlset>\n')
    return urls

# ---------- the NSKO Lab: which demos the site shows (site-src/v5/lab.json) ----------
# Since 31 Dec 2026 (Ernest): Factory, Land, Parts, Build, Scan, Pulse and Circuit are "retired": no page, no card, no
# stop, and their old /lab/<key>/ addresses answer 301 to /services/ (public/_redirects). Their source and their lab.json
# entries stay for later. NSKO Orbit has "part_of": "NSKO Carrier": it is the drone's mission-control screen, so it
# keeps its page (/lab/orbit/) but is not shown as a Lab demo of its own.
LAB_ALL = json.loads((R / 'site-src/v5/lab.json').read_text())
LAB_SHOW = [d for d in LAB_ALL if not d.get('retired') and not d.get('part_of')]   # Lab cards, Lab strip, walk stops
LAB_PAGES = [d for d in LAB_ALL if not d.get('retired')]                            # demos with a /lab/<key>/ page
LAB_RETIRED = [d['key'] for d in LAB_ALL if d.get('retired')]


def write_manifest():
    (PUB / 'manifest.webmanifest').write_text(json.dumps({'name': 'NSKO Solutions', 'short_name': 'NSKO', 'theme_color': '#0A0A0B', 'background_color': '#0A0A0B', 'display': 'browser',
        'icons': [{'src': '/favicon.svg', 'sizes': 'any', 'type': 'image/svg+xml'}, {'src': '/media/v5/logo/icon-512.png', 'sizes': '512x512', 'type': 'image/png'}]}))
