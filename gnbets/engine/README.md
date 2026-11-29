# GN BETS engine

The football prediction engine and backtest for GN BETS. It suggests value bets for users to
place themselves. It never connects to or acts on a bookmaker account.

Model version: **`gn-dc-1.1`** (exported as `MODEL_VERSION`; settings in `src/config.ts`).
The first release, `gn-dc-1.0`, is kept as `CONFIG_V1_0` so you can compare against it.

There are no dependencies. Everything in `src/` except `backtest.ts` is plain TypeScript with
relative `.ts` imports and no Node or Deno APIs. The same files run in Node (backtest) and in a
Supabase Edge Function (Deno). This was checked with Deno 2.2.

## Run

Needs Node 22.6 or newer.

```bash
npm test           # sanity tests (node --experimental-strip-types --test test/sanity.test.ts)
npm run tune       # tuning on 2022/23 ONLY (2021/22 as history) -> out/tuning.json (~75 s)
npm run backtest   # v1.0 and v1.1 (src/config.ts) on 2023/24 + 2024/25 -> out/backtest.json/.md (~30 s)
```

Tuning never writes the config itself. Copy the suggestion from `out/tuning.json` into
`src/config.ts` by hand. That way the published settings are always the ones you can see in the
file.

The backtest downloads `https://www.football-data.co.uk/mmz4281/{2122,2223,2324,2425}/{E0,SP1,I1,D1,F1}.csv`
into `data/` (cached, with 3 retries; it falls back to curl because Node's fetch ignores
`HTTPS_PROXY`). It writes:

- `out/backtest.json`: compact (about 8 KB, for the database): `{model_version, seasons, leagues, summary, by_market, by_league, equity_curve (at most 60 points), calibration, notes}`
- `out/backtest_full.json`: the same with every detail (full equity curve, all stats, tuning grids)
- `out/backtest.md`: a plain-English summary

## Files

| File | What it does |
|---|---|
| `src/model.ts` | Time-weighted Dixon-Coles model, xG/shots-on-target blend, score matrix, corners model |
| `src/factors.ts` | Adjustment layer: form, luck, Elo, head-to-head, absences, rest, travel, manager change |
| `src/value.ts` | Margin removal (normalise / Shin), edge, the 5% rule, confidence, reasons, stakes |
| `src/config.ts` | `CONFIG` (v1.1, live) and `CONFIG_V1_0`: fit options, pick rules, `markets_enabled` |
| `src/engine.ts` | `fitLeague()` and `predictMatch()` with the config applied (for the Edge Function) |
| `src/edge-entry.ts` | The single import for an Edge Function: `fitLeague`, `predictMatch`, `MODEL_VERSION`, `CONFIG` and types |
| `src/data.ts` | football-data.co.uk CSV parser, plus price fallbacks for files without Pinnacle |
| `src/walkforward.ts` | No-lookahead walk-forward driver |
| `src/backtest.ts` | Backtest CLI (Node only) |

## Using it in an Edge Function

```ts
import { fitLeague, predictMatch, MODEL_VERSION, CONFIG } from "./engine/src/edge-entry.ts";

// rows: about 3 seasons of ONE league, team names as football-data writes them.
const fitted = fitLeague(rows, new Date());   // CONFIG.fit applied; about 5 ms warm, under 40 ms cold
const out = predictMatch(fitted, "Arsenal", "Chelsea", {
  date: "2026-11-29",
  history: rows,                        // form, luck, Elo, head-to-head, rest days
  absences: { home: [{ player: "Saka", is_key: true, kind: "injury", position: "FWD" }] },
  restDays: { away: 2 },                // all competitions, if you have it
  travelKm: 300,
  managerChange: { away: "2026-11-10" },
  lineupsConfirmed: false,
  odds: [
    // best = best available price; reference = one book's full set; fair = exchange (BFE) if you have it
    { market: "1X2", best: [2.05, 3.6, 3.9], reference: [2.0, 3.5, 3.8], fair: [2.04, 3.65, 3.95] },
    { market: "OU", line: 2.5, best: [1.95, 1.95] },
  ],
});
// out = { model_version, prediction, factors, picks, analysis, markets_enabled }
// picks:    publishable picks only (enabled market and every rule passed)
// analysis: one row per quoted market: status "pick" | "analysis_only" | "no_value", plus `blocked` reasons
```

