# v6 "street" preview: fonts and media

Applies to `public/preview/v6/`, `public/fonts/v6/` and `public/media/v6/` (branch `site-v6-street`, preview only, `noindex`).

## Fonts (self-hosted, SIL Open Font License 1.1)

All four come from the Google Fonts repository, `github.com/google/fonts`, branch `main`, downloaded 30 Dec 2026
(raw.githubusercontent.com). The commit could not be read at download time, so each source file is pinned by its SHA-256.
The licence text ships next to each font in `public/fonts/v6/`.

| Served file | Source file in google/fonts | Change | Source SHA-256 | Licence |
|---|---|---|---|---|
| `Anton-Regular.woff2` | `ofl/anton/Anton-Regular.ttf` | Latin subset, WOFF2 | `a4ba3a92350ebb031da0cb47630ac49eb265082ca1bc0450442f4a83ab947cab` | OFL 1.1, `Anton-OFL.txt` |
| `Archivo-Condensed-VF.woff2` | `ofl/archivo/Archivo[wdth,wght].ttf` | width fixed at 62, weight 500 to 900, Latin subset, WOFF2 | `0e094a7d3c7c4c25cf1310c4b30014f1dae9332220b1c2c88f4fa996f0b05053` | OFL 1.1, `Archivo-OFL.txt` |
| `BigShouldersStencil-800.woff2` | `ofl/bigshouldersstencil/BigShouldersStencil[opsz,wght].ttf` | instance opsz 72, weight 800, Latin subset, WOFF2 | `758ec880296a8bdaf736a31fc57e90fa16673d8c357efc3c36bdb6582d625f0a` | OFL 1.1, `BigShouldersStencil-OFL.txt` |
| `UnifrakturCook-Bold.ttf` | `ofl/unifrakturcook/UnifrakturCook-Bold.ttf` | none: served unchanged, because the font has a Reserved Font Name ("UnifrakturCook") and a changed copy could not keep that name | `ea002fa9c65f1a612af100e00d87ab65f16381f450020ec3d021f3dbf79a6dcd` | OFL 1.1 with RFN, `UnifrakturCook-OFL.txt` |

The changed files are built by `site-src/v6/tools/fonts_v6.py` (fontTools instancer and subsetter). Under the OFL a
changed version may not use a Reserved Font Name; Anton, Archivo and Big Shoulders Stencil declare none.

Already on the site and reused: Inter (`/fonts/v5/`) and JetBrains Mono (`/fonts/`), both OFL 1.1.

## Media (`public/media/v6/`, about 4.7 MB in all)

| File | Bytes | What it is | Made from |
|---|---|---|---|
| `hero-drone-2400.webp`, `hero-drone-1280.webp` | 59,104 / 18,772 | drone cut-out with alpha | NSKO drone ad concept render S1 (macro) |
| `drop-part0.webp` to `drop-part3.webp` | 49,286 together | the four layers of the break-apart | NSKO drone ad concept render S2 (exploded) |
| `storm-1600.mp4`, `storm-960.mp4`, `storm-poster.webp` | 653,106 / 237,652 / 42,756 | 4 s swarm loop, H.264, no audio | NSKO drone ad concept film V2 |
| `case-1280.mp4`, `case-800.mp4`, `case-poster.webp` | 2,279,997 / 680,590 / 149,274 | 8 s case loop (forward then reverse), H.264, no audio | NSKO drone ad concept film V1 |
| `aid-1600.webp`, `aid-960.webp` | 210,674 / 70,076 | medical delivery still | NSKO drone ad concept render S5 |
| `pilot-1600.webp`, `pilot-960.webp` | 28,510 / 11,748 | headset still | NSKO drone ad concept render S4 |
| `concrete.webp`, `concrete-dark.webp`, `grain.png` | 117,270 / 15,238 / 89,966 | board-formed concrete and film grain | drawn in code (`media_v6.py`, fixed seeds) |
| `v6media.json` | 17,553 | geometry for the page (silhouette paths, layer offsets, callout anchors) | `media_v6.py` |

All drone pictures and films are computer-made concept images from NSKO's own drone ad (no new paid generation for v6).
The drone is a concept: the page labels it "Concept" and every feature "Planned capability". The pilot in `pilot-*` is a
computer-made person and is used only as a product demo ("Fig. 03 · Product demo · Concept"), never as team, staff,
member or testimonial. The Lab cards reuse the live site's own Lab media in `/media/v5/lab/`. The four What we build
clips (`tile-*.mp4`, posters `tile-*.webp`) are crops of NSKO's own Lab demo films (7.5 to 11.5 s, product render only,
clear of the films' captions), labelled on the page as simulations.
Rebuild with `python3 site-src/v6/tools/media_v6.py` (needs the ad's source renders) and `python3 site-src/v6/build_v6.py`.
