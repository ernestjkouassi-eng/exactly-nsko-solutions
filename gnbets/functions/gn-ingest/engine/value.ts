/**
 * Value layer: turn model probabilities and bookmaker prices into picks.
 *
 * - Removes the bookmaker margin (simple normalisation, or Shin's method for 1X2).
 * - edge = model_prob * best_odds - 1. A pick is flagged ONLY when edge >= 5%.
 * - Confidence (low / med / high) and the top-3 plain-English reasons.
 * - Stake helpers: flat percent and capped quarter-Kelly.
 *
 * GN BETS only suggests; users place bets themselves. Nothing here talks to a
 * bookmaker. Pure TS, no runtime-specific APIs.
 */

import type { Prediction } from "./model.ts";
import { goalsOverProb, poissonOver } from "./model.ts";
import type { Factor } from "./factors.ts";

/** Hard floor: never flag a pick below this edge. */
export const MIN_EDGE = 0.05;

export type Market = "1X2" | "OU" | "BTTS" | "CORNERS";
export type Confidence = "low" | "med" | "high";

/** Prices for one market of one fixture. */
export interface MarketQuote {
  market: Market;
  /** For OU / CORNERS: the line, e.g. 2.5 or 9.5. */
  line?: number;
  /**
   * Selection order: 1X2 = [home, draw, away]; OU / CORNERS = [over, under]; BTTS = [yes, no].
   * Best available decimal price per selection (may come from different books).
   */
  best: number[];
  /**
   * One bookmaker's complete set of prices (ideally a sharp book such as
   * Pinnacle), used to estimate the fair, margin-free market probability.
   * Defaults to `best`.
   */
  reference?: number[];
  /**
   * Optional sharp / exchange prices (e.g. Betfair exchange) used for the
   * "edge against the fair price" filter. Defaults to `reference`.
   */
  fair?: number[];
}

/** Per-market pick filters (v1.1). Unset entries are not applied. */
export interface PickFilters {
  /** Highest price a pick may use, e.g. { "1X2": 4.0 }. */
  maxOdds?: Partial<Record<Market, number>>;
  /** Lowest model probability a pick may have, e.g. { "1X2": 0.25 }. */
  minModelProb?: Partial<Record<Market, number>>;
  /** Largest allowed |raw model - fair market| gap, e.g. { "1X2": 0.10 }. */
  maxDisagreement?: Partial<Record<Market, number>>;
  /** Also require edge >= 5% against the fair sharp/exchange price. */
  requireFairEdge?: Partial<Record<Market, boolean>>;
}

export interface ValueContext {
  factors?: Factor[];
  /** Real xG was available for these teams' recent matches. */
  xgPresent?: boolean;
  /** Both line-ups are confirmed. */
  lineupsConfirmed?: boolean;
  /** Extra uncertainty 0..1 (e.g. manager change). Defaults to pred.uncertainty. */
  uncertainty?: number;
  /** Display names. */
  names?: { home?: string; away?: string };
  /** Bankroll for stake amounts. Default 100 (so stakes read as % of bankroll). */
  bankroll?: number;
  /** Flat stake as a fraction of bankroll, 0.01..0.02. Default 0.01. */
  flatPct?: number;
  /** Max Kelly stake as a fraction of bankroll. Default 0.02. */
  kellyCap?: number;
  /** Edge threshold; can be raised above 5% but never lowered below it. */
  minEdge?: number;
  /** Margin removal for 1X2. Default "shin". */
  devig1x2?: "normalise" | "shin";
  /**
   * Weight 0..1 on the fair market probability when pooling it with the model
   * (logarithmic pooling: p ~ model^(1-w) * market^w). 0 = pure model (default).
   * The backtest tunes this on the warm-up season only.
   */
  marketWeight?: number | Partial<Record<Market, number>>;
  /** Pick filters (odds cap, minimum probability, disagreement cap, fair-edge rule). */
  filters?: PickFilters;
  /** Markets allowed to produce picks; others are "analysis only". Default: all. */
  marketsEnabled?: Market[];
}

export interface Pick {
  market: Market;
  line?: number;
  selection: string;
  /** Probability used for the edge (model, pooled with the market if marketWeight > 0). */
  modelProb: number;
  /** The model's own probability before any pooling with the market. */
  rawModelProb: number;
  /** Fair (margin-free) market probability. */
  marketProb: number;
  bestOdds: number;
  edge: number;
  /** model - market, in probability points. */
  disagreement: number;
  confidence: Confidence;
  confidenceScore: number;
  reasons: string[];
  stake: { flat: number; kelly: number; kellyFraction: number };
}

// ---------------------------------------------------------------------------
// Margin removal
// ---------------------------------------------------------------------------