`LeagueModel` is plain JSON, so a fitted model can be stored and loaded again. Under v1.1 only
O/U 2.5 can publish picks. 1X2 is computed and shown as "analysis only, no pick". BTTS and
corners have model probabilities in `prediction` but no backtest evidence, so they are not
enabled either.

### Exported API

`src/model.ts`
```ts
const MODEL_VERSION = "gn-dc-1.0";
type MatchRow = MatchInput; // { date, home, away, hg, ag, hxg?, axg?, hst?, ast?, hc?, ac? }
function fitLeague(matches: MatchInput[], asOf?: Date | string, opts?: FitOptions): LeagueModel;
function fitLeague(matches: MatchInput[], opts?: FitOptions): LeagueModel;
function predict(model: LeagueModel, home: string, away: string, adj?: Adjustments, opts?: PredictOptions): Prediction;
function expectedGoals(model: LeagueModel, home: string, away: string): { home: number; away: number };
function scoreMatrix(lam: number, mu: number, rho: number, size?: number): number[][];
function matrixMarkets(m: number[][], goalsLine?: number): { pHome, pDraw, pAway, pOver, pUnder, pBttsYes, pBttsNo };
function goalsOverProb(pred: Prediction, line: number): number;
function cornersOverProb(pred: Prediction, line: number): number | null;
function poissonOver(mean: number, line: number): number;
function poissonPmf(mean: number, n: number): number[];
function dcTau(x: number, y: number, lam: number, mu: number, rho: number): number;
function estimateSotToGoals(matches: MatchInput[]): number;
function toDayNumber(date: string): number;
// types: MatchInput, MatchRow, FitOptions, LeagueModel, TeamRating, Adjustments, PredictOptions, Prediction
```

`src/factors.ts`
```ts
function computeFactors(model: LeagueModel, ctx: FactorContext): FactorResult;
function buildElo(history: MatchInput[], opts?: EloOptions): EloTable;
function eloExpected(rHome: number, rAway: number, hfa?: number): number;
function describeEffect(f: Factor): string;
const FACTOR_CAP = 0.12, TOTAL_CAP = 0.2;
// types: Factor {name, impact, text, homeMult, awayMult, uncertainty?}, Absence, EloTable, EloOptions,
//        FactorContext, FactorResult {factors, adjustments, homeMult, awayMult, uncertainty}
```

`src/value.ts`
```ts
const MIN_EDGE = 0.05;
function normalise(odds: number[]): number[];
function shin(odds: number[]): { probs: number[]; z: number };
function removeMargin(odds: number[], method?: "normalise" | "shin"): number[];
function poolProbs(model: number[], market: number[], w: number): number[];
function edgeOf(modelProb: number, odds: number): number;
function flatStake(bankroll: number, pct?: number): number;                 // 1-2% of bankroll
function kellyFraction(p: number, odds: number, cap?: number, fraction?: number): number; // 0.25 Kelly, cap 2%, >= 0
function kellyStake(bankroll: number, p: number, odds: number, cap?: number, fraction?: number): number;
function selectionsFor(market: Market): string[];
function modelProbs(pred: Prediction, market: Market, line?: number): number[] | null;
function confidenceFor(args: { edge, disagreement, xgPresent?, lineupsConfirmed?, minSample, uncertainty? }): { level: Confidence; score: number };
function topReasons(pred, market, selection, modelProb, marketProb, factors?, names?, line?, n?): string[];
function evaluateQuote(pred: Prediction, quote: MarketQuote, ctx?: ValueContext): Pick | null;
function findValueBets(pred: Prediction, quotes: MarketQuote[], ctx?: ValueContext): Pick[];
// types: Market ("1X2" | "OU" | "BTTS" | "CORNERS"), Confidence, MarketQuote, ValueContext, Pick
```

