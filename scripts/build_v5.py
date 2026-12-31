#!/usr/bin/env python3
"""Build the inner pages of nskosolutions.co.uk into public/, in the v6 "street" chrome.

  python3 scripts/v5_vigie.py        # only when the globe app changes
  python3 scripts/build_v5.py        # this file: /start/, /services/, /trust/, /privacy/, /security/, 404, demo credits,
                                     # then the Lab pages (scripts/v5_labpages.py) and the sitemap
  python3 site-src/v6/build_v6.py    # homepage, /vigie/, /warehouse/

The page shell (head, header, menu sheet, footer, banned-word guard) is site-src/v6/chrome.py (guide:
site-src/v6/CHROME.md). The look of these six pages: site-src/v6/pages/pages.css (-> /css/v6-pages.<hash>.css).
Services and prices: site-src/v5/services.json ("from" prices, ex VAT). Read only: the homepage checks its consultation
prices against the same file. The /start/ form is chrome.enquiry_block() + chrome.ENQ_JS (posts to /api/brief).
Turnstile: set TURNSTILE_SITEKEY when building and every page carries <meta name="nsko-ts"> for the form.
The homepage walk (v5) moved to /warehouse/ (site-src/v6/build_v6.py); old v4.2 URLs are redirected by src/worker.js.
"""
import html, json, pathlib, re, shutil, sys

R = pathlib.Path(__file__).resolve().parent.parent
SRC = R / 'site-src/v5'
PUB = R / 'public'
SITE = 'https://nskosolutions.co.uk'
e = html.escape

sys.path.insert(0, str(R / 'site-src/v6')); import chrome as C        # the shared v6 page chrome
sys.path.insert(0, str(R / 'scripts')); import v5_labpages            # the NSKO Lab pages (lab group)
assert C.SITE == SITE and C.PUB == PUB

SERVICES = json.loads((SRC / 'services.json').read_text())
MEDIA = json.loads((PUB / 'media/v5/media.json').read_text())
MAIL = C.MAIL


def img(key, alt, sizes, cls='', w=None):
    """A still from public/media/v5/media.json (480/800 webp), lazy. Kept for scripts/v5_labpages.py (contract)."""
    files = [f for f in MEDIA.get(key, []) if f.startswith('media/')]
    if not files: return ''
    srcset = ', '.join(f'/{f} {re.search(r"-(\d+)\.webp", f).group(1)}w' for f in files)
    return f'<img class="{cls}" src="/{files[0]}" srcset="{srcset}" sizes="{sizes}" width="16" height="9" alt="{e(alt)}" loading="lazy" decoding="async">'


def svc(name):
    return next(s for s in SERVICES if s['service'] == name)

def consult_from(name):
    """The group's lowest consultation price, or None for a group with no consultation of its own (NSKO Vigie)."""
    p = [i['price_from_gbp'] for i in svc(name)['items'] if i['name'].startswith('Consultation') and i['price_from_gbp']]
    return min(p) if p else None

def gbp(v):
    return 'Free' if v == 0 else (f'£{v:,}' if v is not None else 'Quoted')

def sid(name):
    return re.sub(r'[^a-z]+', '-', name.lower()).strip('-')

# the lowest consultation price on the site (the "from £150" in "how a project starts"), straight from services.json
CONSULT_MIN = min(c for c in (consult_from(n) for n, _ in C.FIVE) if c)
# the homepage, the form and /services/ list the same five services, in the same order (Ernest, 31 Dec 2026)
assert [s['service'] for s in SERVICES if s['service'] != 'Start here'] == [n for n, _ in C.FIVE], 'services.json and chrome.FIVE differ'


# ---------- the shell: chrome.page() with this group's stylesheet ----------
PCSS = C.css_asset(R / 'site-src/v6/pages/pages.css', 'pages')

def crumbs(name, path):
    return {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': SITE + '/'},
        {'@type': 'ListItem', 'position': 2, 'name': name, 'item': SITE + path}]}

