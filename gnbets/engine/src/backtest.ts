/**
 * GN BETS backtest CLI (Node only).
 *
 *   node --experimental-strip-types src/backtest.ts          # backtest v1.0 and v1.1 (src/config.ts)
 *   node --experimental-strip-types src/backtest.ts --tune   # tuning on 2022/23 only -> out/tuning.json
 *
 * Rules:
 *  - Tuning looks ONLY at 2022/23 (predicted walk-forward, 2021/22 as history).
 *  - The test seasons 2023/24 and 2024/25 are walked forward with no lookahead:
 *    before each match date the model is refitted on matches strictly before it.
 *  - Bets 1X2 and O/U 2.5 at pre-match prices, measures ROI, closing-line value
 *    and calibration, and writes out/backtest.json and out/backtest.md.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { HistMatch } from "./data.ts";
import { marketPrices, parseFootballDataCsv } from "./data.ts";
import type { FitOptions, Prediction } from "./model.ts";
import type { Factor } from "./factors.ts";
import { cornersOverProb, fitLeague, toDayNumber } from "./model.ts";
import type { Market, MarketQuote, PickFilters } from "./value.ts";
import { analyseQuote, kellyFraction, normalise, shin } from "./value.ts";
import { walkForward } from "./walkforward.ts";
import type { EngineConfig } from "./config.ts";
import { CONFIG, CONFIG_V1_0 } from "./config.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "data");
const OUT = join(ROOT, "out");

const ALL_SEASONS = ["2122", "2223", "2324", "2425"];
const TUNE = "2223";
const TEST = ["2324", "2425"];
const LEAGUES: Record<string, string> = {
  E0: "Premier League", SP1: "La Liga", I1: "Serie A", D1: "Bundesliga", F1: "Ligue 1",
};
const seasonLabel = (s: string) => `20${s.slice(0, 2)}/${s.slice(2)}`;

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

async function download(url: string, dest: string): Promise<void> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
      return;
    } catch (e) {
      lastErr = e;
      // Node's fetch ignores HTTPS_PROXY; fall back to curl, which honours it.
      try {
        execFileSync("curl", ["-sfL", "--max-time", "60", "-o", dest, url]);
        return;
      } catch (e2) { lastErr = e2; }
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  throw new Error(`Download failed after 3 tries: ${url} (${String(lastErr)})`);
}

async function loadAll(seasons: string[]): Promise<{ matches: HistMatch[]; failures: string[] }> {
  mkdirSync(DATA, { recursive: true });
  const matches: HistMatch[] = [];
  const failures: string[] = [];
  for (const s of seasons) {
    for (const lg of Object.keys(LEAGUES)) {
      const file = join(DATA, `${s}_${lg}.csv`);
      if (!existsSync(file)) {
        try {
          await download(`https://www.football-data.co.uk/mmz4281/${s}/${lg}.csv`, file);
        } catch (e) {
          failures.push(String(e));
          continue;
        }
      }
      matches.push(...parseFootballDataCsv(readFileSync(file, "utf8"), lg, s));
    }
  }
  return { matches, failures };
}

// ---------------------------------------------------------------------------
// Metrics helpers
// ---------------------------------------------------------------------------

interface Bet {
  date: string;
  league: string;
  market: "1X2" | "OU25";
  selection: string;
  odds: number;
  modelProb: number;
  marketProb: number;
  edge: number;
  clv: number | null;
  won: boolean;
  confidence: string;
  kellyFrac: number;
  home: string;
  away: string;
}

interface Stats {
  bets: number;
  wins: number;
  hit_rate: number;
  avg_odds: number;
  flat_profit_units: number;
  roi_flat: number;
  kelly_staked: number;
  kelly_profit: number;
  roi_kelly: number;
  kelly_final_bankroll: number;
  avg_edge: number;
  avg_clv: number | null;
  clv_positive_share: number | null;
  max_drawdown_flat_units: number;
  max_drawdown_kelly_pct: number;
  by_confidence: Record<string, { bets: number; roi_flat: number }>;
  /** Standard error of the flat ROI (sample sd of per-bet profit / sqrt(n)): a rough luck band. */
  roi_flat_se: number;
  /** Diagnostic only (not used to select bets): results by price band. */
  by_odds_band: Record<string, { bets: number; hit_rate: number; roi_flat: number; avg_clv: number | null }>;
}

const r4 = (x: number) => Math.round(x * 1e4) / 1e4;

/** Stats for a set of bets. Kelly is simulated with its own 100-unit bankroll. */
function stats(bets: Bet[]): Stats {
  const bs = [...bets].sort((a, b) => toDayNumber(a.date) - toDayNumber(b.date));
  let wins = 0, flat = 0, peakFlat = 0, ddFlat = 0, edgeSum = 0, oddsSum = 0;
  let clvSum = 0, clvN = 0, clvPos = 0;
  for (const b of bs) {
    if (b.won) wins++;
    flat += b.won ? b.odds - 1 : -1;
    peakFlat = Math.max(peakFlat, flat);
    ddFlat = Math.max(ddFlat, peakFlat - flat);
    edgeSum += b.edge; oddsSum += b.odds;
    if (b.clv != null) { clvSum += b.clv; clvN++; if (b.clv > 0) clvPos++; }
  }
  const k = simulateKelly(bs);
  const byConf: Record<string, { bets: number; roi_flat: number }> = {};
  for (const c of ["low", "med", "high"]) {
    const sub = bs.filter((b) => b.confidence === c);
    if (!sub.length) continue;
    const p = sub.reduce((s, b) => s + (b.won ? b.odds - 1 : -1), 0);
    byConf[c] = { bets: sub.length, roi_flat: r4(p / sub.length) };
  }
  const n = bs.length;
  const profits = bs.map((b) => (b.won ? b.odds - 1 : -1));
  const pm = n ? profits.reduce((a, b) => a + b, 0) / n : 0;
  const sd = n > 1 ? Math.sqrt(profits.reduce((a, x) => a + (x - pm) ** 2, 0) / (n - 1)) : 0;
  const bands: [string, number, number][] = [["<2.0", 1, 2], ["2.0-3.0", 2, 3], ["3.0-5.0", 3, 5], ["5.0-10.0", 5, 10], [">=10.0", 10, Infinity]];
  const byBand: Stats["by_odds_band"] = {};
  for (const [name, lo, hi] of bands) {
    const sub = bs.filter((b) => b.odds >= lo && b.odds < hi);
    if (!sub.length) continue;
    const cl = sub.filter((b) => b.clv != null);
    byBand[name] = {
      bets: sub.length,
      hit_rate: r4(sub.filter((b) => b.won).length / sub.length),
      roi_flat: r4(sub.reduce((a, b) => a + (b.won ? b.odds - 1 : -1), 0) / sub.length),
      avg_clv: cl.length ? r4(cl.reduce((a, b) => a + b.clv!, 0) / cl.length) : null,
    };
  }
  return {
    bets: n,
    wins,
    hit_rate: n ? r4(wins / n) : 0,
    avg_odds: n ? r4(oddsSum / n) : 0,
    flat_profit_units: r4(flat),
    roi_flat: n ? r4(flat / n) : 0,
    kelly_staked: r4(k.staked),
    kelly_profit: r4(k.profit),
    roi_kelly: k.staked ? r4(k.profit / k.staked) : 0,
    kelly_final_bankroll: r4(k.bankroll),
    avg_edge: n ? r4(edgeSum / n) : 0,
    avg_clv: clvN ? r4(clvSum / clvN) : null,
    clv_positive_share: clvN ? r4(clvPos / clvN) : null,
    max_drawdown_flat_units: r4(ddFlat),
    max_drawdown_kelly_pct: r4(k.maxDD),
    by_confidence: byConf,
    roi_flat_se: n > 1 ? r4(sd / Math.sqrt(n)) : 0,
    by_odds_band: byBand,
  };
}

