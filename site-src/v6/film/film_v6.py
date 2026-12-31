#!/usr/bin/env python3
"""NSKO Solutions v6 "street": the 20.000 s walkthrough film of the homepage (/index.html?capture=1; 600 frames, 30 fps).

  node capture_v6.js --probe     # first: measures the live page's section tops -> layout_v6.json (the cut below was
                                 # timed on the prototype; every desktop key after the drop follows its own section)

Stages (run in this order; `all` runs them all):
  plan      camera path -> WORK/plan.json (every frame: view, and its motion-blur samples (page clock, scrollY))
  capture   node capture_v6.js shoots the samples (desktop 1920x1080 @2x = 4K, phone 390x844 @3x) while this
            script composes each finished frame into WORK/frames/fFFFF.jpg and deletes the raw shots
  music     python3 music_v6.py (beat + sound effects + two-pass loudnorm) -> WORK/audio_final.wav
  encode    frames + audio -> OUT/nsko_site_v6_preview_4k.mp4 and _1080p.mp4 (one ffmpeg, split)
  verify    ffprobe frame count + colour tags, ebur128, contact sheet, 12-frame strips round every cut
  clean     delete WORK (frames are about 1 GB)
usage: python3 film_v6.py STAGE [--from F --to F] [--workers N]
Needs: node + playwright (Chromium), python3 with numpy/PIL/scipy, ffmpeg. No network.
"""
import json, math, os, shutil, subprocess, sys, time
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../../..'))
PUB = os.path.join(ROOT, 'public')
WORK = os.environ.get('V6FILM_WORK', '/var/tmp/nskofilms/work_site_v6')
OUT = os.environ.get('V6FILM_OUT', '/var/tmp/nskofilms/out/site_v6')
SHEET = os.environ.get('V6FILM_SHEET', os.path.join(WORK, 'film_sheet.jpg'))
FPS, NF = 30, 600
W4, H4 = 3840, 2160
BEAT = 60.0 / 140.0                 # 140 bpm, half-time feel
DROP = 3.0                          # the beat drops here (hero -> drop)
PT_OFF = 0.15                       # page clock = film clock + 0.15 s, so frame 0 already has the type rising
SHUTTER = 0.5                       # 180 degree shutter for motion blur on fast moves
# QA fix 2 (Dec 2026): the blur now grows with speed from the first visible pixel of travel (no on/off threshold)
BLUR_MIN, BLUR_PX = 1.5, 4.0        # under 1.5 device px of travel per shutter: one sample; then one per 4 px (2-16)

# the prototype's section tops (desktop 1920x1080), which the keys below were cut against; layout_v6.json (written by
# `node capture_v6.js --probe`) holds the real page's tops, and Y() moves each key with the section it sits in
OLD_TOPS = [('drop', 1080), ('room', 5184), ('work', 6446), ('storm', 8842), ('look', 9922), ('lab', 12352), ('start', 16198),
            ('end', 17000)]   # 'end': the last screen (bottom 17154), whatever sits above it
try:
    LAYOUT = json.load(open(os.path.join(HERE, 'layout_v6.json')))
except (OSError, ValueError):
    LAYOUT = None


def Y(y):
    if not LAYOUT:
        return y
    tops = LAYOUT['sections']
    name, old = OLD_TOPS[0]
    for n, t in OLD_TOPS:
        if y >= t:
            name, old = n, t
    return y + (tops.get(name, old) - old)


def bt(k):
    """time of beat k after the drop"""
    return DROP + k * BEAT


# ------------------------------------------------------------------ the cut
# keys: (time, scrollY, velocity px/s), joined by cubic Hermite curves (C1, eased; whips are fast eased moves).
# Page positions (desktop 1920x1080): drop pin 1080-4104, room 5184, work 6446 (tile titles 6992 / 7931),
# storm 8842, look 9922 (captions 10696 / 11143 / 12039), lab 12352, start 16198, footer 17442, bottom 17154.
WHIPS = {   # (whip starts, lands): the sound effects sit on each one's peak speed
    'hero_drop': (2.45, bt(0)), 'drop_room': (5.60, bt(7)), 'room_work': (7.72, bt(12)),
    'work_storm': (9.45, bt(16)), 'start_foot': (18.45, bt(38) + 0.004)}
