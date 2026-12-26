#!/usr/bin/env python3
"""Warehouse walk frames for the v5 home page (the scroll film).

Turns whatever walk frames the Blender queue has rendered so far into the web set, and writes a manifest
the page reads. Safe to re-run at any time: when all 480 frames exist, run it again and the site uses them all.

  python3 scripts/v5_frames.py              # convert new frames, refresh the manifest
  python3 scripts/v5_frames.py --force      # re-encode everything

In:   /var/tmp/nskofilms/frames/warehouse/walk_h/f_0001.png ... (1280x720, desktop)
      /var/tmp/nskofilms/frames/warehouse/walk_v/f_0001.png ... (720x1280, phone)
      /var/tmp/nskofilms/review/warehouse/*.png (one still per stop, used only while a stop is not rendered yet)
      the stop timing from films/blender/warehouse/walk_plan.json (copied into the manifest)
Out:  public/media/v5/walk_h/*.webp  (about 1280 wide, quality 72)
      public/media/v5/walk_v/*.webp  (about 720 wide; until real portrait frames exist, a centre crop of the desktop frame)
      public/media/v5/walk.json      (the manifest)

Missing frames are filled so the site always works:
  - a rendered frame is used as is;
  - a stop that has no rendered frame yet holds its review still over its whole arrive..leave range;
  - every other missing frame cross-fades between the nearest source before it and the nearest after it
    (the manifest stores [a, b, t]: draw file a, then file b on top at opacity t).
Files no longer referenced are deleted, so the web set never carries stale placeholders.
"""
import argparse, json, os, pathlib, sys
from PIL import Image

R = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path('/var/tmp/nskofilms/frames/warehouse')
STILLS = pathlib.Path('/var/tmp/nskofilms/review/warehouse')
PLAN = pathlib.Path('/home/user/nsko/nsko-solutions/films/blender/warehouse/walk_plan.json')
OUT = R / 'public/media/v5'
# a placeholder still per stop (the sharper 1280 version where one exists)
STOP_STILL = {1: 'stop_1_door.png', 2: 'hall_half_lights_still.png', 3: 'stop_3_vigie_still.png', 4: 'stop_4_lagune.png',
              5: 'stop_5_nightjar.png', 6: 'stop_6_lab_bench.png', 7: 'stop_7_lab_hall.png', 8: 'stop_8_table.png'}
DEFAULT_PLAN = {'total_frames': 480, 'stops': [
    {'n': 1, 'arrive_frame': 1, 'leave_frame': 61}, {'n': 2, 'arrive_frame': 103, 'leave_frame': 131},
    {'n': 3, 'arrive_frame': 152, 'leave_frame': 170}, {'n': 4, 'arrive_frame': 194, 'leave_frame': 212},
    {'n': 5, 'arrive_frame': 233, 'leave_frame': 252}, {'n': 6, 'arrive_frame': 278, 'leave_frame': 299},
    {'n': 7, 'arrive_frame': 345, 'leave_frame': 368}, {'n': 8, 'arrive_frame': 446, 'leave_frame': 480}]}


def smooth(x):
    # hold, then cross-fade in the middle of the gap (reads as a dissolve, not a long double exposure)
    x = min(1.0, max(0.0, (x - 0.3) / 0.4))
    return x * x * (3 - 2 * x)


def plan_sources(total, stops, real):
    """Frame number -> source key, for the frames that have a source of their own."""
    src = {f: ('f', f) for f in real if 1 <= f <= total}
    for s in stops:
        a, b, n = s['arrive_frame'], s['leave_frame'], s['n']
        if any(a <= f <= b for f in src if src[f][0] == 'f'):
            continue                                   # the stop is (at least partly) rendered: no placeholder
        if (STILLS / STOP_STILL.get(n, '')).is_file():
            for f in range(a, b + 1):
                src.setdefault(f, ('s', n))
    return src


def spec_for(total, src):
    """Per frame: (key_a, key_b, t). Missing frames blend between the nearest sources either side."""
    have = sorted(src)
    if not have:
        return None
    out = []
    j = 0
    for f in range(1, total + 1):
        if f in src:
            out.append((src[f], None, 0.0)); continue
        while j < len(have) and have[j] < f:
            j += 1
        before = have[j - 1] if j > 0 else None
        after = have[j] if j < len(have) else None
        if before is None:
            out.append((src[after], None, 0.0))
        elif after is None:
            out.append((src[before], None, 0.0))
        else:
            t = round(smooth((f - before) / (after - before)), 3)
            ka, kb = src[before], src[after]
            if ka == kb or t <= 0:
                out.append((ka, None, 0.0))
            elif t >= 1:
                out.append((kb, None, 0.0))
            else:
                out.append((ka, kb, t))
    return out


def name_of(key):
    return f'f{key[1]:04d}.webp' if key[0] == 'f' else f'stop{key[1]}.webp'