def v6page(path, title, desc, inner, crumb=None, **kw):
    return C.page(path, title, desc, inner, css=[PCSS], ld=crumbs(crumb, path) if crumb else None, **kw)

def top(kicker, h1, lede='', extra='', h1_id=None):
    """The page head block: mono kicker (first part powder), the big Anton title, the lede."""
    idattr = f' id="{h1_id}"' if h1_id else ''
    return (f'<div class="pg-top"><p class="kicker mono">{kicker}</p><h1 class="pg-h1"{idattr}>{h1}</h1>'
            + (f'<p class="pg-lede">{lede}</p>' if lede else '') + extra + '</div>')

# how a project starts: the same four steps as the homepage (site-src/v6/index.html), price from services.json
STEPS = [('Free intro call', '20 minutes. Is it a fit? Next steps.'),
         ('Paid consultation', f'60 minutes with a specialist, from {gbp(CONSULT_MIN)}. Written summary.'),
         ('Discovery', 'A fixed-price workshop or sprint. Ends in a written plan and a fixed quote.'),
         ('The project', 'Fixed price per phase, or by the day.')]

def steps_html():
    return ''.join(f'<li><span class="mono" aria-hidden="true">{i + 1:02d}</span><b>{e(h)}</b><span>{e(t)}</span></li>' for i, (h, t) in enumerate(STEPS))


# ---------- /start/ ----------
def start_page():
    inner = f'''<section class="pg pp-start">
{top('<span>Start a project.</span> Free 20-minute intro call.', 'Start a <span class="goth">project</span>',
     'Tell us what you want to build and a rough budget. We reply to every enquiry within 2 working days, and the first call is free.')}
<div class="pp-start-grid">
  <div class="pp-form">{C.enquiry_block('/start')}</div>
  <aside class="pp-side" aria-labelledby="h-how">
    <h2 class="pp-side-h" id="h-how">How a project starts</h2>
    <ol class="pp-steps">{steps_html()}</ol>
    <p class="note">Prices shown are starting prices in pounds, ex VAT. Consultation and discovery fees come off the project price if you sign within 60 days.</p>
    <p class="fallback note">Prefer email? Write to <a href="mailto:{MAIL}">{MAIL}</a>. See <a href="/services/">services and prices</a>.</p>
  </aside>
</div>
</section>'''
    return v6page('/start/', 'Start a project · NSKO Solutions',
                  'Tell NSKO Solutions what you want to build and a rough budget. We reply within 2 working days; the first 20-minute call is free.',
                  inner, crumb='Start a project', scripts=[C.ENQ_JS], skip_start='#enquiry-mount')


# ---------- /services/ ----------
def price_table(caption, head, rows):
    body = ''.join(f'<tr><th scope="row">{e(n)}<span class="inc">{e(inc)}</span></th><td class="p">{p}<span class="u">{e(u)}</span></td></tr>' for n, inc, p, u in rows)
    return (f'<table class="tbl"><caption class="vh">{caption}</caption><thead class="vh"><tr><th scope="col">{head[0]}</th>'
            f'<th scope="col">{head[1]}</th></tr></thead><tbody>{body}</tbody></table>')

# day rates: the live table with the services renamed on 31 Dec 2026 (the "AI strategy" line is existing copy, kept
# word for word; "electronics" went with NSKO Circuit)
DAY_RATES = [('Senior advisory', 'AI strategy, audits, fractional CTO', '£850', 'half day £425'),
             ('Engineering and build', 'Drones and robots, NSKO Vigie, Platforms', '£650', 'half day £325'),
             ('Design and CAD', 'NSKO Prototype', '£550', 'half day £275'),
             ('Security testing', 'NSKO Secure', '£850', 'half day £425')]

