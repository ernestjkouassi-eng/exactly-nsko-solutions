#!/usr/bin/env python3
"""Build the v5 site (the warehouse walk) into public/.

  python3 scripts/v5_frames.py    # walk frames + manifest (re-run when more frames are rendered)
  python3 scripts/v5_media.py     # product stills, Lab bays, logo files, share image
  python3 scripts/v5_vigie.py     # the live globe for bay one
  python3 scripts/build_v5.py     # pages: home, /start/, /services/, /trust/, /privacy/, /security/, sitemap

Sources: site-src/v5/ (site.css, walk.js, services.json). Words per stop: BRIEF s10. Services and prices:
nsko-solutions/site-design/services.json (copied to site-src/v5/services.json; "from" prices, ex VAT).
Old v4.2 pages are not built any more; the Worker redirects their URLs (src/worker.js, MOVED).
Turnstile: set TURNSTILE_SITEKEY when building and the page carries <meta name="nsko-ts"> for the form.
"""
import hashlib, html, json, os, pathlib, re, shutil

R = pathlib.Path(__file__).resolve().parent.parent
SRC = R / 'site-src/v5'
PUB = R / 'public'
SITE = 'https://nskosolutions.co.uk'
TS = os.environ.get('TURNSTILE_SITEKEY', '').strip()
e = html.escape

# ---------- assets: copy with a content hash so browsers can cache them for a long time ----------
def asset(name, sub):
    data = (SRC / name).read_bytes()
    h = hashlib.sha1(data).hexdigest()[:8]
    stem, ext = name.rsplit('.', 1)
    out = PUB / sub / f'v5-{stem}.{h}.{ext}'
    for old in (PUB / sub).glob(f'v5-{stem}.*.{ext}'):
        if old != out: old.unlink()
    out.write_bytes(data)
    return f'/{sub}/{out.name}'

CSS = asset('site.css', 'css')
JS = asset('walk.js', 'js')
LABJS = asset('lab.js', 'js')
import sys as _sys; _sys.path.insert(0, str(R / 'scripts')); import v5_labpages   # the NSKO Lab pages
ENQ = asset('enquiry.js', 'js')

def svg_inline(path, label, cls=''):
    s = pathlib.Path(path).read_text()
    s = re.sub(r'<\?xml[^>]*\?>|<!--.*?-->|<title>.*?</title>', '', s, flags=re.S).strip()
    s = re.sub(r'\s(width|height)="[^"]*"', '', s, count=2)
    s = re.sub(r'\sid="[^"]*"', '', s)   # inlined twice per page (header, footer): no duplicate ids
    return s.replace('<svg ', f'<svg role="img" aria-label="{label}" focusable="false"{" class=" + chr(34) + cls + chr(34) if cls else ""} ', 1)

LOCKUP = svg_inline(PUB / 'media/v5/logo/nsko-lockup-black.svg', 'NSKO Solutions')   # light site (Ernest, 26 Dec 2026)
SERVICES = json.loads((SRC / 'services.json').read_text())
MEDIA = json.loads((PUB / 'media/v5/media.json').read_text())
MANIFEST = json.loads((PUB / 'media/v5/walk.json').read_text())
# the share image's words follow the picture v5_media.py made (the pearl-white walk, or the night one before it)
OG_ALT = ('The NSKO Solutions warehouse in pearl-white light, with the NSKO Solutions logo' if MEDIA.get('og_light')
          else 'A black steel warehouse at night in the rain, its big door lit, with the NSKO Solutions logo')
# /media/* is cached for a week under fixed names: the manifest URL and the frame files carry a content key
_q = lambda k: ('?v=' + MANIFEST['sets'][k]['v']) if MANIFEST['sets'][k].get('v') else ''
POSTER_H = MANIFEST['sets']['h']['dir'] + MANIFEST['sets']['h']['files'][0] + _q('h')
POSTER_V = MANIFEST['sets']['v']['dir'] + MANIFEST['sets']['v']['files'][0] + _q('v')
# phones: the first frame of the light phone set (540 px), the same file the walk then draws, so it is fetched once
POSTER_P = (MANIFEST['sets']['p']['dir'] + MANIFEST['sets']['p']['files'][0] + _q('p')) if 'p' in MANIFEST['sets'] else POSTER_V
MQ_P, MQ_V = '(max-aspect-ratio: 4/5) and (max-width: 759.98px)', '(max-aspect-ratio: 4/5) and (min-width: 760px)'
WALK_JSON = '/media/v5/walk.json?v=' + hashlib.sha1((PUB / 'media/v5/walk.json').read_bytes()).hexdigest()[:10]