def open_src(key, set_dir):
    p = set_dir / f'f_{key[1]:04d}.png' if key[0] == 'f' else STILLS / STOP_STILL[key[1]]
    return p, Image.open(p).convert('RGB')


def centre_crop_portrait(im):
    w, h = im.size
    cw = round(h * 9 / 16)
    x = (w - cw) // 2
    return im.crop((x, 0, x + cw, h))


def encode(dst, im, width, quality, force, src_path):
    if dst.exists() and not force and dst.stat().st_mtime >= src_path.stat().st_mtime:
        return False
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst.with_suffix('.tmp.webp')
    im.save(tmp, 'WEBP', quality=quality, method=4)
    os.replace(tmp, dst)
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--qh', type=int, default=72)
    ap.add_argument('--qv', type=int, default=70)
    a = ap.parse_args()

    plan = json.loads(PLAN.read_text()) if PLAN.is_file() else DEFAULT_PLAN
    total, stops = plan['total_frames'], plan['stops']

    def real_frames(d):
        return {int(p.stem[2:]) for p in d.glob('f_[0-9][0-9][0-9][0-9].png')} if d.is_dir() else set()

    real_h, real_v = real_frames(SRC / 'walk_h'), real_frames(SRC / 'walk_v')
    src_h = plan_sources(total, stops, real_h)
    spec_h = spec_for(total, src_h)
    if spec_h is None:
        sys.exit('no walk frames and no stop stills found: nothing to build')

    manifest = {'total': total, 'fps': plan.get('fps', 24), 'stops': [{'n': s['n'], 'arrive': s['arrive_frame'], 'leave': s['leave_frame']} for s in stops], 'sets': {}}
    made = 0

    # desktop set
    files_h, idx_h, frames_h = [], {}, []
    def use_h(key):
        nonlocal made
        if key not in idx_h:
            p, im = open_src(key, SRC / 'walk_h')
            made += encode(OUT / 'walk_h' / name_of(key), im, 1280, a.qh, a.force, p)
            idx_h[key] = len(files_h); files_h.append(name_of(key))
        return idx_h[key]
    for ka, kb, t in spec_h:
        frames_h.append(use_h(ka) if kb is None else [use_h(ka), use_h(kb), t])
    manifest['sets']['h'] = {'dir': '/media/v5/walk_h/', 'aspect': 16 / 9, 'files': files_h, 'frames': frames_h, 'rendered': len(real_h), 'placeholder_stops': sorted({k[1] for k in idx_h if k[0] == 's'})}

    # phone set: a real portrait frame where one exists, else a centre crop of the desktop source
    files_v, idx_v, frames_v = [], {}, []
    def use_v(key, real):
        nonlocal made
        k2 = ('v',) + key[1:] if real else ('c',) + key
        if k2 not in idx_v:
            if real:
                p = SRC / 'walk_v' / f'f_{key[1]:04d}.png'; im = Image.open(p).convert('RGB'); nm = f'f{key[1]:04d}.webp'
            else:
                p, im = open_src(key, SRC / 'walk_h'); im = centre_crop_portrait(im); nm = 'c' + name_of(key)
                if im.height < 720:                     # small placeholder stills: bring up to the crop size
                    im = im.resize((round(720 * im.width / im.height), 720), Image.LANCZOS)
            made += encode(OUT / 'walk_v' / nm, im, 720, a.qv, a.force, p)
            idx_v[k2] = len(files_v); files_v.append(nm)
        return idx_v[k2]
    for f, (ka, kb, t) in enumerate(spec_h, start=1):
        if f in real_v:
            frames_v.append(use_v(('f', f), True))
        else:
            frames_v.append(use_v(ka, False) if kb is None else [use_v(ka, False), use_v(kb, False), t])
    manifest['sets']['v'] = {'dir': '/media/v5/walk_v/', 'aspect': 9 / 16, 'files': files_v, 'frames': frames_v, 'rendered': len(real_v),
                             'note': 'real portrait frames' if len(real_v) >= total else f'{len(real_v)} real portrait frames; the rest are centre crops of the desktop walk'}

    # drop files that are no longer referenced (old placeholders, old crops)
    removed = 0
    for sub, keep in (('walk_h', set(files_h)), ('walk_v', set(files_v))):
        for p in (OUT / sub).glob('*.webp'):
            if p.name not in keep:
                p.unlink(); removed += 1

    (OUT / 'walk.json').write_text(json.dumps(manifest, separators=(',', ':')))
    size = lambda sub: sum(p.stat().st_size for p in (OUT / sub).glob('*.webp'))
    print(f"walk_h: {len(real_h)}/{total} rendered, {len(files_h)} files, {size('walk_h') / 1e6:.1f} MB; placeholder stops {manifest['sets']['h']['placeholder_stops']}")
    print(f"walk_v: {len(real_v)}/{total} rendered, {len(files_v)} files, {size('walk_v') / 1e6:.1f} MB")
    print(f'encoded {made}, removed {removed}; manifest {OUT / "walk.json"}')


if __name__ == '__main__':
    main()
