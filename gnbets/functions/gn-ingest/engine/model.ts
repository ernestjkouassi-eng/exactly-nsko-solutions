/**
 * GN BETS prediction model: time-weighted Dixon-Coles Poisson model.
 *
 * Pure TypeScript, no dependencies and no runtime-specific APIs, so the same
 * file runs in Node (backtest) and in a Supabase Edge Function (Deno).
 *
 * Model (per league):
 *   home goals ~ Poisson(lambda),  lambda = exp(mu + home + att[h] + def[a])
 *   away goals ~ Poisson(mu_a),    mu_a   = exp(mu + att[a] + def[h])
 * with the Dixon-Coles correction tau(x, y) on the 0-0, 1-0, 0-1 and 1-1 scores.
 *
 * Fitting:
 *   - The rate parameters are the exact weighted Poisson maximum-likelihood
 *     solution, found by closed-form coordinate ascent (each attack, defence,
 *     home and base parameter has an analytic update given the others).
 *   - A light gamma prior (a few "pseudo-matches" of average quality) keeps
 *     ratings stable for teams with very few matches; newly promoted teams are
 *     shrunk towards a below-average prior instead of the league mean.
 *   - rho is then fitted by one-dimensional maximum likelihood on the real
 *     scores, holding the rates fixed (the usual two-stage DC fit).
 *   - Each match is weighted by exp(-xi * days_ago) (time decay).
 *   - The "goal signal" each team is rated on is a blend of real goals and an
 *     xG-style signal: real xG when supplied, otherwise shots on target times a
 *     per-league goals-per-shot-on-target ratio (about 0.3).
 *
 * Corners use a separate multiplicative Poisson model (corners for/against per
 * team plus a home effect), fitted the same way.
 */

export const MODEL_VERSION = "gn-dc-1.1";

/** One played match. Dates are ISO "YYYY-MM-DD" (or any string Date.parse accepts). */
export interface MatchInput {
  date: string;
  home: string;
  away: string;
  /** Full-time goals. */
  hg: number;
  ag: number;
  /** Optional expected goals (ideally non-penalty xG). */
  hxg?: number;
  axg?: number;
  /** Optional shots on target, used as an xG proxy when xG is missing. */
  hst?: number;
  ast?: number;
  /** Optional total shots (used by the "shots" xG proxy). */
  hShots?: number;
  aShots?: number;
  /** Optional corners. */
  hc?: number;
  ac?: number;
}

export interface FitOptions {
  /** Date the model is fitted "as of". Defaults to the day after the last match. */
  refDate?: string;
  /** Time-decay rate per day. Default 0.0019 (half-life about 365 days). */
  xi?: number;
  /** Weight on real goals in the goal signal; the rest goes to xG / xG proxy. Default 0.5. */
  goalsWeight?: number;
  /** Goals per shot on target for the xG proxy. Default: estimated from the data (about 0.3). */
  sotToGoals?: number;
  /**
   * xG proxy used when a match has no xG:
   *   "sot"   = sotToGoals x shots on target (v1.0);
   *   "shots" = k x (0.07 x shots + 0.25 x shots on target), k scaled to goals
   *             on the training window (see estimateShotProxy).
   * Default "sot".
   */
  xgProxy?: "sot" | "shots";
  /** Relative weights for the "shots" proxy. Default { shots: 0.07, sot: 0.25 }. */
  shotWeights?: { shots: number; sot: number };
  /** Prior strength in pseudo-matches (shrinkage towards the prior). Default 2. */
  priorMatches?: number;
  /** Log-rating prior for a team with no matches in the data (e.g. promoted). */
  newTeamPrior?: { att: number; def: number };
  /** Optional per-team log-rating priors (overrides newTeamPrior). */
  priors?: Record<string, { att: number; def: number }>;
  /** Teams to include even if they have no matches yet (they get the new-team prior). */
  extraTeams?: string[];
  /** Ignore matches older than this many days. Default 1100 (about 3 seasons). */
  maxAgeDays?: number;
  maxIter?: number;
  tol?: number;
}