# the four services, exactly as BRIEF s10 names them
FOUR = [('Machine Intelligence', 'Software brains for robots, drones and machines.'),
        ('Prototype Lab', 'Your product in 3D before it exists.'),
        ('NSKO Secure', 'Cyber security and bug sweeps.'),
        ('Platforms', 'Websites, apps and dashboards.')]

def svc(name):
    return next(s for s in SERVICES if s['service'] == name)

def consult_from(name):
    return min(i['price_from_gbp'] for i in svc(name)['items'] if i['name'].startswith('Consultation') and i['price_from_gbp'])

def gbp(v):
    return 'Free' if v == 0 else (f'£{v:,}' if v is not None else 'Quoted')

# the ten Lab products (BRIEF s13); one line each, what you can try
LAB = [('robotics', 'NSKO Robotics', 'Type where to go and a robot dog walks there, in simulation.'),
       ('factory', 'NSKO Factory', 'Describe a factory in one line. Watch it run in 3D and find the bottleneck.'),
       ('land', 'NSKO Land', 'Ask if a place flooded. Get yes, no or can’t tell, with before and after pictures.'),
       ('parts', 'NSKO Parts', 'Describe a part, see it in 3D and download a file for the printer.'),
       ('breach', 'NSKO Breach', 'We attack our own practice app, then show a clear report of the holes.'),
       ('build', 'NSKO Build', 'Draw or describe a building, then walk through it.'),
       ('scan', 'NSKO Scan', 'Open a scanned warehouse and ask what fits where.'),
       ('pulse', 'NSKO Pulse', 'A pump turns, a fault grows, and the warning comes before it fails.'),
       ('circuit', 'NSKO Circuit', 'Load a circuit board in 3D and see each mistake pointed out.'),
       ('orbit', 'NSKO Orbit', 'Run a team of rovers on an icy moon from one mission control screen.')]

STOPS = [('door', 'The door', 'NSKO Solutions'), ('floor', 'The floor', 'Complex made real.'),
         ('vigie', 'Bay one', 'NSKO Vigie'), ('lagune', 'Bay two', 'NSKO Lagune'),   # rule 9: the plan names the products
         ('nightjar', 'Bay three', 'NSKO Nightjar'), ('build', 'The lab bench', 'What we build'),
         ('lab', 'The Lab hall', 'The NSKO Lab'), ('start', 'The table', 'Start a project')]

# ---------- shared pieces ----------
def head(title, desc, path, extra=''):
    ts = f'<meta name="nsko-ts" content="{e(TS)}">' if TS else ''
    return f'''<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{e(title)}</title><meta name="description" content="{e(desc)}"><link rel="canonical" href="{SITE}{path}">
<meta name="theme-color" content="#FFFFFF"><meta name="color-scheme" content="light">
<meta property="og:type" content="website"><meta property="og:site_name" content="NSKO Solutions"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{SITE}{path}"><meta property="og:image" content="{SITE}/media/v5/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="{OG_ALT}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="{SITE}/media/v5/og.jpg">
<link rel="icon" href="/favicon.ico" sizes="32x32 48x48"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest">
<link rel="preload" href="/fonts/v5/Inter-400.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/fonts/v5/D-DIN-Bold.woff2" as="font" type="font/woff2" crossorigin>
{extra}<link rel="stylesheet" href="{CSS}">{ts}</head>'''

def top(home, cta=True):
    plan = '<button class="planbtn" type="button" aria-expanded="false" aria-controls="plan"><span class="dash" aria-hidden="true"></span><span class="num" aria-hidden="true">01 / 08</span><span>Plan</span></button>' if home else ('<a class="btn p" href="/start/">Start a project</a>' if cta else '')   # the one purple thing on plain pages
    return f'<header class="top"><a class="brand" href="/" aria-label="NSKO Solutions, home">{LOCKUP}</a>{plan}</header>'

