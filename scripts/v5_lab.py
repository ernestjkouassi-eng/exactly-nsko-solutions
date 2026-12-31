#!/usr/bin/env python3
"""Publish the ten NSKO Lab demos as static pages under public/lab/<name>/app/.

  python3 scripts/v5_lab.py              # copy the demos (fast; re-run after any demo changes)
  python3 scripts/v5_lab.py --previews   # also record the short looping bay clips (slow: a few minutes)
  python3 scripts/build_v5.py            # then build the pages (/lab/, /lab/<name>/ and the home Lab hall)

Source: nsko-solutions/lab/<name>/app/ (each demo's own static app; saved example runs, no keys, no network).
What this does to each copy:
  - leaves the demo's own fonts out and points its CSS at the site's woff2 files in /fonts/v5/
    (Inter 300 is served as Inter 400: no thin type on dark backgrounds);
  - strips source maps and dev files; keeps every licence file that ships with a demo (Build's
    vendor/THIRD-PARTY-LICENSES.md included), and checks that every licence file a demo's Credits names is published;
  - brand (Ernest's item 9): the static <title> and the header name are 'NSKO <Name>' before any script runs (read
    from the demo's config.js), the tab icon is the site's /favicon.svg, and every loading screen that covers the
    demo (Breach, Circuit, Pulse, Build) shows the NSKO mark and the product name;
  - NSKO Land: before/after satellite pictures turned into WebP (the maps stay PNG, they are tiny);
    NSKO Vigie opens it in its Land panel (/vigie/?layer=land, see scripts/v5_vigie.py);
  - NSKO Breach: only the report and fix viewer of the example run on our practice app. No upstream (Shannon,
    AGPL) code exists in that viewer, and its upstream licence file is left out because no upstream code ships.
  - adds /lab/fit.js and /lab/fit.css (written here, next to readable.js): on phones the panels, buttons, notices
    and footer at the bottom of a demo are stacked in order with 8px gaps so nothing covers anything; every
    Credits link and Simulated data chip sits on a solid Obsidian backing (contrast on light scenes); a few
    per-demo fixes (Factory's Bottleneck tag, line under the name and clock; Land's before/after tags in a narrow
    panel; Breach's notice, severity pills and Before/After labels; Orbit's map lifted clear of the rover card).
    Film capture (?record=1) is left exactly as designed: fit.js does nothing there and fit.css only acts on
    html[data-live], which fit.js sets;
  - canvas chart labels: NSKO Pulse draws its chart text at 14px or more (10px in film capture, as designed);
  - NSKO Build: no orange anywhere, including the paint presets (Burnt orange is now Stone grey; Terracotta, Clay,
    Ochre, Peach and the red-orange Tomato are now Slate grey, Steel grey, Moss, Mist and Heather).
Each demo folder must stay under 15 MB.

Bay clips (--previews): each demo's record mode (?record=1, window.__recordFrame(t)) drawn at 1280x720 CSS,
saved at 480x270, 12 fps for 6 s, encoded to H.264 MP4 (muted). Written to public/media/v5/lab/<name>-loop.mp4
and listed in public/media/v5/lab/previews.json. A demo whose recording fails keeps its still.
"""
import http.server, json, os, pathlib, re, shutil, socketserver, subprocess, sys, tempfile, threading
from PIL import Image

R = pathlib.Path(__file__).resolve().parent.parent
LAB = pathlib.Path('/home/user/nsko/nsko-solutions/lab')
PUB = R / 'public'
OUT = PUB / 'lab'
MEDIA = PUB / 'media/v5/lab'
# demos copied into public/lab/: every live one, plus a retired one marked "keep_app" (NSKO Land's app is the NSKO
# Vigie globe's Land panel). Retired demos (31 Dec 2026) are not published; their source stays in LAB.
KEYS = [d['key'] for d in json.loads((R / 'site-src/v5/lab.json').read_text()) if not d.get('retired') or d.get('keep_app')]
LIMIT = 15 * 1024 * 1024

FONTS = {'D-DIN-Bold': 'D-DIN-Bold', 'D-DIN': 'D-DIN', 'Inter-300': 'Inter-400', 'Inter-400': 'Inter-400',
         'Inter-500': 'Inter-500', 'Inter-600': 'Inter-600'}
_SKIP = shutil.ignore_patterns('fonts', '*.map', '.DS_Store', 'node_modules', '*.log', 'Thumbs.db')


def SKIP(d, names):
    # notes (README.md, AUDIT.md ...) stay out; licence notices are always published, whatever their extension
    lic = pathlib.Path(d).name in ('vendor', 'licences') or None
    return set(_SKIP(d, names)) | {n for n in names if n.lower().endswith('.md') and not (lic or re.search(r'licen[cs]e|notice', n, re.I))}


# every licence file a demo names in its Credits (index.html or its scripts) must be published with it
LICENCE_REF = re.compile(r'(?:vendor|licences)/[\w.-]*(?:LICEN[CS]E|NOTICE)[\w.-]*\.(?:txt|md)', re.I)
FAVICON = '<link rel="icon" href="/favicon.svg" type="image/svg+xml">'
TEXT = {'.html', '.css', '.js', '.mjs'}

# NSKO Build paint presets: no orange anywhere (brand). Each orange-family swatch keeps its id but gets a new
# name, description and colour; the hex swap also covers the lap siding that was "painted clay".
BUILD_PAINTS = {
    'label:`Terracotta`,category:`colors`,description:`Warm terracotta painted finish`':
        'label:`Slate grey`,category:`colors`,description:`Slate grey painted finish`',
    'label:`Clay`,category:`colors`,description:`Deep clay painted finish`':
        'label:`Steel grey`,category:`colors`,description:`Steel grey painted finish`',
    'label:`Ochre`,category:`colors`,description:`Warm ochre painted finish`':
        'label:`Moss`,category:`colors`,description:`Muted moss green painted finish`',
    'label:`Peach`,category:`colors`,description:`Soft peach painted finish`':
        'label:`Mist`,category:`colors`,description:`Pale mist grey painted finish`',
    'label:`Tomato`,category:`colors`,description:`Warm tomato red painted finish`':
        'label:`Heather`,category:`colors`,description:`Muted heather painted finish`',
    'lap siding, painted clay`': 'lap siding, painted steel grey`',
}
BUILD_HEX = {'c86f4c': '6b7480', '8f4a2e': '858d96', 'b8852f': '7a8259', 'f0c3a0': 'dfe3e6', 'c0594f': '8e8299'}


# ---------- the light look (Ernest, 26 Dec 2026: "not dark give me the apple website feel ... pearl white or glass
# white"; "The videos too shouldnt feel dark"). Each demo was drawn dark; its copy on the site is turned light here:
#   - CSS: the demo's palette is swapped (pages and cards white, glass panels white, text Obsidian, secondary text
#     Graphite, the one purple #6A2BDB), and every hard-coded dark backing becomes white glass, every light line or
#     light text becomes dark (light_css below);
#   - the 3D scenes: a pearl background and fog, light rooms and floors, dark lines where they were white
#     (LIGHT_JS: exact text swaps per file, each checked so a demo update cannot silently skip one);
#   - the N in each header is the black N; /lab/light.css (site-src/v5/lab-light.css) is linked last.
LIGHT_VARS = {
    '--obsidian': '#FFFFFF', '--graphite': '#FFFFFF', '--graphite-2': '#F0F0FA', '--shell': '#0B0B0D',
    '--spectral': '#0B0B0D', '--steel': '#1A1C20', '--purple': '#6A2BDB', '--line': 'rgba(11, 11, 13, 0.14)',
    '--panel': 'rgba(255, 255, 255, 0.9)',
}
PEARL = 0xF0F0FA   # Spectral: the 3D scenes' background, the light surround


