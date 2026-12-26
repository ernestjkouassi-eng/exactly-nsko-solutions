# NSKO Solutions website

## v5: the warehouse walk (branch site-v5-warehouse)
The home page is a walk through a warehouse at night (BRIEF s10): one scroll value drives the film, the words, the plan and the live globe.
Build: `python3 scripts/v5_frames.py` (walk frames + manifest; re-run when more frames are rendered), `python3 scripts/v5_media.py`,
`python3 scripts/v5_vigie.py`, then `python3 scripts/build_v5.py`. Sources in `site-src/v5/`. Old v4.2 URLs redirect in `src/worker.js` (MOVED).
Mount points for other builders: `#enquiry-mount` (stop 8, the form; posts to /api/brief) and `li[data-lab="<name>"]` (stop 7, the ten Lab bays).

Static site in `public/` plus a Cloudflare Worker (`src/worker.js`) for the contact form.
Deploy: connect this repo to Cloudflare (Workers & Pages, Git), deploy command `npx wrangler deploy`. Add the domain in `wrangler.jsonc` once named.
Settings in the Cloudflare dashboard (Variables and Secrets): `CONTACT_TO` (the inbox for briefs), `RESEND_API_KEY`, `TURNSTILE_SECRET`. The Turnstile site key goes in a `<meta name="turnstile-sitekey">` tag in `public/index.html`.
Open items: replace the stand-in hero head with the owned operator model, replace the stand-in skyline with owned footage, supply the Noa Ellsworth prompt.