FOOT = f'''<footer class="foot"><div class="foot-in">
 <div><a class="brand" href="/" aria-label="NSKO Solutions, home">{LOCKUP}</a><p class="end">Complex made real.</p><p class="small">nskosolutions.co.uk</p></div>
 <nav aria-label="Work"><h2>Work</h2><ul><li><a href="/services/">Services and prices</a></li><li><a href="/#build">What we build</a></li><li><a href="/#lab">The NSKO Lab</a></li><li><a href="/#start">Start a project</a></li></ul></nav>
 <nav aria-label="Company"><h2>Company</h2><ul><li><a href="/trust/">Trust</a></li><li><a href="/privacy/">Privacy</a></li><li><a href="/security/">Security</a></li><li><a href="/trust/#accessibility">Accessibility</a></li></ul></nav>
 <div><h2>Contact</h2><ul><li><a href="mailto:hello@nskosolutions.co.uk">hello@nskosolutions.co.uk</a></li></ul>
 <p class="small" style="margin-top:14px">© 2026 NSKO Solutions, United Kingdom. Prices on this site are “from” prices in pounds, ex VAT.</p>
 <p class="small" style="margin-top:8px">Fonts: D-DIN and Inter, <a href="/fonts/v5/D-DIN-OFL.txt">SIL Open Font Licence</a> (<a href="/fonts/v5/Inter-OFL.txt">Inter</a>).</p></div>
</div></footer>'''

# ---------- the plan: a fine-line drawing of the building ----------
PLAN_Y = [6, 18, 30, 42, 54, 66, 80, 94]
def plan_svg():
    y = [p * 4 for p in PLAN_Y]   # viewBox is 100 x 400
    bays = ''.join(f'<rect class="f" x="70" y="{v - 11}" width="16" height="22"/>' for v in y[2:5])
    lab = ''.join(f'<rect class="f" x="12" y="{292 + k * 16}" width="14" height="12"/><rect class="f" x="74" y="{292 + k * 16}" width="14" height="12"/>' for k in range(5))
    strips = ''.join(f'<line class="f" x1="50" y1="{v}" x2="50" y2="{v + 6}"/>' for v in range(40, 100, 12))
    dots = ''.join(f'<circle class="d{" here" if i == 0 else ""}" cx="50" cy="{v}" r="4"/>' for i, v in enumerate(y))
    return f'''<svg viewBox="0 0 100 400" aria-hidden="true" focusable="false">
<path class="w" d="M38 12 H10 V392 H90 V12 H62"/><line class="f" x1="38" y1="5" x2="62" y2="5" stroke-dasharray="3 2"/>
{strips}{bays}<rect class="f" x="18" y="{y[5] - 5}" width="44" height="10"/><path class="w" d="M10 280 H40 M60 280 H90"/>{lab}
<rect class="f" x="40" y="{y[7] - 5}" width="20" height="9"/><polyline class="f" points="50,{y[7] - 8} 50,{y[7] - 3} 62,{y[7] - 3}"/>
<line class="f" x1="50" y1="{y[0]}" x2="50" y2="{y[7]}" stroke-dasharray="1 3"/>{dots}</svg>'''

def plan():
    # product names ("NSKO <Name>") get the one product-name style (.pname: D-DIN 700 wide caps)
    items = ''.join(f'<li style="--y:{PLAN_Y[i]}"><a href="#{sid}"><b>{e(label)}</b><span{" class=" + chr(34) + "pname" + chr(34) if words.startswith("NSKO ") and words != "NSKO Solutions" else ""}>{e(words)}</span></a></li>' for i, (sid, label, words) in enumerate(STOPS))
    return f'''<div id="plan" class="plan" role="dialog" aria-modal="true" aria-labelledby="plan-title" hidden><div class="plan-in">
<div class="plan-head"><h2 id="plan-title" class="din">The plan</h2><button class="plan-close" type="button">Close</button></div>
<p class="note" style="margin:0 0 18px">Jump to any stop. Scrolling walks you through; scrolling back walks you back.</p>
<div class="plan-map">{plan_svg()}<ol>{items}</ol></div>
<div class="plan-more"><a class="btn o" href="/services/">Services and prices</a><a class="btn o" href="/trust/">Trust</a></div>
</div></div>'''

def img(key, alt, sizes, cls='', w=None):
    files = [f for f in MEDIA.get(key, []) if f.startswith('media/')]
    if not files: return ''
    srcset = ', '.join(f'/{f} {re.search(r"-(\d+)\.webp", f).group(1)}w' for f in files)
    small = files[0]
    return f'<img class="{cls}" src="/{small}" srcset="{srcset}" sizes="{sizes}" width="16" height="9" alt="{e(alt)}" loading="lazy" decoding="async">'


# ---------- the enquiry form (stop 8 and /start). Lists match src/intake.js (SERVICES, BUDGETS). ----------
ENQ_SERVICES = [n for n, _ in FOUR] + ['Not sure yet']
ENQ_BUDGETS = ['Under £2k', '£2k to £5k', '£5k to £15k', '£15k to £50k', '£50k+', 'Not sure']

def enquiry_form(source):
    """Works without JavaScript: the server answers step=review with a "Check your details" page.
    site-src/v5/enquiry.js turns it into three steps on the page: details, check, confirmation."""
    sub = {n: line for n, line in FOUR}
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

