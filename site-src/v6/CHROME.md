# v6 shared chrome (header, menu, footer, form, ad player)

One look for every page of nskosolutions.co.uk. Owned by the web lead (Agent 3). Page groups USE these files; they do
not edit them. Ask the lead for a change.

| File | What it is | Built to |
| --- | --- | --- |
| `site-src/v6/site.css` | fonts, tokens, base, header, menu sheet, footer, chips, pills, ad player, enquiry form, inner-page blocks, Vigie feature list | `/css/v6-site.<hash>.css` |
| `site-src/v6/site.js` | menu sheet (open, close, Escape, focus trap) and the 30 s ad players | `/js/v6-site.<hash>.js` |
| `site-src/v6/chrome.py` | Python helpers that write the page around your content | (imported by build scripts) |
| `site-src/v5/enquiry.js` | the Start a project form logic (unchanged from v5, posts to `/api/brief`) | `/js/v6-enquiry.<hash>.js` (`chrome.ENQ_JS`) |

Hashed names change when the file changes, so `_headers` caches `/css/v6-*` and `/js/v6-*` for a year.

## Put an inner page in the chrome

```python
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'site-src/v6'))
import chrome as C

css = C.css_asset(C.R / 'site-src/v6/pages/pages.css', 'pages')       # your own CSS, optional
inner = f'''
<section class="pg">
  <div class="pg-top">
    <p class="kicker mono"><span>Services</span> Prices</p>
    <h1 class="pg-h1">Services <span class="goth">and prices</span></h1>
    <p class="pg-lede">...</p>
  </div>
  <div class="pg-sec"><h2>...</h2> ... </div>
</section>'''
C.write('services/index.html',
        C.page('/services/', 'Services and prices · NSKO Solutions', 'Meta description...', inner,
               css=[css], current='/services/'))
```

`C.page()` gives: `<head>` (title, description, canonical on nskosolutions.co.uk, Open Graph and Twitter tags, icons,
manifest, font preloads, shared CSS then yours, the Turnstile site key meta when `TURNSTILE_SITEKEY` is set), skip
links, the header with the current item marked, the menu sheet, `<main id="main">`, the footer, JSON-LD (`ld=`), then
`site.js` and your `scripts=[...]` (deferred). It runs the banned-word guard on the whole page and fails the build on
a hit.

Arguments: `robots='noindex'` for pages that must not be indexed (the 404 page); `skip_start=False` on a page that
has no Start link; `extra_head=` for preloads; `after_main=` for things that sit outside `<main>` (JSON data, a
fixed stepper); `allow=(' AI ',)` ONLY for existing Lab notes that the brief says to keep (never for new copy).

No inline `<script>` with code: the site's Content Security Policy blocks it. Use a file (`C.js_asset`). JSON blocks
(`type="application/json"`, `application/ld+json`) are fine.

## Building blocks (in site.css)

- Type: `.disp` (Anton), `.cond` (Archivo Condensed), `.goth` (Fraktur, powder on dark), `.mono` (JetBrains Mono),
  `.kicker` (mono label with a rule).
- Chips (honest labels): `.chip` + `.chip-pw` (powder), `.chip-ol` (outline), `.chip-lt` (on light), `.chip-sm`,
  `.chip-lg`. Words: Concept, Planned capability, Simulated data, Saved example run, Real satellite data, Rendered scene.
- Buttons: `.pill` (purple), `.pill-sm`, `.pill-lg`, `.pill-xl`, `.pill-ol` (outline), `.pill-lt` (cream); `.txt-link`; group them in `.btn-row`. Every tap target is at least 44 px.
- Page: `.pg`, `.pg-top`, `.pg-h1`, `.pg-lede`, `.pg-sec`, `.pg-h2`, `.pg-h3`, `.note`, `.crumb`, `.panel`,
  `.panel-lt`, `.grid-2`, `.grid-3`, `.tbl` (price tables), `.sec-conc` (concrete band).
- `.vg-feats` / `.vg-who`: numbered feature list and audience cards (NSKO Vigie on the homepage and `/vigie/`).

Colours: black, charcoal and concrete greys; purple `#6A2BDB` for buttons and big areas only; powder `#B6DFF5` for text
accents on dark (never purple text on dark); cream for light panels. No orange, red, tan, amber, glow, gloss or
purple-to-pink gradients.