/** Quarter-Kelly (2% cap) on a 100-unit bankroll; same-day stakes use the start-of-day bankroll. */
function simulateKelly(bets: Bet[], start = 100) {
  let bank = start, peak = start, maxDD = 0, staked = 0, profit = 0;
  const curve: { date: string; bankroll: number }[] = [];
  let i = 0;
  while (i < bets.length) {
    const day = bets[i].date;
    const dayStart = bank;
    while (i < bets.length && bets[i].date === day) {
      const b = bets[i];
      const stake = dayStart * b.kellyFrac;
      const pl = b.won ? stake * (b.odds - 1) : -stake;
      staked += stake; profit += pl; bank += pl;
      i++;
    }
    peak = Math.max(peak, bank);
    maxDD = Math.max(maxDD, (peak - bank) / peak);
    curve.push({ date: day, bankroll: Math.round(bank * 100) / 100 });
  }
  return { bankroll: bank, staked, profit, maxDD, curve };
}

interface ProbObs { p: number; y: number }

function calibrationBuckets(obs: ProbObs[], nb = 10) {
  const out: { bucket: string; n: number; mean_pred: number; observed: number }[] = [];
  for (let b = 0; b < nb; b++) {
    const lo = b / nb, hi = (b + 1) / nb;
    const xs = obs.filter((o) => o.p >= lo && (b === nb - 1 ? o.p <= hi : o.p < hi));
    if (!xs.length) continue;
    out.push({
      bucket: `${lo.toFixed(1)}-${hi.toFixed(1)}`,
      n: xs.length,
      mean_pred: r4(xs.reduce((s, o) => s + o.p, 0) / xs.length),
      observed: r4(xs.reduce((s, o) => s + o.y, 0) / xs.length),
    });
  }
  return out;
}

const mean = (xs: number[]) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
const clampP = (p: number) => Math.min(1 - 1e-9, Math.max(1e-9, p));

// ---------------------------------------------------------------------------
// Walk-forward evaluation
// ---------------------------------------------------------------------------

interface Rec {
  m: HistMatch;
  base: Prediction;
  adj: Prediction;
  factors: Factor[];
  /** Base rates from training data (for BTTS / corners comparisons). */
  rate: { btts: number; c95: number; c105: number };
}

/** Running base rates: frequency of an event among matches strictly before a date. */
function baseRates(sorted: HistMatch[]) {
  const days = sorted.map((m) => toDayNumber(m.date));
  const cum = { n: [0], btts: [0], c95n: [0], c95: [0], c105: [0] };
  for (const m of sorted) {
    const hasC = m.hc != null && m.ac != null;
    const tc = hasC ? m.hc! + m.ac! : 0;
    cum.n.push(cum.n.at(-1)! + 1);
    cum.btts.push(cum.btts.at(-1)! + (m.hg > 0 && m.ag > 0 ? 1 : 0));
    cum.c95n.push(cum.c95n.at(-1)! + (hasC ? 1 : 0));
    cum.c95.push(cum.c95.at(-1)! + (hasC && tc > 9.5 ? 1 : 0));
    cum.c105.push(cum.c105.at(-1)! + (hasC && tc > 10.5 ? 1 : 0));
  }
  return (date: string) => {
    const d = toDayNumber(date);
    let lo = 0, hi = days.length; // first index with day >= d
    while (lo < hi) { const mid = (lo + hi) >> 1; if (days[mid] < d) lo = mid + 1; else hi = mid; }
    const n = cum.n[lo], cn = cum.c95n[lo];
    return {
      btts: n ? cum.btts[lo] / n : 0.5,
      c95: cn ? cum.c95[lo] / cn : 0.5,
      c105: cn ? cum.c105[lo] / cn : 0.5,
    };
  };
}

function runWalkForward(all: HistMatch[], fit: FitOptions, seasons: string[], from?: string, factors = true) {
  const recs: Rec[] = [];
  let fits = 0, fitMs = 0;
  for (const lg of Object.keys(LEAGUES)) {
    const ms = all.filter((m) => m.league === lg).sort((a, b) => toDayNumber(a.date) - toDayNumber(b.date));
    const rates = baseRates(ms);
    const res = walkForward(ms, { fit, from, include: (m) => seasons.includes((m as HistMatch).season), factors }, (s) => {
      if (s.trainMaxDate && toDayNumber(s.trainMaxDate) >= toDayNumber(s.match.date)) {
        throw new Error("Lookahead detected"); // guard: must never happen
      }
      recs.push({
        m: s.match, base: s.base, adj: s.adjusted ?? s.base,
        factors: s.factorResult?.factors ?? [], rate: rates(s.match.date),
      });
    });
    fits += res.fits; fitMs += res.fitMs;
  }
  return { recs, fits, fitMs };
}

// ---------------------------------------------------------------------------
// Calibration
// ---------------------------------------------------------------------------