/** Proportional normalisation: p_i = (1/o_i) / sum(1/o). */
export function normalise(odds: number[]): number[] {
  const inv = odds.map((o) => 1 / o);
  const s = inv.reduce((a, b) => a + b, 0);
  return inv.map((x) => x / s);
}

/**
 * Shin (1993) method: assumes part of the margin protects against insiders, so
 * it removes more margin from longshots than favourites. Solves for the insider
 * share z by fixed-point iteration (Jullien & Salanie form).
 */
export function shin(odds: number[]): { probs: number[]; z: number } {
  const pi = odds.map((o) => 1 / o);
  const S = pi.reduce((a, b) => a + b, 0);
  if (S <= 1) return { probs: pi.map((x) => x / S), z: 0 };
  const probsFor = (z: number) =>
    pi.map((p) => (Math.sqrt(z * z + 4 * (1 - z) * (p * p) / S) - z) / (2 * (1 - z)));
  let z = 0;
  const n = pi.length;
  for (let i = 0; i < 100; i++) {
    // Fixed point of z = (sum_i sqrt(z^2 + 4(1-z) pi_i^2 / S) - 2) / (n - 2).
    const sq = pi.map((x) => Math.sqrt(z * z + 4 * (1 - z) * (x * x) / S)).reduce((a, b) => a + b, 0);
    const zNew = (sq - 2) / (n - 2);
    if (!Number.isFinite(zNew)) break;
    if (Math.abs(zNew - z) < 1e-10) { z = zNew; break; }
    z = Math.min(0.5, Math.max(0, zNew));
  }
  const probs = probsFor(z);
  const s = probs.reduce((a, b) => a + b, 0);
  return { probs: probs.map((x) => x / s), z };
}

export function removeMargin(odds: number[], method: "normalise" | "shin" = "normalise"): number[] {
  return method === "shin" && odds.length >= 3 ? shin(odds).probs : normalise(odds);
}

/** Logarithmic pooling of two probability vectors: p ~ a^(1-w) * b^w, normalised. */
export function poolProbs(model: number[], market: number[], w: number): number[] {
  if (!(w > 0)) return model.slice();
  const x = model.map((p, i) => Math.pow(Math.max(p, 1e-12), 1 - w) * Math.pow(Math.max(market[i], 1e-12), w));
  const s = x.reduce((a, b) => a + b, 0);
  return x.map((v) => v / s);
}

// ---------------------------------------------------------------------------
// Edge, stakes
// ---------------------------------------------------------------------------

export function edgeOf(modelProb: number, odds: number): number {
  return modelProb * odds - 1;
}

/** Flat stake: 1-2% of bankroll. */
export function flatStake(bankroll: number, pct = 0.01): number {
  return bankroll * Math.min(0.02, Math.max(0.01, pct));
}

/**
 * Quarter-Kelly fraction of bankroll: f = fraction * (p*o - 1) / (o - 1),
 * never negative, capped at `cap` (default 2%).
 */
export function kellyFraction(p: number, odds: number, cap = 0.02, fraction = 0.25): number {
  if (!(odds > 1) || !(p > 0)) return 0;
  const f = fraction * (p * odds - 1) / (odds - 1);
  return Math.min(Math.max(0, cap), Math.max(0, f));
}

export function kellyStake(bankroll: number, p: number, odds: number, cap = 0.02, fraction = 0.25): number {
  return bankroll * kellyFraction(p, odds, cap, fraction);
}

// ---------------------------------------------------------------------------
// Model probabilities per market
// ---------------------------------------------------------------------------

export function selectionsFor(market: Market): string[] {
  switch (market) {
    case "1X2": return ["home", "draw", "away"];
    case "BTTS": return ["yes", "no"];
    default: return ["over", "under"];
  }
}

export function modelProbs(pred: Prediction, market: Market, line?: number): number[] | null {
  switch (market) {
    case "1X2": return [pred.pHome, pred.pDraw, pred.pAway];
    case "OU": {
      const p = line == null || line === 2.5 ? pred.pOver25 : goalsOverProb(pred, line);
      return [p, 1 - p];
    }
    case "BTTS": return [pred.pBttsYes, pred.pBttsNo];
    case "CORNERS": {
      if (!pred.corners) return null;
      const p = line == null ? pred.corners.pOver : poissonOver(pred.corners.expTotal, line);
      return [p, 1 - p];
    }
  }
}

// ---------------------------------------------------------------------------
// Confidence and reasons
// ---------------------------------------------------------------------------