def _hex(h):
    h = h.lstrip('#')
    if len(h) == 3:
        h = ''.join(c * 2 for c in h)
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def light_css(t):
    """Turn one dark demo stylesheet light (see LIGHT_VARS)."""
    def rgba(m):
        r, g, b = (int(m.group(i)) for i in (1, 2, 3))
        a = float(m.group(4)) if m.group(4) else 1.0
        if max(r, g, b) <= 48:                       # a dark backing or scrim -> white glass (black shadows -> soft)
            if (r, g, b) == (0, 0, 0) and a < 0.5:
                return f'rgba(11, 11, 13, {a * 0.4:.3g})'
            return f'rgba(255, 255, 255, {a if a < 0.4 else min(0.94, a + 0.2):.3g})'
        if min(r, g, b) >= 190:                      # light text or a light line -> dark
            return '#1A1C20' if a >= 0.5 else f'rgba(11, 11, 13, {a:.3g})'
        return m.group(0)
    t = re.sub(r'rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)', rgba, t)

    def hexc(m):
        s = m.group(0)
        if len(s) == 9:                              # #RRGGBBAA (minified CSS): treated like rgba()
            r, g, b = _hex(s[:7]); a = int(s[7:], 16) / 255
            return rgba(re.match(r'(\d+),(\d+),(\d+),([\d.]+)', f'{r},{g},{b},{a:.3f}'))
        r, g, b = _hex(s)
        if s.lower() in ('#7b3ff0',):
            return '#6A2BDB'
        if max(r, g, b) <= 0x30:                     # dark surfaces -> white (Graphite cards -> Spectral)
            return '#F0F0FA' if (r, g, b) == (0x1A, 0x1C, 0x20) else '#FFFFFF'
        if min(r, g, b) >= 0xA8:                     # light text, light fills, white hovers -> dark
            return '#0B0B0D' if min(r, g, b) >= 0xEC and s.lower() not in ('#fff', '#ffffff') else '#1A1C20'
        if s.lower() == '#8c95a0':                   # Steel text fails on white: Graphite
            return '#1A1C20'
        return s
    # hex colours outside the swapped custom properties
    out = []
    for line in t.split('\n'):
        out.append(re.sub(r'#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b', hexc, line))
    t = '\n'.join(out)
    # last, the demo's own palette (set after the colour passes, so they cannot flip it back)
    for k, v in LIGHT_VARS.items():
        t = re.sub(r'(?<![\w-])' + re.escape(k) + r'\s*:\s*[^;}]+', f'{k}: {v}', t)
    return t


def lighten(key, dst):
    for f in dst.rglob('*.css'):
        if 'vendor' in f.parts:
            continue
        f.write_text(light_css(f.read_text(encoding='utf-8')), encoding='utf-8')
    for rel, swaps in LIGHT_JS.get(key, {}).items():
        files = sorted(dst.glob(rel))
        assert files, f'{key}/{rel}: no such file'
        texts = {f: f.read_text(encoding='utf-8') for f in files}
        for old, new in swaps:
            assert any(old in t for t in texts.values()), f'{key}/{rel}: light look swap not found: {old[:60]!r}'
            texts = {f: t.replace(old, new) for f, t in texts.items()}
        for f, t in texts.items():
            f.write_text(t, encoding='utf-8')
    if (dst / 'logo/nsko-n.svg').exists():
        shutil.copy2(pathlib.Path('/home/user/nsko/nsko-solutions/films/logo/nsko-n-black.svg'), dst / 'logo/nsko-n.svg')
    idx = dst / 'index.html'
    h = idx.read_text()
    h = re.sub(r'<meta name="color-scheme"[^>]*>\s*', '', h)
    if '/lab/light.css' not in h:
        h = h.replace('</head>', '<meta name="color-scheme" content="light">\n<link rel="stylesheet" href="/lab/light.css">\n</head>', 1)
    idx.write_text(h)


