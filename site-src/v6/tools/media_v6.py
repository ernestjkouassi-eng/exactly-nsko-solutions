#!/usr/bin/env python3
"""NSKO v6 "street" media builder.

Inputs: NSKO-owned drone concept renders and clips in /var/tmp/nskofilms/out/concepts/drone_ad/ (approved drone
ad, 30 Dec 2026). Output: public/media/v6/ (web sizes) and public/media/v6/v6media.json (geometry the page uses).

  python3 site-src/v6/tools/media_v6.py            # everything
  python3 site-src/v6/tools/media_v6.py hero drop  # only some steps

Steps
  hero   S1 macro: drone cut out of its backdrop (alpha WebP) + its silhouette as SVG paths (the contour piping)
  drop   S2 exploded: the four parts as separate alpha WebPs + offsets, so the page can break the drone apart
         (same method as films/edit/drone_ai/drone_ad30_edit.py s2_assets: polynomial backdrop fit, parts =
         connected components sorted top to bottom)
  field  S4 pilot (product demo only), S5 medical delivery, V1 case lift-off (ping-pong loop), V2 storm swarm loop
  tiles  the four service tiles' window loops, cut from the NSKO Lab demo films (1080p product renders, simulation;
         cropped clear of the films' own captions, ping-pong loop)
  tex    raw concrete texture (procedural, seeded) and a film-grain tile
No randomness without a fixed seed: re-running gives the same files.
"""
import json, os, subprocess, sys
import numpy as np
import cv2
from PIL import Image

SRC = '/var/tmp/nskofilms/out/concepts/drone_ad/gen/'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/media/v6/')
OUT = os.path.normpath(OUT) + '/'
GEO = OUT + 'v6media.json'


def load_geo():
    return json.load(open(GEO)) if os.path.exists(GEO) else {}


def save_geo(g):
    json.dump(g, open(GEO, 'w'), indent=1)


def rgb(path):
    return np.array(Image.open(path).convert('RGB'))


def save_webp(arr, path, q=80, alpha_q=90):
    im = Image.fromarray(arr)
    im.save(path, 'WEBP', quality=q, method=6, alpha_quality=alpha_q)
    return os.path.getsize(path)