export function confidenceFor(args: {
  edge: number;
  disagreement: number;
  xgPresent?: boolean;
  lineupsConfirmed?: boolean;
  minSample: number;
  uncertainty?: number;
}): { level: Confidence; score: number } {
  let s = 0;
  if (args.edge >= 0.12) s += 2; else if (args.edge >= 0.08) s += 1;
  if (args.xgPresent) s += 1;
  if (args.lineupsConfirmed) s += 1;
  // A huge gap to the market usually means the model is missing information.
  const d = Math.abs(args.disagreement);
  if (d > 0.15) s -= 2; else if (d > 0.10) s -= 1;
  if (args.minSample < 10) s -= 2; else if (args.minSample < 20) s -= 1;
  s -= Math.round(2 * (args.uncertainty ?? 0));
  return { level: s >= 3 ? "high" : s >= 1 ? "med" : "low", score: s };
}

/** How much a factor supports a given selection (positive = supports). */
function relevance(f: Factor, market: Market, selection: string): number {
  const h = f.homeMult - 1, a = f.awayMult - 1;
  switch (market) {
    case "1X2":
      return selection === "home" ? f.impact : selection === "away" ? -f.impact : -Math.abs(f.impact);
    case "OU":
    case "BTTS":
      return (selection === "over" || selection === "yes") ? h + a : -(h + a);
    default:
      return 0;
  }
}

const pctStr = (p: number) => `${(p * 100).toFixed(0)}%`;

function selectionLabel(market: Market, selection: string, line: number | undefined, names: { home: string; away: string }) {
  if (market === "1X2") return selection === "home" ? `${names.home} to win` : selection === "away" ? `${names.away} to win` : "the draw";
  if (market === "BTTS") return `both teams to score: ${selection}`;
  if (market === "CORNERS") return `${selection} ${line ?? 9.5} corners`;
  return `${selection} ${line ?? 2.5} goals`;
}

/** Top-n reasons: supporting factors ranked by impact, then model-vs-market lines. */
export function topReasons(
  pred: Prediction, market: Market, selection: string, modelProb: number, marketProb: number,
  factors: Factor[] = [], names?: { home?: string; away?: string }, line?: number, n = 3,
): string[] {
  const nm = { home: names?.home ?? pred.home, away: names?.away ?? pred.away };
  const ranked = factors
    .map((f) => ({ f, r: relevance(f, market, selection) }))
    .filter((x) => x.r > 0.005) // ignore trivial nudges
    .sort((x, y) => y.r - x.r)
    .map((x) => x.f.text);
  const extra = [
    `Model gives ${selectionLabel(market, selection, line, nm)} ${pctStr(modelProb)} vs ${pctStr(marketProb)} implied by the market`,
    market === "CORNERS" && pred.corners
      ? `Model expects ${pred.corners.expTotal.toFixed(1)} corners (${pred.corners.expHome.toFixed(1)} - ${pred.corners.expAway.toFixed(1)})`
      : `Model expects ${pred.xgHome.toFixed(2)} - ${pred.xgAway.toFixed(2)} goals (${nm.home} - ${nm.away})`,
  ];
  return [...ranked, ...extra].slice(0, n);
}

// ---------------------------------------------------------------------------
// Pick evaluation
// ---------------------------------------------------------------------------

/** Status of one market for one fixture. */
export type MarketStatus = "pick" | "analysis_only" | "no_value";

export interface MarketAnalysis {
  market: Market;
  line?: number;
  /** Selection with the largest edge at the best price (whether or not it is a pick). */
  selection: string;
  modelProb: number;
  rawModelProb: number;
  marketProb: number;
  bestOdds: number;
  edge: number;
  /** Edge against the fair (margin-free) sharp/exchange price: p x fairOdds - 1. */
  fairEdge: number;
  disagreement: number;
  /**
   * "pick" = flagged; "analysis_only" = market not enabled for picks (shown for
   * information only); "no_value" = no selection passes the edge rule and filters.
   */
  status: MarketStatus;
  /** Why the top selection is not a pick (empty for a pick). */
  blocked: string[];
  pick: Pick | null;
}

/** Selection-level gates. All per market; anything unset is not applied. */
function gates(market: Market, p: number, rawP: number, odds: number, mp: number, fairEdge: number, f: PickFilters | undefined, minEdge: number, edge: number): string[] {
  const why: string[] = [];
  if (!(edge >= minEdge)) why.push(`edge ${(edge * 100).toFixed(1)}% < ${(minEdge * 100).toFixed(0)}%`);
  const maxOdds = f?.maxOdds?.[market];
  if (maxOdds != null && odds > maxOdds) why.push(`odds ${odds} > max ${maxOdds}`);
  const minP = f?.minModelProb?.[market];
  if (minP != null && p < minP) why.push(`model probability ${(p * 100).toFixed(0)}% < ${(minP * 100).toFixed(0)}%`);
  const maxD = f?.maxDisagreement?.[market];
  if (maxD != null && Math.abs(rawP - mp) > maxD) why.push(`model and market ${(Math.abs(rawP - mp) * 100).toFixed(0)} points apart (max ${(maxD * 100).toFixed(0)})`);
  if (f?.requireFairEdge?.[market] && !(fairEdge >= minEdge)) why.push(`edge vs fair sharp price ${(fairEdge * 100).toFixed(1)}% < ${(minEdge * 100).toFixed(0)}%`);
  return why;
}