# ---------- home: the warehouse walk ----------
# Prev / Next pill for phones (walk.js shows it in snap mode; hidden without JavaScript, where the page just scrolls)
STEPPER = ('<nav class="stepper" aria-label="Stops of the walk" hidden>'
           '<button class="st-prev" type="button" aria-label="Previous stop"><span class="ar" aria-hidden="true">‹</span>Prev</button>'
           '<span class="st-num" aria-hidden="true">01 / 08</span>'
           '<button class="st-next" type="button" aria-label="Next stop">Next<span class="ar" aria-hidden="true">›</span></button>'
           '<span class="vh" aria-live="polite"></span></nav>')

def home():
    s1 = f'''<section class="stop hold" id="door" data-stop="1" style="--h:200vh" aria-labelledby="t-door"><div class="cap"><div class="panel">
<p class="k">01 · The door</p><h1 class="t" id="t-door">NSKO Solutions</h1><p class="hint">Scroll to walk in</p></div></div></section>'''
    s2 = f'''<section class="stop hold" id="floor" data-stop="2" aria-labelledby="t-floor"><div class="cap"><div class="panel">
<p class="k">02 · The floor</p><h2 class="t" id="t-floor">Complex made real.</h2></div></div></section>'''
    s3 = f'''<section class="stop hold" id="vigie" data-stop="3" style="--h:190vh" aria-labelledby="p-vigie t-vigie"><div class="cap"><div class="bay">
<div class="panel"><p class="k">03 · Bay one</p><p class="pname big" id="p-vigie">NSKO Vigie</p><h2 class="t s" id="t-vigie">One live view of the world.</h2></div>
<div class="screen" data-vigie="/vigie/?embed=1">{img('vigie', 'The NSKO Vigie globe', '(min-width: 900px) 640px, 100vw')}
<span class="chip">Simulated data</span><p class="credit">Imagery: NASA Blue Marble · Airports: OurAirports</p></div>
<div class="prod-row"><button class="btn o turn" type="button" aria-pressed="false">Turn the globe</button></div></div></div></section>'''
    # alt text follows the picture v5_media.py chose (film shot in the warehouse, or the studio stand-in)
    src_of = lambda k: next((x for x in MEDIA.get(k, []) if x.startswith('source:')), '')
    alt_lagune = ('NSKO Lagune, a white water-cleaning robot, in its glass water tank in the warehouse' if 'nightjar/' in src_of('lagune')
                  else 'NSKO Lagune, a white water-cleaning robot with a slim mast, floating on calm dark water')
    alt_nightjar = ('NSKO Nightjar, a white four-rotor drone, hovering over its landing pad' if 'frames/nightjar/s04' in src_of('nightjar')
                    else 'NSKO Nightjar, a white four-rotor drone with ringed rotors, ready on a dark floor')
    s4 = f'''<section class="stop hold" id="lagune" data-stop="4" aria-labelledby="p-lagune t-lagune"><div class="cap"><div class="bay">
<div class="panel"><p class="k">04 · Bay two</p><p class="pname big" id="p-lagune">NSKO Lagune</p><h2 class="t s" id="t-lagune">It cleans. It learns.</h2></div>
<div class="prod">{img('lagune', alt_lagune, '(min-width: 900px) 640px, 100vw')}<span class="chip">Concept</span></div></div></div></section>'''
    s5 = f'''<section class="stop hold" id="nightjar" data-stop="5" style="--h:190vh" aria-labelledby="p-nightjar t-nightjar"><div class="cap"><div class="bay">
<div class="panel"><p class="k">05 · Bay three</p><p class="pname big" id="p-nightjar">NSKO Nightjar</p><h2 class="t s" id="t-nightjar">Built for the dark.</h2>
<div class="prod-row"><button class="btn" type="button" data-apart aria-controls="nj" aria-pressed="false">Tap to break it apart</button></div></div>
<div class="prod" id="nj">{img('nightjar', alt_nightjar, '(min-width: 900px) 640px, 100vw', 'whole')}{img('nightjar-apart', 'NSKO Nightjar broken apart into its parts', '(min-width: 900px) 640px, 100vw', 'apart')}<span class="chip">Concept</span></div></div></div></section>'''
    cards = ''.join(f'<li><h3 class="din">{e(n)}</h3><p>{e(line)}</p><p class="from">Consultation from {gbp(consult_from(n))} <span>· 60 minutes</span></p></li>' for n, line in FOUR)
    s6 = f'''<section class="stop room" id="build" data-stop="6" aria-labelledby="t-build"><div class="room-in"><div class="panel">
<p class="k">06 · The lab bench</p><h2 class="t s" id="t-build">What we build</h2>
<ul class="svc">{cards}</ul>
<h3 class="vh">How a project starts</h3>
<ol class="path"><li><div><b>Free intro call</b><span>20 minutes. Is it a fit? Next steps.</span></div></li>
<li><div><b>Paid consultation</b><span>60 minutes with a specialist, from £150. Written summary.</span></div></li>
<li><div><b>Discovery</b><span>A fixed-price workshop or sprint. Ends in a written plan and a fixed quote.</span></div></li>
<li><div><b>The project</b><span>Fixed price per phase, or by the day.</span></div></li></ol>
<p class="note" style="margin-top:18px">All prices are “from” prices in pounds, ex VAT. Consultation and discovery fees come off the project price if you sign within 60 days.</p>
<div class="row"><a class="btn" href="/services/">All services and prices</a><a class="btn o" href="#start">Start a project</a></div>
</div></div></section>'''
    bays = ''.join(v5_labpages.bay(d, globals()) for d in v5_labpages.LABJ)
    s7 = f'''<section class="stop room" id="lab" data-stop="7" aria-labelledby="t-lab"><div class="room-in"><div class="panel">
<p class="k">07 · The Lab hall</p><h2 class="t s" id="t-lab">The NSKO Lab</h2>
<p class="lede">Ten lit bays, one for each Lab product. Walk past, or open one and try it. Built by NSKO on open source; the credits sit with each demo.</p>
<ul class="lab">{bays}</ul>
<div class="row"><a class="btn o" href="/lab/">All ten on one page</a></div></div></div></section>'''
    s8 = f'''<section class="stop room" id="start" data-stop="8" aria-labelledby="t-start"><div class="room-in table-in"><div class="panel">
<p class="k">08 · The table</p><h2 class="t s" id="t-start">Start a project</h2>
<p class="lede">Tell us what you want to build and a rough budget. We reply to every enquiry within 2 working days.</p>
<div id="enquiry-mount" data-endpoint="/api/brief">{enquiry_form('/#start')}</div>
<p class="fallback note">Prefer email? Write to <a href="mailto:hello@nskosolutions.co.uk">hello@nskosolutions.co.uk</a>.</p>
</div></div></section>'''
    gap = lambda g='75vh': f'<div class="gap" style="--g:{g}" aria-hidden="true"></div>'
    body = s1 + gap('70vh') + s2 + gap() + s3 + gap() + s4 + gap() + s5 + gap() + s6 + gap('80vh') + s7 + gap('90vh') + s8
    ld = json.dumps({'@context': 'https://schema.org', '@type': 'Organization', 'name': 'NSKO Solutions', 'url': SITE + '/', 'logo': SITE + '/media/v5/logo/icon-512.png', 'email': 'hello@nskosolutions.co.uk', 'slogan': 'Complex made real.', 'areaServed': 'GB'})
    extra = (f'<link rel="preload" as="image" href="{POSTER_P}" media="{MQ_P}" fetchpriority="high">'
             f'<link rel="preload" as="image" href="{POSTER_V}" media="{MQ_V}" fetchpriority="high">'
             f'<link rel="preload" as="image" href="{POSTER_H}" media="(min-aspect-ratio: 4/5)" fetchpriority="high">'
             f'<link rel="preload" as="fetch" href="{WALK_JSON}" crossorigin="anonymous">\n')
    desc = 'NSKO Solutions builds machine intelligence, prototypes, cyber security and platforms in the UK. Walk through our warehouse. Consultations from £150, ex VAT.'
    return (head('NSKO Solutions · Complex made real.', desc, '/', extra) + f'''
<body class="home"><a class="skip" href="#main">Skip to content</a><a class="skip" href="#build">Skip to what we build</a><a class="skip" href="#start">Skip to start a project</a>
{top(True)}{plan()}{STEPPER}
<div class="film" data-manifest="{WALK_JSON}" aria-hidden="true"><picture><source media="{MQ_P}" srcset="{POSTER_P}"><source media="(max-aspect-ratio: 4/5)" srcset="{POSTER_V}"><img src="{POSTER_H}" alt="" width="1280" height="720" fetchpriority="high"></picture><canvas></canvas></div>
<main id="main">{body}</main>
{FOOT}
<script type="application/ld+json">{ld}</script>
<script src="{JS}" defer></script>
<script src="{LABJS}" defer></script>
<script src="{ENQ}" defer></script>
</body></html>
''')