# links under a price list (to the page or demo it is about), and old anchors that must still land on the right list
SEC_LINKS = {'NSKO Prototype': [('/prototype/', 'What NSKO Prototype is'), ('/lagune/', 'NSKO Lagune and its add-on packs')],
             'Drones and robots': [('/lab/orbit/', 'NSKO Orbit mission-control demo'), ('/lab/robotics/', 'NSKO Robotics demo')],
             'NSKO Vigie': [('/vigie/', 'Open NSKO Vigie')],
             'NSKO Secure': [('/lab/breach/', 'NSKO Breach example run')]}
OLD_IDS = {'NSKO Prototype': ('prototype-lab', 'h-prototype-lab'), 'Drones and robots': ('machine-intelligence', 'h-machine-intelligence')}

def services_page():
    toc = ''.join(f'<li><a class="pill pill-ol pill-sm" href="#{sid(s["service"])}">{e(s["service"])}</a></li>' for s in SERVICES)
    toc += '<li><a class="pill pill-ol pill-sm" href="#day-rates">Day rates</a></li>'
    lede = ('Five services. Every project starts the same way: a free 20-minute intro call, then a paid consultation, then a '
            'fixed-price discovery that ends in a written plan and a fixed quote.')
    vat = ('<p class="note pp-vat">All prices are “from” prices in pounds, <b>ex VAT</b>: the starting point for the smallest normal job. '
           'Bigger jobs get a written quote. <b>Credit rule:</b> the consultation fee and the discovery fee come off the project price '
           'in full if you sign within 60 days.</p>')
    out = f'''<section class="pg pp-svc">
{top('<span>Services</span> and prices', 'What we build, and what it <span class="goth">costs</span>', lede, vat)}
<nav class="pp-toc" aria-label="Price lists on this page"><p class="mono">Jump to</p><ul>{toc}</ul></nav>'''
    for n, s in enumerate(SERVICES, 1):
        k = sid(s['service'])
        rows = [(i['name'], i['includes'], gbp(i['price_from_gbp']), i['unit']) for i in s['items']]
        old = ''.join(f'<span class="pp-alias" id="{a}"></span>' for a in OLD_IDS.get(s['service'], ()))
        links = ''.join(f'<a class="txt-link" href="{h}">{e(l)}</a>' for h, l in SEC_LINKS.get(s['service'], []))
        links = f'<div class="btn-row pp-links">{links}</div>' if links else ''
        out += f'''
<section class="pp-sec" id="{k}" aria-labelledby="h-{k}">{old}
  <div class="pp-sec-head"><span class="pp-n mono" aria-hidden="true">{n:02d} / {len(SERVICES) + 1:02d}</span><h2 class="pg-h2" id="h-{k}">{e(s["service"])}</h2><p class="pp-tag">{e(s["tagline"])}</p></div>
  <div class="pp-list">{price_table(f'{e(s["service"])}: services and “from” prices, ex VAT', ('What you get', 'From'), rows)}{links}</div>
</section>'''
    out += f'''
<section class="pp-sec" id="day-rates" aria-labelledby="h-day-rates">
  <div class="pp-sec-head"><span class="pp-n mono" aria-hidden="true">{len(SERVICES) + 1:02d} / {len(SERVICES) + 1:02d}</span><h2 class="pg-h2" id="h-day-rates">Day rates</h2></div>
  {price_table('Day rates, ex VAT', ('Kind of work', 'Day rate'), DAY_RATES)}
</section>
<p class="note pp-end">NSKO Lagune and the NSKO Carrier drone are concept designs, not built or proven machines. A 3D prototype is a picture and a model, not a tested product. Security testing is only ever done on systems you own or control, with signed written permission and an agreed scope.</p>
<div class="pp-cta">
  <h2 class="pp-cta-h">Bring us the hard <span class="goth">problem.</span></h2>
  <div class="pp-cta-side">
    <p class="pp-cta-l">Start a project. <b>Free 20-minute intro call.</b></p>
    <div class="btn-row"><a class="pill pill-lg" href="/start/">Start a project</a><a class="pill pill-ol pill-lg pp-mail" href="mailto:{MAIL}">{MAIL}</a></div>
  </div>
</div>
</section>'''
    # existing price-list copy in services.json and the day-rate line contain the word (reported to the lead, not new copy)
    return v6page('/services/', 'Services and prices · NSKO Solutions',
                  'NSKO Prototype, drones and robots, NSKO Vigie, NSKO Secure and Platforms: consultation, discovery and project prices from NSKO Solutions. "From" prices, ex VAT.',
                  out, crumb='Services and prices', current='/services/', allow=(' AI ',))