# per-demo swaps in the 3D scenes and canvas drawings (old text, new text)
_P = '0xf0f0fa'
LIGHT_JS = {
    # a white room: light walls and a pale polished floor; the route and the goal ring in Graphite; no vignette
    'robotics': {'room.js': [('scene.background = new T.Color(0x0b0b0d)', f'scene.background = new T.Color({_P})'),
                             ('scene.fog = new T.Fog(0x0b0b0d, 18, 60)', f'scene.fog = new T.Fog({_P}, 18, 60)'),
                             ('noise(x, w, h, 128, 14, 90), [3, 2], true)', 'noise(x, w, h, 222, 10, 90), [3, 2], true)'),
                             ('color: 0x45474d, map: concreteCol()', 'color: 0xf2f2f5, emissive: 0x9fa0a4, map: concreteCol()'),
                             ('gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(0.22)) + min(refl, vec3(0.6)) * fres * 0.55;',
                              'gl_FragColor.rgb = gl_FragColor.rgb + min(refl, vec3(0.6)) * fres * 0.15;'),
                             ('wall: new T.MeshStandardMaterial({ color: 0x2a2c31', 'wall: new T.MeshStandardMaterial({ color: 0xe9eaec'),
                             ('wallTop: new T.MeshStandardMaterial({ color: 0x3a3d43', 'wallTop: new T.MeshStandardMaterial({ color: 0xdcdde0'),
                             ('line: ribbonMaterial(0xf0f0fa, 0.95)', 'line: ribbonMaterial(0x1a1c20, 0.95)'),
                             ('new T.RingGeometry(0.2, 0.235, 64), new T.MeshBasicMaterial({ color: 0xf0f0fa', 'new T.RingGeometry(0.2, 0.235, 64), new T.MeshBasicMaterial({ color: 0x1a1c20'),
                             ("vig: { value: 0.4 }, grain: { value: 0.018 }", "vig: { value: 0.0 }, grain: { value: 0.012 }")],
                 'app.js': [("mctx.strokeStyle = '#F0F0FA'; mctx.lineWidth = Math.max(1.5", "mctx.strokeStyle = '#1A1C20'; mctx.lineWidth = Math.max(1.5"),
                            ("mctx.fillStyle = '#F0F0FA'", "mctx.fillStyle = '#1A1C20'"),
                            ("mctx.strokeStyle = '#F0F0FA'; mctx.lineWidth = Math.max(1, w / 220)", "mctx.strokeStyle = '#1A1C20'; mctx.lineWidth = Math.max(1, w / 220)")]},
    # a pale satin floor (the dark-only clamp on its colour taken off); no vignette
    'factory': {'scene.js': [('background = new T.Color(C.obsidian)', f'background = new T.Color({_P})'),
                             ('Fog(C.obsidian, 40, 120)', f'Fog({_P}, 40, 120)'),
                             ('MeshPhysicalMaterial({ color: 0x0b0b0e, roughness: 0.92', 'MeshPhysicalMaterial({ color: 0xdedfe3, emissive: 0x8a8b8f, roughness: 0.92'),
                             ('gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(0.05)) + min(refl, vec3(1.2)) * fres * 0.5;',
                              'gl_FragColor.rgb = gl_FragColor.rgb + min(refl, vec3(1.2)) * fres * 0.12;'),
                             ("vig: { value: 0.42 }, grain: { value: 0.022 }", "vig: { value: 0.0 }, grain: { value: 0.012 }")]},
    'parts': {'app.js': [('background = new THREE.Color(0x0b0b0d)', f'background = new THREE.Color({_P})'),
                         ('Fog(0x0b0b0d, dist * 1.1, dist * 2.6)', f'Fog({_P}, dist * 1.1, dist * 2.6)'),
                         ('MeshStandardMaterial({ color: 0x121316, roughness: 0.95 })', 'MeshStandardMaterial({ color: 0xdedfe3, roughness: 0.95 })'),
                         ('GridHelper(span, span / 10, 0x2a2e34, 0x1d2025)', 'GridHelper(span, span / 10, 0xaeb4bc, 0xc8ccd2)')]},
    'scan': {'scene.js': [('setClearColor(0x0b0b0d, 1)', f'setClearColor({_P}, 1)')]},
    'pulse': {'stage.js': [('background = new T.Color(C.obsidian)', f'background = new T.Color({_P})'),
                           ('Fog(C.obsidian, opts.fogNear', f'Fog({_P}, opts.fogNear'),
                           ('MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.46', 'MeshStandardMaterial({ color: 0xdedfe3, emissive: 0xb4b5b9, roughness: 0.46'),
                           ('gl_FragColor.rgb += refl * fres * ${strength.toFixed(2)};', 'gl_FragColor.rgb += refl * fres * ${(strength * 0.25).toFixed(2)};'),
                           ("vig: { value: 0.4 }, grain: { value: 0.02 }", "vig: { value: 0.0 }, grain: { value: 0.012 }")],
              # the charts are drawn on a white card now: dark lines and labels
              'app.js': [("const COL = { line: '#E9EAEC', dim: 'rgba(233,234,236,0.22)', steel: '#8C95A0', grid: 'rgba(240,240,250,0.08)', text: '#8C95A0', hi: '#F0F0FA' }",
                          "const COL = { line: '#1A1C20', dim: 'rgba(26,28,32,0.22)', steel: '#8C95A0', grid: 'rgba(11,11,13,0.08)', text: '#1A1C20', hi: '#0B0B0D' }"),
                         ("g.strokeStyle = 'rgba(240,240,250,0.35)'", "g.strokeStyle = 'rgba(11,11,13,0.35)'"),
                         # the chart caption ran off a narrow phone chart (QA light r2): it moves left until it fits, and
                         # on a very narrow chart the short form is used
                         ("g.fillText('outer-race beat and its repeats', (BPFO / maxHz) * w + 5, 0)",
                          "{ const x0 = (BPFO / maxHz) * w + 5, cap = g.measureText('outer-race beat and its repeats').width <= w ? 'outer-race beat and its repeats' : 'outer-race beat'; g.fillText(cap, Math.max(0, Math.min(x0, w - g.measureText(cap).width)), 0) }")],
              'scene.js': [('M.ring = new T.MeshBasicMaterial({ color: 0xf0f0fa', 'M.ring = new T.MeshBasicMaterial({ color: 0x1a1c20'),
                           ('M.mark = new T.MeshBasicMaterial({ color: 0xf0f0fa', 'M.mark = new T.MeshBasicMaterial({ color: 0x1a1c20')]},
    'circuit': {'stage.js': [('background = new T.Color(C.obsidian)', f'background = new T.Color({_P})'),
                             ('Fog(C.obsidian, opts.fogNear', f'Fog({_P}, opts.fogNear'),
                             ('MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.46', 'MeshStandardMaterial({ color: 0xdedfe3, emissive: 0xb4b5b9, roughness: 0.46'),
                             ('gl_FragColor.rgb += refl * fres * ${strength.toFixed(2)};', 'gl_FragColor.rgb += refl * fres * ${(strength * 0.25).toFixed(2)};'),
                             ("vig: { value: 0.4 }, grain: { value: 0.02 }", "vig: { value: 0.0 }, grain: { value: 0.012 }")],
                'scene.js': [('bloom: 0.3, exposure: 1.0 }', 'bloom: 0, exposure: 1.0 }'),   # no bloom haze on a light scene
                             ('M.mark = new T.MeshBasicMaterial({ color: 0xf0f0fa', 'M.mark = new T.MeshBasicMaterial({ color: 0x1a1c20'),
                             ('M.scan = new T.MeshBasicMaterial({ color: 0xf0f0fa', 'M.scan = new T.MeshBasicMaterial({ color: 0x1a1c20')]},
    # Build (a bundled app): its viewer lighting preset
    'build': {'assets/index-*.js': [('lighting:{background:`#0B0B0D`,backgroundSky:null,ground:`#141519`',
                                     'lighting:{background:`#F0F0FA`,backgroundSky:null,ground:`#DEDFE3`'),
                                    ('hemi:{sky:`#F0F0FA`,ground:`#1A1C20`,intensity:.5}', 'hemi:{sky:`#F0F0FA`,ground:`#C9CCD1`,intensity:.5}')]},
    'orbit': {'scene.js': [('background = new THREE.Color(OBSIDIAN)', f'background = new THREE.Color({_P})'),
                           ('FogExp2(OBSIDIAN, 0.028)', f'FogExp2({_P}, 0.028)')]},
}


def rewrite(p):
    t = p.read_text(encoding='utf-8')
    t2 = re.sub(r"(?:\.\.?/)*fonts/(D-DIN-Bold|D-DIN|Inter-300|Inter-400|Inter-500|Inter-600)\.ttf",
                lambda m: f'/fonts/v5/{FONTS[m.group(1)]}.woff2', t)
    t2 = re.sub(r"format\((['\"])truetype\1\)", r"format(\1woff2\1)", t2)
    t2 = t2.replace('type="font/ttf"', 'type="font/woff2"')
    t2 = re.sub(r'\n?//# sourceMappingURL=\S+', '', t2)
    t2 = re.sub(r'/\*# sourceMappingURL=\S+ \*/', '', t2)
    if t2 != t:
        p.write_text(t2, encoding='utf-8')