# ---------- plain pages ----------
def page(path, title, desc, inner, scripts='', cta=True):
    return head(title, desc, path) + f'''
<body class="plain"><a class="skip" href="#main">Skip to content</a>{top(False, cta)}<div class="page-bg" aria-hidden="true"></div>
<main id="main" class="page">{inner}</main>
{FOOT}
{scripts}</body></html>
'''

def start_page():
    inner = f'''<div class="start-in"><p class="k">Start a project</p><h1 class="t s">Start a project</h1>
<p class="lede">Tell us what you want to build and a rough budget. We reply to every enquiry within 2 working days, and the first call is free.</p>
<div class="panel start-panel"><div id="enquiry-mount" data-endpoint="/api/brief">{enquiry_form('/start')}</div></div>
<p class="fallback note">Prefer email? Write to <a href="mailto:hello@nskosolutions.co.uk">hello@nskosolutions.co.uk</a>. See <a href="/services/">services and prices</a>.</p></div>'''
    return page('/start/', 'Start a project · NSKO Solutions', 'Tell NSKO Solutions what you want to build and a rough budget. We reply within 2 working days; the first 20-minute call is free.', inner, f'<script src="{ENQ}" defer></script>\n', cta=False)

def services_page():
    toc = ''.join(f'<li><a href="#{re.sub(r"[^a-z]+", "-", s["service"].lower()).strip("-")}">{e(s["service"])}</a></li>' for s in SERVICES)
    out = f'''<p class="k">Services and prices</p><h1 class="t s">What we build, and what it costs</h1>
<p class="lede">Four services. Every project starts the same way: a free 20-minute intro call, then a paid consultation, then a fixed-price discovery that ends in a written plan and a fixed quote.</p>
<p class="note">All prices are “from” prices in pounds, <b>ex VAT</b>: the starting point for the smallest normal job. Bigger jobs get a written quote. <b>Credit rule:</b> the consultation fee and the discovery fee come off the project price in full if you sign within 60 days.</p>
<ul class="toc">{toc}</ul>'''
    for s in SERVICES:
        sid = re.sub(r'[^a-z]+', '-', s['service'].lower()).strip('-')
        rows = ''.join(f'<tr><th scope="row">{e(i["name"])}<span class="inc">{e(i["includes"])}</span></th><td class="p">{gbp(i["price_from_gbp"])}<span class="u">{e(i["unit"])}</span></td></tr>' for i in s['items'])
        out += f'''<section aria-labelledby="h-{sid}"><h2 class="din" id="h-{sid}">{e(s["service"])}</h2><p class="note" style="margin:0">{e(s["tagline"])}</p>
<table class="tbl"><caption class="vh">{e(s["service"])}: services and “from” prices, ex VAT</caption><thead class="vh"><tr><th scope="col">What you get</th><th scope="col">From</th></tr></thead><tbody>{rows}</tbody></table></section>'''
    out += '''<h2 class="din">Day rates</h2><table class="tbl"><caption class="vh">Day rates, ex VAT</caption><thead class="vh"><tr><th scope="col">Kind of work</th><th scope="col">Day rate</th></tr></thead><tbody>
<tr><th scope="row">Senior advisory<span class="inc">AI strategy, audits, fractional CTO</span></th><td class="p">£850<span class="u">half day £425</span></td></tr>
<tr><th scope="row">Engineering and build<span class="inc">Machine Intelligence, Platforms</span></th><td class="p">£650<span class="u">half day £325</span></td></tr>
<tr><th scope="row">Design, CAD and electronics<span class="inc">Prototype Lab</span></th><td class="p">£550<span class="u">half day £275</span></td></tr>
<tr><th scope="row">Security testing<span class="inc">NSKO Secure</span></th><td class="p">£850<span class="u">half day £425</span></td></tr></tbody></table>
<p class="note">Concept products (NSKO Lagune, NSKO Nightjar) are concept designs, not built or proven machines. Security testing is only ever done on systems you own or control, with signed written permission and an agreed scope.</p>
<div class="row"><a class="btn" href="/start/">Start a project</a><a class="btn o" href="mailto:hello@nskosolutions.co.uk">hello@nskosolutions.co.uk</a></div>'''
    return page('/services/', 'Services and prices · NSKO Solutions', 'Machine Intelligence, Prototype Lab, NSKO Secure and Platforms: consultation, discovery and project prices from NSKO Solutions. "From" prices, ex VAT.', out)

