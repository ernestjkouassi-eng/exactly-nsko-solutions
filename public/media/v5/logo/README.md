# NSKO Solutions logo files

**Traced from Ernest's board on 26 Dec 2026, because no source file exists.**
The only source is his board picture `concepts/logo-faceplate-board.png` ("C The Faceplate"). Nothing here
was redrawn from imagination, retyped in a font, or drawn by an AI model. **If a master logo file turns up,
replace these files with it** (and rebuild the 3D logo from it: `logo3d.py` reads `build/trace.json`).

## Files

| File | What |
|---|---|
| `nsko-n.svg` / `.png` | The N, white (#FFFFFF), transparent background |
| `nsko-n-black.svg` / `.png` | The N, black (Obsidian #0B0B0D) |
| `nsko-lockup-white.svg` / `.png` | N + NSKO + S O L U T I O N S, white, for dark backgrounds |
| `nsko-lockup-black.svg` / `.png` | Same, black, for light backgrounds |
| `nsko-tile-purple.svg` / `.png` | App-icon tile: white N on matt purple #6A2BDB |
| `nsko-tile-dark.svg` / `.png` | App-icon tile: white N on Graphite #1A1C20 |
| `nsko-wordmark-white.svg` / `-black.svg` / `.png` | NSKO + S O L U T I O N S only (the lockup's own word paths and spacing), used under the 3D N in the logo ending |
| `nsko-feed-mark-white.svg` / `-black.svg` | Feed mark: the N + NSKO letters without the S O L U T I O N S line, for feed posts, stories, ad footers and small corners. Placed from the traced paths (not redrawn) by `films/social/common.py` `feed_mark_svg()`, written by `social/logo_pack.py`; code renders it with `common.mark_nsko(height)` |
| `nsko-logo-3d.blend` + `logo3d.py` | The faceplate N in 3D, built as a real part: white satin shell (4 mm edge radius), black glass visor 13 mm back with a polished edge, solid machined bezel, 1.2 mm panel gap with a rubber seal, brushed back plate with six cap screws, one matt purple dash |

PNGs are 2048 px on the long side. Spacing in the lockup is exactly as drawn on the board. Tiles: size,
corner radius (23.4 % of the tile) and N size/position measured from the board's tiles.

## How it was traced (`tools/`)

1. `trace.py` - every flat N on the board (lockup, dark tile, purple tile, circle badge, small N: five copies)
   is enlarged 8x from its anti-aliased edge, contoured at 50 %, normalised and averaged (signed distance
   fields), then fitted with smooth Bezier curves, straight edges snapped straight. "NSKO" and "SOLUTIONS" are
   traced from the lockup the same way; letters drawn twice (S, O) are averaged; symmetric letters are
   averaged with their own mirror image.
2. `wordgeo.py` - the wordmark's straight edges and arcs are measured off the trace by least squares and
   rebuilt as exact lines and elliptical arcs (removes board pixel noise that showed when printed large).
3. `make_svgs.py` - writes the SVGs and PNGs.
4. `check.py` - renders the SVGs back over the board at the same scale and measures the gap. Proof images:
   `/var/tmp/nskofilms/review/logo/overlay_*.png`, numbers in `build/check.json` / `build/check.txt`.

Result (gap between traced outline and the board, % of the glyph's height): the N is within 0.05 % on average
and 0.3 % at worst on all four big copies; NSKO 0.07 % average; SOLUTIONS (only 22 px tall on the board)
about 0.4-0.6 % average, under 1 board pixel at worst. Colours: the board's flat N is pure white; black is
Obsidian; the board's purple tile was a screenshot purple (#6840D0-ish), replaced by the brand's #6A2BDB.

## Rules

- Use these files exactly. Do not stretch, recolour (other than white/black/brand tiles) or retype.
- One purple thing on screen at a time. Purple is never used for words on black.
- Logo ending for every film: `blender/logo/ending.py` (3 s), words added by `edit/logo_text.py`
  (wordmark, "Complex made real.", nskosolutions.co.uk). 8 s reveal reel: `blender/logo/reveal8.py`.
- Finished clips (ProRes 422 HQ): `/var/tmp/nskofilms/out/logo_end_h.mov` (1920x1080), `logo_end_v.mov`
  (1080x1920), `logo_reveal8_v.mov` (1080x1920, 8 s). `edit/logo_after_queue.sh` waits for the render queue and
  makes them; to redo by hand: `python3 edit/logo_text.py end_h` (or `end_v`, `reveal8_v`).
- Bright look (default since 26 Dec 2026, Ernest: "The videos too shouldnt feel dark"): `blender/logo/bright.py` puts the
  faceplate on a seamless pearl cyclorama (soft key, softbox above, contact shadow, black glass kept black by a dark
  glossy-only world, slow 9 to 4 deg turn); `logo_text.py` sets the words in Obsidian / Graphite and opens from pearl.
  `NSKO_LOGO_LOOK=dark` renders the old black stage. Old dark frames: `frames/logo/*_dark`.
  Round 1 fixes (QA 26 Dec 2026): `bright.fix_dash()` rebuilds the dash as a clean rounded bar at render time (the
  bevel in `logo3d.py` leaves a zero-height fin at each end of the bar in `nsko-logo-3d.blend`, which rendered as
  thin purple pins; the .blend is not changed); bright renders use a fixed 5 samples with the OIDN FAST prefilter
  and no time cap (timing in `logolook.py`); the 8 s reveal's parts stand on the floor in a row (`reveal8.py`).
- The logo shots use the Khronos PBR Neutral view (`blender/logo/logolook.py`), not AgX: under AgX the dash
  cannot come out as brand purple. Measured on renders: dash RGB(123-126, 58-59, 239-240), target #7B3FF0.
