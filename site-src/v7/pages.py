#!/usr/bin/env python3
"""v7 inner pages (Vigie, Lagune, Prototype, Services): same full-screen panel style as the v7 home.
Copy comes from the v6 data files and site-src/v5/services.json (prices). Run after build_v7.py."""
import json, pathlib, html as H
R = pathlib.Path(__file__).resolve().parents[2]
PUB = R / "public"
V6 = R / "site-src" / "v6"
SVC = json.loads((R / "site-src/v5/services.json").read_text())
VF = json.loads((V6 / "vigie_features.json").read_text())["features"]
LG = json.loads((V6 / "lagune.json").read_text())

def asset(prefix, ext):
    sub = "css" if ext == "css" else "js"
    return f"/{sub}/" + sorted((PUB / sub).glob(f"{prefix}.*.{ext}"))[-1].name

CSS = [asset("v6-site", "css"), asset("v7-home", "css")]
JS = [asset("v6-site", "js"), asset("v7-home", "js")]
e = H.escape

def page(path, title, desc, body):
    url = f"https://nskosolutions.co.uk{path}"
    return f"""<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{e(title)} · NSKO Solutions</title><meta name="description" content="{e(desc)}"><link rel="canonical" href="{url}">
<meta name="theme-color" content="#0A0A0B"><meta name="color-scheme" content="dark">
<meta property="og:type" content="website"><meta property="og:site_name" content="NSKO Solutions"><meta property="og:title" content="{e(title)} · NSKO Solutions"><meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{url}"><meta property="og:image" content="https://nskosolutions.co.uk/media/v6/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="32x32 48x48"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest">
<link rel="preload" href="/fonts/v6/Anton-Regular.woff2" as="font" type="font/woff2" crossorigin>
{''.join(f'<link rel="stylesheet" href="{c}">' for c in CSS)}
</head>
<body class="v7">
<a class="skip" href="#main">Skip to content</a>
<header class="hdr" id="hdr">
  <a class="hdr-logo" href="/" aria-label="NSKO Solutions, home"><img src="/media/v5/logo/nsko-lockup-white.svg" alt="NSKO Solutions" width="154" height="30"></a>
  <nav class="hdr-nav" aria-label="Main"><a href="/#carrier">Projects</a><a href="/services/">Services</a><a href="/warehouse/">Warehouse</a><a class="pill" href="/start/">Start a project</a></nav>
  <div class="hdr-phone"><a class="pill pill-sm" href="/start/">Start</a><button class="menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="menu">Menu</button></div>
</header>
<div class="menu" id="menu" hidden>
  <img class="menu-logo" src="/media/v5/logo/nsko-lockup-white.svg" alt="" width="124" height="24">
  <nav aria-label="Menu"><a href="/#carrier">NSKO Carrier</a><a href="/vigie/">NSKO Vigie</a><a href="/lagune/">NSKO Lagune</a><a href="/prototype/">NSKO Prototype</a><a href="/services/">Services</a><a href="/warehouse/">Warehouse</a><a class="pill pill-lg" href="/start/">Start a project</a></nav>
  <p class="menu-foot mono">Free 20-minute intro call · hello@nskosolutions.co.uk</p>
  <button class="menu-close" id="menu-close" type="button">Close</button>
</div>
<main id="main">
{body}
{start()}
</main>
<dialog class="film" id="film" aria-label="Film">
  <button class="film-x" type="button" id="film-x" aria-label="Close film">Close</button>
  <video id="film-v" controls playsinline preload="none"></video>
  <p class="film-note" id="film-note"></p>
</dialog>
{''.join(f'<script src="{j}" defer></script>' for j in JS)}
</body></html>
"""

def start(h="Bring us the<br>hard problem."):
    return f"""<section class="pn pn-start" id="start" aria-labelledby="h-start">
  <div class="pn-in">
    <p class="kick">Start a project</p>
    <h2 class="big" id="h-start">{h}</h2>
    <p class="line">Free 20-minute intro call. No jargon.</p>
    <div class="cta"><a class="btn btn-white" href="/start/">Start a project</a><a class="btn btn-ghost" href="mailto:hello@nskosolutions.co.uk">hello@nskosolutions.co.uk</a></div>
  </div>
  <footer class="ft">
    <img src="/media/v5/logo/nsko-lockup-white.svg" alt="NSKO Solutions" width="124" height="24">
    <nav aria-label="Footer"><a href="/services/">Services</a><a href="/trust/">Trust</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a></nav>
    <p>© 2026 NSKO Solutions · KMG Global Ltd · London</p>
  </footer>
</section>"""