def fit_backdrop(img, thr=12.0):
    """robust low-order polynomial fit of a vignetted studio backdrop. Returns (lab distance map, backdrop RGB)."""
    hh, ww = img.shape[:2]
    f = 4
    sm = cv2.resize(img, (ww // f, hh // f), interpolation=cv2.INTER_AREA)

    def terms(h_, w_):
        yy, xx = np.mgrid[0:h_, 0:w_].astype(np.float32)
        X = (xx / w_ - 0.5) * 2
        Y = (yy / h_ - 0.5) * 2
        return np.stack([np.ones_like(X), X, Y, X * X, Y * Y, X * Y, X ** 3, Y ** 3, X * X * Y, X * Y * Y,
                         X ** 4, Y ** 4, X * X * Y * Y], -1)
    Ts = terms(*sm.shape[:2]).reshape(-1, 13)
    lab_s = cv2.cvtColor(sm, cv2.COLOR_RGB2LAB).astype(np.float32).reshape(-1, 3)
    rgb_s = sm.astype(np.float32).reshape(-1, 3)
    keep = np.ones(len(Ts), bool)
    wgt = np.array([1.0, 1.6, 1.6], np.float32)
    for _ in range(5):
        cl, *_ = np.linalg.lstsq(Ts[keep], lab_s[keep], rcond=None)
        d = np.linalg.norm((lab_s - Ts @ cl) * wgt, axis=1)
        keep = d < thr
    cr, *_ = np.linalg.lstsq(Ts[keep], rgb_s[keep], rcond=None)
    Tf = terms(hh, ww)
    lab = cv2.cvtColor(img, cv2.COLOR_RGB2LAB).astype(np.float32)
    dfull = np.linalg.norm((lab - Tf @ cl) * wgt, axis=2)
    bg = np.clip(Tf @ cr, 0, 255).astype(np.float32)
    return dfull, bg


def neutralise(img, keep_lo=16.0, keep_hi=30.0, k=0.18, lift=1.0):
    """pull the navy cast out of the matte-black drone (stealth black, not blue); keep strong colour (the powder
    sensor eye) as it is."""
    lab = cv2.cvtColor(img, cv2.COLOR_RGB2LAB).astype(np.float32)
    a = lab[..., 1] - 128.0
    b = lab[..., 2] - 128.0
    c = np.sqrt(a * a + b * b)
    s = np.clip((c - keep_lo) / (keep_hi - keep_lo), 0, 1)
    s = s * s * (3 - 2 * s)
    fac = k + (1 - k) * s
    lab[..., 1] = 128 + a * fac
    lab[..., 2] = 128 + b * fac
    lab[..., 0] = np.clip(lab[..., 0] * lift, 0, 255)
    return cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)


def solid_mask(m, close=5, open_=5, min_area=20000):
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((close, close), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((open_, open_), np.uint8))
    n, lb, st, cen = cv2.connectedComponentsWithStats(m, 8)
    comps = [i for i in range(1, n) if st[i, 4] > min_area]
    return n, lb, st, cen, comps


def contour_path(mask, scale=1.0, eps=1.2, dx=0.0, dy=0.0):
    """largest outer contour of a mask as a smooth closed SVG path (quadratic curves through edge midpoints)."""
    cs, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cs, key=cv2.contourArea)
    c = cv2.approxPolyDP(c, eps, True)[:, 0, :].astype(np.float64)
    c = (c + [dx, dy]) * scale
    n = len(c)
    mid = (c + np.roll(c, -1, 0)) / 2
    p = [f'M{mid[-1][0]:.1f} {mid[-1][1]:.1f}']
    for i in range(n):
        p.append(f'Q{c[i][0]:.1f} {c[i][1]:.1f} {mid[i][0]:.1f} {mid[i][1]:.1f}')
    return ''.join(p) + 'Z'


def open_path(pts, scale=1.0):
    pts = np.asarray(pts, np.float64) * scale
    s = f'M{pts[0][0]:.1f} {pts[0][1]:.1f}'
    for i in range(1, len(pts) - 1):
        m = (pts[i] + pts[i + 1]) / 2
        s += f'Q{pts[i][0]:.1f} {pts[i][1]:.1f} {m[0]:.1f} {m[1]:.1f}'
    s += f'L{pts[-1][0]:.1f} {pts[-1][1]:.1f}'
    return s