STORM = (bt(16), bt(19))            # the swarm on screen (rotor bed)
START = bt(32)                      # cut to START on a bar line; the music stops for the beat before it
STOP = (bt(31), bt(32))
END_HIT = bt(38)                    # 19.286: the footer lockup has finished rising; logo sting
SHOTS = [
    dict(name='hero', view='desk', a=0.0, b=bt(0), keys=[
        (0.00, 0, 0), (2.45, 0, 0),
        (bt(0), 1080, 2400)]),         # whip slams into THE DROP's pin exactly on the beat drop
    dict(name='drop > room > work > storm', view='desk', a=bt(0), b=bt(19), keys=[
        (bt(0), 1080, 2400),           # pinned from here: the scroll now drives the break-apart (parts burst ~0.09 s on)
        (3.55, 1900, 800),
        (4.40, 2480, 640),             # four parts apart
        (5.60, 3420, 420),             # all five callouts drawn (p 0.77), still pushing in
        (bt(7), 5120, 350),            # whip into NO SUITS
        (7.72, 5590, 160),
        (bt(12), 6720, 700),           # whip into FOUR WAYS IN: row one titles and prices
        (9.45, 7530, 450),             # row two titles and prices
        (bt(16), 8842, 120),           # whip into the storm
        (bt(19), 8995, 100)]),
    dict(name='field: medicine + case', view='desk', a=bt(19), b=bt(22), keys=[
        (bt(19), 10236, 90), (bt(22), 10330, 60)]),    # both figure titles and captions in frame
    dict(name='field: flown through the headset', view='desk', a=bt(22), b=bt(24), keys=[
        (bt(22), 11160, 300), (bt(24), 11330, 80)]),
    dict(name='lab strip: three cards, each held', view='desk', a=bt(24), b=bt(28), keys='LAB'),
    dict(name='phone', view='phone', a=bt(28), b=START, keys=[
        (bt(28), 0, 60), (bt(28) + 0.35, 50, 180), (bt(28) + 0.68, 844, 225), (bt(28) + 1.63, 2320, 330),
        (START, 2340, 90)]),
    dict(name='start > footer', view='desk', a=START, b=20.0, keys=[
        (START, 16124, 70), (18.45, 16230, 70),      # START: ticker under the nav, headline, button, steps
        (END_HIT, 17080, 260),                       # glide down; the footer lockup rises into place on the hit
        (20.0, 17154, 0)]),                          # settle on the page's last screen
]
PHONE_SHOT = next(s for s in SHOTS if s['view'] == 'phone')
DROP_SHOT = SHOTS[1]
SECTIONS = [  # for the report and the cut strips: (time, label)
    (0.0, 'Hero: COMPLEX MADE REAL. intro'), (2.45, 'whip to THE DROP'), (bt(0), 'THE DROP: break-apart scrub (beat drop)'),
    (5.60, 'whip to NO SUITS'), (bt(7), 'NO SUITS manifesto'), (7.72, 'whip to WHAT WE BUILD'), (bt(12), 'FOUR WAYS IN tiles + loops'),
    (9.45, 'whip to THE FIELD'), (bt(16), 'A Storm of them.'), (bt(19), 'cut: Medicine, where roads end. / One case.'),
    (bt(22), 'cut: Flown through the headset.'), (bt(24), 'cut: THE NSKO LAB strip, three held cards'), (bt(28), 'cut: phone 390 px'),
    (START, 'cut: START, BRING US THE HARD Problem.'), (18.45, 'glide to the footer lockup'), (END_HIT, 'logo hit, settle'), (20.0, 'end')]
CUTS = [bt(0), bt(7), bt(12), bt(16), bt(19), bt(22), bt(24), bt(28), START]


