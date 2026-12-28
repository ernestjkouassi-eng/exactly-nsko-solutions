#!/usr/bin/env python3
"""Warehouse walk frames for the v5 home page (the scroll film).

Turns whatever walk frames the Blender queue has rendered so far into the web set, and writes a manifest
the page reads. Safe to re-run at any time: when the whole walk exists, run it again and the site uses it all.

  python3 scripts/v5_frames.py              # convert new frames, refresh the manifest
  python3 scripts/v5_frames.py --force      # re-encode everything

In:   /var/tmp/nskofilms/frames/warehouse/walk_h/f_0001.png ... (1280x720, desktop)
      /var/tmp/nskofilms/frames/warehouse/walk_v/f_0001.png ... (720x1280, phone: its own portrait camera)
      /var/tmp/nskofilms/review/warehouse/*.png (one still per stop, used only while a stop is not rendered yet)
      the stop timing from films/blender/warehouse/walk_plan.json (copied into the manifest; today 1200 frames,
      rendered on twos after frame 96, so the even frames are blends of their two neighbours)
Out:  public/media/v5/walk_h/*.webp  (about 1280 wide, quality 78)
      public/media/v5/walk_v/*.webp  (about 720 wide, quality 72: tall screens, tablets)
      public/media/v5/walk_p/*.webp  (540 wide, quality 64, every 4th frame: phones; phone_set(), or --phone-only)
      public/media/v5/walk.json      (the manifest)

Rules, so the site always works and never shows a black screen:
  - a rendered frame is used as is, unless it is near-black (mean brightness under 3 of 255: a frame that was
    killed mid-render or a camera inside a wall); near-black frames count as not rendered, except once a shape is
    complete (every frame, or both neighbours of every frame, on disk): then the dark is deliberate (the hall goes
    dark behind the door until its strip lights come on, frames ~229-261) and is kept;
  - a single dropout is never kept: a frame far darker than BOTH rendered neighbours (under DIP x the darker one,
    neighbours bright) is a bad render (walk_h f_0849 came out black between two bright frames, 27 Dec), so it is
    left out and blended over like a missing frame. A real lights-off run is several dark frames, never one;
  - a stop whose hold (arrive..leave) is not at least 90 % covered by usable frames shows its review still over
    the whole hold, so a half-rendered stop never flickers between a still and frames;
  - every other missing frame cross-fades between the nearest source before it and the nearest after it;
  - while a stop is a still, the page pushes in slowly over the hold and walks "through" the still into the next
    stop (the manifest stores a zoom per layer), so scrolling still moves you forward. Real frames get no zoom.
  - phone: a real portrait frame where one exists; else a portrait review still of that stop if there is one
    sharper than a crop; else a centre crop of the desktop source (soft: the manifest says how many are crops).
Each stop also gets a 'rep' frame (about three quarters into its hold, lights on): the one picture shown per stop
with reduced motion, and loaded early so every stop has a sharp picture before the walk reaches it.
Manifest frame entry: an int (file index) or [a, b, t, za, zb]: draw file a at zoom za, then file b at zoom zb
on top at opacity t (b = -1 for none). Files no longer referenced are deleted.
"""
import argparse, json, os, pathlib, re, sys
from PIL import Image, ImageStat

R = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path(os.environ.get('WALK_SRC', '/var/tmp/nskofilms/frames/warehouse'))   # WALK_SRC: for tests only
STILLS = pathlib.Path('/var/tmp/nskofilms/review/warehouse')
PLAN = pathlib.Path('/home/user/nsko/nsko-solutions/films/blender/warehouse/walk_plan.json')
OUT = R / 'public/media/v5'
CACHE = pathlib.Path('/var/tmp/nskofilms/site_cache/walk_luma.json')   # brightness per source frame (path -> [mtime, mean])
DARK = 3.0                               # mean brightness (0..255) under which a frame counts as unrendered
DIP, DIP_NEIGHBOUR = 0.4, 40.0           # dropout: under DIP x the darker rendered neighbour, both neighbours >= 40
# placeholder still per stop, best first (the sharper 1280 still where one exists)
STOP_STILL = {1: ['ext_door_half_still.png', 'stop_1_door.png'], 2: ['hall_half_lights_still.png', 'stop_2_floor.png'],
              3: ['stop_3_vigie_still.png', 'stop_3_vigie.png'], 4: ['stop_4_lagune_still.png', 'stop_4_lagune.png'],
              5: ['stop_5_nightjar_still.png', 'stop_5_nightjar.png'], 6: ['stop_6_lab_bench_still.png', 'stop_6_lab_bench.png'],
              7: ['stop_7_lab_hall_still.png', 'stop_7_lab_hall.png'], 8: ['stop_8_table_still.png', 'stop_8_table.png']}