# ---------- /trust/ ----------
TRUST = [('Company', 'NSKO Solutions, United Kingdom.<br>Company number: to be added.<br>Registered office: to be added.', ''),
         ('Data protection', 'ICO registration: to be added. We follow UK GDPR. We keep only what we need to reply and deliver the work.', ''),
         ('Cyber Essentials', 'Certification is in progress. We will publish the certificate number once it is issued.', ''),
         ('Security', 'Least-privilege access, two-factor sign-in on every admin tool, audit logs, encrypted storage and UK or EU hosting where you need it. <a href="/security/">Report a problem</a>.', ''),
         ('How we work', 'Fixed scope, short build cycles and a working demo at each step. You own the drawings, code and files we hand over.', ''),
         ('Confidentiality', 'We sign an NDA before you share sensitive details. Files you send are stored privately and deleted on request.', ''),
         ('Privacy', 'Read the full <a href="/privacy/">privacy notice</a>. To ask what we hold or to delete it, email hello@nskosolutions.co.uk.', 'privacy'),
         ('Accessibility', 'We aim for WCAG 2.2 AA: keyboard access, visible focus, readable type, captions on films and reduced motion respected (the walk shows one still per stop). Tell us if something does not work for you.', 'accessibility')]

def trust_page():
    boxes = ''.join(f'<li class="pp-box"{f" id={chr(34)}{i}{chr(34)}" if i else ""}><span class="mono" aria-hidden="true">{n:02d}</span><h2>{h}</h2><p>{p}</p></li>'
                    for n, (h, p, i) in enumerate(TRUST, 1))
    inner = f'''<section class="pg pp-trust">
{top('<span>Trust</span> NSKO Solutions', 'How we <span class="goth">work.</span>',
     'Plain facts about the company, our security and how we look after your data. If anything here is not yet in place, it says so.')}
</section>
<div class="sec-conc pp-band"><div class="pp-band-in"><ul class="pp-boxes">{boxes}</ul></div></div>'''
    return v6page('/trust/', 'Trust · NSKO Solutions', 'How NSKO Solutions works, keeps data safe and runs as a company.', inner,
                  crumb='Trust', current='/trust/')


# ---------- /privacy/ and /security/ ----------
REL = [('/trust/', 'Trust'), ('/privacy/', 'Privacy'), ('/security/', 'Security'), ('/trust/#accessibility', 'Accessibility')]

def legal(path, title, desc, name, lede, body):
    rel = ''.join(f'<a href="{h}"{" aria-current=" + chr(34) + "page" + chr(34) if h == path else ""}>{t}</a>' for h, t in REL)
    inner = f'''<section class="pg pp-legalpg">
{top(f'<span>{name}</span> NSKO Solutions', name, lede)}
<div class="pp-legal">
  <div class="pp-copy">{body}</div>
  <nav class="pp-rel" aria-label="Company"><p class="mono">Company</p>{rel}</nav>
</div>
</section>'''
    return v6page(path, title, desc, inner, crumb=name)

def privacy_page():
    return legal('/privacy/', 'Privacy · NSKO Solutions', 'How NSKO Solutions uses the details you send.', 'Privacy',
                 'When you send an enquiry we receive the details you type: your name, email, company (if you give one), the service you chose, your idea and a rough budget. We use them only to reply and to run the work you ask about.',
                 f'<p>We keep a backup copy so an enquiry is never lost, we do not sell it, and you can ask us to delete it at any time by emailing <a href="mailto:{MAIL}">{MAIL}</a>.</p>')