# --------------------------------------------------------------------------------------------- hero (S1)
def hero():
    # S1_macro_brand.png = S1_macro.png (same pixels, same framing) darkened to matte black through a blotchy mask
    # (patches on the hump and the lower body) plus the tone-on-tone "NSKO" wing print. Here: the clean render,
    # one even matte-black curve measured off the branded file, and the wing print taken from the branded file.
    raw = rgb(SRC + 'S1_macro.png')                     # 2720 x 1530, drone on a purple studio backdrop
    brand = rgb(SRC + 'S1_macro_brand.png')
    hh, ww = raw.shape[:2]
    # mask: the backdrop is a purple pool of light (chroma ~9-10) fading to near-black at the edges (L < 9); the
    # body is neutral (chroma ~3.5) and lit (L > 15). Expected backdrop chroma near any pixel = a wide max filter.
    labr = cv2.cvtColor(raw, cv2.COLOR_RGB2LAB).astype(np.float32)
    Lr = labr[..., 0] * 100 / 255
    cr = np.hypot(labr[..., 1] - 128, labr[..., 2] - 128)
    cb = cv2.GaussianBlur(cv2.dilate(cv2.GaussianBlur(cr, (0, 0), 2), np.ones((61, 61), np.uint8)), (0, 0), 15)
    crs = cv2.GaussianBlur(cr, (0, 0), 2.0)
    c1 = (crs < 6.0) & (Lr > 10.5)                        # lit, neutral body
    c2 = (crs < 6.0) & (cb > 7.0)                          # dark, neutral body inside the purple pool
    # c2 also catches the rim of the pool (chroma fading out): fit that circle and drop a band around it
    far = cv2.distanceTransform((~c1).astype(np.uint8), cv2.DIST_L2, 5) > 150
    ys, xs = np.nonzero(c2 & far)
    A_ = np.c_[2 * xs, 2 * ys, np.ones_like(xs)].astype(np.float64)
    sol, *_ = np.linalg.lstsq(A_, (xs.astype(np.float64) ** 2 + ys.astype(np.float64) ** 2), rcond=None)
    ccx, ccy = sol[0], sol[1]
    R = np.sqrt(sol[2] + ccx ** 2 + ccy ** 2)
    yy, xx = np.mgrid[0:hh, 0:ww]
    ring = np.abs(np.hypot(xx - ccx, yy - ccy) - R) < 90
    near1 = cv2.dilate(c1.astype(np.uint8), np.ones((31, 31), np.uint8)) > 0
    c2 &= ~(ring & ~near1)
    eye = (labr[..., 0] > 190) & (labr[..., 1] - 128 < -5)  # the powder sensor eye (bright, cyan)
    m = (c1 | c2 | (cv2.dilate(eye.astype(np.uint8), np.ones((25, 25), np.uint8)) > 0)).astype(np.uint8)
    n, lb, st, cen, comps = solid_mask(m, 9, 7, 40000)
    big = max(comps, key=lambda i: st[i, 4])
    cs, _ = cv2.findContours((lb == big).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    solid = np.zeros((hh, ww), np.uint8)
    cv2.drawContours(solid, cs, -1, 1, -1)
    # smooth the silhouette (the form is all long curves): close small notches, blur the hard mask, cut at half
    solid = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45)))
    solid = cv2.morphologyEx(solid, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    solid = (cv2.GaussianBlur(solid.astype(np.float32), (0, 0), 4.0) > 0.5).astype(np.uint8)
    # the far wing edge is dark on dark, so the classifier leaves slow bumps there: smooth the outline along its
    # length (Gaussian over arc position), then draw it back 4x supersampled for a clean product-cut edge
    cs, _ = cv2.findContours(solid, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cs, key=cv2.contourArea)[:, 0, :].astype(np.float64)
    sig = 22.0
    kx = np.arange(-int(3 * sig), int(3 * sig) + 1)
    kern = np.exp(-0.5 * (kx / sig) ** 2); kern /= kern.sum()
    pad_ = len(kx)
    cc = np.concatenate([c[-pad_:], c, c[:pad_]])
    cs_ = np.c_[np.convolve(cc[:, 0], kern, 'same'), np.convolve(cc[:, 1], kern, 'same')][pad_:-pad_]
    big4 = np.zeros((hh * 4, ww * 4), np.uint8)
    cv2.fillPoly(big4, [np.round(cs_ * 4 + 1.5).astype(np.int32)], 255, lineType=cv2.LINE_8)
    al = cv2.resize(big4, (ww, hh), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
    solid = (al > 0.5).astype(np.uint8)
    al = cv2.GaussianBlur(al, (0, 0), 0.6)
    x, y, w, h = cv2.boundingRect(solid)
    pad = 90                                               # room for the offset piping lines
    x0, y0, x1, y1 = max(0, x - pad), max(0, y - pad), min(ww, x + w + pad), min(hh, y + h + pad)
    lab = cv2.cvtColor(raw, cv2.COLOR_RGB2LAB).astype(np.float32)
    L1 = lab[..., 0]
    Lb = cv2.cvtColor(brand, cv2.COLOR_RGB2LAB).astype(np.float32)[..., 0]
    # matte-black curve: ratio brand/raw per raw lightness, where the branded darkening was applied
    darkened = (Lb < L1 * 0.85) & (L1 > 20) & (solid > 0)
    xs, rs = [], []
    for lo in range(10, 240, 10):
        sel = darkened & (L1 >= lo) & (L1 < lo + 10)
        if sel.sum() > 400:
            xs.append(lo + 5)
            rs.append(float(np.median(Lb[sel] / np.maximum(L1[sel], 1))))
    r = np.interp(L1, xs, rs)
    r = 1 - 0.82 * (1 - r)                                 # a touch lighter than the ad so the form reads on black
    lab[..., 0] = L1 * r
    # wing print: the branded file's letters, as a lift over the local surface
    px0, py0, px1, py1 = 1990, 740, 2300, 840
    sub = Lb[py0:py1, px0:px1]
    base = cv2.medianBlur(np.clip(sub, 0, 255).astype(np.uint8), 21).astype(np.float32)
    lift = np.clip(sub - base - 3.0, 0, None)
    lab[py0:py1, px0:px1, 0] += lift * 0.9
    body = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
    body = neutralise(body, k=0.10, lift=1.0)
    rgba = np.dstack([body, (np.clip(al, 0, 1) * 255).astype(np.uint8)])[y0:y1, x0:x1]
    cw, ch = rgba.shape[1], rgba.shape[0]
    sizes = {}
    for W in (2400, 1280):
        s = min(1.0, W / cw)
        r = cv2.resize(rgba, (round(cw * s), round(ch * s)), interpolation=cv2.INTER_AREA)
        sizes[W] = save_webp(r, OUT + f'hero-drone-{W}.webp', q=94, alpha_q=100)
    # piping: the silhouette, one line hugging it and one wider offset line (crop coordinates, full res)
    sm = solid[y0:y1, x0:x1]
    p_in = contour_path(sm, eps=1.4)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * 26 + 1, 2 * 26 + 1))
    p_mid = contour_path(cv2.dilate(sm, k), eps=1.6)
    k2 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * 70 + 1, 2 * 70 + 1))
    p_out = contour_path(cv2.dilate(sm, k2), eps=2.0)
    # the sensor eye position (brightest high-chroma blob) for a small powder ring
    labr = cv2.cvtColor(raw, cv2.COLOR_RGB2LAB).astype(np.float32)
    chroma = np.hypot(labr[..., 1] - 128, labr[..., 2] - 128)
    score = cv2.GaussianBlur((eye & (solid > 0)).astype(np.float32), (0, 0), 3)
    ey, ex = np.unravel_index(np.argmax(cv2.GaussianBlur(score, (0, 0), 3)), score.shape)
    g = load_geo()
    g['hero'] = dict(w=cw, h=ch, crop=[x0, y0, x1, y1], src=[ww, hh], right_cut=bool(x1 >= ww - 1),
                     eye=[int(ex - x0), int(ey - y0)], piping=[p_in, p_mid, p_out],
                     bytes={str(k_): v for k_, v in sizes.items()})
    save_geo(g)
    print('hero', cw, ch, sizes, 'eye', ex - x0, ey - y0, 'right cut', x1 >= ww - 1)