def panel(pid, img, alt, kick, h, line="", cta="", tag="", cls="", h1=False, extra="", srcset=""):
    tagname = "h1" if h1 else "h2"
    bg = f'<img class="pn-bg" src="{img}"{f" srcset={chr(34)}{srcset}{chr(34)} sizes={chr(34)}100vw{chr(34)}" if srcset else ""} alt="{e(alt)}"{"" if h1 else " loading=" + chr(34) + "lazy" + chr(34)}>' if img else ""
    return f"""<section class="pn {cls}" id="{pid}" aria-labelledby="h-{pid}">
  {bg}
  <div class="pn-in">
    <p class="kick">{kick}</p>
    <{tagname} class="big" id="h-{pid}">{h}</{tagname}>
    {f'<p class="line">{line}</p>' if line else ''}
    {extra}
    {f'<div class="cta">{cta}</div>' if cta else ''}
  </div>
  {f'<p class="tag">{tag}</p>' if tag else ''}
</section>"""

def words(items):
    return '<ul class="wl">' + ''.join(f'<li><span>{i+1:02d}</span>{e(t)}</li>' for i, t in enumerate(items)) + '</ul>'

def cards(items):
    return '<ul class="cards">' + ''.join(f'<li><b>{e(t)}</b><p>{e(l)}</p>{f"<small>{e(s)}</small>" if s else ""}</li>' for t, l, s in items) + '</ul>'

def tiles(items):
    return '<ul class="svc">' + ''.join(f'<li><a href="{href}"><img src="{img}" alt="" loading="lazy"><span>{e(t)}</span></a></li>' for t, img, href in items) + '</ul>'

# ---------- Vigie ----------
def vigie():
    feats = [f["title"] for f in VF][:10]
    b = panel("top", "/media/v7/vigie-room-1920.webp", "An ops room watching NSKO Vigie on a video wall", 'NSKO Vigie · <span class="chip">Real software</span>',
              "One live view<br>of London.", "Planes, ships, satellites and weather in one place.",
              '<button class="btn" type="button" data-film="vigie">Watch the film</button><a class="btn btn-ghost" href="#features">See features</a>',
              "Simulated data · Concept scene", cls="pn-hero", h1=True,
              srcset="/media/v7/vigie-room-960.webp 960w, /media/v7/vigie-room-1920.webp 1920w")
    b += panel("features", "/media/v7/platforms-800.webp", "", "What it does", "Ten tools.<br>One screen.", extra=words(feats), tag="Simulated data", cls="pn-dim")
    b += panel("who", "/media/v7/vigie-wall-1600.webp", "", "Who it is for", "Trade. Security.<br>Logistics.",
               "Traders see trade move. Security teams share one picture. Drivers know the road before they arrive.", tag="Concept scene")
    return page("/vigie/", "NSKO Vigie", "NSKO Vigie: one live view of London. Planes, ships, satellites and weather in one place. Real software, simulated data.", b)

# ---------- Lagune ----------
def lagune():
    feats = [f["title"] for f in LG["features"]][:6]
    packs = [(p["title"], p["line"], p["label"]) for p in LG["packs"]]
    b = panel("top", "/media/v6/lagune-water-960.webp", "The NSKO Lagune floating bin on calm water", 'NSKO Lagune · Object 003 · <span class="chip">Concept</span>',
              "A bin that<br>floats.", e(LG["line"]), '<a class="btn" href="#packs">See the add-ons</a>', "3D visualisation · Not built yet", cls="pn-hero", h1=True)
    b += panel("does", "/media/v6/lagune-apart-1600.webp", "The Lagune bin taken apart", "What it does", "Six jobs.<br>No fuss.", extra=words(feats), tag="3D visualisation", cls="pn-dim",
               srcset="/media/v6/lagune-apart-960.webp 960w, /media/v6/lagune-apart-1600.webp 1600w")
    b += panel("packs", "", "", "Add-on packs", "Add what<br>you need.", extra=cards(packs), cls="pn-grid")
    b += panel("note", "/media/v6/lagune-ad-poster.jpg", "", "Honest note", "Warns.<br>Never promises.", e(LG["status_foot"]) + " " + e(LG["concept"]), tag="Concept")
    return page("/lagune/", "NSKO Lagune", "NSKO Lagune: a floating bin for charities, villages and canals, with Brand, Water and Weather add-on packs. A concept, not built yet.", b)