def copy_demo(key):
    src, dst = LAB / key / 'app', OUT / key / 'app'
    if dst.exists():
        shutil.rmtree(dst)
    ignore = SKIP
    if key == 'breach':
        base = SKIP
        ignore = lambda d, names: set(base(d, names)) | {n for n in names if n.startswith('LICENSE-AGPL')}
    shutil.copytree(src, dst, ignore=ignore)
    for p in dst.rglob('*'):
        if p.is_file() and p.suffix in TEXT:
            rewrite(p)
    drop_importmap(dst)
    # readable text on every screen size (Ernest's rule): site-src/v5/lab-readable.js, shared by all ten demos
    idx = dst / 'index.html'
    h = idx.read_text()
    h = re.sub(r'<html(?![^>]*data-lab)([^>]*)>', lambda m: f'<html{m.group(1)} data-lab="{key}">', h, count=1)
    if '/lab/readable.js' not in h:
        h = h.replace('</head>', '<link rel="stylesheet" href="/lab/readable.css">\n<script src="/lab/readable.js" defer></script>\n</head>', 1)
    if '/lab/fit.js' not in h:
        h = h.replace('</head>', '<link rel="stylesheet" href="/lab/fit.css">\n<script src="/lab/fit.js"></script>\n</head>', 1)
    # brand: 'NSKO <Name>' in the tab and the header before any script runs; the site's favicon
    name = re.search(r"NAME:\s*['\"`]([^'\"`]+)", (dst / 'config.js').read_text()).group(1)
    assert name.startswith('NSKO '), f'{key}: product name must be NSKO <Name>, got {name!r}'
    h = re.sub(r'<title>[^<]*</title>(?:<!--.*?-->)?', f'<title>{name}</title>', h, count=1)
    h = re.sub(r'(<(?:span|h2)\b[^>]*\bdata-name\b[^>]*>)\s*(</(?:span|h2)>)', lambda m: m.group(1) + name + m.group(2), h)
    h = re.sub(r'\s*<link rel="icon"[^>]*>', '', h)
    h = h.replace('</title>', '</title>\n' + FAVICON, 1)
    assert f'<title>{name}</title>' in h and h.count('rel="icon"') == 1, f'{key}: title or favicon'
    assert key == 'build' or re.search(r'class="name"[^>]*>' + re.escape(name) + '<', h), f'{key}: header name not hard-coded'
    idx.write_text(h)
    if key == 'build':
        # brand: no orange anywhere. The editor's Tailwind orange selection colours become the one purple and
        # light neutrals; amber (zones, queued) becomes Steel. Bare hex is replaced too (the code compares hex strings).
        swap = {'f97316': '7b3ff0', 'fed7aa': 'e9eaec', 'ffedd5': 'f0f0fa', 'c2410c': '6a2bdb', 'f59e0b': '8c95a0'}
        rx = re.compile(r'(?<![0-9a-fA-F])(' + '|'.join(swap) + r')(?![0-9a-fA-F])', re.I)
        for f in dst.rglob('*.js'):
            t = f.read_text(encoding='utf-8')
            t2 = rx.sub(lambda m: swap[m.group(1).lower()], t)
            # the Burnt orange paint preset becomes a neutral Stone grey
            t2 = t2.replace('label:`Burnt orange`', 'label:`Stone grey`').replace('`Burnt orange painted finish`', '`Stone grey painted finish`')
            t2 = re.sub(r'(?<![0-9a-fA-F])b25a2c(?![0-9a-fA-F])', '9a958f', t2, flags=re.I)
            # the other orange-family paint presets (and the red-orange Tomato) become cool, muted colours
            for old, new in BUILD_PAINTS.items():
                t2 = t2.replace(old, new)
            t2 = re.sub(r'(?<![0-9a-fA-F])(' + '|'.join(BUILD_HEX) + r')(?![0-9a-fA-F])',
                        lambda m: BUILD_HEX[m.group(1).lower()], t2, flags=re.I)
            if t2 != t:
                f.write_text(t2, encoding='utf-8')
    if key == 'build':
        # Credits: the licence notices file is a link a visitor can open (as in Orbit), not plain text. The source
        # (app-src/src/main.tsx) has the link too; this patches a bundle built before that change.
        rx = re.compile(r'([\w$]+)\.jsx\(`dd`,\{children:`([^`]*?)Every notice is in vendor/THIRD-PARTY-LICENSES\.md\.`\}\)')
        for f in (dst / 'assets').glob('index-*.js'):
            t = f.read_text(encoding='utf-8')
            t2 = rx.sub(lambda m: f"{m.group(1)}.jsxs(`dd`,{{children:[`{m.group(2)}Every notice is in `,"
                        f"{m.group(1)}.jsx(`a`,{{href:`vendor/THIRD-PARTY-LICENSES.md`,target:`_blank`,rel:`noopener`,"
                        f"children:`vendor/THIRD-PARTY-LICENSES.md`}}),`.`]}})", t)
            if t2 != t:
                f.write_text(t2, encoding='utf-8')
        # Credits is a real button (it was a <span onClick>, which Tab never reaches): keyboard users can open it.
        # Opening it moves focus to Close; Close or Escape shuts it and puts focus back on Credits.
        rx_open = re.compile(r'([\w$]+)\.jsx\(`span`,\{className:`link`,onClick:\(\)=>([\w$]+)\(!0\),children:`Credits`\}\)')
        rx_close = re.compile(r'([\w$]+)\.jsx\(`button`,\{className:`btn close`,onClick:\(\)=>([\w$]+)\(!1\),children:`Close`\}\)')
        for f in (dst / 'assets').glob('index-*.js'):
            t = f.read_text(encoding='utf-8')
            t2 = rx_open.sub(lambda m: f"{m.group(1)}.jsx(`button`,{{type:`button`,id:`nsko-credits-open`,className:`link`,"
                             f"\"aria-haspopup\":`dialog`,onClick:()=>{{{m.group(2)}(!0);setTimeout(()=>{{let c=document.querySelector(`.credits .close`);c&&c.focus()}},0)}},"
                             f"children:`Credits`}})", t)
            t2 = rx_close.sub(lambda m: f"{m.group(1)}.jsx(`button`,{{type:`button`,className:`btn close`,onClick:()=>{{{m.group(2)}(!1);"
                              f"setTimeout(()=>{{let c=document.getElementById(`nsko-credits-open`);c&&c.focus()}},0)}},children:`Close`}})", t2)
            if t2 != t:
                f.write_text(t2, encoding='utf-8')
        # Escape closes Credits (a small file next to the demo: the site's CSP allows no inline script)
        (dst / 'nsko-keys.js').write_text('// NSKO site: Escape closes the Credits dialog (scripts/v5_lab.py).\n'
                                          'addEventListener("keydown",function(e){if(e.key!=="Escape")return;'
                                          'var c=document.querySelector(".credits.on .close");if(c)c.click()});\n')
        idx = dst / 'index.html'
        h = idx.read_text()
        if 'nsko-keys.js' not in h:
            idx.write_text(h.replace('</head>', '<script src="nsko-keys.js" defer></script>\n</head>', 1))
        js = ''.join(f.read_text(encoding='utf-8', errors='ignore') for f in dst.rglob('*.js'))
        assert 'id:`nsko-credits-open`' in js and 'jsx(`span`,{className:`link`' not in js, \
            'build: Credits must be a button keyboard users can reach'
        assert 'href:`vendor/THIRD-PARTY-LICENSES.md`' in js or 'href:"vendor/THIRD-PARTY-LICENSES.md"' in js, \
            'build: Credits must link vendor/THIRD-PARTY-LICENSES.md'
        assert 'Burnt orange' not in js and 'b25a2c' not in js.lower(), 'build: orange paint preset left in'
        left = [w for w in ('label:`Terracotta`', 'label:`Clay`', 'label:`Ochre`', 'label:`Peach`', 'label:`Tomato`', 'painted clay')
                if w in js] + [h for h in BUILD_HEX if h in js.lower()]
        assert not left, f'build: orange-family paint presets left in: {left}'
    if key == 'pulse':
        # chart labels drawn on the canvas: at least 14px (Ernest's rule); film capture keeps its own scale
        f = dst / 'app.js'
        s = f.read_text(encoding='utf-8')
        s2 = s.replace('const fpx = () => Math.max(10, Math.round(',
                       'const fpx = () => Math.max(/[?&]record=1/.test(location.search) ? 10 : 14, Math.round(')
        assert s2 != s, 'pulse: chart font rule not found'
        f.write_text(s2, encoding='utf-8')
    if key == 'breach':
        idx = dst / 'index.html'
        t = idx.read_text()
        t = t.replace('AGPL 3.0. Not for sale. Legal advice pending before any offer. Full text in vendor/.',
                      'The original is AGPL 3.0 (gnu.org/licenses/agpl-3.0). None of its code is in this viewer. Not for sale.')
        # honest credits, the same as the page around it: inspired by Shannon, none of its code here
        t = t.replace('<dt>Original project</dt>', '<dt>Inspired by</dt>')
        t = t.replace(' Kept in its own folder, unchanged.', ' None of its code is in this viewer, and it was not run.')
        assert 'unchanged' not in t and 'Original project' not in t, 'breach credits must say Inspired by'
        idx.write_text(t)
        assert not any('shannon' in p.read_text(errors='ignore').lower() and p.suffix == '.js' for p in dst.rglob('*.js')), 'breach viewer must not hold upstream code'
    if key == 'land':
        data = dst / 'data'
        for png in data.glob('*.png'):
            im = Image.open(png)
            if png.stem.endswith('_map'):
                continue
            im.convert('RGB').save(png.with_suffix('.webp'), 'WEBP', quality=82, method=6)
            png.unlink()
        run = data / 'run.js'
        t = run.read_text()
        t = re.sub(r'(_(?:before|after))\.png', r'\1.webp', t)
        run.write_text(t)
        missing = [m for m in re.findall(r'data/[\w-]+\.(?:png|webp)', t + (dst / 'app.js').read_text()) if not (dst / m).exists()]
        assert not missing, f'land: missing {missing}'
    lighten(key, dst)
    check_brand(key, dst, name)
    size = sum(p.stat().st_size for p in dst.rglob('*') if p.is_file())
    big = [p for p in dst.rglob('*.png') if p.stat().st_size > 500 * 1024]
    assert size < LIMIT, f'{key}: {size / 1e6:.1f} MB is over the 15 MB limit'
    assert not big, f'{key}: PNG over 500 KB: {big}'
    return size