# --------------------------------------------------------------------------------------------- drop (S2)
S2_CALLOUTS = [  # from the approved ad (plate px at 2720 wide): layer, anchor, label
    (0, (1060, 330), 'Sealed matte shell'),
    (1, (1330, 625), 'Flight computer'),
    (2, (1050, 890), 'Enclosed lift'),
    (2, (1352, 828), 'Sealed payload bay'),
]


def drop():
    img = rgb(SRC + 'S2_exploded_brand.png')
    hh, ww = img.shape[:2]
    d, bg = fit_backdrop(img, 12.0)
    m = (d > 12.0).astype(np.uint8)
    n, lb, st, cen, comps = solid_mask(m, 5, 5, 20000)
    comps.sort(key=lambda i: cen[i][1])
    assert len(comps) == 4, f'expected 4 parts, got {len(comps)}'
    body = neutralise(img, k=0.16, lift=1.05)
    f = body.astype(np.float32) / 255.0
    body = (np.clip(f * 1.06 + 0.01, 0, 1) * 255).astype(np.uint8)
    S = 0.75                                               # web plate: 2040 x 1148
    layers = []
    for li, i in enumerate(comps):
        cs, _ = cv2.findContours((lb == i).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        solid = np.zeros((hh, ww), np.uint8)
        cv2.drawContours(solid, cs, -1, 1, -1)
        x, y, w_, h_ = cv2.boundingRect(solid)
        x0, y0, x1, y1 = max(0, x - 8), max(0, y - 8), min(ww, x + w_ + 8), min(hh, y + h_ + 8)
        al = cv2.GaussianBlur(cv2.erode(solid, np.ones((3, 3), np.uint8)).astype(np.float32), (0, 0), 1.1)
        rgba = np.dstack([body, (np.clip(al, 0, 1) * 255).astype(np.uint8)])[y0:y1, x0:x1]
        tw, th = round((x1 - x0) * S), round((y1 - y0) * S)   # size on the plate (what the page draws)
        size = save_webp(rgba, OUT + f'drop-part{li}.webp', q=92, alpha_q=100)   # file: full source resolution
        # bottom edge of the part in each column (plate px, every 4th plate px), used to tuck the inner parts
        # under the top shell while assembled
        sub = solid[y0:y1, x0:x1] > 0
        any_ = sub.any(0)
        bot = np.where(any_, sub.shape[0] - 1 - np.argmax(sub[::-1], 0), -1)
        cols = list(range(0, sub.shape[1], 4))
        edge = [[round((x0 + c) * S, 1), round((y0 + int(bot[c])) * S, 1) if bot[c] >= 0 else None] for c in cols]
        p_out = contour_path(sub.astype(np.uint8), scale=S, eps=1.5, dx=x0, dy=y0)
        layers.append(dict(src=f'drop-part{li}.webp', x=round(x0 * S, 2), y=round(y0 * S, 2), w=tw, h=th,
                           cy=round(float(cen[i][1]) * S, 2), cx=round(float(cen[i][0]) * S, 2), bytes=size,
                           edge=edge if li == 0 else None, outline=p_out))
        print('part', li, tw, th, size)
    call = [dict(layer=l, x=round(a[0] * S, 1), y=round(a[1] * S, 1), label=t) for l, a, t in S2_CALLOUTS]
    g = load_geo()
    g['drop'] = dict(w=round(ww * S), h=round(hh * S), layers=layers, callouts=call)
    save_geo(g)


# --------------------------------------------------------------------------------------------- field
def ff(*a):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *a], check=True)