def lab_keys(a, b):
    """The Lab strip moves in steps (home.js: each card position holds for 40 % of its step). Three holds of about
    0.36 s on cards 2, 3 and 4, with quick eased moves between them; inside a hold the page drifts a little but the
    strip stays still."""
    vh = 1080
    if LAYOUT and LAYOUT.get('lab'):
        L = LAYOUT['lab']; st, en, k = L['start'], L['end'], max(1, L['steps'])
    else:                                                    # prototype estimate (10 cards of 420 px + gaps)
        st, en, k = 12352, 12352 + 2830, 6
    span = (en - st - 0.24 * vh) / k                         # scroll per step
    hold = 0.4 * span
    yc = lambda j: st + 0.12 * vh + j * span                 # the middle of the hold on step j
    d = hold * 0.5                                           # drift inside a hold (stays inside it)
    T = (b - a); th = T * 0.21; tm = (T - 3 * th) / 2
    t1, t2, t3 = a, a + th + tm, a + 2 * (th + tm)
    vd = d / th
    return [(t1, yc(1) - d / 2, vd), (t1 + th, yc(1) + d / 2, vd), (t2, yc(2) - d / 2, vd), (t2 + th, yc(2) + d / 2, vd),
            (t3, yc(3) - d / 2, vd), (b, yc(3) + d / 2, vd)]


for _s in SHOTS:   # desktop keys follow their own section on the real page; the Lab strip gets its held steps
    if _s['keys'] == 'LAB':
        _s['keys'] = lab_keys(_s['a'], _s['b'])
    elif _s['view'] == 'desk':
        _s['keys'] = [(t, Y(y), v) for (t, y, v) in _s['keys']]


def herm(keys, t):
    if t <= keys[0][0]:
        return float(keys[0][1])
    for (t0, y0, v0), (t1, y1, v1) in zip(keys, keys[1:]):
        if t <= t1:
            h = t1 - t0; s = (t - t0) / h
            return ((2 * s**3 - 3 * s**2 + 1) * y0 + (s**3 - 2 * s**2 + s) * h * v0
                    + (-2 * s**3 + 3 * s**2) * y1 + (s**3 - s**2) * h * v1)
    return float(keys[-1][1])


def shot_at(t):
    for s in SHOTS:
        if s['a'] <= t < s['b']:
            return s
    return SHOTS[-1]


def cam(t):
    """scrollY at film time t (inside its own shot)"""
    return herm(shot_at(t)['keys'], t)


STORM_Y = Y(8842)                   # page y of the storm section (desktop)
PINS = {'desk': [(1080 - 0.5, 4104 - 40)], 'phone': [(844 - 0.5, 2785 - 40)]}   # break-apart pins (page holds still)


def screen_motion(view, y):
    """how much of a scroll step shows up as on-screen motion (a pinned section barely moves)"""
    return 0.0 if any(a < y < b for a, b in PINS[view]) else 1.0


def make_plan():
    frames = []
    for f in range(NF):
        t = f / FPS
        s = shot_at(t)
        lo, hi = s['a'], s['b'] - 1e-4
        dt = 1e-3
        v = (herm(s['keys'], min(hi, t + dt)) - herm(s['keys'], max(lo, t - dt))) / (2 * dt)
        dpr = 2.0 if s['view'] == 'desk' else 3.0 * 0.85
        v *= screen_motion(s['view'], herm(s['keys'], t))
        # landing a whip on the storm clip: a short shutter there, or the swarm's small dark drones smear into boxes
        sh = SHUTTER * (0.2 if s['view'] == 'desk' and STORM_Y - 760 < herm(s['keys'], t) < STORM_Y + 200 else 1.0)
        disp = abs(v) * dpr * sh / FPS                  # device px moved while the shutter is open
        n = 1 if disp < BLUR_MIN else int(min(16, max(2, math.ceil(disp / BLUR_PX))))
        samples = []
        for k in range(n):
            ts = t if n == 1 else t + ((k + 0.5) / n - 0.5) * sh / FPS
            ts = min(hi, max(lo, ts))
            samples.append([round(ts + PT_OFF, 5), int(round(herm(s['keys'], ts)))])
        frames.append(dict(f=f, t=round(t, 5), vt=round(t + PT_OFF, 5), view=s['view'], shot=s['name'], s=samples))
    os.makedirs(WORK, exist_ok=True)
    with open(os.path.join(WORK, 'plan.json'), 'w') as fh:
        json.dump(dict(fps=FPS, frames=frames), fh)
    tot = sum(len(fr['s']) for fr in frames)
    print(f'plan: {NF} frames, {tot} samples, {sum(1 for fr in frames if len(fr["s"]) > 1)} motion-blurred frames')
    return frames