/**
 * Full analysis of one market: the best eligible selection becomes the pick;
 * otherwise the top-edge selection is reported with the reasons it was blocked.
 */
export function analyseQuote(pred: Prediction, quote: MarketQuote, ctx: ValueContext = {}): MarketAnalysis | null {
  const minEdge = Math.max(MIN_EDGE, ctx.minEdge ?? MIN_EDGE);
  const raw = modelProbs(pred, quote.market, quote.line);
  if (!raw || raw.length !== quote.best.length) return null;
  const ref = quote.reference ?? quote.best;
  const sharp = quote.fair ?? ref;
  const ok = (xs: number[]) => xs.length === quote.best.length && xs.every((o) => o > 1);
  if (!ok(ref) || !ok(quote.best) || !ok(sharp)) return null;
  const method = quote.market === "1X2" ? (ctx.devig1x2 ?? "shin") : "normalise";
  const fair = removeMargin(ref, method);
  const sharpFair = removeMargin(sharp, method);
  const mw = typeof ctx.marketWeight === "number" ? ctx.marketWeight : (ctx.marketWeight?.[quote.market] ?? 0);
  const probs = poolProbs(raw, fair, Math.min(1, Math.max(0, mw)));
  const sels = selectionsFor(quote.market);

  const rows = probs.map((p, i) => {
    const edge = edgeOf(p, quote.best[i]);
    const fairEdge = p / sharpFair[i] - 1;
    return { i, p, edge, fairEdge, why: gates(quote.market, p, raw[i], quote.best[i], fair[i], fairEdge, ctx.filters, minEdge, edge) };
  });
  const eligible = rows.filter((r) => r.why.length === 0).sort((a, b) => b.edge - a.edge);
  const top = eligible[0] ?? [...rows].sort((a, b) => b.edge - a.edge)[0];
  const enabled = !ctx.marketsEnabled || ctx.marketsEnabled.includes(quote.market);

  const i = top.i, p = top.p, o = quote.best[i], mp = fair[i];
  let pick: Pick | null = null;
  if (eligible.length && enabled) {
    const conf = confidenceFor({
      edge: top.edge, disagreement: raw[i] - mp,
      xgPresent: ctx.xgPresent, lineupsConfirmed: ctx.lineupsConfirmed,
      minSample: Math.min(pred.sample.home, pred.sample.away), uncertainty: ctx.uncertainty ?? pred.uncertainty,
    });
    const bankroll = ctx.bankroll ?? 100;
    const kf = kellyFraction(p, o, ctx.kellyCap ?? 0.02);
    pick = {
      market: quote.market, line: quote.line, selection: sels[i],
      modelProb: p, rawModelProb: raw[i], marketProb: mp, bestOdds: o, edge: top.edge, disagreement: raw[i] - mp,
      confidence: conf.level, confidenceScore: conf.score,
      reasons: topReasons(pred, quote.market, sels[i], p, mp, ctx.factors, ctx.names, quote.line),
      stake: { flat: flatStake(bankroll, ctx.flatPct ?? 0.01), kelly: bankroll * kf, kellyFraction: kf },
    };
  }
  const blocked = eligible.length ? (enabled ? [] : [`${quote.market} is analysis only (not enabled for picks)`]) : top.why;
  return {
    market: quote.market, line: quote.line, selection: sels[i],
    modelProb: p, rawModelProb: raw[i], marketProb: mp, bestOdds: o,
    edge: top.edge, fairEdge: top.fairEdge, disagreement: raw[i] - mp,
    status: pick ? "pick" : eligible.length ? "analysis_only" : "no_value",
    blocked, pick,
  };
}

/** Best selection in one market if it passes the edge rule, filters and market switch, else null. */
export function evaluateQuote(pred: Prediction, quote: MarketQuote, ctx: ValueContext = {}): Pick | null {
  return analyseQuote(pred, quote, ctx)?.pick ?? null;
}

/** Evaluate several markets for one fixture; returns only flagged picks. */
export function findValueBets(pred: Prediction, quotes: MarketQuote[], ctx: ValueContext = {}): Pick[] {
  const out: Pick[] = [];
  for (const q of quotes) {
    const p = evaluateQuote(pred, q, ctx);
    if (p) out.push(p);
  }
  return out.sort((a, b) => b.edge - a.edge);
}