def field():
    g = load_geo()
    out = {}
    # stills
    for key, src in (('pilot', 'S4_operator_brand.png'), ('aid', 'S5_aid_brand.png')):   # the case is shown as a film
        im = Image.open(SRC + src).convert('RGB')
        for W in (1600, 960):
            r = im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)
            p = OUT + f'{key}-{W}.webp'
            r.save(p, 'WEBP', quality=78 if W > 1000 else 76, method=6)
            out[f'{key}-{W}'] = os.path.getsize(p)
    # storm swarm: 4 s loop, H.264, no audio
    vf = 'scale={w}:-2:flags=lanczos,format=yuv420p'
    for W, crf in ((1600, 27), (960, 28)):
        p = OUT + f'storm-{W}.mp4'
        ff('-i', SRC + 'V2_storm_final.mp4', '-an', '-vf', vf.format(w=W), '-c:v', 'libx264', '-preset', 'slow',
           '-crf', str(crf), '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-g', '24', '-movflags', '+faststart', p)
        out[f'storm-{W}'] = os.path.getsize(p)
    ff('-ss', '0', '-i', SRC + 'V2_storm_final.mp4', '-frames:v', '1', '-vf', 'scale=1600:-2', OUT + 'storm-poster.png')
    Image.open(OUT + 'storm-poster.png').save(OUT + 'storm-poster.webp', 'WEBP', quality=76, method=6)
    os.remove(OUT + 'storm-poster.png')
    # case lift-off: forward then reversed (8 s seamless loop: lift and settle)
    for W, crf in ((1280, 25), (800, 27)):
        p = OUT + f'case-{W}.mp4'
        ff('-i', SRC + 'V1_liftoff_final.mp4', '-an', '-filter_complex',
           f'[0:v]scale={W}:-2:flags=lanczos,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0,format=yuv420p[v]',
           '-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', str(crf), '-profile:v', 'high',
           '-g', '24', '-movflags', '+faststart', p)
        out[f'case-{W}'] = os.path.getsize(p)
    ff('-i', SRC + 'V1_liftoff_final.mp4', '-frames:v', '1', '-vf', 'scale=1280:-2', OUT + 'case-poster.png')
    Image.open(OUT + 'case-poster.png').save(OUT + 'case-poster.webp', 'WEBP', quality=78, method=6)
    os.remove(OUT + 'case-poster.png')
    g['field'] = out
    save_geo(g)
    print(out)