export interface TeamRating {
  /** Log attack rating (0 = league average). */
  att: number;
  /** Log defence rating (0 = average; positive = concedes more). */
  def: number;
  /** Log corners-for and corners-against ratings. */
  cFor: number;
  cAg: number;
  /** Number of matches in the training window, and their summed decay weight. */
  n: number;
  wSum: number;
}

/** A fitted league model. Plain JSON, so it can be stored and reloaded. */
export interface LeagueModel {
  version: string;
  refDate: string;
  xi: number;
  goalsWeight: number;
  sotToGoals: number;
  /** The xG proxy actually used. */
  proxy: XgProxy;
  mu: number;
  home: number;
  rho: number;
  /** Corners model base and home effect (log scale); null if no corner data. */
  cMu: number | null;
  cHome: number;
  teams: Record<string, TeamRating>;
  newTeamPrior: { att: number; def: number };
  nMatches: number;
  /** League-average goals per match and share of matches with xG (data completeness). */
  avgGoals: number;
  xgShare: number;
  iterations: number;
}

/**
 * xG proxy for matches without xG: off x (shots - SOT) + sot x SOT for kind
 * "shots"; sotOnly x SOT for kind "sot" or when total shots are missing.
 */
export interface XgProxy {
  kind: "sot" | "shots";
  sot: number;
  off: number;
  sotOnly: number;
}

/** Multipliers applied to the expected goals (from the factor layer). */
export interface Adjustments {
  /** Multiplier on the home side's expected goals. Default 1. */
  home?: number;
  /** Multiplier on the away side's expected goals. Default 1. */
  away?: number;
  /** Optional multipliers on expected corners. */
  homeCorners?: number;
  awayCorners?: number;
  /** Extra uncertainty (0..1), e.g. after a manager change. Passed through, no directional effect. */
  uncertainty?: number;
}

export interface PredictOptions {
  /** Corners line for P(over). Default 9.5. */
  cornersLine?: number;
  /** Score matrix size (goals 0..size-1). Default 10. */
  size?: number;
}

export interface Prediction {
  home: string;
  away: string;
  /** Expected goals after adjustments. */
  xgHome: number;
  xgAway: number;
  /** Expected goals before adjustments. */
  baseXgHome: number;
  baseXgAway: number;
  rho: number;
  /** matrix[i][j] = P(home scores i, away scores j), Dixon-Coles corrected, sums to 1. */
  matrix: number[][];
  pHome: number;
  pDraw: number;
  pAway: number;
  pOver25: number;
  pUnder25: number;
  pBttsYes: number;
  pBttsNo: number;
  corners: {
    expHome: number;
    expAway: number;
    expTotal: number;
    line: number;
    pOver: number;
    pUnder: number;
  } | null;
  /** Matches each team has in the training window (0 = unknown / promoted team). */
  sample: { home: number; away: number };
  uncertainty: number;
}

// ---------------------------------------------------------------------------
// Small maths helpers
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;

export function toDayNumber(date: string): number {
  const t = Date.parse(date.length === 10 ? date + "T00:00:00Z" : date);
  if (Number.isNaN(t)) throw new Error(`Bad date: ${date}`);
  return Math.floor(t / DAY_MS);
}