def security_page():
    return legal('/security/', 'Security · NSKO Solutions', 'How to report a security problem in this site.', 'Security',
                 f'Found a vulnerability in this site? Please email <a href="mailto:{MAIL}">{MAIL}</a> with the details.',
                 '<p>We will acknowledge within two working days and will not take action against good-faith research. Please do not access other people’s data or disrupt the service.</p>')


# ---------- 404 ----------
def not_found_page():
    """public/404.html: the Worker serves it, with status 404, for any address that has no page (src/worker.js).
    Every URL in it is absolute, so it works at any depth. noindex, and no canonical."""
    inner = f'''<section class="pg pp-404">
<p class="pp-404-big" aria-hidden="true">404</p>
{top('<span>404</span> Page not found', 'This page is not <span class="goth">here.</span>',
     'The address may be mistyped, or the page has moved. Everything we do is still one click away.')}
<div class="btn-row"><a class="pill pill-lg" href="/">Go to the home page</a><a class="pill pill-ol pill-lg" href="/services/">Services and prices</a><a class="pill pill-ol pill-lg" href="/prototype/">NSKO Prototype</a><a class="pill pill-ol pill-lg" href="/start/">Start a project</a></div>
<p class="note">Looking for something else? Write to <a href="mailto:{MAIL}">{MAIL}</a>.</p>
</section>'''
    out = v6page('/404.html', 'Page not found · NSKO Solutions', 'This page is not on the NSKO Solutions site.', inner, robots='noindex')
    canon = f'<link rel="canonical" href="{SITE}/404.html">'
    assert canon in out
    out = out.replace(canon, '', 1)
    assert '<meta name="robots" content="noindex">' in out and 'rel="canonical"' not in out
    return out


# ---------- write ----------
PAGES = {'start': start_page(), 'services': services_page(), 'privacy': privacy_page(), 'security': security_page(), 'trust': trust_page()}
for r, h in PAGES.items():
    assert 'noindex' not in h, r
    C.write(f'{r}/index.html', h)
C.write('404.html', not_found_page())
# the homepage links to these price lists by anchor
_svc = PAGES['services']
for _a in ('h-nsko-prototype', 'h-drones-and-robots', 'h-nsko-vigie', 'h-nsko-secure', 'h-platforms', 'prototype-lab', 'machine-intelligence'):
    assert f'id="{_a}"' in _svc, _a
for _w in ('Factory', 'NSKO Land', 'Pulse', 'Circuit', 'NSKO Scan', 'NSKO Parts', 'Nightjar', 'robot concept'):
    assert _w not in _svc, 'retired item on /services/: ' + _w