PUSH = 0.06        # slow push-in over a still hold
THROUGH = 0.30     # extra zoom while walking through a still into the next stop
DEFAULT_PLAN = {'total_frames': 1200, 'stops': [
    {'n': 1, 'arrive_frame': 1, 'leave_frame': 130}, {'n': 2, 'arrive_frame': 245, 'leave_frame': 322},
    {'n': 3, 'arrive_frame': 369, 'leave_frame': 429}, {'n': 4, 'arrive_frame': 484, 'leave_frame': 544},
    {'n': 5, 'arrive_frame': 590, 'leave_frame': 650}, {'n': 6, 'arrive_frame': 710, 'leave_frame': 775},
    {'n': 7, 'arrive_frame': 876, 'leave_frame': 945}, {'n': 8, 'arrive_frame': 1122, 'leave_frame': 1200}]}


def smooth(x):
    # hold, then cross-fade in the middle of the gap (reads as a dissolve, not a long double exposure)
    x = min(1.0, max(0.0, (x - 0.3) / 0.4))
    return x * x * (3 - 2 * x)


def still_path(n):
    for name in STOP_STILL.get(n, []):
        if (STILLS / name).is_file():
            return STILLS / name
    return None


def luma_cache():
    try:
        return json.loads(CACHE.read_text())
    except (OSError, ValueError):
        return {}


