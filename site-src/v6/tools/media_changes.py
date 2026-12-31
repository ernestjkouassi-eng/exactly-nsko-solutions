#!/usr/bin/env python3
"""Stills for the site changes of 31 Dec 2026 (NSKO Lagune, NSKO Prototype), into public/media/v6/.

  python3 site-src/v6/tools/media_changes.py          # every still whose source render is on this machine

Until the 30 s films are final, the two film slots show a still from the current renders (chrome.adp() shows the
poster as a plain picture while ad_ready() is False). The Media step later copies the web encodes in with the same
names as the Vigie ad (<name>-ad-1080.mp4, -ad-720.mp4, -teaser-720.mp4, -ad-poster.jpg, -ad-poster-720.jpg), which
replaces these posters with a frame of the film; the next build then shows the player.

Sources are NSKO's own Blender renders (no generated images):
  NSKO Lagune   films/blender/lagune_bin/stills.py (water, exploded), Agent 2/4 design renders of 31 Dec
  NSKO Robotics the four-legged robot render made for the NSKO Prototype reel (films/blender/prototype)
A missing source is skipped (the files already in public/media/v6/ stay as they are).
"""
import os, sys
from PIL import Image

OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/media/v6')) + '/'
PAD = '/tmp/claude-0/s/603362751045/scratchpad'
SRC = {
    'lagune_water': f'{PAD}/lagune/design/lagune_water.png',
    'lagune_exploded': f'{PAD}/lagune/design/lagune_exploded.png',
    'robot': f'{PAD}/prototype/bl/time_1080_24spp.png',
    # the same robot at three stages of the model (wire, clay, finished), and the architectural model finished
    'wire': f'{PAD}/prototype/bl/robotics_wire.png',
    'clay': f'{PAD}/prototype/bl/robotics_clay.png',
    'material': f'{PAD}/prototype/bl/robotics_material.png',
    'build': f'{PAD}/prototype/bl/build_material.png',
}
CREAM = (247, 245, 255)   # --cream, behind the drone cut-out (the matte black drone reads best on light)


def load(key):
    p = SRC[key]
    if not os.path.exists(p):
        print('skip (no source):', key, p)
        return None
    return Image.open(p).convert('RGB')


def fit(im, w):
    return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)


def jpg(im, name, w, q=82):
    fit(im, w).save(OUT + name, 'JPEG', quality=q, optimize=True, progressive=True)
    print(' ', name, os.path.getsize(OUT + name) // 1024, 'KB')


def webp(im, name, w, q=80):
    fit(im, w).save(OUT + name, 'WEBP', quality=q, method=6)
    print(' ', name, os.path.getsize(OUT + name) // 1024, 'KB')


def cover(im, aspect):
    """Centre crop to an aspect ratio (w / h)."""
    W, H = im.size
    if W / H > aspect:
        nw = round(H * aspect); x = (W - nw) // 2
        return im.crop((x, 0, x + nw, H))
    nh = round(W / aspect); y = (H - nh) // 2
    return im.crop((0, y, W, y + nh))


def carrier():
    """The NSKO Carrier drone (the homepage hero cut-out) on cream, 16:10."""
    src = OUT + 'hero-drone-1280.webp'
    if not os.path.exists(src):
        print('skip (no hero cut-out)'); return
    d = Image.open(src).convert('RGBA')
    W, H = 1280, 800
    bg = Image.new("RGBA", (W, H), CREAM + (255,))
    d = d.resize((1180, round(d.height * 1180 / d.width)), Image.LANCZOS)
    bg.alpha_composite(d, ((W - d.width) // 2, (H - d.height) // 2 + 30))
    webp(bg.convert('RGB'), 'proto-carrier-800.webp', 800)


def main():
    im = load('lagune_water')
    if im:
        im = cover(im, 16 / 9)
        jpg(im, 'lagune-ad-poster.jpg', 1600)
        jpg(im, 'lagune-ad-poster-720.jpg', 720)
        webp(im, 'lagune-water-960.webp', 960)
    im = load('lagune_exploded')
    if im:
        im = cover(im, 16 / 9)
        webp(im, 'lagune-apart-1600.webp', 1600)
        webp(im, 'lagune-apart-960.webp', 960)
        webp(cover(im, 16 / 10), 'proto-lagune-800.webp', 800)
    im = load('robot')
    if im:
        im = cover(im, 16 / 9)
        jpg(im, 'prototype-ad-poster.jpg', 1600)
        jpg(im, 'prototype-ad-poster-720.jpg', 720)
        webp(cover(im, 16 / 10), 'proto-robot-800.webp', 800)
    for k in ('wire', 'clay', 'material', 'build'):
        im = load(k)
        if im:
            webp(cover(im, 16 / 9), f'proto-{k}-640.webp', 640, q=82)
    carrier()


if __name__ == '__main__':
    sys.exit(main())
