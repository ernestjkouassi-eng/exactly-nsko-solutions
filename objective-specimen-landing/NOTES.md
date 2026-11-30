# The Objective Specimen: pre-launch landing page (client preview)

Built by NSKO Solutions as a private concept preview. Passcode: **0014**. The code is set in one place: `site/src/lib/passcode.ts`.
Preview path: `/preview/objective-specimen-218a3f6a/`. The build output is in `site/dist/`.

## What is AI-generated

Nothing on this page is AI-generated. No AI images, no AI video and no paid services were used.

- Every 3D moment runs live in the browser, written in code with Three.js and React Three Fiber. That covers the liquid pool, the dark "tendril", the ferrofluid spikes, the tubs, the DNA helix, the clouds and the steel-truss gym.
- The tub labels, the lid mark, the cloud shapes and the binary flecks are drawn in code (canvas) when the page loads.
- The OG share image (`og.png`) and the icons were rendered from code. The OG image carries the NSKO watermark.
- The only real photography and footage are the client's own assets: the founder clip and the Camp 01 group photo. Their watermarks were already burned in.
- The Tudo creatine tub was used only as a reference for shape, material and lighting. None of its branding appears anywhere.

## Placeholders

These are stand-ins. The client should confirm or replace them before launch:

- **Product names:** `001 · ENCODE` (Creatine), `002 · SPECIMEN` (Daily Capsules) and `003 · SHRED` (Thermogenic). The spec lines on the labels are also placeholders: serving sizes, weights and ingredients such as "Vitamin D3 · Zinc · Magnesium" and "Caffeine · L-Carnitine". The back of every label reads "Concept packaging only. Not a real product listing."
- **Camp 02:** "By invitation", "24 places" and "19 spots" (in the app card) are illustrative numbers.
- **Quote line:** "Discipline is the only shortcut." is a placeholder until Joba approves a real line.
- **Specimen Score 61** and "Verified by the founder" are demo values in the floating app cards.
- **Launch timing:** "Launching Q4 2026" appears as given in the brief.

## The founder clip used

`founder.mp4` / `founder.webm` (poster `founder.jpg`): Joba seated in the glass-walled gym, 720×1024 portrait. It is cut at **10.8 s**, before the screen-recorder UI appears. The NSKO watermark is burned in. The clip autoplays muted, loops and plays inline on phones, with a sound toggle. "Watch the film" in the hero scrolls to it and turns the sound on.

## Phone simplifications

The page aims for 60 fps on a mid-range phone. On phones:

- Screen sharpness (pixel ratio) is capped at 1.5, and antialiasing is off.
- The liquid surface uses fewer polygons (130 grid steps instead of 230).
- The ferrofluid has fewer spikes (64 instead of 120), and the DNA coil around the tub has fewer beads (90 per strand instead of 170).
- There are fewer clouds (40 instead of 80), at smaller texture sizes.
- The big "Born of Discipline" helix uses a cheaper glossy cobalt material instead of real glass refraction. It also has fewer beads (70 instead of 140 per strand) and fewer binary flecks (260 instead of 900).
- The tub labels are drawn at half resolution.
- The floating app cards lift out of the phone with less depth and spread, so they stay on screen.
- Every 3D scene loads only when it comes near the screen and pauses when it is off screen. The founder video also pauses off screen.
- Nothing heavy loads before the passcode is entered.
- Visitors who turn on "reduce motion" get calm, still versions of every scene, showing their final states, with no scroll pinning.

## Other notes for deployment

- **Waitlist:** the form posts to Supabase `os_join_waitlist` with the publishable key only. It has a hidden honeypot field. One test entry was made with `waitlist-test@nskosolutions.co.uk`, which became **Specimen Nº 001**. It can be deleted from the table before launch.
- **App demo:** the phone frame loads `/demo/objective-specimen-b9f04eec/`. Once the landing passcode is accepted, the page sets the demo's own unlock key (`sessionStorage['os-demo-unlocked'] = '0014'`). The demo then opens without asking for its passcode again.
- **Security policy:** the build adds a matching Content-Security-Policy meta tag, and the page works within it: no inline scripts, no eval and no external CDNs or fonts. All fonts (Instrument Serif, Unbounded, Geist Mono) are self-hosted.
- **Search engines:** `noindex,nofollow` is set, and `robots.txt` disallows everything.
- **Protection:** the whole page has a diagonal "NSKO SOLUTIONS · PREVIEW · NOT FOR USE" layer and a corner badge. Right-click and drag are disabled on images, video and 3D canvases.