## The enquiry form

`C.enquiry_block('/start')` returns the same form as the live site (`/api/brief`, the `website` honeypot, radio
tiles, review step, Turnstile when the key is set). The argument is the hidden `source` value that enquiry reports
filter on: keep the live values, `/start` on /start/ and `/#start` on the homepage (no trailing slash). Add
`C.ENQ_JS` to `scripts=`. Styles for the form on dark are in site.css (`.enq`, `.fld`, `.tiles/.tile`, `.enq-btn`, ...).

## The 30 s ad player

`C.adp(name, label, bar, note_html, tag='Concept film', lazy=True, still_tag=None, still_bar='Still')` for `name` in
`vigie`, `drone`, `lagune`, `prototype`. Shows the poster and a muted 8 s teaser (only while on screen, after the page
has loaded and gone idle, never with reduced motion or Save-Data; on phones it also waits for the first touch, key,
wheel or a short scroll, so a phone downloads no teaser on first load); "Play the 30 s ad" loads the 1080p file (720p
on phones or Save-Data) with sound.

Still slot (31 Dec 2026): `C.ad_ready(name)` is true once `public/media/v6/<name>-ad-1080.mp4`, `-ad-720.mp4` and
`-teaser-720.mp4` all exist. Until then `C.adp` returns `<figure class="adp adp-still">` with the poster picture only
(tag `still_tag`, bar `still_bar`): no `<video>`, no `data-adp`, so no media request can fail. Copy the three encodes
and the two posters (`<name>-ad-poster.jpg`, `-ad-poster-720.jpg`) into `public/media/v6/`, rebuild, and the slot
becomes the click-to-play player by itself. Today NSKO Lagune and NSKO Prototype are still slots (posters from current
renders, `site-src/v6/tools/media_changes.py`). The poster is a
`<picture>` under the videos: 720 px on phones, 1600 px wider, lazy unless `lazy=False` (a player in the first
screen). Files come from `scripts/encode_ads.sh`. The note under it is where the honest line goes. On /warehouse/ a
swipe on the player walks the stop like the rest of its panel. Without JavaScript a `<noscript>` player with the
poster and both files stands in (Chrome forces controls onto every video when scripting is off and paints a
posterless one grey, so the picture under it would not show).

## Sitemap and manifest

`C.write_sitemap()` lists every public route that exists in `public/`, minus anything `public/robots.txt`
disallows. robots.txt disallows `/vigie/globe/` only (31 Dec 2026), so `/vigie/` is in, with `/lagune/`,
`/prototype/` and the Lab pages in `C.LAB_PAGES`. `C.write_manifest()` writes `manifest.webmanifest`.
`scripts/build_v5.py` and `site-src/v6/build_v6.py` both call them, so run order does not matter.

## The NSKO Lab lists

`site-src/v5/lab.json` keeps every demo. `"retired": true` takes one off the site (31 Dec 2026: Factory, Land, Parts,
Build, Scan, Pulse, Circuit); `"part_of"` shows one inside another product (NSKO Orbit inside NSKO Carrier). From that:
`C.LAB_SHOW` (Lab cards on the homepage, `/lab/` and the warehouse: Robotics, Breach), `C.LAB_PAGES` (pages that are
built: those two plus Orbit, reached from the Carrier stop and the Drones and robots prices), `C.LAB_RETIRED`. Retired
pages are not built; `build_v6.py` writes their 301s to `/services/` between the `# retired NSKO Lab demos` markers in
`public/_redirects`. Their source stays, so one can come back by removing `"retired"`. NSKO Land's app stays at
`/lab/land/app/` (`"keep_app": true`) because the Vigie globe's Land panel uses it.

## Build order

```
python3 scripts/v5_vigie.py        # only when the globe app changes (keeps the /vigie/ chrome page, app at /vigie/globe/)
python3 scripts/build_v5.py        # inner pages + Lab pages (until the page groups move them to the chrome)
python3 site-src/v6/build_v6.py    # homepage, /vigie/, /warehouse/, /lagune/, /prototype/, sitemap, manifest, Lab 301s
```