# ------------------------------------------------------------------ phone composite
PHONE = {}
POWDER = (182, 223, 245)
LABEL = (154, 157, 163)
MONO = os.path.join(PUB, 'fonts/JetBrainsMono-500.woff2')
ANTON = os.path.join(PUB, 'fonts/v6/Anton-Regular.woff2')
SW, SH = 1170, 2532                 # phone screenshot (390x844 @3x)
BEZ, PAD, R_OUT = 30, 14, 168


def eo3(x):
    x = min(1.0, max(0.0, x)); return 1 - (1 - x) ** 3


def phone_assets():
    if PHONE:
        return PHONE
    # background: board-formed concrete (site texture), one hard light pool from above, deep falloff
    bg = Image.open(os.path.join(PUB, 'media/v6/concrete-dark.webp')).convert('RGB')
    sc = max(W4 / bg.width, H4 / bg.height)
    bg = bg.resize((math.ceil(bg.width * sc), math.ceil(bg.height * sc)), Image.LANCZOS)
    bg = bg.crop(((bg.width - W4) // 2, (bg.height - H4) // 2, (bg.width - W4) // 2 + W4, (bg.height - H4) // 2 + H4))
    a = np.asarray(bg).astype(np.float32)
    yy, xx = np.mgrid[0:H4, 0:W4].astype(np.float32)
    pool = np.exp(-(((xx - W4 / 2) / 1500) ** 2 + ((yy - 760) / 1050) ** 2))
    light = 0.15 + 0.78 * pool
    base = np.array([10, 10, 11], np.float32)
    a = base + (a - 0) * light[..., None] * 0.9
    PHONE['bg'] = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    # outline type behind the phone (the hero motif): two lines, powder hairlines, drifting apart
    font = ImageFont.truetype(ANTON, 900)
    for i, word in enumerate(['COMPLEX', 'MADE REAL.']):
        bb = font.getbbox(word)
        w, h = bb[2] - bb[0] + 40, bb[3] - bb[1] + 40
        fill = Image.new('L', (w, h), 0); ImageDraw.Draw(fill).text((20 - bb[0], 20 - bb[1]), word, font=font, fill=255)
        stroke = Image.new('L', (w, h), 0)
        ImageDraw.Draw(stroke).text((20 - bb[0], 20 - bb[1]), word, font=font, fill=255, stroke_width=3, stroke_fill=255)
        ring = np.clip(np.asarray(stroke, np.int16) - np.asarray(fill, np.int16), 0, 255)
        PHONE[f'ol{i}'] = Image.fromarray(ring.astype(np.uint8))
    # phone body, drawn at 2x and reduced (anti-aliased), generic: rounded slab, thin bezel, side keys, no marks
    Wp, Hp = SW + 2 * BEZ + 2 * PAD, SH + 2 * BEZ + 2 * PAD
    S = 2
    body = Image.new('RGBA', (Wp * S, Hp * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(body)
    for (x0, y0, x1, y1) in [(Wp - PAD - 4, 600, Wp - PAD + 9, 860), (PAD - 9, 520, PAD + 4, 680), (PAD - 9, 720, PAD + 4, 880)]:
        d.rounded_rectangle([x0 * S, y0 * S, x1 * S, y1 * S], radius=5 * S, fill=(28, 29, 33, 255))
    d.rounded_rectangle([PAD * S, PAD * S, (Wp - PAD) * S, (Hp - PAD) * S], radius=R_OUT * S, fill=(12, 12, 14, 255),
                        outline=(66, 68, 76, 255), width=4 * S)
    d.rounded_rectangle([(PAD + 9) * S, (PAD + 9) * S, (Wp - PAD - 9) * S, (Hp - PAD - 9) * S], radius=(R_OUT - 9) * S,
                        outline=(24, 25, 28, 255), width=2 * S)
    body = body.resize((Wp, Hp), Image.LANCZOS)
    mask = Image.new('L', (SW * S, SH * S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, SW * S - 1, SH * S - 1], radius=(R_OUT - BEZ) * S, fill=255)
    PHONE['mask'] = mask.resize((SW, SH), Image.LANCZOS)
    # shadow: one light from above, so the shadow falls below
    M = 260
    full = Image.new('RGBA', (Wp + 2 * M, Hp + 2 * M), (0, 0, 0, 0))
    sh = Image.new('L', full.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle([M + 30, M + 90, M + Wp - 30, M + Hp + 40], radius=R_OUT, fill=200)
    sh = sh.filter(ImageFilter.GaussianBlur(70))
    full.paste((0, 0, 0, 255), (0, 0), sh)
    full.alpha_composite(body, (M, M))
    PHONE['full'] = full
    PHONE['scr_xy'] = (M + PAD + BEZ, M + PAD + BEZ)
    PHONE['mono'] = ImageFont.truetype(MONO, 40)
    return PHONE


TRACK = 6.4                         # 0.16 em letterspacing at 40 px


def mono_width(text, font):
    return sum(font.getlength(ch) + TRACK for ch in text) - TRACK


def draw_mono(d, xy, text, font, fill):
    x, y = xy
    for ch in text:
        d.text((x, y), ch, font=font, fill=fill)
        x += font.getlength(ch) + TRACK
    return x


PHONE_TAGS = [  # (start offset into the phone shot, text, x, y, right-aligned, bullet)
    (0.08, 'NSKO SOLUTIONS / PHONE', 170, 150, False, True),
    (0.27, 'VIEWPORT 390 PX', 170, 1972, False, False),
    (0.41, 'NSKOSOLUTIONS.CO.UK', 3670, 1972, True, False),
]


def phone_tag_times():
    a = PHONE_SHOT['a']
    return [a + o for (o, *_r) in PHONE_TAGS]


PH_K = (0.78, 0.92)                 # phone scale: 25.5 % of the frame width, then 30 %
PH_CY = (1080.0, 975.0)             # body centre y: centred, then risen (screen top 66 CSS px above the frame)
PH_PUSH = (0.30, 0.86)              # push-in over this part of the phone shot


def eio_py(x):
    x = min(1.0, max(0.0, x)); return 4 * x ** 3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2


def compose_phone(screen, t):
    P = phone_assets()
    s = PHONE_SHOT
    u = (t - s['a']) / (s['b'] - s['a'])
    img = P['bg'].copy()
    # outline type, drifting: line one to the left, line two to the right (40 px/s at 4K)
    dx = (t - s['a']) * 40
    for i, (y, x0, dirn) in enumerate([(250, -300, -1), (1150, -900, 1)]):
        ol = P[f'ol{i}']
        x = int(round(x0 + dirn * dx))
        col = Image.new('RGB', ol.size, POWDER)
        img.paste(col, (x, y), ol.point(lambda v: int(v * 0.34)))
    # the phone: whole phone for the hero, then a push-in to a close-up (30 % of the frame width) for the drop; the
    # phone rises as it grows, so the top of the screen (nav) leaves the frame and the concept chip stays in it
    full = P['full'].copy()
    sx, sy = P['scr_xy']
    full.paste(screen, (sx, sy), P['mask'])
    e = eio_py((u - PH_PUSH[0]) / (PH_PUSH[1] - PH_PUSH[0]))
    k = PH_K[0] + (PH_K[1] - PH_K[0]) * e
    cy = PH_CY[0] + (PH_CY[1] - PH_CY[0]) * e           # body centre (the full image is the body plus an even margin)
    fw, fh = round(full.width * k), round(full.height * k)
    full = full.resize((fw, fh), Image.LANCZOS)
    img.paste(full, (round(W4 / 2 - fw / 2), round(cy - fh / 2)), full)
    # mono tags, typed on like the site's hero tags (38 characters a second)
    d = ImageDraw.Draw(img)
    for (o, text, x, y, right, bullet) in PHONE_TAGS:
        n = max(0, min(len(text), int((t - s['a'] - o) * 38)))
        if n == 0:
            continue
        shown = text[:n] + ('_' if n < len(text) else '')
        xx = x - mono_width(text, P['mono']) if right else x      # right-aligned tags type on from a fixed left edge
        if bullet:
            d.rectangle([xx, y + 9, xx + 20, y + 29], fill=POWDER); xx += 44
        draw_mono(d, (xx, y), shown, P['mono'], LABEL)
    return img


def compose(fr, raw, frames_dir):
    f = fr['f']; n = len(fr['s']); tag = 'p' if fr['view'] == 'phone' else 'd'
    paths = [os.path.join(raw, f'{tag}{f:04d}_{k:02d}.jpg') for k in range(n)]
    out = os.path.join(frames_dir, f'f{f:04d}.jpg')
    if fr['view'] == 'desk' and n == 1:
        shutil.move(paths[0], out)
        return
    wts = np.sin(np.pi * (np.arange(n) + 0.5) / n) if n > 2 else np.ones(n)
    wts = wts / wts.sum()
    acc = None
    for p, w in zip(paths, wts):
        a = np.asarray(Image.open(p).convert('RGB'), dtype=np.float32) * w
        acc = a if acc is None else acc + a
    img = Image.fromarray(np.clip(acc + 0.5, 0, 255).astype(np.uint8))
    if fr['view'] == 'phone':
        img = compose_phone(img, fr['t'])
    img.save(out, quality=95)
    for p in paths:
        os.remove(p)


def capture(f0=0, f1=NF - 1, workers=3):
    plan = json.load(open(os.path.join(WORK, 'plan.json')))
    raw = os.path.join(WORK, 'raw'); frames_dir = os.path.join(WORK, 'frames')
    os.makedirs(raw, exist_ok=True); os.makedirs(frames_dir, exist_ok=True)
    for fn in os.listdir(raw):
        os.remove(os.path.join(raw, fn))
    t0 = time.time()
    proc = subprocess.Popen(['node', os.path.join(HERE, 'capture_v6.js'), os.path.join(WORK, 'plan.json'), raw,
                             '--from', str(f0), '--to', str(f1), '--workers', str(workers)])
    todo = [fr for fr in plan['frames'] if f0 <= fr['f'] <= f1]
    pending = {fr['f']: fr for fr in todo}
    while pending:
        done_any = False
        for f in sorted(pending):
            ok = os.path.join(raw, f'{f:04d}.ok')
            if os.path.exists(ok):
                compose(pending.pop(f), raw, frames_dir); os.remove(ok); done_any = True
        if not done_any:
            if proc.poll() is not None and not any(os.path.exists(os.path.join(raw, f'{f:04d}.ok')) for f in pending):
                raise SystemExit(f'capture stopped with {len(pending)} frames missing (exit {proc.returncode})')
            time.sleep(0.25)
        left = len(pending)
        if done_any and left % 50 == 0:
            print(f'  {len(todo) - left}/{len(todo)} frames, {time.time() - t0:.0f} s', flush=True)
    proc.wait()
    print(f'capture+compose {len(todo)} frames in {time.time() - t0:.0f} s')


# ------------------------------------------------------------------ encode
def encode():
    os.makedirs(OUT, exist_ok=True)
    frames_dir = os.path.join(WORK, 'frames')
    audio = os.path.join(WORK, 'audio_final.wav')
    o4 = os.path.join(OUT, 'nsko_site_v6_preview_4k.mp4'); o1 = os.path.join(OUT, 'nsko_site_v6_preview_1080p.mp4')
    col = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']
    sc = 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709'
    cmd = ['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-stats',
           '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W4}x{H4}', '-framerate', str(FPS), '-i', '-', '-i', audio,
           '-filter_complex', f'[0:v]split=2[a][b];[a]{sc},format=yuv420p[v4];[b]scale=1920:1080:flags=lanczos,{sc},format=yuv420p[v1]',
           '-map', '[v4]', '-map', '1:a', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
           *col, '-c:a', 'aac', '-b:a', '256k', '-cutoff', '18000', '-ar', '48000', '-movflags', '+faststart', '-frames:v', str(NF), '-t', '20', o4,
           '-map', '[v1]', '-map', '1:a', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p',
           *col, '-c:a', 'aac', '-b:a', '256k', '-cutoff', '18000', '-ar', '48000', '-movflags', '+faststart', '-frames:v', str(NF), '-t', '20', o1]
    t0 = time.time()
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in range(NF):
        im = Image.open(os.path.join(frames_dir, f'f{f:04d}.jpg')).convert('RGB')
        assert im.size == (W4, H4), (f, im.size)
        p.stdin.write(im.tobytes())
    p.stdin.close(); p.wait()
    if p.returncode:
        raise SystemExit('ffmpeg failed')
    print(f'encode {time.time() - t0:.0f} s')


# ------------------------------------------------------------------ verify
def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)


def verify():
    o4 = os.path.join(OUT, 'nsko_site_v6_preview_4k.mp4'); o1 = os.path.join(OUT, 'nsko_site_v6_preview_1080p.mp4')
    for o in (o4, o1):
        r = run(['ffprobe', '-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries',
                 'stream=codec_name,profile,width,height,pix_fmt,r_frame_rate,nb_read_frames,color_range,color_space,color_transfer,color_primaries,duration',
                 '-show_entries', 'format=duration,size,bit_rate', '-of', 'json', o])
        j = json.loads(r.stdout)
        a = json.loads(run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name,sample_rate,channels,bit_rate,duration', '-of', 'json', o]).stdout)
        print(os.path.basename(o), json.dumps(j['streams'][0]), json.dumps(j['format']), json.dumps(a['streams'][0]))
        e = run(['ffmpeg', '-hide_banner', '-nostats', '-i', o, '-map', '0:a', '-af', 'ebur128=peak=true', '-f', 'null', '-'])
        tail = e.stderr[e.stderr.rfind('Summary:'):]
        print(' '.join(tail.split()))
    # contact sheet of the 1080p file
    run(['ffmpeg', '-y', '-v', 'error', '-i', o1, '-vf', 'fps=2,scale=320:-1,tile=5x8', '-frames:v', '1', '-q:v', '3', SHEET])
    print('sheet', SHEET)
    # 12-frame strips round every cut, from the 1080p file
    strip_dir = os.path.dirname(SHEET)
    rows = []
    for c in CUTS:
        fc = math.ceil(c * FPS - 1e-6)
        rows.append(list(range(fc - 6, fc + 6)))
    allf = sorted({f for r in rows for f in r if 0 <= f < NF})
    sel = '+'.join(f'eq(n\\,{f})' for f in allf)
    tmp = os.path.join(strip_dir, '_strip')
    os.makedirs(tmp, exist_ok=True)
    run(['ffmpeg', '-y', '-v', 'error', '-i', o1, '-vf', f"select='{sel}',scale=320:-1", '-vsync', '0', os.path.join(tmp, 's%03d.jpg')])
    files = sorted(os.listdir(tmp))
    fmap = dict(zip(allf, files))
    sheet = Image.new('RGB', (12 * 320, len(rows) * (180 + 22)), (255, 255, 255))
    d = ImageDraw.Draw(sheet)
    for ri, r in enumerate(rows):
        d.text((4, ri * 202 + 4), f'cut {CUTS[ri]:.3f} s  frames {r[0]}-{r[-1]} (cut before frame {r[6]})', fill=(0, 0, 0))
        for ci, f in enumerate(r):
            if f in fmap:
                sheet.paste(Image.open(os.path.join(tmp, fmap[f])), (ci * 320, ri * 202 + 22))
    sp = os.path.join(strip_dir, 'film_cut_strips.jpg')
    sheet.save(sp, quality=85)
    shutil.rmtree(tmp)
    print('strips', sp)
    for o in (o4, o1):
        print(os.path.basename(o), os.path.getsize(o), 'bytes')


if __name__ == '__main__':
    st = sys.argv[1] if len(sys.argv) > 1 else 'all'
    def arg(k, d):
        return int(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
    if st in ('plan', 'all'):
        make_plan()
    if st in ('capture', 'all'):
        capture(arg('--from', 0), arg('--to', NF - 1), arg('--workers', 3))
    if st in ('music', 'all'):
        subprocess.run([sys.executable, os.path.join(HERE, 'music_v6.py')], check=True)
    if st in ('encode', 'all'):
        encode()
    if st in ('verify', 'all'):
        verify()
    if st == 'clean':
        shutil.rmtree(WORK, ignore_errors=True)
