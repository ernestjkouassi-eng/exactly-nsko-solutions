# NSKO Solutions v6 "street": design plan

Brief: Ernest, 29-30 Dec 2026 ("street, urban ... modern, Gen Z ... no corporate, no suits"), direction doc
`nsko/nsko-solutions/films/docs/STREET-LUXE.md`. A streetwear label's drop page crossed with a stark album-rollout
site and industrial-label graphics, that still sells software, apps and hardware to a big company.
Prototype: `public/preview/v6/index.html` (noindex). Not linked from the live site.

## Palette (accents stay accents)
| Token | Hex | Use |
|---|---|---|
| black | #0A0A0B | page, hero, drop, footer |
| charcoal | #1A1C20 | cards, hairline fills, the light pool behind objects |
| concrete | #2A2C31 / #6E7178 / #B9B9B6 | rules, secondary text on black (#9A9DA3 min for small text) |
| cream | #F7F5FF | light sections (Lab shelf), text on black |
| white | #FFFFFF | type on black, piping flare |
| purple | #6A2BDB (deep #4B1BA8) | the one solid action ("Start a project"), one marquee band |
| powder | #B6DFF5 | piping lines, labels and dots on dark, the sensor eye |
| ink | #1A0F3D | small fills only |
No orange, red, tan or amber. No glow, no gloss on graphics, no purple-to-pink gradients. Purple never carries text
on black (powder or white does).

## Type
- Display: **Anton** (OFL), caps, line-height 0.82-0.86, tracking -0.01em, sizes up to 24vw, bleeding off the frame.
- Condensed UI and subheads: **Archivo** variable, width pinned at 62, weight 500-900 (OFL).
- Accent: **UnifrakturCook** (OFL, Reserved Font Name: served as the original file). One word per screen at most.
- Stencil tags: **Big Shoulders Stencil** 800 (OFL).
- Labels: **JetBrains Mono** 500, uppercase, 11-13 px, tracking 0.14-0.18em (`OBJECT 001 / CONCEPT`).
- Body: **Inter** 400/500 (already on the site).
Scale (desktop / phone): mega 22vw / 30vw · h1 120 / 64 · h2 72 / 44 · h3 32 / 26 · body 18 / 17 · label 12 / 11.

## Motifs
- **Contour piping**: thin powder lines that trace the drone's silhouette (traced from the render, not drawn by
  hand), drawn on with the clock; a short white dash runs along them like reflective trim catching a light.
- Raw board-formed concrete (procedural, seeded), film grain (static tile, stepped by the clock), hard single-light
  pools behind objects, deep shadow.
- Marquee tickers (one black, one purple band), oversized type bleeding off the edge, stencil tags, mono spec
  labels, a round "varsity" badge that turns slowly (N mark from the logo files, text on a circle).
- No arrows anywhere: words ("Next", "Open", "Scroll") and plus/minus only.

## Sections
1. **Hero** (black): nav (logo, Work, Lab, Services, Start a project pill); "COMPLEX / MADE REAL." in Anton across
   the frame, the drone cut out between the type layers with an outline copy of the type on top; contour piping;
   mono tag row; badge; ticker "SOFTWARE · APPS · HARDWARE · ROBOTICS · BUILT BY NSKO".
2. **The drop** (black, pinned): "NSKO DRONE / OBJECT 001 / CONCEPT". Scroll breaks the drone into its four parts
   (canvas, same method as the approved ad), callouts trace out to the planned features, spec list lights up in
   step. Every feature is labelled planned; a stencil "CONCEPT" stamp sits under the copy (desktop) and a large
   Concept chip in the code line (all sizes), readable even when the page is filmed and watched small.
3. **No suits** (light concrete): "NO SUITS. NO TIES. JUST THE *Work.*", a stencil "FIXED SCOPE + REAL DEMOS" (from
   the Trust page), a short plain paragraph, the ways a
   big company can trust the room (written plan, fixed quote, NDA before you share, you own what we hand over),
   "Built by NSKO."
4. **What we build** (black/cream checkerboard): the four real services with prices from the live site, each with
   a clip from its Lab demo film (1080p product render, a simulation, cropped clear of the film's captions,
   tools/media_v6.py tiles) in a framed window and the Lab's own honest labels.
5. **The field** (full bleed): storm swarm loop "A storm of them.", medicine delivery, case lift-off, pilot with
   headset (product demo only). All "Concept / Planned capability", with a Concept tag on each picture.
6. **The Lab** (cream shelf, pinned horizontal strip on desktop, swipe strip on phone): the ten Lab demos with
   their lab.json labels and an Open link each.
7. **Start** (black): purple ticker, "BRING US THE HARD *Problem.*", Start a project, free 20-minute intro call,
   how a project starts (4 steps from the live site), footer with the big lockup.

## Capture mode (for the 20 s film)
`?capture=1`: no CSS animation or transition runs. One function `render(t)` sets every moving thing from the clock
`window.__t` (seconds) and the scroll position: intro, marquee, badge, piping, grain step, reveals, the drop
break-apart, the Lab strip and every `<video>` frame. `window.__seek(t, scrollY?)` sets the clock (and optionally
the scroll), seeks all videos to `t` modulo their length (awaits `seeked`), renders and waits two animation frames
so the frame is painted; it returns a Promise. `window.__ready` resolves when fonts, images (decoded) and the videos
are in. In capture mode each clip is fetched whole and played from a blob URL, so it can be seeked frame-exact on any
static server (a server without range requests cannot seek an mp4), and lazy images load eagerly. Seeks land on the
middle of a frame (`data-fps` on each video), and each video is shown through a canvas that gets the seeked frame
drawn into it, because a `<video>` is not painted in step with a seek. Transforms are 2D in capture mode, so the same
`(t, scrollY)` gives the same pixels whatever was shot before. `window.__capture` lists section offsets for planning the scroll path.
No `Math.random`: a seeded mulberry32 for anything that needs noise. Without `?capture=1` the same `render(t)` runs
on requestAnimationFrame with real time; reduced motion stops the marquee, the badge, parallax and video autoplay.
