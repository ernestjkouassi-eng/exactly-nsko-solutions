# NSKO Solutions v4.2 launch log

## 2026-11-24
- Missing: `nsko-assets/` folder was not in this session. Missing files: whole folder, including `demo/wellspring/`, any brand photos and footage. Placeholders used: new Blender renders made in-house; Wellspring panel shows a still and the label "Simulated data" until the demo files arrive.
- Decision: D-DIN from the official Datto release (SIL Open Font License 1.1), self-hosted. Only Regular and Bold exist, so 500 maps to Regular, 600 to Bold.
- Decision: 3D objects made in Blender from code (no stock models), rendered at native size and never upscaled (Ernest's note on zoomed, soft images).
- Decision: hero is a 120-frame turntable over a 100° arc so the N stays readable; scroll and drag move it.
- Decision: the admin gets its own free Supabase project, so turning off public sign-up never touches the NSKO fitness app.
- Rollback: previous site is commit df6138c on `main`. Cloudflare keeps earlier Worker versions too (Deployments, Rollback).
- Decision: admin is a new free Supabase project `nsko-solutions-admin` (London). Owner account created for the allow-listed email; data needs two-step sign-in (aal2) by database rule.
- Decision: "Send pack" marks the request approved and opens a ready email in Ernest's own mail app. Nothing is emailed to anyone automatically.
- Decision: social plan saved as 9 drafts in the Content studio. Nothing posted.
- Grants: 11 calls found by web search on 24 Nov 2026. Official sites were blocked from this session, so each needs checking on the funder page. Two open now with near deadlines: BridgeAI Deployment Catalyst (8 Dec) and Full ADOPT Round 10 (about 2 Dec, farm-led only).
- Decision: film soundtrack is synthesised in-house, so there is no music licence to manage.
- Fix: branch previews failed on Cloudflare because the KV store had no ID in `wrangler.jsonc`. ID added (not a secret).
- Lighthouse (mobile, local server): performance 97, accessibility 97 after fixes, best practices 96, SEO 100. LCP 2.3 s, CLS 0.
- Assets pack received: `assets-source/` now holds tokens.json, the 8 logo SVGs (plus PNGs), README-ASSETS.md and the Wellspring demo.
- Logo fix: the supplied logos used #FF4F00 for the orange fragment. Regenerated with #E8541A as the pack instructs (`scripts/make_logo_pack.py --fix`).
- Wellspring: live at /demo/wellspring/ (noindex). The site copy self-hosts three.js r128 and the fonts and moves the script to app.js, because the site blocks outside scripts. The supplied file is unchanged in assets-source.
- Still missing (heavy media, style reference only): board/, references/uploads, references/frames, prompts/, and the munchnow video.
- Cloudflare branch previews fail (no build log visible from here). Ernest asked for v4.2 to replace the live site, so it ships from `main` after local QA. Rollback: Cloudflare Deployments, or revert to commit df6138c.
- v4.2.1 (Ernest's feedback): Next button fixed on iPhone (scroll-snap paused while scrolling); dots moved to the right edge on phones; no dead space above headlines; hero is a 3D slider (N, then the NSKO R1 robot arm); five product sections (robot arm, defence, healthcare, 3D building model, watch) with live 3D, 360° spin, explode and reassemble, zoom to a part. All products branded NSKO SOLUTIONS. Defence shown unarmed.

## 2026-12-10
- NSKO QUANT live demo removed (10 Dec 2026, Ernest's request: "I don't want any demo"). Deleted public/quant/, the Worker's quant.* hostname case, the /quant/ headers and every "live demo" link. The /nsko-quant/ product page stays; quant.nskosolutions.co.uk is a separate Cloudflare Pages project.

## 2026-12-26
- NSKO QUANT page (/nsko-quant/) and GN BETS (/gnbets/) removed from the site at Ernest's request ("Remove nsko quant and gn bets"). Links taken out of nav, footer and menu; old paths redirect to the home page. quant.nskosolutions.co.uk (separate Cloudflare Pages project) and the gnbets/ source folder are untouched. Rollback: revert this commit.
- quant.nskosolutions.co.uk taken down at Ernest's request (26 Dec 2026, "Yes" to taking the quant app down). Done without DNS changes: the Cloudflare Pages project nsko-quant-web now builds a redirect (every path 301 to https://nskosolutions.co.uk/). Rollback: set the project build command back to "npm ci && npm run build" (root nsko-quant, output www/dist) and redeploy branch claude/nsko-quant-v2, or roll back to deployment 3f0485ec in Cloudflare. The Fly engine (nsko-quant-engine) and Supabase project were NOT touched.
- v5 "warehouse walk" built on branch site-v5-warehouse (not live; main untouched). New home (scroll film over the Blender walk, 8 stops from BRIEF s10), /services/ from services.json (ex VAT, credit rule), Trust/Privacy/Security restyled with the same words. Old v4.2 URLs 301 in the Worker (/start -> /#start, /capabilities/* -> /services/, /lab/{quadruped,architecture,watch,pendant} -> /#lab, /lab/portfolio -> /#start, /projects/* and /impact -> /). Favicon now the purple N tile (old orange N gone). Unrendered walk frames are filled from stop stills by scripts/v5_frames.py: re-run it when the queue finishes, then build_v5.py. Rollback: do not merge, or revert the merge.
- v5 enquiry form (branch site-v5-warehouse): stop 8 and /start/ (now its own page again, no longer redirected). Three steps: details (name, email, company optional, service, idea, rough budget band), check your details (Edit or Confirm and send), sent with a reference NSKO-XXXXXX from the server. Posts to the existing /api/brief: every enquiry now goes into KV so the /hq Inbox lists it (with reference, service and budget), with a copy to Supabase only if its key is set; email via Resend only if RESEND_API_KEY and CONTACT_TO are set. Turnstile, honeypot and 5-per-hour limit kept. Works without JavaScript (the server shows its own check page). Turnstile widget only appears when the site is built with TURNSTILE_SITEKEY: if TURNSTILE_SECRET is set in Cloudflare but no site key is given at build, every enquiry would fail the spam check, so set both or neither. Rollback: revert this commit.