# ---------- private client demos: a small "Demo by NSKO Solutions" credit (rule 9) ----------
# The client's product keeps its own name and colours; only the credit is ours, with the traced N
# (media/v5/logo/nsko-n.svg, never redrawn). These demos have no build script in this repo, so the credit is
# (re)inserted here, between markers, on every build. v6 street (31 Dec 2026): a black pill, cream condensed caps,
# a hairline ring and powder on hover and focus; 44 px tall so it is an easy tap.
N_PATH = re.search(r'<path[^>]*\sd="([^"]+)"', (PUB / 'media/v5/logo/nsko-n.svg').read_text()).group(1)
CREDIT_CSS = {
    # TSB: an app that fills the window. Wide (768px+, the app's own break point): the phone sits in a dark showcase,
    # so the credit is a pill in the empty bottom-left corner. Narrow: a strip under the app, in normal flow, so it
    # never covers the app's own buttons (the app gets the rest of the height).
    # The app's rotated watermark layer reached past the right edge (page 830px wide on a 390 phone, QA light r2):
    # the app's root clips it, so the page never scrolls sideways (iOS Safari ignores the body's overflow:hidden).
    'tsb-efee2628': ('html,body{overflow:hidden;max-width:100%}#root{overflow:hidden;max-width:100vw}'
                     '#nsko-credit{position:fixed;left:16px;bottom:16px}'
                     '@media (max-width:767px){body{display:flex;flex-direction:column}#root{flex:1 1 auto;min-height:0;height:auto}'
                     '#nsko-credit{position:static;flex:0 0 auto;justify-content:center;border-radius:0;box-shadow:none;'
                     'border-top:1px solid rgba(247,245,255,.16);min-height:calc(44px + env(safe-area-inset-bottom,0px));'
                     'padding:0 12px env(safe-area-inset-bottom,0px)}}'),
    # EERA: a scrolling website. Bottom right, under its menu sheet (z 120) and dialogs (z 150).
    'eera-f2cb7c32': '#nsko-credit{position:fixed;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom))}',
}
def demo_credit(slug):
    css = ('@font-face{font-family:"NSKO Credit";src:url(/fonts/v6/Archivo-Condensed-VF.woff2) format("woff2");font-weight:500 900;font-display:swap}'
           '#nsko-credit{box-sizing:border-box;z-index:100;display:inline-flex;align-items:center;gap:9px;min-height:44px;padding:0 16px 0 13px;'
           'border-radius:999px;background:#0A0A0B;color:#F7F5FF;font:700 14px/1 "NSKO Credit","Arial Narrow",system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;'
           'letter-spacing:.08em;text-transform:uppercase;text-decoration:none;box-shadow:inset 0 0 0 1px rgba(247,245,255,.32)}'
           '#nsko-credit:hover{color:#B6DFF5;box-shadow:inset 0 0 0 1px #B6DFF5}'
           '#nsko-credit:focus-visible{outline:2px solid #B6DFF5;outline-offset:3px}'
           '#nsko-credit svg{width:13px;height:14.5px;flex:0 0 auto}' + CREDIT_CSS[slug])
    return ('<!-- nsko-credit (scripts/build_v5.py) -->'
            f'<style id="nsko-credit-css">{css}</style>'
            '<a id="nsko-credit" href="/" target="_blank" rel="noopener">'
            f'<svg viewBox="0 0 894 1000" aria-hidden="true" focusable="false"><path fill="currentColor" d="{N_PATH}"/></svg>'
            'Demo by NSKO Solutions<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"> (opens in a new tab)</span></a>'
            '<!-- /nsko-credit -->')
for slug in CREDIT_CSS:
    f = PUB / 'demo' / slug / 'index.html'
    if not f.exists():
        print('WARNING: client demo missing:', f); continue
    t = re.sub(r'<!-- nsko-credit \(scripts/build_v5\.py\) -->.*?<!-- /nsko-credit -->\n?', '', f.read_text(), flags=re.S)
    t = t.replace('</body>', C.guard(demo_credit(slug), f'demo/{slug} credit') + '\n</body>', 1)
    f.write_text(t)

# old v4.2 pages: the Worker redirects these URLs now (src/worker.js), so the copies go
for old in ['capabilities', 'projects', 'impact']:   # not 'lab' or 'start': live pages live there now
    if (PUB / old).is_dir(): shutil.rmtree(PUB / old)

# sitemap and manifest: one source for every generator (site-src/v6/chrome.py)
_C = C
_C.write_manifest()
print('built', len(PAGES) + 1, 'pages:', ', '.join('/' + p + '/' for p in PAGES), '/404.html | css', PCSS)

# the NSKO Lab: /lab/ and /lab/<name>/ (scripts/v5_labpages.py; the demos: scripts/v5_lab.py)
v5_labpages.write(globals())
_C.write_sitemap()   # after the Lab pages: every public route, including /warehouse/ and the ten /lab/<key>/