def check_brand(key, dst, name):
    """Licence files named in the Credits are published; a loading screen that covers the demo shows the N and the name."""
    h = (dst / 'index.html').read_text()
    texts = h + ''.join(f.read_text(encoding='utf-8', errors='ignore') for f in dst.rglob('*.js') if f.stat().st_size < 4_000_000)
    named = sorted(set(LICENCE_REF.findall(texts)))
    missing = [n for n in named if not (dst / n).is_file()]
    assert not missing, f'{key}: Credits name licence files that are not published: {missing}'
    assert 'in vendor/.' not in h, f'{key}: Credits point at a bare vendor/ folder; link each licence file'
    if key == 'build':
        js = (dst / 'assets').glob('index-*.js')
        assert any('className:`loading`,children:[$.jsx(`img`,{src:`logo/nsko-n.svg`' in f.read_text(encoding='utf-8') for f in js), \
            'build: the loading screen must show the NSKO mark and the name'
        assert (dst / 'vendor/THIRD-PARTY-LICENSES.md').is_file(), 'build: vendor/THIRD-PARTY-LICENSES.md not published'
        return
    m = re.search(r'<div class="loading" id="loading">(.*?)</div>', h, re.S)
    if m:
        css = ''.join(f.read_text() for f in dst.glob('*.css'))
        rule = ' '.join(re.findall(r'(?m)^\.loading\s*\{([^}]*)\}', css))
        if re.search(r'background\s*:\s*(?!transparent|none)', rule):
            assert 'nsko-n.svg' in m.group(1) and name in m.group(1), f'{key}: the solid loading screen must show the NSKO mark and {name}'
    if key == 'orbit':
        assert 'href="vendor/LICENSE-orbit-upstream.txt"' in h and 'href="vendor/LICENSE-three.txt"' in h, 'orbit: link both licence files'


def drop_importmap(dst):
    """An inline import map is blocked by the site's CSP (no inline scripts). Resolve its bare imports
    ('three', 'three/addons/...') to relative paths in every module file, then remove the map."""
    idx = dst / 'index.html'
    h = idx.read_text()
    m = re.search(r'<script type="importmap">(.*?)</script>\s*', h, re.S)
    if not m:
        return
    imports = json.loads(m.group(1))['imports']
    def resolve(spec, f):
        for k in sorted(imports, key=len, reverse=True):
            if spec == k or (k.endswith('/') and spec.startswith(k)):
                target = (dst / (imports[k] + spec[len(k):])).resolve()
                rel = os.path.relpath(target, f.parent.resolve()).replace(os.sep, '/')
                return rel if rel.startswith('.') else './' + rel
        return spec
    rx = re.compile(r"""(\bfrom\s*|\bimport\s*\(?\s*)(['"])([^'"./][^'"]*)\2""")
    for f in dst.rglob('*.js'):
        s = f.read_text(encoding='utf-8')
        s2 = rx.sub(lambda mm: mm.group(1) + mm.group(2) + resolve(mm.group(3), f) + mm.group(2), s)
        if s2 != s:
            f.write_text(s2, encoding='utf-8')
    idx.write_text(h.replace(m.group(0), ''))


# ---------- bay clips ----------
CAPTURE = r"""
const { chromium } = require(process.env.PW || 'playwright');
const fs = require('fs');
(async () => {
  const [base, out, keys] = [process.argv[2], process.argv[3], process.argv[4].split(',')];
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const key of keys) {
    const dir = `${out}/${key}`; fs.mkdirSync(dir, { recursive: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 0.375 });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    try {
      await page.goto(`${base}/lab/${key}/app/index.html?record=1`, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction('window.__ready === true && typeof window.__recordFrame === "function"', null, { timeout: 60000 });
      for (let i = 0; i < 72; i++) {
        await page.evaluate((t) => window.__recordFrame(t), 0.4 + i / 12);
        await page.screenshot({ path: `${dir}/f_${String(i).padStart(3, '0')}.png` });
      }
      console.log('ok', key, errs.length ? 'errors: ' + errs.join(' | ') : '');
    } catch (e) { console.log('fail', key, e.message.split('\n')[0]); }
    await page.close();
  }
  await browser.close();
})();
"""


def serve(root):
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k): super().__init__(*a, directory=str(root), **k)
        def log_message(self, *a): pass
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


# the light point cloud of Scan is fine grain that costs bits: a lighter encode keeps its clip near 250 KB
CRF = {'scan': '33'}


def previews():
    httpd = serve(PUB)
    base = f'http://127.0.0.1:{httpd.server_address[1]}'
    tmp = pathlib.Path(tempfile.mkdtemp(prefix='nsko-lab-loops-'))
    js = tmp / 'capture.cjs'
    js.write_text(CAPTURE)
    env = dict(os.environ)   # needs the normal HOME so Playwright finds its browser
    keys = [k for k in KEYS if k != 'land'] + ['land']
    # land records inside its own app (the Vigie panel is the live view)
    r = subprocess.run(['node', str(js), base, str(tmp), ','.join(keys)], capture_output=True, text=True, env=env, timeout=3600)
    print(r.stdout.strip(), r.stderr.strip()[-800:])
    httpd.shutdown()
    MEDIA.mkdir(parents=True, exist_ok=True)
    listed = {}
    for key in keys:
        frames = sorted((tmp / key).glob('f_*.png')) if (tmp / key).exists() else []
        if len(frames) < 72:
            print('no clip for', key); continue
        mp4 = MEDIA / f'{key}-loop.mp4'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '12', '-i', str(tmp / key / 'f_%03d.png'),
                        '-vf', 'scale=480:270:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', CRF.get(key, '28'),
                        '-profile:v', 'main', '-movflags', '+faststart', '-an', str(mp4)], check=True)
        poster = MEDIA / f'{key}-loop.webp'
        Image.open(frames[36]).convert('RGB').resize((480, 270), Image.LANCZOS).save(poster, 'WEBP', quality=72, method=6)
        listed[key] = {'mp4': f'media/v5/lab/{mp4.name}', 'poster': f'media/v5/lab/{poster.name}', 'bytes': mp4.stat().st_size}
        print(f'clip {key}: {mp4.stat().st_size / 1024:.0f} KB')
    old = json.loads((MEDIA / 'previews.json').read_text()) if (MEDIA / 'previews.json').exists() else {}
    old.update(listed)
    (MEDIA / 'previews.json').write_text(json.dumps(old, indent=1))
    shutil.rmtree(tmp, ignore_errors=True)