def privacy_page():
    return page('/privacy/', 'Privacy · NSKO Solutions', 'How NSKO Solutions uses the details you send.', '''<p class="k">Privacy</p><h1 class="t s">Privacy</h1>
<p class="lede">When you send an enquiry we receive the details you type: your name, email, company (if you give one), the service you chose, your idea and a rough budget. We use them only to reply and to run the work you ask about.</p>
<p>We keep a backup copy so an enquiry is never lost, we do not sell it, and you can ask us to delete it at any time by emailing <a href="mailto:hello@nskosolutions.co.uk">hello@nskosolutions.co.uk</a>.</p>''')

def security_page():
    return page('/security/', 'Security · NSKO Solutions', 'How to report a security problem in this site.', '''<p class="k">Security</p><h1 class="t s">Security</h1>
<p class="lede">Found a vulnerability in this site? Please email <a href="mailto:hello@nskosolutions.co.uk">hello@nskosolutions.co.uk</a> with the details.</p>
<p>We will acknowledge within two working days and will not take action against good-faith research. Please do not access other people’s data or disrupt the service.</p>''')

def trust_page():
    box = lambda h, p, i='': f'<div class="panel"{f" id={chr(34)}{i}{chr(34)}" if i else ""}><h2 class="din">{h}</h2><p>{p}</p></div>'
    return page('/trust/', 'Trust · NSKO Solutions', 'How NSKO Solutions works, keeps data safe and runs as a company.', '''<p class="k">Trust</p><h1 class="t s">How we work.</h1>
<p class="lede">Plain facts about the company, our security and how we look after your data. If anything here is not yet in place, it says so.</p>
<div class="boxes">''' + box('Company', 'NSKO Solutions, United Kingdom.<br>Company number: to be added.<br>Registered office: to be added.')
        + box('Data protection', 'ICO registration: to be added. We follow UK GDPR. We keep only what we need to reply and deliver the work.')
        + box('Cyber Essentials', 'Certification is in progress. We will publish the certificate number once it is issued.')
        + box('Security', 'Least-privilege access, two-factor sign-in on every admin tool, audit logs, encrypted storage and UK or EU hosting where you need it. <a href="/security/">Report a problem</a>.')
        + box('How we work', 'Fixed scope, short build cycles and a working demo at each step. You own the drawings, code and files we hand over.')
        + box('Confidentiality', 'We sign an NDA before you share sensitive details. Files you send are stored privately and deleted on request.')
        + box('Privacy', 'Read the full <a href="/privacy/">privacy notice</a>. To ask what we hold or to delete it, email hello@nskosolutions.co.uk.', 'privacy')
        + box('Accessibility', 'We aim for WCAG 2.2 AA: keyboard access, visible focus, readable type, captions on films and reduced motion respected (the walk shows one still per stop). Tell us if something does not work for you.', 'accessibility')
        + '</div>')

