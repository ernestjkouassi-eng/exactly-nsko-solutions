# GN BETS (source)

Live at https://nskosolutions.co.uk/gnbets/. The built app is copied into `public/gnbets/` (see below).

- `app/`: Vite + React + TS web app. Build with `npm ci && npm run build`, then copy `dist/` to `../public/gnbets/`.
- `engine/`: Dixon-Coles model, factors, value detection and the walk-forward backtest (`npm run backtest`).
- `functions/gn-ingest/`: Supabase Edge Function (data feeds + predictions). Bundle with esbuild into one file and deploy.
  `gn-ingest.deployed.js` is the exact bundle currently deployed.
- `docs/`: go-live checklist and user guide sources.

Database: Supabase project `rluiyojdvkahfjuugqzt` (tables `gn_*`, RLS on all). Timers: pg_cron jobs `gn-*`.
Secrets (Supabase Edge Function secrets): `APIFOOTBALL_KEY`, `ODDS_API_KEY`, optional `GN_API_TIER=paid`. Timer secret lives in Vault (`gn_cron_secret`).
