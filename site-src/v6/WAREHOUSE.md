# /warehouse/: the warehouse walk

The v5 homepage walk, moved to its own page. A rendered film of the pearl-white NSKO warehouse is drawn on a canvas;
scrolling (or one swipe, or the Next pill on phones) walks the camera from stop to stop, and each stop shows a black
panel with honest labels.

| File | Role |
| --- | --- |
| `site-src/v6/warehouse.json` | the stops, in walking order (the only file to edit for content) |
| `site-src/v6/warehouse.js` | the walk engine (from `site-src/v5/walk.js`, with every phone fix kept) |
| `site-src/v6/warehouse.css` | film, stops, panels, phone snap rules, Prev / Next pill |
| `site-src/v6/build_v6.py` → `warehouse_page()` | writes `public/warehouse/index.html` |
| `public/media/v5/walk.json` + `walk_h/`, `walk_v/`, `walk_p/` | the film frames (1,200 frames, 24 fps; landscape, portrait, light phone set) |

Build: `python3 site-src/v6/build_v6.py`.

## Stops

Each stop in `warehouse.json`:

```json
{"id": "vigie", "code": "OBJECT 002", "title": "NSKO Vigie", "line": "...",
 "status": ["Real software", "Simulated data"],
 "walk": {"arrive": 377, "rep": 421, "leave": 437},
 "gap": "75vh", "h": "190vh",
 "media": {"type": "ad", "name": "vigie", "bar": "...", "label": "...", "note": "the honest line"},
 "link": {"href": "/vigie/", "label": "Open Vigie"}}
```

- `walk`: film frames. The camera reaches `arrive` as the stop starts, rests on `rep` while the panel is up and is at
  `leave` when the stop ends. The gap before the next stop walks from `leave` to the next `arrive`.
- `walk: null`: a panel-only stop. The camera stands still on the frame the previous stop left on, so you can add a
  stop (a video, a still) without rendering new frames.
- `h`: how long the stop holds (scroll length); `gap`: the walk before it. Phones use fixed snap lengths.
- `media.type`: `ad` (a 30 s ad: `drone`, `vigie`, `lagune`, `prototype`; until its three encodes are in
  `public/media/v6/` the slot shows the poster only, with `still_tag` and `poster_alt`; see CHROME.md) or `image`. An image takes `media`
  (the largest file's name in `public/media/v6/`, without `.webp`), `srcset` (`[[name, width], ...]`), `w`, `h` and
  `alt`. Add `apart` (`media`, `srcset`, `alt`, `button`) for a second picture of the same object taken apart: the
  panel then shows a toggle button (hidden until warehouse.js is running) that swaps the two.
- `status`: honest chips, first one powder. Use the site's words: Concept, Planned capability, Simulated data, Saved
  example run, Real satellite data, Rendered scene. Never "Coming soon".
- `{"lab": "<key>"}`: a Lab stop. Name, one-line description, chips and picture come from `site-src/v5/lab.json`; the
  button opens `/lab/<key>/`. `lab_defaults` sets their `h` and `gap`.
- `kind`: `intro` (first stop, `<h1>`) or `end` (last stop, adds the email line).
- `code_name` (the name in the OBJECT line, if not the title), `title2` (a smaller second title line), `note2` (small
  print under the chips), `links` (several buttons; the first is purple), `packs` (add-on pack chips under the
  media). A stop with `title2` or `note2` steps them aside on short phones and on a phone held sideways (the OBJECT
  line and the buttons stay); `packs` also wait for the full page there.

### The stops today (31 Dec 2026)

Seven stops: the door; OBJECT 001 NSKO Carrier + NSKO Orbit mission control (the drone ad, with buttons to take the
drone apart and to open `/lab/orbit/`); OBJECT 002 NSKO Vigie; OBJECT 003 NSKO Lagune (the floating bin: a still
slot until its 30 s ad is final, chips Concept and 3D visualisation, the Brand, Water and Weather add-on packs, link
`/lagune/`); the two Lab stops (NSKO Robotics, NSKO Breach); Start. NSKO Nightjar and the retired Lab demos are gone;
old homepage links `/#door` and `/#nightjar` are sent here by home.js, and `/#lagune` is a homepage section again.

Known limit: the film still has the old NSKO Lagune (the robot in the glass water tank, frames ~465-556), so the
Lagune stop rests on the wide hall shot just after it (walk 559 / 564 / 568, the NSKO wall) and the tank is only
walked past. The bench wall (frames ~690-790) still shows the old service names. Re-render those legs when the
floating bin goes into the warehouse scene. On short laptop screens (860 px tall or less) a panel with a film puts the words on the left and the
film on the right.

### The Lab stops

The Lab hall is frames ~930-1042. The two Lab stops sit at reps 946 and 998 (arrive = rep - 3, leave = rep + 3); the
other plinths are walked past (their demos are retired, see CHROME.md). The plinths in the film are not one-to-one
with the Lab demos, so each panel shows the demo's own picture; the backdrop is the hall, not that product.

### Add a stop

1. Add an entry in `warehouse.json` where it belongs in the walk (frames must keep going forward).
2. No new frames? Use `"walk": null` and a `media` panel.
3. `python3 site-src/v6/build_v6.py`, then check at 390x844 (Next pill, one stop per tap) and 1440x900.

## Render new walk frames

The film comes from the Blender warehouse scene in the NSKO films project (camera path `walk`).

1. Render the landscape camera to `/var/tmp/nskofilms/frames/warehouse/walk_h/f_%04d.png` and the portrait camera
   to `.../walk_v/f_%04d.png` (same frame count; see the header of `scripts/v5_frames.py` for sizes and the stop
   timing file `films/blender/warehouse/walk_plan.json`).
2. `python3 scripts/v5_frames.py` encodes them into `public/media/v5/walk_h/`, `walk_v/`, `walk_p/` and rewrites
   `public/media/v5/walk.json` (frame list, size, version). The page picks up the new version through the hashed
   `walk.json?v=` link on the next build.
3. If the stops moved in the new film, update the `walk` frames in `warehouse.json` (a contact sheet of the frames is
   the quickest way to pick them), then rebuild.

## Phone rules kept from v5

Snap mode on phones and small touch screens; one swipe or one tap of Next = one stop; a fast flick is braked at the
next stop; taps after a swipe always land; video controls, the ad player, the menu sheet and form fields take the
finger natively; the 540 px frame set on phones loads only the legs near you; reduced motion shows one still per stop
and plain scrolling; no sideways scroll.