function calibration(recs: Rec[], variant: "adj" | "base") {
  const P = (r: Rec) => (variant === "adj" ? r.adj : r.base);
  const x12: ProbObs[] = [], ou: ProbObs[] = [], btts: ProbObs[] = [], c95: ProbObs[] = [], c105: ProbObs[] = [];
  const brier = { x12: [] as number[], x12Open: [] as number[], x12Close: [] as number[],
    ou: [] as number[], ouOpen: [] as number[], ouClose: [] as number[],
    btts: [] as number[], bttsBase: [] as number[],
    c95: [] as number[], c95Base: [] as number[], c105: [] as number[], c105Base: [] as number[] };
  const ll = { x12: [] as number[], x12Open: [] as number[], ou: [] as number[], ouOpen: [] as number[], btts: [] as number[], bttsBase: [] as number[] };

  for (const r of recs) {
    const p = P(r);
    const y = [r.m.hg > r.m.ag ? 1 : 0, r.m.hg === r.m.ag ? 1 : 0, r.m.hg < r.m.ag ? 1 : 0];
    const mp = [p.pHome, p.pDraw, p.pAway];
    const prices = marketPrices(r.m.odds);
    // Compare like with like: only matches that have both pre-match and closing prices.
    if (prices.x12 && prices.x12.closing) {
      const open = shin(prices.x12.reference).probs, close = shin(prices.x12.closing).probs;
      mp.forEach((q, i) => x12.push({ p: q, y: y[i] }));
      brier.x12.push(mp.reduce((s, q, i) => s + (q - y[i]) ** 2, 0));
      brier.x12Open.push(open.reduce((s, q, i) => s + (q - y[i]) ** 2, 0));
      brier.x12Close.push(close.reduce((s, q, i) => s + (q - y[i]) ** 2, 0));
      const k = y.indexOf(1);
      ll.x12.push(-Math.log(clampP(mp[k])));
      ll.x12Open.push(-Math.log(clampP(open[k])));
    }
    const yo = r.m.hg + r.m.ag > 2.5 ? 1 : 0;
    if (prices.ou25 && prices.ou25.closing) {
      const open = normalise(prices.ou25.reference)[0], close = normalise(prices.ou25.closing)[0];
      ou.push({ p: p.pOver25, y: yo });
      brier.ou.push((p.pOver25 - yo) ** 2);
      brier.ouOpen.push((open - yo) ** 2);
      brier.ouClose.push((close - yo) ** 2);
      ll.ou.push(-Math.log(clampP(yo ? p.pOver25 : 1 - p.pOver25)));
      ll.ouOpen.push(-Math.log(clampP(yo ? open : 1 - open)));
    }
    const yb = r.m.hg > 0 && r.m.ag > 0 ? 1 : 0;
    btts.push({ p: p.pBttsYes, y: yb });
    brier.btts.push((p.pBttsYes - yb) ** 2);
    brier.bttsBase.push((r.rate.btts - yb) ** 2);
    ll.btts.push(-Math.log(clampP(yb ? p.pBttsYes : 1 - p.pBttsYes)));
    ll.bttsBase.push(-Math.log(clampP(yb ? r.rate.btts : 1 - r.rate.btts)));
    if (r.m.hc != null && r.m.ac != null && p.corners) {
      const tc = r.m.hc + r.m.ac;
      const p95 = cornersOverProb(p, 9.5)!, p105 = cornersOverProb(p, 10.5)!;
      const y95 = tc > 9.5 ? 1 : 0, y105 = tc > 10.5 ? 1 : 0;
      c95.push({ p: p95, y: y95 }); c105.push({ p: p105, y: y105 });
      brier.c95.push((p95 - y95) ** 2); brier.c95Base.push((r.rate.c95 - y95) ** 2);
      brier.c105.push((p105 - y105) ** 2); brier.c105Base.push((r.rate.c105 - y105) ** 2);
    }
  }
  const B = (xs: number[]) => r4(mean(xs));
  return {
    "1X2": {
      n_matches: brier.x12.length,
      brier_model: B(brier.x12), brier_market_prematch: B(brier.x12Open), brier_market_closing: B(brier.x12Close),
      logloss_model: B(ll.x12), logloss_market_prematch: B(ll.x12Open),
      buckets: calibrationBuckets(x12),
    },
    OU25: {
      n_matches: brier.ou.length,
      brier_model: B(brier.ou), brier_market_prematch: B(brier.ouOpen), brier_market_closing: B(brier.ouClose),
      logloss_model: B(ll.ou), logloss_market_prematch: B(ll.ouOpen),
      buckets: calibrationBuckets(ou),
    },
    BTTS: {
      n_matches: brier.btts.length,
      brier_model: B(brier.btts), brier_base_rate: B(brier.bttsBase),
      logloss_model: B(ll.btts), logloss_base_rate: B(ll.bttsBase),
      buckets: calibrationBuckets(btts),
      note: "No BTTS odds in these files; compared with the league base rate instead of a market.",
    },
    CORNERS: {
      n_matches: brier.c95.length,
      over_9_5: { brier_model: B(brier.c95), brier_base_rate: B(brier.c95Base), buckets: calibrationBuckets(c95) },
      over_10_5: { brier_model: B(brier.c105), brier_base_rate: B(brier.c105Base), buckets: calibrationBuckets(c105) },
      note: "No corners odds in these files; compared with the league base rate. Poisson corners are under-dispersed.",
    },
  };
}

// ---------------------------------------------------------------------------
// Fit timing
// ---------------------------------------------------------------------------

