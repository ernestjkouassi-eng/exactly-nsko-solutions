#!/usr/bin/env python3
"""Pictures for the v5 home page: product stills, the ten Lab bays, the logo files and the share image.

  python3 scripts/v5_media.py          # re-runnable; picks the best picture that exists for each slot
  python3 scripts/v5_media.py --icons  # only favicon.svg, favicon.ico, apple-touch-icon.png and icon-512.png

Everything goes to public/media/v5/ as WebP (JPEG for the share image), small enough for phones.
Sources live outside the repo (renders under /var/tmp/nskofilms, concepts and logo under nsko-solutions/films).
"""
import pathlib, shutil, json
from PIL import Image

R = pathlib.Path(__file__).resolve().parent.parent
OUT = R / 'public/media/v5'
NF = pathlib.Path('/var/tmp/nskofilms')
FILMS = pathlib.Path('/home/user/nsko/nsko-solutions/films')
LOGO = FILMS / 'logo'
LAB = ['robotics', 'factory', 'land', 'parts', 'breach', 'build', 'scan', 'pulse', 'circuit', 'orbit']


def first(*paths):
    for p in paths:
        p = pathlib.Path(p)
        if p.is_file():
            return p
    return None


def webp(src, dst, widths, q=74):
    im = Image.open(src).convert('RGB')
    made = []
    for w in widths:
        x = im if im.width <= w else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        name = dst.parent / f'{dst.stem}-{w}.webp'
        name.parent.mkdir(parents=True, exist_ok=True)
        x.save(name, 'WEBP', quality=q, method=5)
        made.append((name, x.size))
    return made


def icons():
    """Site-wide favicon (rule 9: every tab shows the NSKO N): the purple tile, traced, never redrawn.
    favicon.svg for modern browsers, favicon.ico (32 and 48 px) as the fallback that /favicon.ico requests find,
    apple-touch-icon.png (180 px) for phones, icon-512.png for the web manifest."""
    shutil.copy2(LOGO / 'nsko-tile-purple.svg', R / 'public/favicon.svg')
    t = Image.open(LOGO / 'nsko-tile-purple.png').convert('RGBA')
    t.resize((180, 180), Image.LANCZOS).save(R / 'public/apple-touch-icon.png', optimize=True)
    t.resize((48, 48), Image.LANCZOS).save(R / 'public/favicon.ico', format='ICO', sizes=[(32, 32), (48, 48)])
    (OUT / 'logo').mkdir(parents=True, exist_ok=True)
    t.resize((512, 512), Image.LANCZOS).save(OUT / 'logo/icon-512.png', optimize=True)