# ---------- phone layout and contrast on top of readable.js (Ernest's rule 8d) ----------
FIT_JS = r"""// NSKO Lab demos: phone layout and contrast, on top of /lab/readable.js. Written by scripts/v5_lab.py.
//   - phones: the boxes at the bottom of a demo (footer, notice, buttons, panel) are stacked in order, 8px apart,
//     so the larger text never makes one cover another;
//   - every Credits link and Simulated data chip sits on solid Obsidian, so it reads on light scenes too.
// Film capture (?record=1) is left exactly as designed.
(() => {
  'use strict';
  if (/[?&]record=1/.test(location.search)) return;
  const root = document.documentElement;
  root.dataset.live = '';
  const key = root.dataset.lab;
  // bottom first; each box sits 8px above the one before it
  const STACK = {
    build: ['.foot', '.cta', '.stats'],
    circuit: ['.foot', '#notice', '#panel'],
    orbit: ['.foot', '.action', '#team'],
    pulse: ['.foot', '#panel'],
    factory: ['#cta', '#stats'],
    scan: ['#stats'],
  };
  // [box, what sits 8px under it]: the message line and the toast both go under the status bar
  const TOP = {
    orbit: [['.status', '#toast'], ['.status', '.log']],
  };
  const GAP = 8;
  const phone = () => innerWidth <= 600 || matchMedia('(orientation: portrait)').matches;
  const shown = (el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
  // only boxes placed at a fixed distance from the bottom; boxes already in normal flow (readable.css) are left alone
  const placed = (el) => /^(absolute|fixed)$/.test(getComputedStyle(el).position);
  function stack() {
    const list = (STACK[key] || []).map((s) => document.querySelector(s)).filter(Boolean);
    if (!phone()) for (const [, s] of TOP[key] || []) { const el = document.querySelector(s); if (el && el.dataset.fitTop != null) { el.style.removeProperty('top'); delete el.dataset.fitTop; } }
    if (!phone()) { for (const el of list) if (el.dataset.fitStack != null) { el.style.removeProperty('bottom'); el.style.removeProperty('top'); delete el.dataset.fitStack; } return; }
    let prev = null;
    for (const el of list) {
      if (!shown(el)) continue;
      if (!placed(el) && el.dataset.fitStack != null) { el.style.removeProperty('bottom'); el.style.removeProperty('top'); delete el.dataset.fitStack; }
      if (prev && placed(el)) {
        const box = el.offsetParent ? el.offsetParent.getBoundingClientRect() : { bottom: innerHeight };
        const want = Math.round(box.bottom - prev.getBoundingClientRect().top + GAP);
        if (Math.abs(parseFloat(getComputedStyle(el).bottom) - want) > 0.5) {
          el.style.setProperty('bottom', want + 'px', 'important');
          el.style.setProperty('top', 'auto', 'important');
          el.dataset.fitStack = '';
        }
      }
      prev = el;
    }
    for (const [a, b] of TOP[key] || []) {
      const top = document.querySelector(a), el = document.querySelector(b);
      if (!top || !el || !shown(top) || !placed(el)) continue;
      const box = el.offsetParent ? el.offsetParent.getBoundingClientRect() : { top: 0 };
      const want = Math.round(top.getBoundingClientRect().bottom - box.top + GAP);
      if (Math.abs(parseFloat(getComputedStyle(el).top) - want) > 0.5) { el.style.setProperty('top', want + 'px', 'important'); el.dataset.fitTop = ''; }
    }
  }
  // Orbit, short phones: the lowest map targets fell under the rover card. The map and its labels move up together
  // (never into the status bar) until every target and its ring clear the card by 8px. Taps still land right: the
  // app reads the canvas position from getBoundingClientRect.
  // Worked out once per screen size (so the map never jumps while the rovers drive), then kept.
  let lift = 0, liftFor = '', liftSeen = null;
  function liftMap() {
    if (key !== 'orbit') return;
    const gl = document.getElementById('gl'), layer = document.getElementById('labels');
    const card = document.querySelector('.team'), bar = document.querySelector('.status'), log = document.querySelector('.log');
    if (!gl || !layer || !card || !bar) return;
    // worked out again only if the screen or the card's height changes (the card keeps three lines from the start)
    const size = innerWidth + 'x' + innerHeight + ':' + Math.round(card.getBoundingClientRect().height / 8);
    if (liftFor === size) return;
    let want = 0;
    if (phone() && shown(card)) {
      const objs = [...layer.querySelectorAll('.lbl.obj')].filter((e) => e.getBoundingClientRect().height > 0);
      const all = [...layer.querySelectorAll('.lbl')].filter((e) => e.getBoundingClientRect().height > 0 && getComputedStyle(e).opacity !== '0');
      // before the camera is set the labels sit off the screen: wait for real positions
      const placedOk = all.length && all.every((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + lift * 2; });
      if (objs.length && placedOk) {
        // positions as if not lifted; the target ring sits about 12px under its label
        const low = Math.max(...objs.map((e) => e.getBoundingClientRect().bottom)) + lift + 12;
        const high = Math.min(...all.map((e) => e.getBoundingClientRect().top)) + lift;
        const need = low - (card.getBoundingClientRect().top - GAP);
        // never into the status bar or the message line under it
        const logLow = log && shown(log) && log.textContent.trim() ? log.getBoundingClientRect().bottom : 0;
        const room = high - (Math.max(bar.getBoundingClientRect().bottom, logLow) + GAP);
        want = Math.max(0, Math.min(Math.ceil(need + 4), Math.floor(room)));
        // kept once readings 0.6 s apart agree (labels settle as the fonts load and readable.js resizes them)
        const now = performance.now();
        if (!liftSeen || liftSeen.size !== size || Math.abs(liftSeen.want - want) > 2) { liftSeen = { size, want, t: now }; return; }
        if (now - liftSeen.t < 600) return;
        want = Math.max(want, liftSeen.want);
        liftFor = size;
      }
    }
    if (Math.abs(want - lift) < 2) return;
    lift = want;
    // the canvas grows upwards by twice the lift and the app re-frames the map in it (its own resize handler), so
    // the map sits higher by the lift with nothing stretched and no gap at the foot; the labels layer follows
    if (lift) {
      gl.style.setProperty('top', -2 * lift + 'px');
      gl.style.setProperty('height', `calc(100% + ${2 * lift}px)`);
      layer.style.setProperty('translate', `0 ${-2 * lift}px`);
    } else for (const [el, p] of [[gl, 'top'], [gl, 'height'], [layer, 'translate']]) el.style.removeProperty(p);
    dispatchEvent(new Event('resize'));
  }
  // Orbit: the rover letters (A, B, C) drive across the map, and during a run they sat on the target names and the
  // shared hazard. A letter that would cover another label (or a panel) moves just beside what is in its way, nearest
  // side first; only when no side is free does it hide until one is. Checked every frame (a few rectangles), and
  // again straight after the app moves a label (a MutationObserver runs before the frame is painted), so a letter
  // never sits on a name or a card for even one frame; a 4px margin covers how far a rover drives in a frame.
  const roverAt = new WeakMap();
  function rovers() {
    const layer = document.getElementById('labels');
    if (!layer) return;
    const all = [...layer.querySelectorAll('.lbl')];
    const block = all.filter((e) => !e.classList.contains('rover') && getComputedStyle(e).opacity !== '0')
      .map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    for (const s of ['.team', '.status', '.log', '.action', '.foot', '.toast.on']) {
      const el = document.querySelector(s);
      if (el && shown(el) && el.textContent.trim() && getComputedStyle(el).opacity !== '0') block.push(el.getBoundingClientRect());
    }
    const hit = (r, pad) => block.find((q) => r.left < q.right + pad && r.right > q.left - pad && r.top < q.bottom + pad && r.bottom > q.top - pad);
    for (const el of all.filter((e) => e.classList.contains('rover'))) {
      const st = roverAt.get(el) || { dx: 0, dy: 0, hide: false };
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const w = r.width, h = r.height, bx = r.left - st.dx, by = r.top - st.dy;
      const at = (x, y) => ({ left: bx + x, right: bx + x + w, top: by + y, bottom: by + y + h });
      const moved = st.dx || st.dy || st.hide;
      let { dx, dy, hide } = st;
      const inWay = hit(at(0, 0), moved ? 8 : 4);
      if (!inWay) { dx = 0; dy = 0; hide = false; }                 // the drawn place is (clearly) free again
      else if (hide || hit(at(dx, dy), 2)) {                         // where it sits is taken: find the nearest free side
        const q = inWay;
        const sides = [[q.left - 7 - (bx + w), 0], [q.right + 7 - bx, 0], [0, q.top - 7 - (by + h)], [0, q.bottom + 7 - by]]
          .sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1]));
        const ok = sides.find(([x, y]) => { const c = at(x, y); return !hit(c, 5) && c.left >= 0 && c.right <= innerWidth && c.top >= 0 && c.bottom <= innerHeight; });
        if (ok) { [dx, dy] = ok.map(Math.round); hide = false; } else hide = true;
      }
      if (dx !== st.dx || dy !== st.dy || hide !== st.hide) {
        if (dx || dy) el.style.setProperty('translate', `${dx}px ${dy}px`); else el.style.removeProperty('translate');
        if (hide) el.dataset.fitHide = ''; else delete el.dataset.fitHide;
        roverAt.set(el, { dx, dy, hide });
      }
      if (!hide) block.push(at(dx, dy));
    }
  }
  const CHIP = /^(simulated data|simulation only|research demo|concept|saved example run|sample designs made by nsko)$/i;
  const INDIALOG = '[role="dialog"], dialog, .sheet, .overlay-panel, .credits, #credits, .card';
  function mark() {
    for (const el of document.body.querySelectorAll('span, a, button, div, p, li')) {
      if (el.children.length || el.closest(INDIALOG)) continue;
      const t = el.textContent.replace(/\s+/g, ' ').trim();
      if (t === 'Credits') el.classList.add('fit-credits');
      else if (CHIP.test(t)) {
        const bg = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
        if (bg && bg.length === 4 && +bg[3] > 0) el.classList.add('fit-chip');   // a translucent pill: make it solid
      }
    }
  }
  let queued = false;
  const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; mark(); stack(); liftMap(); }); };
  const start = () => {
    later();
    setTimeout(later, 600); setTimeout(later, 2000);
    if (key === 'orbit') {
      setInterval(liftMap, 300);   // the map labels move with the camera, not the DOM (cheap once kept)
      const tick = () => { if (!document.hidden) rovers(); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      const layer = document.getElementById('labels');
      if (layer) new MutationObserver(rovers).observe(layer, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
    }
    new MutationObserver(later).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'data-rd'] });
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(later);
      for (const s of [...(STACK[key] || []), ...(TOP[key] || []).flat()]) { const el = document.querySelector(s); if (el) ro.observe(el); }
    }
    addEventListener('resize', later);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
"""