`src/engine.ts` (re-exported by `src/edge-entry.ts`)
```ts
function fitLeague(matches: MatchInput[], asOf?: Date | string, opts?: FitOptions, config?: EngineConfig): LeagueModel;
function predictMatch(fitted: LeagueModel, home: string, away: string, ctx?: MatchContext): MatchOutput;
// MatchContext = FactorContext fields (history, elo, absences, restDays, recentMatchDates, travelKm,
//   managerChange, names) + date, h2h, odds, lineupsConfirmed, bankroll, and optional overrides
//   (flatPct, kellyCap, minEdge, marketWeight, filters, marketsEnabled, cornersLine, config)
// MatchOutput = { model_version, prediction, factors, picks, analysis, markets_enabled }
```

`src/value.ts` (v1.1 additions)
```ts
function analyseQuote(pred: Prediction, quote: MarketQuote, ctx?: ValueContext): MarketAnalysis | null;
// MarketQuote.fair?: number[]           exchange / sharp prices for the fair-edge rule
// ValueContext.filters?: PickFilters    { maxOdds, minModelProb, maxDisagreement, requireFairEdge } per market
// ValueContext.marketsEnabled?: Market[]
// ValueContext.marketWeight?: number | Partial<Record<Market, number>>
```

`src/config.ts`
```ts
const CONFIG: EngineConfig;       // v1.1 (live)
const CONFIG_V1_0: EngineConfig;  // v1.0 (comparison)
// EngineConfig = { model_version, fit, value: { marketWeight, filters, minEdge, kellyCap, flatPct },
//                  markets_enabled, history_seasons, tuned_on }
```

## How the model works

- **Dixon-Coles**: home goals ~ Poisson(exp(mu + home + att[h] + def[a])), away goals ~
  Poisson(exp(mu + att[a] + def[h])), with the DC correction on 0-0, 1-0, 0-1 and 1-1. The rates
  are the exact weighted Poisson maximum-likelihood fit, found by closed-form coordinate ascent
  (about 25 iterations). rho is then fitted by 1-D maximum likelihood on the real scores.
- **Time decay**: each match is weighted by exp(-xi x days ago). Matches older than 1,100 days are dropped.
- **Shrinkage**: a weak gamma prior (2 pseudo-matches) keeps ratings stable. Promoted teams with no
  data start below average (att -0.2, def +0.15 in log terms).
- **xG blend**: teams are rated on `goalsWeight x goals + (1 - goalsWeight) x xG`, chosen per
  match. It uses real `hxg/axg` when the match has them, otherwise a proxy, otherwise goals.
  - v1.0 proxy: shots on target x the league's goals per shot on target (about 0.3).
  - v1.1 proxy: `k x (0.07 x shots + 0.25 x shots on target)`, with `k` scaled so the proxy matches
    the league's goals in the training window.

  A least-squares fit of goals on shots does not work: it gives off-target shots a weight of zero
  or below, because they can never score. So the relative weights are fixed. On the 2026/27
  files, a regression on real xG gives about 0.05-0.07 per off-target shot and 0.19-0.21 per shot
  on target. That is the same shape. It was only checked, not used for tuning.
- **Corners**: a separate multiplicative Poisson model (corners for and against per team, plus a
  home effect). P(over a line) comes from a Poisson on the total.
- **Speed**: a full fit on about 1,100 matches takes about 4-5 ms in Node. The 300 ms budget is
  easily met.

## Factors

Each factor multiplies the expected goals by a small amount, capped at plus or minus 12%. All
factors together are capped at plus or minus 20%. Any factor without data is skipped.

| Factor | Effect |
|---|---|
| form | Venue-specific last 5/10/15 (weights 0.5/0.3/0.2), xG-blended output vs what the model expected, damped x0.25 |
| luck | Goals vs xG over the last 10; over-performance is regressed (x0.15) |
| elo | Goal-margin Elo across seasons (K 20, home advantage 65, 20% regression at season breaks); nudges towards Elo's view (x0.4) |
| h2h | Last 6 meetings, decay 0.8, residual goal difference x0.02, capped at plus or minus 4% |
| absences | Each key player out: -4% attack (or +4% to the opponent for GK/DEF); doubtful counts half |
| rest | Under 3 days' rest: -3% own goals, +2% opponent; 3rd match in 8 days: -2% / +1% |
| travel | Away side: -1% per 500 km over 300 km, capped at -4% |
| manager | Change within 30 days: no directional effect, +0.5 uncertainty, which lowers confidence |