def usable_frames(d, cache):
    """Rendered frames in d that are not near-black."""
    if not d.is_dir():
        return set(), []
    ok, dark = set(), []
    for p in sorted(d.glob('f_[0-9][0-9][0-9][0-9].png')):
        if p.stat().st_size < 1000:
            continue
        key, mt = str(p), p.stat().st_mtime
        if key not in cache or cache[key][0] != mt:
            try:
                im = Image.open(p); im.draft('L', (im.width // 8, im.height // 8))
                cache[key] = [mt, round(ImageStat.Stat(im.convert('L').reduce(4)).mean[0], 2)]
            except OSError:
                continue
        f = int(p.stem[2:])
        (dark.append(f) if cache[key][1] < DARK else ok.add(f))
    return ok, dark


def dropouts(d, ok, cache):
    """Single bad frames: far darker than the rendered frame before AND after (both of them bright)."""
    luma = {int(pathlib.Path(k).stem[2:]): v[1] for k, v in cache.items()
            if pathlib.Path(k).parent == d and int(pathlib.Path(k).stem[2:]) in ok}
    fs, out = sorted(luma), []
    for i in range(1, len(fs) - 1):
        lo = min(luma[fs[i - 1]], luma[fs[i + 1]])
        if lo >= DIP_NEIGHBOUR and luma[fs[i]] < DIP * lo:
            out.append(fs[i])
    return out


def complete(ok, dark, total):
    """True when the shape is fully rendered: every frame on disk, or both its neighbours (frames on twos)."""
    have = ok | set(dark)
    return all(f in have or (f - 1 in have and f + 1 in have) or (f == total and f - 1 in have) for f in range(1, total + 1))


def rep_frame(s, real):
    """A usable frame about three quarters into the stop's hold (lights on), nearest first."""
    a, b = s['arrive_frame'], s['leave_frame']
    want = round(a + 0.75 * (b - a))
    for d in range(0, b - a + 1):
        for f in (want - d, want + d):
            if a <= f <= b and f in real:
                return f
    return want


def covered(real, a, b):
    """Share of the hold a..b within one frame of a usable frame (frames on twos count as covered)."""
    n = sum(1 for f in range(a, b + 1) if f in real or (f - 1 in real and f + 1 in real))
    return n / max(1, b - a + 1)


def plan_sources(total, stops, real):
    """Frame number -> source key ('f', frame) or ('s', stop) for frames that have a source of their own."""
    src = {f: ('f', f) for f in real if 1 <= f <= total}
    still_stops = []
    for s in stops:
        a, b, n = s['arrive_frame'], s['leave_frame'], s['n']
        if covered(real, a, b) >= 0.9 or not still_path(n):
            continue
        still_stops.append(n)
        for f in range(a, b + 1):
            src[f] = ('s', n)                          # the whole hold, so it never flickers
    return src, still_stops


def zoom_of(key, f, stops):
    """Zoom for a still layer at frame f: a slow push-in over its hold, then walking through it."""
    if key[0] != 's':
        return 1.0
    i = next(k for k, s in enumerate(stops) if s['n'] == key[1])
    a, b = stops[i]['arrive_frame'], stops[i]['leave_frame']
    if f <= a:
        return 1.0
    if f <= b:
        return round(1 + PUSH * (f - a) / max(1, b - a), 4)
    nxt = stops[i + 1]['arrive_frame'] if i + 1 < len(stops) else b + 1
    x = min(1.0, (f - b) / max(1, nxt - b))
    return round(1 + PUSH + THROUGH * x * x, 4)


def spec_for(total, src):
    """Per frame: (key_a, key_b, t). Missing frames blend between the nearest sources either side."""
    have = sorted(src)
    if not have:
        return None
    out, j = [], 0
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
            ka, kb = src[before], src[after]
            gap = after - before
            # neighbouring rendered frames (on twos): a plain 50/50 blend; long gaps: hold, then dissolve
            t = 0.5 if gap == 2 else round(smooth((f - before) / gap), 3)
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
    p = set_dir / f'f_{key[1]:04d}.png' if key[0] == 'f' else still_path(key[1])
    return p, Image.open(p).convert('RGB')


def centre_crop_portrait(im):
    w, h = im.size
    cw = round(h * 9 / 16)
    x = (w - cw) // 2
    return im.crop((x, 0, x + cw, h))


def portrait_still(n, stops):
    """A portrait review still of stop n (walk_v_f####.png inside its hold), if there is one."""
    s = next(s for s in stops if s['n'] == n)
    best = None
    for p in STILLS.glob('walk_v_f[0-9][0-9][0-9][0-9].png'):
        f = int(p.stem[-4:])
        if s['arrive_frame'] <= f <= s['leave_frame']:
            w = Image.open(p).width
            if not best or w > best[0]:
                best = (w, p)
    return best[1] if best else None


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


PHONE_W, PHONE_Q = 540, 64   # the light phone set (walk_p): a phone's canvas is about 585 px wide at most (dpr capped at 1.5)


def phone_set(manifest, force=False, quality=PHONE_Q):
    """The light phone set, 'p' (mobile fix, 28 Dec 2026: 'not mobile friendly ... takes long to load').
    Derived from the phone set 'v' on the same timeline: 540 px wide, and fewer files. A phone plays a whole leg of
    the walk in about a second (one swipe = one stop), so it skips three or four frames per screen refresh either way:
    we keep every fourth frame, plus each stop's arrive, rep and leave frames. Every frame of the timeline points at
    the nearest kept file; no blends. About 310 files and 5 MB, instead of 908 files and 20 MB. Sources: the rendered PNGs (walk_v), else the walk_v WebP."""
    total, stops, v = manifest['total'], manifest['stops'], manifest['sets']['v']
    keep = {1, total}
    for s in stops:
        keep |= {s['arrive'], s['leave'], s.get('rep', s['arrive'])}
    keep |= {f for f in range(1, total + 1) if f % 4 == 1}
    kept = sorted(keep)

    def vfile(f):   # the v file that carries frame f (the stronger layer of a blend)
        e = v['frames'][f - 1]
        return v['files'][e if isinstance(e, int) else (e[0] if e[2] < 0.5 or e[1] < 0 else e[1])]

    files, idx, made, by_kept = [], {}, 0, {}
    out_dir = OUT / 'walk_p'
    for f in kept:
        nm = vfile(f)
        if nm not in idx:
            m = re.fullmatch(r'f(\d{4})\.webp', nm)
            png = SRC / 'walk_v' / f'f_{int(m.group(1)):04d}.png' if m else None
            src = png if png and png.is_file() else OUT / 'walk_v' / nm
            dst = out_dir / nm
            if force or not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
                made += encode(dst, Image.open(src).convert('RGB'), PHONE_W, quality, True, src)
            idx[nm] = len(files); files.append(nm)
        by_kept[f] = idx[nm]
    # every frame -> the nearest kept frame's file (ties go back: the walk never shows a frame from ahead early)
    frames, j = [], 0
    for f in range(1, total + 1):
        while j + 1 < len(kept) and kept[j + 1] <= f:
            j += 1
        a = kept[j]; b = kept[j + 1] if j + 1 < len(kept) and kept[j] < f else a
        frames.append(by_kept[b] if (b - f) < (f - a) else by_kept[a])
    removed = 0
    for p in out_dir.glob('*.webp'):
        if p.name not in idx:
            p.unlink(); removed += 1
    import hashlib
    hsh = hashlib.sha1()
    for nm in files:
        hsh.update(nm.encode()); hsh.update((out_dir / nm).read_bytes())
    manifest['sets']['p'] = {'dir': '/media/v5/walk_p/', 'aspect': 9 / 16, 'files': files, 'frames': frames,
                             'note': f'light phone set: {PHONE_W} px, WebP q{quality}, every 4th frame plus stop frames',
                             'v': hsh.hexdigest()[:10], 'size': list(Image.open(out_dir / files[0]).size)}
    mb = sum((out_dir / nm).stat().st_size for nm in files) / 1e6
    print(f'walk_p: {len(files)} files, {mb:.1f} MB (encoded {made}, removed {removed})')
    return manifest


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--qh', type=int, default=78)
    ap.add_argument('--qv', type=int, default=72)   # phones: the pearl frames carry more detail than the old night walk (25 KB a frame at 78)
    ap.add_argument('--phone-only', action='store_true', help='only (re)build the light phone set from the current manifest')
    a = ap.parse_args()
    if a.phone_only:
        m = phone_set(json.loads((OUT / 'walk.json').read_text()), a.force)
        (OUT / 'walk.json').write_text(json.dumps(m, separators=(',', ':')))
        return

    plan = json.loads(PLAN.read_text()) if PLAN.is_file() else DEFAULT_PLAN
    total, stops = plan['total_frames'], sorted(plan['stops'], key=lambda s: s['n'])

    cache = luma_cache()
    real_h, dark_h = usable_frames(SRC / 'walk_h', cache)
    real_v, dark_v = usable_frames(SRC / 'walk_v', cache)
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps(cache))
    # a finished render: its dark frames are deliberate (lights off), not killed renders
    whole_h, whole_v = complete(real_h, dark_h, total), complete(real_v, dark_v, total)
    if whole_h:
        real_h, dark_h = real_h | set(dark_h), []
    if whole_v:
        real_v, dark_v = real_v | set(dark_v), []
    # single dropouts (bad renders) are left out after the complete check: they are on disk, just unusable
    drop_h, drop_v = dropouts(SRC / 'walk_h', real_h, cache), dropouts(SRC / 'walk_v', real_v, cache)
    real_h -= set(drop_h); real_v -= set(drop_v)

    src_h, still_h = plan_sources(total, stops, real_h)
    spec_h = spec_for(total, src_h)
    if spec_h is None:
        sys.exit('no walk frames and no stop stills found: nothing to build')

    manifest = {'total': total, 'fps': plan.get('fps', 24),
                'stops': [{'n': s['n'], 'arrive': s['arrive_frame'], 'leave': s['leave_frame'], 'rep': rep_frame(s, real_h & real_v or real_h)} for s in stops],
                'sets': {}}
    made = 0

    def entry(ia, ib, t, za, zb):
        if ib < 0 and za == 1.0:
            return ia
        return [ia, ib, t, za, zb]

    # desktop set
    files_h, idx_h, frames_h = [], {}, []
    def use_h(key):
        nonlocal made
        if key not in idx_h:
            p, im = open_src(key, SRC / 'walk_h')
            made += encode(OUT / 'walk_h' / name_of(key), im, 1280, a.qh, a.force, p)
            idx_h[key] = len(files_h); files_h.append(name_of(key))
        return idx_h[key]
    for f, (ka, kb, t) in enumerate(spec_h, start=1):
        frames_h.append(entry(use_h(ka), use_h(kb) if kb else -1, t, zoom_of(ka, f, stops), zoom_of(kb, f, stops) if kb else 1.0))
    manifest['sets']['h'] = {'dir': '/media/v5/walk_h/', 'aspect': 16 / 9, 'files': files_h, 'frames': frames_h,
                             'rendered': len(real_h), 'complete': whole_h, 'dark_ignored': len(dark_h), 'dropouts': drop_h, 'placeholder_stops': still_h}

    # phone set (same timeline): real portrait frame > portrait still of that stop > centre crop of the desktop source
    src_v, still_v = plan_sources(total, stops, real_v)
    spec_v = spec_for(total, src_v) if real_v else None
    files_v, idx_v, frames_v = [], {}, []
    crops = set()
    def use_v(key):
        nonlocal made
        if key[0] == 'f' and key[1] in real_v:
            k2, p = ('v', key[1]), SRC / 'walk_v' / f'f_{key[1]:04d}.png'; nm = f'f{key[1]:04d}.webp'
            im = None
        elif key[0] == 's' and portrait_still(key[1], stops):
            p = portrait_still(key[1], stops)
            sp = still_path(key[1]); crop_w = round(Image.open(sp).height * 9 / 16)
            if Image.open(p).width > crop_w:
                k2, nm, im = ('ps', key[1]), f'pstop{key[1]}.webp', None
            else:
                p = None
        else:
            p = None
        if p is None:
            k2 = ('c',) + key; nm = 'c' + name_of(key)
        if k2 not in idx_v:
            if k2[0] == 'c':
                p, im = open_src(key, SRC / 'walk_h'); im = centre_crop_portrait(im); crops.add(nm)
                if im.height < 720:                     # small placeholder stills: bring up to the crop size
                    im = im.resize((round(720 * im.width / im.height), 720), Image.LANCZOS)
            else:
                im = Image.open(p).convert('RGB')
            made += encode(OUT / 'walk_v' / nm, im, 720, a.qv, a.force, p)
            idx_v[k2] = len(files_v); files_v.append(nm)
        return idx_v[k2]
    for f in range(1, total + 1):
        ka, kb, t = (spec_v or spec_h)[f - 1]
        if spec_v is None and f in real_v:
            ka, kb, t = ('f', f), None, 0.0
        frames_v.append(entry(use_v(ka), use_v(kb) if kb else -1, t, zoom_of(ka, f, stops), zoom_of(kb, f, stops) if kb else 1.0))
    manifest['sets']['v'] = {'dir': '/media/v5/walk_v/', 'aspect': 9 / 16, 'files': files_v, 'frames': frames_v,
                             'rendered': len(real_v), 'complete': whole_v, 'dark_ignored': len(dark_v), 'dropouts': drop_v, 'crops': len(crops),
                             'placeholder_stops': still_v if spec_v else still_h,
                             'note': 'real portrait frames' if len(real_v) >= total * 0.5 and not crops
                             else f'{len(real_v)} real portrait frames; {len(crops)} files are centre crops of the desktop walk (soft)'}

    # drop files that are no longer referenced (old placeholders, old crops)
    removed = 0
    for sub, keep in (('walk_h', set(files_h)), ('walk_v', set(files_v))):
        for p in (OUT / sub).glob('*.webp'):
            if p.name not in keep:
                p.unlink(); removed += 1

    # cache key per set: /media/* is cached for a week under fixed names, so the page asks for f0001.webp?v=<key>
    import hashlib
    for sub, k in (('walk_h', 'h'), ('walk_v', 'v')):
        hsh = hashlib.sha1()
        for nm in manifest['sets'][k]['files']:
            hsh.update(nm.encode()); hsh.update((OUT / sub / nm).read_bytes())
        manifest['sets'][k]['v'] = hsh.hexdigest()[:10]
        manifest['sets'][k]['size'] = list(Image.open(OUT / sub / manifest['sets'][k]['files'][0]).size)   # the page never draws bigger
    if real_v:
        phone_set(manifest, a.force)
    (OUT / 'walk.json').write_text(json.dumps(manifest, separators=(',', ':')))
    size = lambda sub: sum(p.stat().st_size for p in (OUT / sub).glob('*.webp'))
    print('complete renders (dark frames kept):', {'h': whole_h, 'v': whole_v}, '| rep frames', [s['rep'] for s in manifest['stops']])
    print('single dropouts left out (bad renders):', {'h': drop_h, 'v': drop_v})
    print(f"walk_h: {len(real_h)}/{total} usable ({len(dark_h)} near-black ignored), {len(files_h)} files, {size('walk_h') / 1e6:.1f} MB; still stops {still_h}")
    print(f"walk_v: {len(real_v)}/{total} usable ({len(dark_v)} near-black ignored), {len(files_v)} files ({len(crops)} crops), {size('walk_v') / 1e6:.1f} MB")
    print(f'encoded {made}, removed {removed}; manifest {OUT / "walk.json"}')


if __name__ == '__main__':
    main()