# --------------------------------------------------------------------------------------------- service tiles
FILMS = '/var/tmp/nskofilms/out/films/'
TILE_CROPS = {   # (x0, y0, x1, y1) in the 1920x1080 film: clear of each film's caption and corner label
    'robotics': (200, 140, 1720, 995), 'parts': (160, 150, 1760, 1050),
    'breach': (240, 110, 1680, 920), 'orbit': (240, 110, 1680, 920)}


def tiles():
    g = load_geo()
    out = {}
    for key, (x0, y0, x1, y1) in TILE_CROPS.items():
        src = FILMS + f'lab_{key}_30_h.mp4'
        p = OUT + f'tile-{key}.mp4'
        crop = f'crop={x1 - x0}:{y1 - y0}:{x0}:{y0},scale=1280:720:flags=lanczos'
        # 7.5-11.5 s: the full product shot (a slow turntable), forward then reversed = seamless 8 s loop
        ff('-ss', '7.5', '-t', '4', '-i', src, '-an', '-filter_complex',
           f'[0:v]{crop},split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0,format=yuv420p[v]',
           '-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-profile:v', 'high',
           '-g', '24', '-movflags', '+faststart', p)
        ff('-ss', '7.5', '-i', src, '-frames:v', '1', '-vf', crop, OUT + f'tile-{key}.png')
        Image.open(OUT + f'tile-{key}.png').convert('RGB').save(OUT + f'tile-{key}.webp', 'WEBP', quality=80, method=6)
        os.remove(OUT + f'tile-{key}.png')
        out[key] = [os.path.getsize(p), os.path.getsize(OUT + f'tile-{key}.webp')]
    g['tiles'] = out
    save_geo(g)
    print('tiles', out)


# --------------------------------------------------------------------------------------------- textures
def fbm(h, w, rng, octaves=7, base=3):
    acc = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        s = base * 2 ** o
        n = rng.standard_normal((max(2, int(h / w * s) + 2), s + 2)).astype(np.float32)
        acc += amp * cv2.resize(n, (w, h), interpolation=cv2.INTER_CUBIC)
        tot += amp
        amp *= 0.55
    return acc / tot