# ---------- Prototype ----------
def prototype():
    asks = [("Robots", "/media/v6/proto-robot-800.webp", "/start/"), ("Drones", "/media/v6/proto-carrier-800.webp", "/start/"),
            ("Products", "/media/v6/proto-lagune-800.webp", "/start/"), ("Buildings", "/media/v6/proto-build-640.webp", "/start/"),
            ("Walk-throughs", "/media/v6/warehouse-door-960.webp", "/warehouse/")]
    steps = ["Tell us the idea", "We model it in 3D", "You walk round it and change it", "Take it to build, pitch or print"]
    b = panel("top", "/media/v6/proto-carrier-800.webp", "A 3D prototype of the NSKO Carrier", "NSKO Prototype", "Your idea in 3D.<br>Before it exists.",
              "Robots, cars, products, buildings and walk-throughs.", '<a class="btn" href="/start/">Start a prototype</a><a class="btn btn-ghost btn-ink" href="/services/#nsko-prototype">Prices</a>',
              cls="pn-light pn-hero", h1=True)
    b += panel("asks", "", "", "What you can ask for", "If you can<br>picture it.", extra=tiles(asks), cls="pn-grid")
    b += panel("how", "/media/v6/proto-wire-640.webp", "", "How it works", "Four steps.", extra=words(steps), cls="pn-dim", tag="3D visualisation")
    return page("/prototype/", "NSKO Prototype", "NSKO Prototype: we build your robot, car, product or building in 3D before it exists. Walk round it, change it, then build it.", b)

# ---------- Services ----------
IMG = {"Start here": "/media/v6/pilot-1600.webp", "NSKO Prototype": "/media/v6/proto-robot-800.webp", "Drones and robots": "/media/v6/hero-drone-1280.webp",
       "NSKO Vigie": "/media/v7/vigie-room-1920.webp", "NSKO Secure": "/media/v6/tile-breach.webp", "Platforms": "/media/v7/platforms-800.webp"}

def slug(s): return s.lower().replace(" ", "-")

def price(i):
    p = i.get("price_from_gbp")
    if p is None: return "Quote after a call"
    if p == 0: return "Free"
    return f"£{p:,}"

def services():
    groups = SVC
    tl = [(g["service"].replace("NSKO ", ""), IMG[g["service"]], "#" + slug(g["service"])) for g in groups if g["service"] != "Start here"]
    b = panel("top", "", "", "Services · All prices ex VAT", "Five things.<br>Done properly.", "Tap one to see prices. Free 20-minute intro call first.", extra=tiles(tl), cls="pn-grid pn-hero", h1=True)
    for g in groups:
        paid = [i["price_from_gbp"] for i in g["items"] if i.get("price_from_gbp")]
        frm = f"From £{min(paid):,}" if paid else "Quote after a call"
        if g["service"] == "Start here": frm = "Intro call free"
        rows = "".join(f'<tr><td>{e(i["name"])}</td><td>{price(i)}</td><td>{e(i.get("unit") or "")}</td></tr>' for i in g["items"])
        det = f'<details class="prices"><summary>See all {len(g["items"])} prices</summary><table><tbody>{rows}</tbody></table></details>'
        b += panel(slug(g["service"]), IMG[g["service"]], "", e(frm), e(g["service"]), e(g.get("tagline", "").split(".")[0]) + ".", extra=det, cls="pn-svc")
    return page("/services/", "Services and prices", "NSKO Solutions services and prices: Prototype, Drones and robots, Vigie, Secure and Platforms. Free 20-minute intro call. All prices ex VAT.", b)

for path, fn in (("vigie", vigie), ("lagune", lagune), ("prototype", prototype), ("services", services)):
    out = PUB / path / "index.html"
    out.write_text(fn())
    print(path, out.stat().st_size)