FIT_CSS = """/* NSKO Lab demos: phone layout and contrast (scripts/v5_lab.py). Acts only when fit.js has set html[data-live]. */
[data-live] .fit-credits { color: #0B0B0D !important; background: #FFFFFF !important; border: 1px solid rgba(11, 11, 13, 0.14) !important; border-radius: 999px !important;
  padding: 4px 12px !important; text-decoration: underline !important; text-underline-offset: 3px; opacity: 1 !important; }
[data-live] .fit-chip { background: #FFFFFF !important; color: #0B0B0D !important; opacity: 1 !important; border-color: rgba(11, 11, 13, 0.14) !important; }
/* the product name in every demo's header (and loading screen) is a short label: never under 14px (it was 1.05rem,
   13.9px on a 390px phone in Circuit and Pulse) */
html[data-lab][data-live] .brand .name, html[data-lab][data-live] .loading .name { font-size: max(14px, 1.05rem); }
/* Build: Credits is a button now (keyboard users reach it): same look as before, with a clear focus ring */
html[data-lab="build"] .foot button.link { font: inherit; line-height: inherit; }
html[data-lab="build"] .foot button.link:focus-visible, html[data-lab="build"] .credits .close:focus-visible,
html[data-lab="build"] .credits dd a:focus-visible { outline: 2px solid #0B0B0D; outline-offset: 2px; }
/* Build: the licence notices file is a link in Credits (Obsidian, underlined) */
html[data-lab="build"][data-live] .credits dd a { color: #0B0B0D; text-decoration: underline; text-underline-offset: 3px;
  text-decoration-color: rgba(11, 11, 13, 0.5); overflow-wrap: anywhere; }
/* Factory: the Bottleneck tag drawn after the machine name */
html[data-lab="factory"][data-live] .lab.bn::before { font-size: max(14px, 0.875rem); color: #0B0B0D; }
/* Factory, wide screens: at 16px the line under the name ran under the prompt box, so it sits on its own row
   under the name. The clock (Simulated day 1, 07:30) sat across the foot of the taller Your line panel: it moves
   to the top right, level with the prompt, over the panel; on narrow landscape screens it stays at the foot and
   the panel stops short of it (and scrolls) */
@media (orientation: landscape) {
  html[data-lab="factory"][data-live] .brand { display: grid; grid-template-columns: auto auto; justify-content: start;
    align-items: center; column-gap: 0.8rem; row-gap: 2px; max-width: calc(50% - min(22rem, 26%) - 3rem); }
  html[data-lab="factory"][data-live] .brand .sub { grid-column: 2; margin-left: 0; white-space: normal; line-height: 1.3; }
}
@media (orientation: landscape) and (min-width: 900px) {
  html[data-lab="factory"][data-live] .clock { top: 2.4rem; bottom: auto; line-height: 1.25; }
  /* on shorter laptop screens (1024x768) the Your line panel ran off the bottom of the demo: it stops 1.5rem short
     and scrolls instead (at 1440x900 it still fits whole) */
  html[data-lab="factory"][data-live] .stats { max-height: calc(100% - 6.2rem - 1.5rem); overflow-y: auto;
    scrollbar-width: thin; scrollbar-color: #8C95A0 transparent; }
}
@media (orientation: landscape) and (max-width: 899.98px) {
  html[data-lab="factory"][data-live] .stats { max-height: calc(100% - 6.2rem - 1.9rem - 36px); overflow-y: auto;
    scrollbar-width: thin; scrollbar-color: #8C95A0 transparent; }
}
/* Breach: the example-run notice under the name */
html[data-lab="breach"][data-live] #label { font-size: 16px !important; }
/* Breach: the severity pills are 16px now; their column is as wide as the widest (Medium, about 80px), so every
   title starts at the same place and none runs under a pill */
html[data-lab="breach"][data-live] .fd { grid-template-columns: minmax(84px, max-content) minmax(0, 1fr); }
/* Breach, phones: the Before and After labels over the code (pseudo-element text, so readable.js cannot see it) */
html[data-lab="breach"][data-live] .cols pre::before { font-size: 14px !important; color: #1A1C20; }
/* Build: room names on the floor plan were white with a thin outline, unreadable on the light floor */
html[data-lab="build"][data-live] [id^="zone_"][id$="-label"] > div:first-child { color: #0B0B0D !important; background: #FFFFFF;
  text-shadow: none !important; padding: 2px 8px; border-radius: 6px; }
/* Factory, narrow phones: the two buttons wrap instead of running off the edge */
@media (max-width: 380px) {
  html[data-lab="factory"][data-live] .cta { flex-wrap: wrap; justify-content: center; }
  html[data-lab="factory"][data-live] .cta .btn { white-space: normal; }
}
/* Parts, phones: the page keeps to the screen width (the header row pushed it 26px wider at 360) */
@media (max-width: 820px), (max-aspect-ratio: 3/4) {
  html[data-lab="parts"][data-live] .app { grid-template-columns: minmax(0, 1fr); }
  html[data-lab="parts"][data-live] main, html[data-lab="parts"][data-live] aside { min-width: 0; }
}
@media (max-width: 400px) {
  html[data-lab="parts"][data-live] header { padding: 0 10px; gap: 6px; }
  html[data-lab="parts"][data-live] header .fit-credits { padding: 4px 8px !important; }
}
/* Parts, narrow phones (QA light r2): the name, the Saved example run label and Credits did not fit on one row, and
   Credits ran off the right edge. The header takes two rows: the N, the name and Credits on the first, the label on
   the second. The size readout sat under the See the model script button: it moves up, just above the button */
@media (max-width: 480px) {
  html[data-lab="parts"][data-live] .app { grid-template-rows: auto 46vh auto 44px; }
  html[data-lab="parts"][data-live] header { flex-wrap: wrap; row-gap: 6px; padding: 8px 12px; min-height: 56px; }
  html[data-lab="parts"][data-live] header #creditsBtn { order: 3; }
  html[data-lab="parts"][data-live] header::after { content: ''; order: 4; flex-basis: 100%; height: 0; }
  html[data-lab="parts"][data-live] header .chip { order: 5; }
  html[data-lab="parts"][data-live] .dims { bottom: 66px; left: 14px; right: 14px; }
}
/* Breach, narrow phones (QA light r2): two status columns broke each step name one word per line beside Waiting.
   Under 440px the four steps are one column, name and status on one line */
@media (max-width: 440px) {
  html[data-lab="breach"][data-live] .phases { grid-template-columns: minmax(0, 1fr); gap: 0.55rem; }
}
/* Factory, Scan and Robotics, phones (QA light r2): the first suggestion (A line that makes 3,000 battery packs a day)
   was wider than the demo and was cut at its edge. A suggestion is never wider than the demo: its words wrap inside
   the chip (the row still scrolls sideways to the next one) */
@media (orientation: portrait), (max-width: 600px) {
  html[data-lab="factory"][data-live] .chip, html[data-lab="scan"][data-live] .chip, html[data-lab="robotics"][data-live] .chip {
    max-width: calc(100vw - 2rem); white-space: normal; text-align: left; line-height: 1.3; }
}
/* Orbit: the mission log sat straight on the light moon surface; each line gets a solid backing */
html[data-lab="orbit"][data-live] .log .ln { grid-template-columns: auto 1fr; justify-self: start; width: fit-content; max-width: 100%;
  padding: 4px 10px; border-radius: 8px; background: rgba(255, 255, 255, 0.94); }
html[data-lab="orbit"][data-live] .log .ln b { color: #1A1C20; }
/* Orbit status bar on phones: each cell is as wide as its words, so 'Open, 150 min' stays inside its cell at 360px;
   the names are short labels at 14px on one line and every value is 16px ('0 / 6' was 14px) */
html[data-lab="orbit"][data-live] .status .st .v { font-size: 16px !important; }
/* Orbit, wide screens: 'Rover B' broke over two lines beside its status in the Team card */
html[data-lab="orbit"][data-live] .card-r .nm { white-space: nowrap; }
@media (orientation: portrait) {
  html[data-lab="orbit"][data-live] .status .st { flex: 1 1 auto; padding: 0.45rem 0.6rem; }
  html[data-lab="orbit"][data-live] .status .st .k { font-size: 14px !important; white-space: nowrap; }
  /* the rover cards keep the height of three lines from the start, so 'Driving to ice-water edge' never makes the
     card grow over the lowest targets during a run (fit.js lifts the map clear of the card's full height) */
  html[data-lab="orbit"][data-live] .card-r .stt { line-height: 1.3 !important; min-height: 3.9em; align-self: start; }
}
/* Orbit: a rover letter that would cover a target name moves beside it (fit.js), or hides while nothing is free */
html[data-lab="orbit"][data-live] .lbl.rover[data-fit-hide] { visibility: hidden; }
/* Orbit: the rover letters (A, B, C) were Shell on a clear background, straight on the light moon or the white rover
   body (3.3-4.1:1). Each sits on a solid Obsidian pill, in Spectral, like Scan's rack labels (a dark pill reads on
   the light moon and on the white rover body alike) */
html[data-lab="orbit"][data-live] .lbl.rover { background-color: #0B0B0D !important; color: #F0F0FA !important;
  padding: 1px 6px; border-radius: 6px; border: 1px solid rgba(240, 240, 250, 0.35); line-height: 1.3; }
/* Scan: the rack names (R1-R5) and the other scene labels sat in Steel straight on the grey point cloud (2.0-2.8:1).
   Each label sits on a solid white pill with a hairline (the light look), its name in Obsidian, the line under it in Graphite */
html[data-lab="scan"][data-live] .lab { background-color: #FFFFFF !important; color: #1A1C20 !important; padding: 3px 10px;
  border-radius: 8px; line-height: 1.35; border: 1px solid rgba(11, 11, 13, 0.14); }
html[data-lab="scan"][data-live] .lab b, html[data-lab="scan"][data-live] .lab.id b { color: #0B0B0D !important; font-weight: 700; }
/* Scan: the suggestion chips: solid white, Obsidian text, a hairline */
html[data-lab="scan"][data-live] .chip { background-color: #FFFFFF !important; color: #0B0B0D !important; border-color: rgba(11, 11, 13, 0.18) !important; }
html[data-lab="scan"][data-live] .chip:hover { color: #0B0B0D !important; border-color: #0B0B0D !important; }
/* Pulse: room for 14px chart labels; on phones the panel scrolls rather than squashing the charts */
html[data-lab="pulse"][data-live] #cTrend { min-height: 84px; }
@media (orientation: portrait) { html[data-lab="pulse"][data-live] .panel > * { flex-shrink: 0; } }
/* Land in a narrow panel (inside Vigie, or a phone): before and after tags each keep to their own half */
@media (max-width: 600px) {
  html[data-lab="land"][data-live] .tagb, html[data-lab="land"][data-live] .taga { max-width: calc(50% - 22px); white-space: normal;
    line-height: 1.3; border-radius: 12px; background: rgba(255, 255, 255, 0.94); }
  html[data-lab="land"][data-live] .scale { background: rgba(255, 255, 255, 0.94); }
  html[data-lab="land"][data-live] .prov { white-space: normal; max-width: 100%; }
  html[data-lab="land"][data-live] body.embed .warn { font-size: 16px; }
}
"""


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    shutil.copy2(R / 'site-src/v5/lab-readable.js', OUT / 'readable.js')
    shutil.copy2(R / 'site-src/v5/lab-readable.css', OUT / 'readable.css')
    shutil.copy2(R / 'site-src/v5/lab-light.css', OUT / 'light.css')
    (OUT / 'fit.js').write_text(FIT_JS)
    (OUT / 'fit.css').write_text(FIT_CSS)
    for key in KEYS:
        print(f'{key}: {copy_demo(key) / 1e6:.1f} MB')
    if '--previews' in sys.argv:
        previews()


if __name__ == '__main__':
    main()