def tex():
    rng = np.random.default_rng(6)
    H, W = 1100, 1800

    def nz(sx, sy):                                         # smooth noise with sx x sy cells
        n = rng.standard_normal((sy + 3, sx + 3)).astype(np.float32)
        r = cv2.resize(n, (W + int(W / sx) * 3, H + int(H / sy) * 3), interpolation=cv2.INTER_CUBIC)
        return r[:H, :W]

    def fb(base, oct_, pers=0.55, stretch=1.0):
        acc = np.zeros((H, W), np.float32)
        amp, tot = 1.0, 0.0
        for o in range(oct_):
            sx = int(base * 2 ** o)
            sy = max(2, int(base * 2 ** o * H / W * stretch))
            acc += amp * nz(sx, sy)
            tot += amp
            amp *= pers
        return acc / tot

    v = np.full((H, W), 0.70, np.float32)
    v += 0.055 * fb(2, 9, 0.62)                             # broad to fine tone variation
    # board-formed concrete: horizontal planks, each a slightly different tone, with a faint wood grain
    ph = 150
    for i, y in enumerate(range(0, H, ph)):
        v[y:y + ph] += float(rng.normal(0, 0.02))
        v[y:y + 2] -= 0.035
        v[y + 2:y + 4] += 0.012
    grain_w = fb(3, 6, 0.6, stretch=12.0)                   # long horizontal streaks
    v += 0.032 * grain_w
    # water marks: organic darker clouds with soft but defined edges
    st_ = fb(2, 6, 0.6)
    st_ = (st_ - st_.mean()) / st_.std()
    v -= 0.06 * np.clip((st_ - 0.3) / 0.7, 0, 1)
    # sand and fine aggregate
    sand = rng.gamma(2.0, 1.0, (H, W)).astype(np.float32)
    sand = (sand - sand.mean()) / sand.std()
    v += 0.03 * cv2.GaussianBlur(sand, (0, 0), 0.55)
    # air holes: many small irregular pits, softened
    pits = np.zeros((H, W), np.float32)
    for _ in range(1300):
        x, y = int(rng.integers(0, W)), int(rng.integers(0, H))
        r = float(np.clip(rng.gamma(1.2, 0.75), 0.4, 3.2))
        ax = (max(1, int(round(r))), max(1, int(round(r * rng.uniform(0.6, 1.0)))))
        cv2.ellipse(pits, (x, y), ax, float(rng.uniform(0, 180)), 0, 360, float(rng.uniform(0.5, 1.0)), -1, cv2.LINE_AA)
    for _ in range(12):
        x, y = int(rng.integers(0, W)), int(rng.integers(0, H))
        r = float(rng.uniform(3.5, 6.0))
        cv2.ellipse(pits, (x, y), (int(r), int(r * 0.7)), float(rng.uniform(0, 180)), 0, 360, 0.8, -1, cv2.LINE_AA)
    pits = cv2.GaussianBlur(pits, (0, 0), 0.7)
    v -= 0.13 * pits
    v += 0.025 * np.roll(np.roll(pits, 1, 0), 1, 1) * (pits < 0.05)   # thin lit lip on the lower edge of each hole
    v = np.clip(v, 0, 1)
    g8 = (v * 255).astype(np.uint8)
    rgbc = np.dstack([g8, g8, (np.clip(v * 1.012, 0, 1) * 255).astype(np.uint8)])
    Image.fromarray(rgbc).save(OUT + 'concrete.webp', 'WEBP', quality=80, method=6)
    # dark variant for black sections (same texture, crushed)
    dv = np.clip((v - 0.62) * 0.6 + 0.09, 0, 1)
    d8 = (dv * 255).astype(np.uint8)
    Image.fromarray(np.dstack([d8, d8, d8])).save(OUT + 'concrete-dark.webp', 'WEBP', quality=62, method=6)
    # grain tile: grey noise with alpha so it works on light and dark without blend modes
    gr = np.random.default_rng(11).standard_normal((240, 240)).astype(np.float32)
    gr = cv2.GaussianBlur(gr, (0, 0), 0.55)
    gr = gr / np.abs(gr).max()
    lum = (128 + 127 * np.sign(gr)).astype(np.uint8)
    a = (np.abs(gr) ** 0.9 * 255).astype(np.uint8)
    Image.fromarray(np.dstack([lum, lum, lum, a]), 'RGBA').save(OUT + 'grain.png', optimize=True)
    g = load_geo()
    g['tex'] = {k: os.path.getsize(OUT + k) for k in ('concrete.webp', 'concrete-dark.webp', 'grain.png')}
    save_geo(g)
    print(g['tex'])


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    steps = sys.argv[1:] or ['hero', 'drop', 'field', 'tiles', 'tex']
    for s in steps:
        globals()[s]()