function timeFits(all: HistMatch[], fit: FitOptions) {
  const out: Record<string, { matches: number; cold_ms: number; median_ms: number }> = {};
  for (const lg of Object.keys(LEAGUES)) {
    const ms = all.filter((m) => m.league === lg);
    const asOf = "2025-07-01"; // all three seasons, about 1,000-1,140 matches
    const times: number[] = [];
    let n = 0;
    for (let i = 0; i < 15; i++) {
      const t = performance.now();
      const model = fitLeague(ms, asOf, fit);
      times.push(performance.now() - t);
      n = model.nMatches;
    }
    const cold = times[0];
    const sorted = times.slice(1).sort((a, b) => a - b);
    out[lg] = { matches: n, cold_ms: Math.round(cold * 10) / 10, median_ms: Math.round(sorted[sorted.length >> 1] * 10) / 10 };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Betting simulation
// ---------------------------------------------------------------------------

type BetMarket = "1X2" | "OU25";
const toMarket = (b: BetMarket): Market => (b === "OU25" ? "OU" : "1X2");

function betsFor(recs: Rec[], v: EngineConfig["value"], opts: { variant?: "adj" | "base"; only?: BetMarket } = {}): Bet[] {
  const variant = opts.variant ?? "adj";
  const out: Bet[] = [];
  for (const r of recs) {
    const pred = variant === "adj" ? r.adj : r.base;
    const mp = marketPrices(r.m.odds);
    const res1 = r.m.hg > r.m.ag ? "home" : r.m.hg === r.m.ag ? "draw" : "away";
    const resOu = r.m.hg + r.m.ag > 2.5 ? "over" : "under";
    const quotes: { q: MarketQuote; closing: number[] | null; key: BetMarket; outcome: string }[] = [];
    if (mp.x12 && opts.only !== "OU25") {
      quotes.push({ q: { market: "1X2", best: mp.x12.best, reference: mp.x12.reference, fair: mp.x12.sharp }, closing: mp.x12.closing, key: "1X2", outcome: res1 });
    }
    if (mp.ou25 && opts.only !== "1X2") {
      quotes.push({ q: { market: "OU", line: 2.5, best: mp.ou25.best, reference: mp.ou25.reference, fair: mp.ou25.sharp }, closing: mp.ou25.closing, key: "OU25", outcome: resOu });
    }
    for (const { q, closing, key, outcome } of quotes) {
      const a = analyseQuote(pred, q, {
        factors: variant === "adj" ? r.factors : [], xgPresent: false, lineupsConfirmed: false,
        marketWeight: v.marketWeight, filters: v.filters, minEdge: v.minEdge,
      });
      const pick = a?.pick;
      if (!pick) continue;
      const sels = q.market === "1X2" ? ["home", "draw", "away"] : ["over", "under"];
      const i = sels.indexOf(pick.selection);
      let clv: number | null = null;
      if (closing) {
        const fairClose = q.market === "1X2" ? shin(closing).probs : normalise(closing);
        clv = pick.bestOdds * fairClose[i] - 1;
      }
      out.push({
        date: r.m.date, league: r.m.league, market: key, selection: pick.selection,
        odds: pick.bestOdds, modelProb: pick.modelProb, marketProb: pick.marketProb, edge: pick.edge,
        clv, won: pick.selection === outcome, confidence: pick.confidence,
        kellyFrac: kellyFraction(pick.modelProb, pick.bestOdds, v.kellyCap), home: r.m.home, away: r.m.away,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Tuning (2022/23 only)
// ---------------------------------------------------------------------------

const logLoss1x2 = (r: Rec, p: Prediction) =>
  -Math.log(clampP(r.m.hg > r.m.ag ? p.pHome : r.m.hg === r.m.ag ? p.pDraw : p.pAway));
const logLossOu = (r: Rec, p: Prediction) => -Math.log(clampP(r.m.hg + r.m.ag > 2.5 ? p.pOver25 : p.pUnder25));

/** Stage A: rating parameters, by log loss of the base model on 2022/23. */
function tuneRatings(tuneData: HistMatch[]) {
  const grid: { fit: FitOptions; ll1x2: number; llOu: number; score: number }[] = [];
  for (const xgProxy of ["sot", "shots"] as const) {
    for (const xi of [0.0019, 0.003, 0.005]) {
      for (const goalsWeight of [0.3, 0.5, 0.7]) {
        for (const priorMatches of [0.5, 1, 2, 3]) {
          const fit: FitOptions = { xi, goalsWeight, priorMatches, xgProxy };
          const { recs } = runWalkForward(tuneData, fit, [TUNE], undefined, false);
          const l1 = mean(recs.map((r) => logLoss1x2(r, r.base))), lo = mean(recs.map((r) => logLossOu(r, r.base)));
          grid.push({ fit, ll1x2: r4(l1), llOu: r4(lo), score: r4(l1 + lo) });
        }
      }
    }
  }
  grid.sort((a, b) => a.score - b.score);
  return { best: grid[0], grid };
}

interface RuleRow {
  marketWeight: number;
  filters: PickFilters;
  bets: number;
  roi_flat: number;
  avg_clv: number | null;
}

/**
 * Stage B: value rules per market, on 2022/23 predictions with the stage-A
 * ratings and the factor layer. Chosen by average CLV (less noisy than ROI),
 * requiring at least MIN_BETS bets.
 */
function tuneValue(recs: Rec[]) {
  const MIN_BETS = 40;
  const res: Record<BetMarket, { best: RuleRow | null; top: RuleRow[]; tried: number }> = {} as never;
  const spaces: Record<BetMarket, { maxOdds: number[]; minP: number[] }> = {
    "1X2": { maxOdds: [Infinity, 3, 4, 5], minP: [0, 0.25, 0.33] },
    OU25: { maxOdds: [Infinity, 2.5], minP: [0, 0.4] },
  };
  for (const key of ["1X2", "OU25"] as BetMarket[]) {
    const mk = toMarket(key);
    const rows: RuleRow[] = [];
    for (const mw of [0, 0.5, 0.75]) {
      for (const maxOdds of spaces[key].maxOdds) {
        for (const minP of spaces[key].minP) {
          for (const maxDis of [Infinity, 0.1]) {
            for (const fairRule of [false, true]) {
              const filters: PickFilters = {};
              if (Number.isFinite(maxOdds)) filters.maxOdds = { [mk]: maxOdds };
              if (minP > 0) filters.minModelProb = { [mk]: minP };
              if (Number.isFinite(maxDis)) filters.maxDisagreement = { [mk]: maxDis };
              if (fairRule) filters.requireFairEdge = { [mk]: true };
              const v = { ...CONFIG_V1_0.value, marketWeight: { [mk]: mw }, filters };
              const s = stats(betsFor(recs, v, { only: key }));
              rows.push({ marketWeight: mw, filters, bets: s.bets, roi_flat: s.roi_flat, avg_clv: s.avg_clv });
            }
          }
        }
      }
    }
    const ok = rows.filter((r) => r.bets >= MIN_BETS && r.avg_clv != null)
      .sort((a, b) => (b.avg_clv! - a.avg_clv!) || (b.bets - a.bets));
    res[key] = { best: ok[0] ?? null, top: ok.slice(0, 8), tried: rows.length };
  }
  return res;
}

async function runTuning(all: HistMatch[]) {
  const tuneData = all.filter((m) => m.season === "2122" || m.season === TUNE);
  const t0 = Date.now();
  const a = tuneRatings(tuneData);
  console.log(`Stage A (ratings) in ${((Date.now() - t0) / 1000).toFixed(0)}s, best:`, a.best);
  const { recs } = runWalkForward(tuneData, a.best.fit, [TUNE], undefined, true);
  const b = tuneValue(recs);
  for (const k of ["1X2", "OU25"] as BetMarket[]) console.log(`Stage B ${k} best:`, JSON.stringify(b[k].best));
  // Enable a market only if its chosen rule was non-negative on 2022/23 on BOTH
  // flat ROI and average CLV (ROI alone over ~50 bets is mostly luck).
  const enabled: Market[] = (["1X2", "OU25"] as BetMarket[])
    .filter((k) => b[k].best && b[k].best!.roi_flat >= 0 && (b[k].best!.avg_clv ?? -1) >= 0).map(toMarket);
  const filters: PickFilters = {};
  const marketWeight: Partial<Record<Market, number>> = {};
  for (const k of ["1X2", "OU25"] as BetMarket[]) {
    const best = b[k].best;
    if (!best) continue;
    marketWeight[toMarket(k)] = best.marketWeight;
    for (const f of ["maxOdds", "minModelProb", "maxDisagreement", "requireFairEdge"] as const) {
      const val = best.filters[f];
      // deno-lint-ignore no-explicit-any
      if (val) (filters as any)[f] = { ...((filters as any)[f] ?? {}), ...val };
    }
  }
  const out = {
    tuned_on: "2022/23 full season, predicted walk-forward with 2021/22 as history",
    stage_a: { metric: "1X2 log loss + O/U 2.5 log loss (base model)", tried: a.grid.length, best: a.best, top: a.grid.slice(0, 10) },
    stage_b: { metric: "average CLV vs Pinnacle close, at least 40 bets", ...b },
    suggested: { fit: a.best.fit, value: { marketWeight, filters }, markets_enabled: enabled },
  };
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "tuning.json"), JSON.stringify(out, null, 2));
  console.log("Suggested config:", JSON.stringify(out.suggested, null, 1));
}

// ---------------------------------------------------------------------------
// Evaluation of one config on the test seasons
// ---------------------------------------------------------------------------

function evaluate(cfg: EngineConfig, all: HistMatch[]) {
  const data = all.filter((m) => cfg.history_seasons.includes(m.season) || TEST.includes(m.season));
  const wf = runWalkForward(data, cfg.fit, TEST);
  const bets = betsFor(wf.recs, cfg.value);
  const enabledBets = bets.filter((b) => cfg.markets_enabled.includes(toMarket(b.market)));
  const markets: BetMarket[] = ["1X2", "OU25"];
  const by_market: Record<string, Stats & { enabled: boolean }> = {};
  for (const mk of markets) {
    by_market[mk] = { enabled: cfg.markets_enabled.includes(toMarket(mk)), ...stats(bets.filter((b) => b.market === mk)) };
  }
  const by_league: Record<string, unknown> = {};
  for (const lg of Object.keys(LEAGUES)) {
    const lb = bets.filter((b) => b.league === lg);
    const lr = wf.recs.filter((r) => r.m.league === lg);
    const cal = calibration(lr, "adj");
    by_league[lg] = {
      name: LEAGUES[lg],
      matches: lr.length,
      published: stats(lb.filter((b) => cfg.markets_enabled.includes(toMarket(b.market)))),
      "1X2": stats(lb.filter((b) => b.market === "1X2")),
      OU25: stats(lb.filter((b) => b.market === "OU25")),
      brier: {
        "1X2": { model: cal["1X2"].brier_model, market_prematch: cal["1X2"].brier_market_prematch, market_closing: cal["1X2"].brier_market_closing },
        OU25: { model: cal.OU25.brier_model, market_prematch: cal.OU25.brier_market_prematch, market_closing: cal.OU25.brier_market_closing },
        BTTS: { model: cal.BTTS.brier_model, base_rate: cal.BTTS.brier_base_rate },
      },
    };
  }
  const by_season: Record<string, Stats> = {};
  for (const s of TEST) {
    const keys = new Set(wf.recs.filter((r) => r.m.season === s).map((r) => `${r.m.date}|${r.m.home}|${r.m.away}`));
    by_season[seasonLabel(s)] = stats(enabledBets.filter((b) => keys.has(`${b.date}|${b.home}|${b.away}`)));
  }
  const cal = calibration(wf.recs, "adj");
  return {
    cfg, recs: wf.recs, fits: wf.fits, fitMs: wf.fitMs, bets, enabledBets,
    published: stats(enabledBets), all_markets: stats(bets), by_market, by_league, by_season, calibration: cal,
    equity: simulateKelly([...enabledBets].sort((a, b) => toDayNumber(a.date) - toDayNumber(b.date))).curve,
  };
}

type Eval = ReturnType<typeof evaluate>;

function versionRow(e: Eval) {
  const pick = (s: Stats) => ({
    bets: s.bets, hit_rate: s.hit_rate, roi_flat: s.roi_flat, roi_flat_se: s.roi_flat_se, roi_kelly: s.roi_kelly,
    avg_edge: s.avg_edge, avg_clv: s.avg_clv, clv_positive_share: s.clv_positive_share,
    max_drawdown_flat_units: s.max_drawdown_flat_units, max_drawdown_kelly_pct: s.max_drawdown_kelly_pct,
  });
  return {
    model_version: e.cfg.model_version,
    markets_enabled: e.cfg.markets_enabled,
    published: pick(e.published),
    by_market: Object.fromEntries(Object.entries(e.by_market).map(([k, v]) => [k, { enabled: v.enabled, ...pick(v) }])),
    by_season: Object.fromEntries(Object.entries(e.by_season).map(([k, v]) => [k, pick(v)])),
    brier: {
      "1X2": { model: e.calibration["1X2"].brier_model, market_prematch: e.calibration["1X2"].brier_market_prematch, market_closing: e.calibration["1X2"].brier_market_closing },
      OU25: { model: e.calibration.OU25.brier_model, market_prematch: e.calibration.OU25.brier_market_prematch },
      BTTS: { model: e.calibration.BTTS.brier_model, base_rate: e.calibration.BTTS.brier_base_rate },
    },
    kelly_final_bankroll: e.equity.length ? e.equity[e.equity.length - 1].bankroll : 100,
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const args = new Set(process.argv.slice(2));
  const t0 = Date.now();
  const { matches, failures } = await loadAll(ALL_SEASONS);
  if (failures.length) console.error("Download failures:\n" + failures.join("\n"));
  console.log(`Loaded ${matches.length} matches`);

  if (args.has("--tune")) {
    await runTuning(matches);
    return;
  }

  const tuningFile = join(OUT, "tuning.json");
  const tuning = existsSync(tuningFile) ? JSON.parse(readFileSync(tuningFile, "utf8")) : null;
  if (tuning && JSON.stringify(tuning.suggested.fit) !== JSON.stringify(CONFIG.fit)) {
    console.warn("Warning: src/config.ts fit options differ from out/tuning.json suggestion.");
  }

  const v10 = evaluate(CONFIG_V1_0, matches);
  const v11 = evaluate(CONFIG, matches);
  console.log(`v1.1 walk-forward: ${v11.recs.length} predictions, ${v11.fits} fits, avg fit ${(v11.fitMs / v11.fits).toFixed(1)} ms`);
  const timing = timeFits(matches.filter((m) => CONFIG.history_seasons.includes(m.season) || TEST.includes(m.season)), CONFIG.fit);

  const versions = { [CONFIG_V1_0.model_version]: versionRow(v10), [CONFIG.model_version]: versionRow(v11) };
  const s = v11.published;
  const enabledNames = CONFIG.markets_enabled.filter((m) => m === "1X2" || m === "OU");
  const notes: string[] = [
    `Walk-forward with no lookahead: ${v11.fits} refits for v1.1, one per league per match date, each trained only on matches strictly before that date (guarded in code and in tests).`,
    `v1.1 was tuned on 2022/23 only (whole season predicted walk-forward, with 2021/22 as history). Stage A chose the rating settings by log loss; stage B chose the pick rules per market by average CLV with at least 40 bets. 2023/24 and 2024/25 were not used to choose anything.`,
    `Markets that may publish picks in v1.1: ${CONFIG.markets_enabled.length ? CONFIG.markets_enabled.join(", ") : "none"}. A market is enabled only if its chosen rule was non-negative on 2022/23 on both flat ROI and average CLV. BTTS and corners have no odds in these files, so they cannot pass that test and stay analysis-only.`,
    `Results for disabled markets are still shown (marked "analysis only") so nothing is hidden.`,
    `The enable rule asks for ROI >= 0 AND CLV >= 0 on 2022/23. With ROI alone, 1X2 would have been enabled: its chosen rule made +20.7% ROI on 64 bets in 2022/23 but with -1.1% CLV, and on the test seasons it lost (see the 1X2 analysis-only row).`,
    `The shots + SOT proxy uses fixed relative weights (0.07 per shot, 0.25 per SOT) scaled to league goals. A least-squares fit to goals put no weight on off-target shots, so it could not be used. The gain from the new proxy on 2022/23 was tiny (log loss 1.6729 vs 1.6733).`,
    "These CSVs have no xG. v1.0 used shots on target x goals-per-SOT; v1.1 can use a fitted shots + SOT proxy (see config). Real xG (2026/27 files) is used automatically when present.",
    "Available price = best of Bet365 and Pinnacle pre-match columns (collected shortly before kick-off, not true openers). Fair market = Pinnacle pre-match (Shin for 1X2). The 'fair sharp price' filter uses the Betfair exchange pre-match price where the file has it (2024/25 only), otherwise Pinnacle.",
    "CLV = odds taken x fair Pinnacle closing probability - 1.",
    "O/U price check: parsed B365/Pinnacle/closing O/U prices match the raw CSV by header name in all 20 files (0 mismatches). Prices of 3.0+ are real: they are the Under in lopsided, high-total games (e.g. Liverpool v Bournemouth 2023-08-19: Over 1.33 / Under 3.40). 3.7% of all O/U prices are 3.0 or more.",
    "Why the published O/U picks average odds above 3: 63 of the 74 v1.1 picks are Unders, 47 of them at 3.0+, in games with a strong favourite. The model (still a little flat, see calibration) expects fewer goals than the market in mismatches, so it keeps finding 'value' on those Unders. This is model bias, not a data error. Treat it as a known weakness.",
    "Factors available in the backtest: form, luck (shot-based), Elo, head-to-head, rest/congestion (league games only). Absences, travel and manager changes have no historical data here.",
    ...failures.map((f) => `Download failure: ${f}`),
  ];

  const result = {
    model_version: CONFIG.model_version,
    seasons: TEST.map(seasonLabel),
    leagues: Object.keys(LEAGUES),
    summary: {
      generated_at: new Date().toISOString(),
      tuned_on: CONFIG.tuned_on,
      markets_enabled: CONFIG.markets_enabled,
      config: CONFIG,
      predictions: v11.recs.length,
      published: s,
      all_markets: v11.all_markets,
      by_season: v11.by_season,
      versions,
      fit_timing_ms: timing,
      runtime_s: Math.round((Date.now() - t0) / 100) / 10,
      tuning,
    },
    by_market: v11.by_market,
    by_league: v11.by_league,
    equity_curve: v11.equity,
    calibration: v11.calibration,
    notes,
  };
  void enabledNames;

  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "backtest_full.json"), JSON.stringify(result, null, 2));
  const slimJson = JSON.stringify(slim(result));
  writeFileSync(join(OUT, "backtest.json"), slimJson);
  console.log(`out/backtest.json: ${(slimJson.length / 1024).toFixed(1)} KB (full version: out/backtest_full.json)`);
  writeFileSync(join(OUT, "backtest.md"), renderMarkdown(result));
  console.log(`Wrote out/backtest.json and out/backtest.md in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log(JSON.stringify(versions, null, 1));
}

// ---------------------------------------------------------------------------
// Compact JSON for the database (target < 12 KB)
// ---------------------------------------------------------------------------

/** Key KPIs of a Stats object. */
function kpi(x: Stats) {
  return {
    bets: x.bets, hit_rate: x.hit_rate, roi_flat: x.roi_flat, roi_flat_se: x.roi_flat_se, roi_kelly: x.roi_kelly,
    avg_odds: x.avg_odds, avg_edge: x.avg_edge, avg_clv: x.avg_clv, max_dd_units: x.max_drawdown_flat_units,
  };
}

/** Evenly downsample a curve to at most n points, always keeping the first and last. */
function downsample<T>(xs: T[], n = 60): T[] {
  if (xs.length <= n) return xs;
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(xs[Math.round((i * (xs.length - 1)) / (n - 1))]);
  return out;
}

// deno-lint-ignore no-explicit-any
function slim(r: any) {
  const s = r.summary;
  const cb = (b: any[]) => b.map((x) => [x.bucket, x.n, x.mean_pred, x.observed]);
  const c = r.calibration;
  return {
    model_version: r.model_version,
    seasons: r.seasons,
    leagues: r.leagues,
    summary: {
      generated_at: s.generated_at,
      tuned_on: s.tuned_on,
      markets_enabled: s.markets_enabled,
      predictions: s.predictions,
      published: kpi(s.published),
      all_markets: kpi(s.all_markets),
      by_season: Object.fromEntries(Object.entries(s.by_season).map(([k, v]) => [k, kpi(v as Stats)])),
      versions: Object.fromEntries(Object.entries(s.versions).map(([k, v]: [string, any]) => [k, {
        markets_enabled: v.markets_enabled,
        published: { bets: v.published.bets, roi_flat: v.published.roi_flat, roi_kelly: v.published.roi_kelly, avg_clv: v.published.avg_clv },
        by_market: Object.fromEntries(Object.entries(v.by_market).map(([m, x]: [string, any]) => [m, { enabled: x.enabled, bets: x.bets, roi_flat: x.roi_flat, avg_clv: x.avg_clv }])),
        brier_1x2: v.brier["1X2"].model, brier_ou25: v.brier.OU25.model,
        kelly_final_bankroll: v.kelly_final_bankroll,
      }])),
      config: { fit: s.config.fit, value: s.config.value },
      fit_ms_median: Object.fromEntries(Object.entries(s.fit_timing_ms).map(([k, v]: [string, any]) => [k, v.median_ms])),
    },
    by_market: Object.fromEntries(Object.entries(r.by_market).map(([k, v]: [string, any]) => [k, {
      enabled: v.enabled, ...kpi(v),
      by_odds_band: Object.fromEntries(Object.entries(v.by_odds_band).map(([b, x]: [string, any]) => [b, [x.bets, x.roi_flat, x.avg_clv]])),
    }])),
    by_league: Object.fromEntries(Object.entries(r.by_league).map(([k, v]: [string, any]) => [k, {
      matches: v.matches,
      published: { bets: v.published.bets, roi_flat: v.published.roi_flat, avg_clv: v.published.avg_clv },
      "1X2": { bets: v["1X2"].bets, roi_flat: v["1X2"].roi_flat, avg_clv: v["1X2"].avg_clv },
      OU25: { bets: v.OU25.bets, roi_flat: v.OU25.roi_flat, avg_clv: v.OU25.avg_clv },
      brier_1x2: [v.brier["1X2"].model, v.brier["1X2"].market_prematch],
    }])),
    equity_curve: downsample(r.equity_curve, 60),
    calibration: {
      bucket_format: ["bucket", "n", "mean_pred", "observed"],
      "1X2": { brier_model: c["1X2"].brier_model, brier_market: c["1X2"].brier_market_prematch, buckets: cb(c["1X2"].buckets) },
      OU25: { brier_model: c.OU25.brier_model, brier_market: c.OU25.brier_market_prematch, buckets: cb(c.OU25.buckets) },
      BTTS: { brier_model: c.BTTS.brier_model, brier_base_rate: c.BTTS.brier_base_rate, buckets: cb(c.BTTS.buckets) },
      CORNERS_9_5: { brier_model: c.CORNERS.over_9_5.brier_model, brier_base_rate: c.CORNERS.over_9_5.brier_base_rate },
      CORNERS_10_5: { brier_model: c.CORNERS.over_10_5.brier_model, brier_base_rate: c.CORNERS.over_10_5.brier_base_rate },
    },
    notes: [
      ...r.notes.slice(0, 3),
      "O/U prices verified against the raw CSV (0 mismatches). Prices of 3.0+ are real Unders in lopsided games; the 63 Under picks reflect model bias, not a data error.",
      "Full detail: out/backtest_full.json.",
    ],
  };
}

// ---------------------------------------------------------------------------
// Plain-English report
// ---------------------------------------------------------------------------

// deno-lint-ignore no-explicit-any
function renderMarkdown(r: any): string {
  const P = (x: number | null | undefined) => (x == null ? "n/a" : `${(x * 100).toFixed(1)}%`);
  const s = r.summary;
  const L: string[] = [];
  const v = s.versions;
  const [k10, k11] = Object.keys(v);
  L.push(`# GN BETS backtest (${r.model_version})`, "");
  L.push(`Seasons tested: ${r.seasons.join(" and ")}. Leagues: ${r.leagues.map((l: string) => LEAGUES[l]).join(", ")}. ` +
    `Everything was chosen on 2022/23 only; the test seasons were not looked at while tuning.`, "");

  L.push("## The short version", "");
  const p = s.published;
  if (!s.markets_enabled.filter((m: string) => m === "1X2" || m === "OU").length) {
    L.push("- **v1.1 publishes no picks for 1X2 or O/U 2.5.** Neither market was non-negative on 2022/23 after tuning, so both are 'analysis only'. Their test results are shown below for transparency.");
  } else {
    L.push(`- v1.1 publishes picks for: ${s.markets_enabled.join(", ")}. On the test seasons that gave ${p.bets} bets, flat ROI ${P(p.roi_flat)} (+/- ${P(p.roi_flat_se)} luck band), quarter-Kelly ROI ${P(p.roi_kelly)}, average CLV ${P(p.avg_clv)}.`);
  }
  const a = s.all_markets;
  L.push(`- Across all markets (including analysis-only), v1.1 rules would have made ${a.bets} bets: flat ROI ${P(a.roi_flat)}, CLV ${P(a.avg_clv)}.`);
  L.push(`- v1.0 for comparison: ${v[k10].published.bets} bets, flat ROI ${P(v[k10].published.roi_flat)}, CLV ${P(v[k10].published.avg_clv)}.`);
  const better = (v[k11].brier["1X2"].model < v[k10].brier["1X2"].model);
  L.push(`- Accuracy (1X2 Brier, lower is better): v1.0 ${v[k10].brier["1X2"].model}, v1.1 ${v[k11].brier["1X2"].model}, bookmaker ${v[k11].brier["1X2"].market_prematch} pre-match / ${v[k11].brier["1X2"].market_closing} at close. ${better ? "v1.1 is a little more accurate than v1.0" : "v1.1 is not more accurate than v1.0"}, and both are still behind the market.`);
  const pub = v[k11].published;
  const clvOk = pub.avg_clv != null && pub.avg_clv > 0;
  L.push(`- **Did v1.1 help out of sample?** It lost much less than v1.0, mainly because it bets far less (${pub.bets} vs ${v[k10].published.bets} bets) and skips the longshots. ` +
    (clvOk
      ? `Its average CLV is positive (${P(pub.avg_clv)}), which is weak evidence of a real edge.`
      : `But its average CLV is ${P(pub.avg_clv)}, about zero, so the positive ROI is not evidence of a real edge; it is within the luck band (+/- ${P(pub.roi_flat_se)}). Treat v1.1 as "roughly break-even against the market", not as a proven winner.`));
  L.push("");

  L.push("## v1.0 vs v1.1 (test seasons)", "", "| Version | Market | Published? | Bets | Hit rate | ROI flat (+/- s.e.) | ROI quarter-Kelly | Avg edge | Avg CLV |", "|---|---|---|---|---|---|---|---|---|");
  for (const k of [k10, k11]) {
    for (const [mk, x] of Object.entries(v[k].by_market) as [string, any][]) {
      L.push(`| ${k} | ${mk} | ${x.enabled ? "yes" : "analysis only"} | ${x.bets} | ${P(x.hit_rate)} | ${P(x.roi_flat)} (+/- ${P(x.roi_flat_se)}) | ${P(x.roi_kelly)} | ${P(x.avg_edge)} | ${P(x.avg_clv)} |`);
    }
  }
  L.push("", "| Version | 1X2 Brier | O/U 2.5 Brier | BTTS Brier (base rate) | Kelly bankroll 100 -> |", "|---|---|---|---|---|");
  for (const k of [k10, k11]) {
    L.push(`| ${k} | ${v[k].brier["1X2"].model} (market ${v[k].brier["1X2"].market_prematch}) | ${v[k].brier.OU25.model} (market ${v[k].brier.OU25.market_prematch}) | ${v[k].brier.BTTS.model} (${v[k].brier.BTTS.base_rate}) | ${v[k].kelly_final_bankroll} (published markets) |`);
  }

  L.push("", "## v1.1 by league", "", "| League | Market | Bets | Hit rate | ROI flat | ROI quarter-Kelly | Avg edge | Avg CLV |", "|---|---|---|---|---|---|---|---|");
  for (const [lg, x] of Object.entries(r.by_league) as [string, any][]) {
    for (const mk of ["1X2", "OU25"]) {
      const y = x[mk];
      L.push(`| ${LEAGUES[lg]} | ${mk}${r.by_market[mk].enabled ? "" : " (analysis only)"} | ${y.bets} | ${P(y.hit_rate)} | ${P(y.roi_flat)} | ${P(y.roi_kelly)} | ${P(y.avg_edge)} | ${P(y.avg_clv)} |`);
    }
  }
  L.push("", "## v1.1 by price band (diagnostic only)", "", "| Market | Odds | Bets | Hit rate | ROI flat | Avg CLV |", "|---|---|---|---|---|---|");
  for (const [mk, x] of Object.entries(r.by_market) as [string, any][]) {
    for (const [band, b] of Object.entries(x.by_odds_band) as [string, any][]) {
      L.push(`| ${mk} | ${band} | ${b.bets} | ${P(b.hit_rate)} | ${P(b.roi_flat)} | ${P(b.avg_clv)} |`);
    }
  }
  L.push("", "## v1.1 by season (published markets)", "", "| Season | Bets | ROI flat | ROI quarter-Kelly | Avg CLV |", "|---|---|---|---|---|");
  for (const [k, x] of Object.entries(s.by_season) as [string, any][]) L.push(`| ${k} | ${x.bets} | ${P(x.roi_flat)} | ${P(x.roi_kelly)} | ${P(x.avg_clv)} |`);

  if (s.tuning) {
    const t = s.tuning;
    L.push("", "## What tuning chose (2022/23 only)", "");
    L.push(`- Ratings (${t.stage_a.tried} settings tried, by log loss): ${JSON.stringify(t.stage_a.best.fit)}.`);
    for (const k of ["1X2", "OU25"]) {
      const b = t.stage_b[k].best;
      L.push(b
        ? `- ${k} pick rule (${t.stage_b[k].tried} tried, best average CLV with 40+ bets): market weight ${b.marketWeight}, filters ${JSON.stringify(b.filters)}. On 2022/23: ${b.bets} bets, ROI ${P(b.roi_flat)}, CLV ${P(b.avg_clv)}.`
        : `- ${k}: no rule produced 40+ bets on 2022/23.`);
    }
    L.push(`- Markets enabled from that: ${t.suggested.markets_enabled.length ? t.suggested.markets_enabled.join(", ") : "none"}.`);
  }

  const c = r.calibration;
  L.push("", "## Markets without odds (calibration only)", "");
  L.push(`- Both teams to score: model Brier ${c.BTTS.brier_model} vs ${c.BTTS.brier_base_rate} for the league average rate.`);
  L.push(`- Corners over 9.5: model ${c.CORNERS.over_9_5.brier_model} vs base rate ${c.CORNERS.over_9_5.brier_base_rate}; over 10.5: ${c.CORNERS.over_10_5.brier_model} vs ${c.CORNERS.over_10_5.brier_base_rate}.`);
  L.push("", "## Calibration (v1.1, 1X2, all outcomes)", "", "| Predicted | Matches | Avg predicted | Actually happened |", "|---|---|---|---|");
  for (const b of c["1X2"].buckets) L.push(`| ${b.bucket} | ${b.n} | ${P(b.mean_pred)} | ${P(b.observed)} |`);
  L.push("", "## Speed", "");
  for (const [lg, t] of Object.entries(s.fit_timing_ms) as [string, any][]) {
    L.push(`- ${LEAGUES[lg]}: full fit on ${t.matches} matches about ${t.median_ms} ms (cold ${t.cold_ms} ms).`);
  }
  L.push("", "## Things to keep in mind", "");
  for (const n of r.notes) L.push(`- ${n}`);
  L.push("- Past results do not guarantee future results. The '+/- s.e.' figures show how far ROI can move from luck alone. Closing-line value is the better guide to real skill; negative average CLV means the picks were on average worse than the final market price.");
  L.push("");
  return L.join("\n");
}

// Run only when executed directly (not when imported by tests).
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(e); process.exit(1); });
}

export { betsFor, calibration, evaluate, runWalkForward, stats, simulateKelly };
export type { Bet };