## Value rules

- Margin removal: Shin for 1X2, proportional for two-way markets. The `reference` prices (one
  book's full set, ideally a sharp book) give the fair market probability. `best` is the best
  available price.
- `edge = p x best_odds - 1`. A pick is flagged **only** when edge >= 5%. Callers can raise this
  threshold but cannot lower it.
- Confidence: points for edge size (>= 8%, >= 12%), real xG and confirmed line-ups. Points are lost
  when the model and the market are more than 10 or 15 points apart (missing information is
  likely), when either team has fewer than 10 or 20 matches, and when uncertainty is high. A score
  of 3 or more is high, 1 or more is medium, anything lower is low. Without xG and line-ups a pick
  cannot be "high".
- Reasons: the supporting factors ranked by impact, then "model X% vs market Y%" and the expected
  score as filler, up to 3 in total.
- Stakes: flat 1-2% of the bankroll, or quarter-Kelly `0.25 x (p x o - 1) / (o - 1)`, never
  negative and capped at 2% by default.

### Market pooling and the v1.1 pick rules

- `marketWeight` pools the model's probability with the fair market probability:
  `p ~ model^(1-w) x market^w`. The model's own number is always returned as `rawModelProb`.
- Filters, set per market in `CONFIG.value.filters`:
  - `maxOdds`: the highest price a pick may use;
  - `minModelProb`: the lowest probability a pick may have;
  - `maxDisagreement`: the largest allowed gap between the raw model and the fair market;
  - `requireFairEdge`: edge >= 5% also against the fair exchange price (`MarketQuote.fair`).
- `markets_enabled`: only these markets publish picks. The rest come back as `analysis_only`.

v1.1 settings, all chosen on 2022/23 only:
- Ratings: `xgProxy: "shots"`, `goalsWeight: 0.5`, `xi: 0.003`, `priorMatches: 2`.
- 1X2: weight 0.75, max odds 4.0. This is **analysis only**: its best rule still had negative
  CLV on 2022/23.
- O/U 2.5: weight 0.75, no extra filters. It is **enabled**: CLV +2.6% and ROI +7.4% over 44 bets
  on 2022/23.

### Backtest summary (2023/24 + 2024/25, untouched by tuning)

| Version | Published markets | Bets | Flat ROI | CLV | 1X2 Brier (market 0.5697) |
|---|---|---|---|---|---|
| gn-dc-1.0 | 1X2, O/U | 623 | -24.2% | -3.2% | 0.5873 |
| gn-dc-1.1 | O/U only | 74 | +17.7% (+/- 18.1%) | -0.1% | 0.5846 |

In v1.1, 1X2 (analysis only) would have made 61 bets at -23.3%. Most of v1.1's gain comes from
betting far less, not from a proven edge. The O/U profit is within the luck band and its CLV is
about zero. See `out/backtest.md`.

Known weakness: 63 of the 74 v1.1 O/U picks are Unders at an average price of 3.35, in games
with a strong favourite. The prices are real (checked against the raw CSV). The model still
expects fewer goals than the market in mismatches, and that is where its "value" comes from.

## Data notes

- The 2022/23-2024/25 files have **no xG**, so the backtest uses the shots-on-target proxy. The
  2026/27 files have `HxG/AxG`. These are parsed automatically and used match by match.
- The 2026/27 files have **no Pinnacle columns**. `marketPrices()` falls back as follows:
  - available price: best of B365 and Pinnacle, or best of B365 and Avg when Pinnacle is missing;
  - reference (fair) price: Pinnacle, then Betfair exchange (BFE), then Avg, then B365;
  - closing price: PSC, then BFEC, then AvgC, then B365C.
- Team names are plain strings: the canonical football-data names.