def main():
    report = {}
    # products (stops 4 and 5). BRIEF s10: "Lagune in a glass water tank", "Nightjar hovers". The film shots that show
    # exactly that (Nightjar s12: Lagune inside its tank; Nightjar s04: hovering over its pad) are used once the queue
    # has rendered them big enough. Every bay picture must be at least 1280 px wide (QA r2: a 400 px tank crop and a
    # 640 px review shot looked soft and blocky at 1440/1920), so until then the sharp 1280+ studio stills stand in:
    # Lagune on calm water, Nightjar ready on the floor (it lifts off in the walk behind the card).
    MIN_W = 1280
    def wide(p, w=MIN_W):
        return p if p and Image.open(p).width >= w else None
    def film_frame(shot, f, w=MIN_W):
        return wide(first(NF / f'frames/nightjar/{shot}_h/f_{f:04d}.png'), w)
    # The light site (Ernest, 26 Dec 2026: "The videos too shouldnt feel dark"): every picture comes from the bright
    # (pearl-white) renders first; the old studio-on-black stills are only a fallback, and the build says so.
    LIGHT = NF / 'review/site/light/renders'
    prod = {
        # bay two, "Lagune in a glass water tank" (BRIEF s10): the pearl warehouse still of its tank (1920 px)
        'lagune': first(NF / 'review/white_wh/stop_4_lagune_h.png') or wide(first(NF / 'review/lagune/water_still.png')),
        # bay three, "Nightjar hovers. Tap and it breaks apart": the bright film's break-apart shot (s07, 1280 px), the
        # same camera a moment before the break (whole, hovering) and just after (apart), so the tap swaps like for like
        'nightjar': first(LIGHT / 's07_h_f0553.png') or wide(first(NF / 'ref/nightjar_ref.png')),
        'nightjar-apart': first(LIGHT / 's07_h_f0578.png', NF / 'review/nightjar/exploded_still.png'),
        # poster for bay one until the live globe loads: the globe of /vigie/?embed=1 (Playwright, 960x720) with the page's
        # own labels and buttons hidden (QA light r1: a screenshot of 'Simulated data' and 'Credits' that cannot be pressed)
        'vigie': first(NF / 'review/site/vigie_poster_light_clean.png', NF / 'review/site/vigie_poster_light.png'),
    }
    DARK = {'lagune': 'review/lagune/', 'nightjar': 'ref/nightjar_ref', 'nightjar-apart': 'review/nightjar/'}
    for k, p in prod.items():
        if p and k in DARK and DARK[k] in str(p):
            print(f'WARNING: {k} falls back to a dark studio still ({p}); the light site needs the bright render')
    # crop boxes (fractions of the frame) so the subject fills the bay picture; whole and apart share one box
    CROP = {'lagune': (0.083, 0.167, 0.917, 1.0), 'nightjar': (0.12, 0.12, 0.88, 0.88), 'nightjar-apart': (0.12, 0.12, 0.88, 0.88)}
    SIZES = {'vigie': (640, 960), 'nightjar': (640, 960), 'nightjar-apart': (640, 960)}
    for k, p in prod.items():
        if p:
            src = p
            if k in CROP and ('white_wh' in str(p) or str(LIGHT) in str(p)):
                im = Image.open(p).convert('RGB'); W, H = im.size; c = CROP[k]
                src = OUT / 'prod' / f'_{k}_crop.png'; src.parent.mkdir(parents=True, exist_ok=True)
                im.crop((round(c[0] * W), round(c[1] * H), round(c[2] * W), round(c[3] * H))).save(src)
            for old in (OUT / 'prod').glob(f'{k}-[0-9]*.webp'):
                old.unlink()
            report[k] = [str(n.relative_to(R / 'public')) for n, _ in webp(src, OUT / 'prod' / k, SIZES.get(k, (640, 1280)))]
            report[k].append('source: ' + str(p))
            if src != p:
                src.unlink()

    # the ten Lab bays: the 3D Lab model still if rendered, else the concept picture
    for n in LAB:
        d = NF / 'review/lab' / n
        # the bright Lab look first (pearl studio, review/bright/lab, 960x540), then the old dark still, then the concept
        p = first(NF / 'review/bright/lab' / f'{n}_hero_h_f120.png', d / 'hero_still.png', d / f'{n}_hero_still.png', FILMS / 'concepts/lab' / f'{n}.png')
        if p:
            if 'bright' not in str(p):
                print(f'WARNING: lab/{n} falls back to a dark or concept picture ({p})')
            report['lab/' + n] = [str(x.relative_to(R / 'public')) for x, _ in webp(p, OUT / 'lab' / n, (480, 800), q=74)]
            report['lab/' + n].append('source: ' + ('3D Lab model still' if 'review' in str(p) else 'concept picture'))

    # logo files, exactly as traced (never redrawn)
    (OUT / 'logo').mkdir(parents=True, exist_ok=True)
    for f in ['nsko-lockup-white.svg', 'nsko-lockup-black.svg', 'nsko-n.svg', 'nsko-n-black.svg', 'nsko-tile-purple.svg', 'nsko-tile-dark.svg', 'nsko-wordmark-white.svg', 'README.md']:
        shutil.copy2(LOGO / f, OUT / 'logo' / f)
    icons()

    # share image: a warehouse frame (the door) with the lockup on a band that matches the frame: the pearl-white walk
    # gets a white band and the black lockup, a dark frame a dark band and the white lockup
    # the pearl-white warehouse from the street (QA light r1: the share image was still the night warehouse in rain)
    frame = first(NF / 'review/white_wh/stop_1_door_h.png', NF / 'frames/warehouse/walk_h/f_0040.png', NF / 'review/warehouse/ext_door_half_still.png')
    og = Image.open(frame).convert('RGB')
    s = max(1200 / og.width, 630 / og.height)
    og = og.resize((round(og.width * s), round(og.height * s)), Image.LANCZOS)
    og = og.crop(((og.width - 1200) // 2, (og.height - 630) // 2, (og.width - 1200) // 2 + 1200, (og.height - 630) // 2 + 630))
    from PIL import ImageDraw, ImageStat
    light = ImageStat.Stat(og.convert('L')).mean[0] > 120
    band = Image.new('RGBA', (1200, 630), (0, 0, 0, 0))
    dr = ImageDraw.Draw(band)
    for y in range(630):                                   # strong scrim at the bottom for the logo
        a = int(235 * max(0, (y - 300) / 330) ** 1.2)
        dr.line([(0, y), (1200, y)], fill=(255, 255, 255, a) if light else (11, 11, 13, a))
    og = Image.alpha_composite(og.convert('RGBA'), band)
    lock = Image.open(LOGO / ('nsko-lockup-black.png' if light else 'nsko-lockup-white.png')).convert('RGBA')
    lw = 560
    lock = lock.resize((lw, round(lock.height * lw / lock.width)), Image.LANCZOS)
    og.alpha_composite(lock, (64, 630 - 64 - lock.height))
    og.convert('RGB').save(OUT / 'og.jpg', 'JPEG', quality=84, optimize=True, progressive=True)
    report['og'] = 'media/v5/og.jpg from ' + str(frame)
    report['og_light'] = light   # build_v5.py words the share image's alt text from this

    (OUT / 'media.json').write_text(json.dumps(report, indent=1))
    for k, v in report.items():
        print(k, v)


if __name__ == '__main__':
    import sys
    icons() if '--icons' in sys.argv else main()   # --icons: only the favicon files (fast; no pictures re-made)