def not_found_page():
    """public/404.html: the Worker serves it, with status 404, for any address that has no page (src/worker.js)."""
    inner = '''<div class="start-in"><p class="k">Page not found</p><h1 class="t s">This page is not here.</h1>
<p class="lede">The address may be mistyped, or the page has moved. Everything we do is still one click away.</p>
<div class="row"><a class="btn" href="/">Go to the home page</a><a class="btn o" href="/services/">Services and prices</a><a class="btn o" href="/lab/">The NSKO Lab</a><a class="btn o" href="/start/">Start a project</a></div>
<p class="note" style="margin-top:24px">Looking for something else? Write to <a href="mailto:hello@nskosolutions.co.uk">hello@nskosolutions.co.uk</a>.</p></div>'''
    out = page('/404.html', 'Page not found · NSKO Solutions', 'This page is not on the NSKO Solutions site.', inner, cta=False)
    out = out.replace(f'<link rel="canonical" href="{SITE}/404.html">', '<meta name="robots" content="noindex">', 1)
    assert '<meta name="robots" content="noindex">' in out
    return out

# ---------- write ----------
PAGES = {'': home(), 'start': start_page(), 'services': services_page(), 'privacy': privacy_page(), 'security': security_page(), 'trust': trust_page()}
for r, h in PAGES.items():
    out = PUB / r / 'index.html' if r else PUB / 'index.html'
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(h)
(PUB / '404.html').write_text(not_found_page())