function dayToIso(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Poisson pmf for k = 0..n-1. */
export function poissonPmf(mean: number, n: number): number[] {
  const out = new Array<number>(n);
  let p = Math.exp(-mean);
  out[0] = p;
  for (let k = 1; k < n; k++) {
    p *= mean / k;
    out[k] = p;
  }
  return out;
}

/** P(X > line) for X ~ Poisson(mean), with a half-point line such as 9.5. */
export function poissonOver(mean: number, line: number): number {
  const kMax = Math.floor(line); // P(X <= kMax)
  let p = Math.exp(-mean);
  let cdf = p;
  for (let k = 1; k <= kMax; k++) {
    p *= mean / k;
    cdf += p;
  }
  return Math.min(1, Math.max(0, 1 - cdf));
}

/** Dixon-Coles low-score correction factor. */
export function dcTau(x: number, y: number, lam: number, mu: number, rho: number): number {
  if (x === 0 && y === 0) return 1 - lam * mu * rho;
  if (x === 0 && y === 1) return 1 + lam * rho;
  if (x === 1 && y === 0) return 1 + mu * rho;
  if (x === 1 && y === 1) return 1 - rho;
  return 1;
}

/** Score matrix with the DC correction, renormalised to sum to 1. */
export function scoreMatrix(lam: number, mu: number, rho: number, size = 10): number[][] {
  const ph = poissonPmf(lam, size);
  const pa = poissonPmf(mu, size);
  const m: number[][] = [];
  let total = 0;
  for (let i = 0; i < size; i++) {
    const row = new Array<number>(size);
    for (let j = 0; j < size; j++) {
      const v = Math.max(0, ph[i] * pa[j] * dcTau(i, j, lam, mu, rho));
      row[j] = v;
      total += v;
    }
    m.push(row);
  }
  for (const row of m) for (let j = 0; j < size; j++) row[j] /= total;
  return m;
}

/** Market probabilities from a score matrix. */
export function matrixMarkets(m: number[][], goalsLine = 2.5) {
  let pHome = 0, pDraw = 0, pAway = 0, pOver = 0, pBtts = 0;
  for (let i = 0; i < m.length; i++) {
    for (let j = 0; j < m[i].length; j++) {
      const v = m[i][j];
      if (i > j) pHome += v;
      else if (i === j) pDraw += v;
      else pAway += v;
      if (i + j > goalsLine) pOver += v;
      if (i > 0 && j > 0) pBtts += v;
    }
  }
  return {
    pHome, pDraw, pAway,
    pOver, pUnder: 1 - pOver,
    pBttsYes: pBtts, pBttsNo: 1 - pBtts,
  };
}

// ---------------------------------------------------------------------------
// Rating fit (shared by the goals and corners models)
// ---------------------------------------------------------------------------

interface RatingData {
  n: number; // number of teams
  hi: Int32Array;
  ai: Int32Array;
  yh: Float64Array;
  ya: Float64Array;
  w: Float64Array;
  priorAtt: Float64Array;
  priorDef: Float64Array;
  priorMatches: number;
  maxIter: number;
  tol: number;
}

interface RatingFit {
  mu: number;
  home: number;
  att: Float64Array;
  def: Float64Array;
  iterations: number;
}

/**
 * Weighted multiplicative Poisson fit by coordinate ascent.
 * Every update is the closed-form maximiser of the (prior-penalised)
 * likelihood for that parameter, so the likelihood never decreases.
 */
function fitRatings(d: RatingData): RatingFit {
  const { n, hi, ai, yh, ya, w } = d;
  const m = hi.length;
  let sumY = 0, sumW = 0, sumYh = 0, sumYa = 0;
  for (let k = 0; k < m; k++) {
    sumY += w[k] * (yh[k] + ya[k]);
    sumYh += w[k] * yh[k];
    sumYa += w[k] * ya[k];
    sumW += w[k];
  }
  const meanRate = sumW > 0 ? sumY / (2 * sumW) : 1;
  let mu = Math.log(Math.max(meanRate, 1e-6));
  let home = sumYa > 0 ? 0.5 * Math.log(sumYh / sumYa) : 0;
  const att = new Float64Array(n);
  const def = new Float64Array(n);
  for (let t = 0; t < n; t++) { att[t] = d.priorAtt[t]; def[t] = d.priorDef[t]; }

  // Pseudo-count, in "expected goals", for the gamma prior.
  const c = d.priorMatches * meanRate;

  // Observed sums do not change between iterations.
  const scored = new Float64Array(n);
  const conceded = new Float64Array(n);
  for (let k = 0; k < m; k++) {
    scored[hi[k]] += w[k] * yh[k];
    scored[ai[k]] += w[k] * ya[k];
    conceded[hi[k]] += w[k] * ya[k];
    conceded[ai[k]] += w[k] * yh[k];
  }

  const den = new Float64Array(n);
  const prevAtt = new Float64Array(n), prevDef = new Float64Array(n);
  let it = 0;
  for (; it < d.maxIter; it++) {
    prevAtt.set(att); prevDef.set(def);
    const prevMu = mu, prevHome = home;
    const eMu = Math.exp(mu), eH = Math.exp(home);

    // Attack: exp(att_i) = (scored_i + c e^prior) / (sum of expected at att_i = 0 + c)
    den.fill(0);
    for (let k = 0; k < m; k++) {
      den[hi[k]] += w[k] * eMu * eH * Math.exp(def[ai[k]]);
      den[ai[k]] += w[k] * eMu * Math.exp(def[hi[k]]);
    }
    for (let t = 0; t < n; t++) {
      const v = Math.log((scored[t] + c * Math.exp(d.priorAtt[t])) / (den[t] + c));
      att[t] = v;
    }

    // Defence.
    den.fill(0);
    for (let k = 0; k < m; k++) {
      den[ai[k]] += w[k] * eMu * eH * Math.exp(att[hi[k]]);
      den[hi[k]] += w[k] * eMu * Math.exp(att[ai[k]]);
    }
    for (let t = 0; t < n; t++) {
      const v = Math.log((conceded[t] + c * Math.exp(d.priorDef[t])) / (den[t] + c));
      def[t] = v;
    }

    // Home advantage and base rate.
    let dh = 0, da = 0;
    for (let k = 0; k < m; k++) {
      dh += w[k] * eMu * Math.exp(att[hi[k]] + def[ai[k]]);
      da += w[k] * eMu * Math.exp(att[ai[k]] + def[hi[k]]);
    }
    const newHome = dh > 0 && sumYh > 0 ? Math.log(sumYh / dh) : home;
    home = newHome;
    const expTot = dh * Math.exp(home) + da; // at the current mu
    const newMu = mu + Math.log(sumY / expTot);
    mu = newMu;

    // Recentre (mean attack = mean defence = 0) to remove the one redundant
    // direction (att + k, def + k, mu - 2k gives the same rates).
    let ma = 0, md = 0;
    for (let t = 0; t < n; t++) { ma += att[t]; md += def[t]; }
    ma /= n; md /= n;
    for (let t = 0; t < n; t++) { att[t] -= ma; def[t] -= md; }
    mu += ma + md;

    // Converged when no parameter moved (measured after recentring).
    let maxDelta = Math.max(Math.abs(mu - prevMu), Math.abs(home - prevHome));
    for (let t = 0; t < n; t++) {
      maxDelta = Math.max(maxDelta, Math.abs(att[t] - prevAtt[t]), Math.abs(def[t] - prevDef[t]));
    }
    if (maxDelta < d.tol) { it++; break; }
  }
  return { mu, home, att, def, iterations: it };
}

/** Profile maximum likelihood for rho given the fitted rates (golden-section search). */
function fitRho(
  lam: Float64Array, mu: Float64Array, gh: Int32Array, ga: Int32Array, w: Float64Array,
): number {
  // Only low scores carry information about rho.
  const idx: number[] = [];
  for (let k = 0; k < gh.length; k++) if (gh[k] <= 1 && ga[k] <= 1) idx.push(k);
  const ll = (rho: number): number => {
    let s = 0;
    for (const k of idx) {
      const t = dcTau(gh[k], ga[k], lam[k], mu[k], rho);
      if (t <= 0) return -Infinity;
      s += w[k] * Math.log(t);
    }
    return s;
  };
  let a = -0.25, b = 0.25;
  const g = (Math.sqrt(5) - 1) / 2;
  let x1 = b - g * (b - a), x2 = a + g * (b - a);
  let f1 = ll(x1), f2 = ll(x2);
  for (let i = 0; i < 40; i++) {
    if (f1 < f2) { a = x1; x1 = x2; f1 = f2; x2 = a + g * (b - a); f2 = ll(x2); }
    else { b = x2; x2 = x1; f2 = f1; x1 = b - g * (b - a); f1 = ll(x1); }
  }
  return (a + b) / 2;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Goals per shot on target, estimated from matches that have both. */
export function estimateSotToGoals(matches: MatchInput[]): number {
  let g = 0, s = 0;
  for (const x of matches) {
    if (x.hst != null && x.ast != null) { g += x.hg + x.ag; s += x.hst + x.ast; }
  }
  return s > 50 ? g / s : 0.3;
}

/**
 * Shots-based xG proxy: value = k x (w.shots x total shots + w.sot x shots on target),
 * with k chosen so the proxy's total equals the goals total in the training
 * window (per league, no lookahead). Default relative weights 0.07 / 0.25.
 *
 * Why fixed relative weights: a least-squares fit of GOALS on off-target and
 * on-target shots gives a zero or negative weight to off-target shots (they
 * can never score), so it cannot recover an xG-like weighting without an xG
 * target. Returned in off-target / on-target form: off x (shots - SOT) + sot x SOT.
 */
export function estimateShotProxy(
  matches: MatchInput[], w: { shots: number; sot: number } = { shots: 0.07, sot: 0.25 },
): { sot: number; off: number } {
  let g = 0, raw = 0, n = 0;
  const add = (goals: number, sh?: number, st?: number) => {
    if (sh == null || st == null || sh < st) return;
    g += goals; raw += w.shots * sh + w.sot * st; n++;
  };
  for (const m of matches) { add(m.hg, m.hShots, m.hst); add(m.ag, m.aShots, m.ast); }
  if (n < 100 || raw <= 0) return { sot: estimateSotToGoals(matches), off: 0 };
  const k = g / raw;
  return { off: k * w.shots, sot: k * (w.shots + w.sot) };
}

/** The xG-style signal for one side of a match: real xG, else the model's proxy, else null. */
export function xgSignal(m: MatchInput, side: "h" | "a", proxy: XgProxy): { v: number; real: boolean } | null {
  const xg = side === "h" ? m.hxg : m.axg;
  if (xg != null) return { v: xg, real: true };
  const st = side === "h" ? m.hst : m.ast;
  if (st == null) return null;
  const sh = side === "h" ? m.hShots : m.aShots;
  if (proxy.kind === "shots" && sh != null && sh >= st) return { v: proxy.off * (sh - st) + proxy.sot * st, real: false };
  return { v: proxy.sotOnly * st, real: false };
}

/**
 * Fit a league model "as of" a date. Only matches played strictly BEFORE that
 * date are used (anything on or after it is ignored), so passing the full
 * table is safe. Without a date, every match is used.
 *
 *   fitLeague(rows, new Date("2026-11-29"), { xi: 0.0019 })
 *   fitLeague(rows, { refDate: "2026-11-29" })
 */
/** Alias used by the Edge Function: one row per played match. */
export type MatchRow = MatchInput;

export function fitLeague(matches: MatchInput[], asOf?: Date | string, opts?: FitOptions): LeagueModel;
export function fitLeague(matches: MatchInput[], opts?: FitOptions): LeagueModel;
export function fitLeague(
  matches: MatchInput[],
  asOfOrOpts?: Date | string | FitOptions,
  maybeOpts?: FitOptions,
): LeagueModel {
  let opts: FitOptions;
  if (asOfOrOpts instanceof Date) opts = { ...maybeOpts, refDate: asOfOrOpts.toISOString().slice(0, 10) };
  else if (typeof asOfOrOpts === "string") opts = { ...maybeOpts, refDate: asOfOrOpts };
  else opts = asOfOrOpts ?? {};
  const xi = opts.xi ?? 0.0019;
  const goalsWeight = opts.goalsWeight ?? 0.5;
  const priorMatches = opts.priorMatches ?? 2;
  const newTeamPrior = opts.newTeamPrior ?? { att: -0.2, def: 0.15 };
  const maxAge = opts.maxAgeDays ?? 1100;

  let lastDay = -Infinity;
  for (const x of matches) lastDay = Math.max(lastDay, toDayNumber(x.date));
  const refDay = opts.refDate ? toDayNumber(opts.refDate) : (Number.isFinite(lastDay) ? lastDay + 1 : 0);

  const used = matches.filter((x) => {
    const age = refDay - toDayNumber(x.date);
    return age >= 1 && age <= maxAge; // strictly before the reference day
  });
  const sotToGoals = opts.sotToGoals ?? estimateSotToGoals(used);
  const kind = opts.xgProxy ?? "sot";
  const fitted = kind === "shots" ? estimateShotProxy(used, opts.shotWeights) : { sot: sotToGoals, off: 0 };
  const proxy: XgProxy = { kind, sot: fitted.sot, off: fitted.off, sotOnly: sotToGoals };

  // Team index.
  const index = new Map<string, number>();
  const names: string[] = [];
  const addTeam = (t: string) => { if (!index.has(t)) { index.set(t, names.length); names.push(t); } };
  for (const x of used) { addTeam(x.home); addTeam(x.away); }
  for (const t of opts.extraTeams ?? []) addTeam(t);
  const n = names.length;

  const m = used.length;
  const hi = new Int32Array(m), ai = new Int32Array(m), gh = new Int32Array(m), ga = new Int32Array(m);
  const yh = new Float64Array(m), ya = new Float64Array(m), w = new Float64Array(m);
  const counts = new Float64Array(n), wSums = new Float64Array(n);
  let xgCount = 0, goalsSum = 0, wTot = 0;
  for (let k = 0; k < m; k++) {
    const x = used[k];
    hi[k] = index.get(x.home)!;
    ai[k] = index.get(x.away)!;
    gh[k] = x.hg; ga[k] = x.ag;
    w[k] = Math.exp(-xi * (refDay - toDayNumber(x.date)));
    // xG-style signal: real xG > shots-on-target proxy > goals.
    // Chosen per match, so a table that mixes xG and non-xG seasons works.
    const xh = xgSignal(x, "h", proxy), xa = xgSignal(x, "a", proxy);
    let sh: number, sa: number;
    if (xh && xa) { sh = xh.v; sa = xa.v; if (xh.real && xa.real) xgCount++; }
    else { sh = x.hg; sa = x.ag; }
    yh[k] = goalsWeight * x.hg + (1 - goalsWeight) * sh;
    ya[k] = goalsWeight * x.ag + (1 - goalsWeight) * sa;
    counts[hi[k]]++; counts[ai[k]]++;
    wSums[hi[k]] += w[k]; wSums[ai[k]] += w[k];
    goalsSum += w[k] * (x.hg + x.ag); wTot += w[k];
  }

  // Priors: 0 for teams with matches, the new-team prior otherwise.
  const priorAtt = new Float64Array(n), priorDef = new Float64Array(n);
  for (let t = 0; t < n; t++) {
    const p = opts.priors?.[names[t]] ?? (counts[t] === 0 ? newTeamPrior : null);
    if (p) { priorAtt[t] = p.att; priorDef[t] = p.def; }
  }

  const g = fitRatings({
    n, hi, ai, yh, ya, w, priorAtt, priorDef, priorMatches,
    maxIter: opts.maxIter ?? 200, tol: opts.tol ?? 1e-7,
  });

  // rho on the real scores.
  const lam = new Float64Array(m), mua = new Float64Array(m);
  for (let k = 0; k < m; k++) {
    lam[k] = Math.exp(g.mu + g.home + g.att[hi[k]] + g.def[ai[k]]);
    mua[k] = Math.exp(g.mu + g.att[ai[k]] + g.def[hi[k]]);
  }
  const rho = m > 0 ? fitRho(lam, mua, gh, ga, w) : 0;

  // Corners model on matches that have corners.
  const cIdx: number[] = [];
  for (let k = 0; k < m; k++) if (used[k].hc != null && used[k].ac != null) cIdx.push(k);
  let cMu: number | null = null, cHome = 0;
  const cFor = new Float64Array(n), cAg = new Float64Array(n);
  if (cIdx.length >= 20) {
    const cm = cIdx.length;
    const chi = new Int32Array(cm), cai = new Int32Array(cm);
    const cyh = new Float64Array(cm), cya = new Float64Array(cm), cw = new Float64Array(cm);
    cIdx.forEach((k, j) => {
      chi[j] = hi[k]; cai[j] = ai[k]; cw[j] = w[k];
      cyh[j] = used[k].hc!; cya[j] = used[k].ac!;
    });
    const cf = fitRatings({
      n, hi: chi, ai: cai, yh: cyh, ya: cya, w: cw,
      priorAtt: new Float64Array(n), priorDef: new Float64Array(n),
      priorMatches: priorMatches * 2, maxIter: 200, tol: 1e-7,
    });
    cMu = cf.mu; cHome = cf.home;
    cFor.set(cf.att); cAg.set(cf.def);
  }

  const teams: Record<string, TeamRating> = {};
  for (let t = 0; t < n; t++) {
    teams[names[t]] = { att: g.att[t], def: g.def[t], cFor: cFor[t], cAg: cAg[t], n: counts[t], wSum: wSums[t] };
  }

  return {
    version: MODEL_VERSION,
    refDate: dayToIso(refDay),
    xi, goalsWeight, sotToGoals, proxy,
    mu: g.mu, home: g.home, rho,
    cMu, cHome, teams, newTeamPrior,
    nMatches: m,
    avgGoals: wTot > 0 ? goalsSum / wTot : 2.7,
    xgShare: m > 0 ? xgCount / m : 0,
    iterations: g.iterations,
  };
}

function rating(model: LeagueModel, team: string): TeamRating {
  return model.teams[team] ?? {
    att: model.newTeamPrior.att, def: model.newTeamPrior.def, cFor: 0, cAg: 0, n: 0, wSum: 0,
  };
}

/** Base expected goals (no adjustments) for a fixture. */
export function expectedGoals(model: LeagueModel, home: string, away: string): { home: number; away: number } {
  const h = rating(model, home), a = rating(model, away);
  return {
    home: Math.exp(model.mu + model.home + h.att + a.def),
    away: Math.exp(model.mu + h.def + a.att),
  };
}

/** Predict a fixture. Unknown teams get the new-team prior. */
export function predict(
  model: LeagueModel,
  home: string,
  away: string,
  adj: Adjustments = {},
  opts: PredictOptions = {},
): Prediction {
  const size = opts.size ?? 10;
  const line = opts.cornersLine ?? 9.5;
  const base = expectedGoals(model, home, away);
  const xgHome = base.home * (adj.home ?? 1);
  const xgAway = base.away * (adj.away ?? 1);
  const matrix = scoreMatrix(xgHome, xgAway, model.rho, size);
  const mk = matrixMarkets(matrix, 2.5);

  let corners: Prediction["corners"] = null;
  if (model.cMu != null) {
    const h = rating(model, home), a = rating(model, away);
    const expHome = Math.exp(model.cMu + model.cHome + h.cFor + a.cAg) * (adj.homeCorners ?? 1);
    const expAway = Math.exp(model.cMu + a.cFor + h.cAg) * (adj.awayCorners ?? 1);
    const expTotal = expHome + expAway;
    const pOver = poissonOver(expTotal, line);
    corners = { expHome, expAway, expTotal, line, pOver, pUnder: 1 - pOver };
  }

  return {
    home, away, xgHome, xgAway,
    baseXgHome: base.home, baseXgAway: base.away,
    rho: model.rho, matrix,
    pHome: mk.pHome, pDraw: mk.pDraw, pAway: mk.pAway,
    pOver25: mk.pOver, pUnder25: mk.pUnder,
    pBttsYes: mk.pBttsYes, pBttsNo: mk.pBttsNo,
    corners,
    sample: { home: model.teams[home]?.n ?? 0, away: model.teams[away]?.n ?? 0 },
    uncertainty: Math.min(1, Math.max(0, adj.uncertainty ?? 0)),
  };
}

/** P(total corners > line) for an existing prediction, for any line. */
export function cornersOverProb(pred: Prediction, line: number): number | null {
  return pred.corners ? poissonOver(pred.corners.expTotal, line) : null;
}

/** P(total goals > line) from the score matrix, for any half-point line. */
export function goalsOverProb(pred: Prediction, line: number): number {
  return matrixMarkets(pred.matrix, line).pOver;
}