# ---------- private client demos: a small "Demo by NSKO Solutions" credit (rule 9) ----------
# The client's product keeps its own name; only the credit is ours, with the traced N (films/logo/nsko-n.svg, never redrawn).
# These demos have no build script in this repo, so the credit is (re)inserted here, between markers, on every build.
N_PATH = re.search(r'<path[^>]*\sd="([^"]+)"', (PUB / 'media/v5/logo/nsko-n.svg').read_text()).group(1)
CREDIT_CSS = {
    # Light theme (26 Dec 2026): the credit is a white pill with the Obsidian N; the client's app keeps its own colours.
    # TSB: an app that fills the window. Wide (768px+, the app's own break point): the phone sits in a dark showcase,
    # so the credit is a pill in the empty bottom-left corner. Narrow: a thin strip under the app, in normal flow, so it
    # never covers the app's own buttons (the app gets the rest of the height).
    # The app's rotated watermark layer reached past the right edge (page 830px wide on a 390 phone, QA light r2):
    # the app's root clips it, so the page never scrolls sideways (iOS Safari ignores the body's overflow:hidden).
    'tsb-efee2628': ('html,body{overflow:hidden;max-width:100%}#root{overflow:hidden;max-width:100vw}'
                     '#nsko-credit{position:fixed;left:16px;bottom:16px}'
                     '@media (max-width:767px){body{display:flex;flex-direction:column}#root{flex:1 1 auto;min-height:0;height:auto}'
                     '#nsko-credit{position:static;flex:0 0 auto;justify-content:center;border-radius:0;box-shadow:none;'
                     'border-top:1px solid rgba(11,11,13,.12);padding:6px 12px calc(6px + env(safe-area-inset-bottom))}}'),
    # EERA: a scrolling website. Bottom right, under its menu sheet (z 120) and dialogs (z 150).
    'eera-f2cb7c32': '#nsko-credit{position:fixed;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom))}',
}
def demo_credit(slug):
    css = ('#nsko-credit{z-index:100;display:inline-flex;align-items:center;gap:8px;padding:7px 12px 7px 10px;border-radius:999px;'
           'background:rgba(255,255,255,.96);color:#0B0B0D;font:500 14px/1.25 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;'
           'letter-spacing:.01em;text-decoration:none;box-shadow:0 0 0 1px rgba(11,11,13,.14),0 4px 14px rgba(11,11,13,.12)}'
           '#nsko-credit:hover{text-decoration:underline;text-underline-offset:3px}'
           '#nsko-credit:focus-visible{outline:2px solid #0B0B0D;outline-offset:2px}'
           '#nsko-credit svg{width:13px;height:14.5px;flex:0 0 auto}' + CREDIT_CSS[slug])
    return ('<!-- nsko-credit (scripts/build_v5.py) -->'
            f'<style id="nsko-credit-css">{css}</style>'
            '<a id="nsko-credit" href="/" target="_blank" rel="noopener">'
            f'<svg viewBox="0 0 894 1000" aria-hidden="true" focusable="false"><path fill="#0B0B0D" d="{N_PATH}"/></svg>'
            'Demo by NSKO Solutions<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"> (opens in a new tab)</span></a>'
            '<!-- /nsko-credit -->')
for slug in CREDIT_CSS:
    f = PUB / 'demo' / slug / 'index.html'
    if not f.exists():
        print('WARNING: client demo missing:', f); continue
    t = re.sub(r'<!-- nsko-credit \(scripts/build_v5\.py\) -->.*?<!-- /nsko-credit -->\n?', '', f.read_text(), flags=re.S)
    t = t.replace('</body>', demo_credit(slug) + '\n</body>', 1)
    f.write_text(t)

# old v4.2 pages: the Worker redirects these URLs now (src/worker.js), so the copies go
for old in ['capabilities', 'projects', 'impact']:   # not 'lab' or 'start': v5 pages live there now
    if (PUB / old).is_dir(): shutil.rmtree(PUB / old)

sm = ['/', '/start/', '/services/', '/trust/', '/privacy/', '/security/']
(PUB / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(f'<url><loc>{SITE}{u}</loc></url>\n' for u in sm) + '</urlset>\n')
(PUB / 'manifest.webmanifest').write_text(json.dumps({'name': 'NSKO Solutions', 'short_name': 'NSKO', 'theme_color': '#FFFFFF', 'background_color': '#FFFFFF', 'display': 'browser',
    'icons': [{'src': '/favicon.svg', 'sizes': 'any', 'type': 'image/svg+xml'}, {'src': '/media/v5/logo/icon-512.png', 'sizes': '512x512', 'type': 'image/png'}]}))
print('built', len(PAGES), 'pages:', ', '.join('/' + p for p in PAGES), '| css', CSS, '| js', JS)

# the NSKO Lab: /lab/ and /lab/<name>/ (scripts/v5_labpages.py; the demos: scripts/v5_lab.py)
v5_labpages.write(globals())
