/**
 * Adjustment layer. Each factor nudges the model's expected goals by a small,
 * capped multiplier and explains itself in plain English, so the app can show
 * the "reasons" behind a pick.
 *
 * Every factor is optional: if the data it needs is missing, it is skipped.
 * Pure TS, no runtime-specific APIs (works in Node and Deno).
 */

import type { Adjustments, LeagueModel, MatchInput } from "./model.ts";
import { expectedGoals, predict, toDayNumber, xgSignal } from "./model.ts";

/** One explained adjustment. */
export interface Factor {
  /** Machine name, e.g. "form", "elo". */
  name: string;
  /**
   * Signed size of the effect: (homeMult - 1) - (awayMult - 1).
   * Positive favours the home side, negative the away side.
   */
  impact: number;
  /** Plain-English explanation. */
  text: string;
  /** Multipliers this factor applies to home / away expected goals. */
  homeMult: number;
  awayMult: number;
  /** Extra uncertainty (0..1) this factor adds, with no directional push. */
  uncertainty?: number;
}

export interface Absence {
  player: string;
  is_key: boolean;
  /** e.g. "injury", "suspension", "doubtful" (doubtful counts half). */
  kind?: string;
  /** Optional position: "GK", "DEF", "MID", "FWD". GK/DEF hit defence instead of attack. */
  position?: string;
}

export interface EloTable {
  ratings: Record<string, number>;
  games: Record<string, number>;
}

export interface FactorContext {
  home: string;
  away: string;
  /** Fixture date, ISO "YYYY-MM-DD". */
  date: string;
  /** Past matches (any season, this league), all played BEFORE `date`. */
  history?: MatchInput[];
  /** Precomputed Elo table (else built from history). */
  elo?: EloTable;
  absences?: { home?: Absence[]; away?: Absence[] };
  /** Days since each side's last match in any competition (else derived from history). */
  restDays?: { home?: number; away?: number };
  /** Dates of each side's recent matches in any competition (for congestion). */
  recentMatchDates?: { home?: string[]; away?: string[] };
  /** Away side's travel distance in km. */
  travelKm?: number;
  /** Date of the latest manager change per side, ISO. */
  managerChange?: { home?: string; away?: string };
  /** Display names, if they differ from the data keys. */
  names?: { home?: string; away?: string };
}

export interface FactorResult {
  factors: Factor[];
  /** Combined adjustments to pass to predict(). */
  adjustments: Adjustments;
  homeMult: number;
  awayMult: number;
  uncertainty: number;
}

/** Caps. */
export const FACTOR_CAP = 0.12;
export const TOTAL_CAP = 0.2;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const capMult = (m: number, cap = FACTOR_CAP) => clamp(m, 1 - cap, 1 + cap);
const pct = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(0)}%`;
const f1 = (x: number) => x.toFixed(1);

function makeFactor(name: string, homeMult: number, awayMult: number, text: string, cap = FACTOR_CAP): Factor {
  const h = capMult(homeMult, cap), a = capMult(awayMult, cap);
  return { name, homeMult: h, awayMult: a, impact: (h - 1) - (a - 1), text };
}

/** The xG-style signal for one side of a match (real xG, else the model's proxy). */
function xgOf(m: MatchInput, side: "h" | "a", model: LeagueModel): { v: number; real: boolean } | null {
  // Older stored models (v1.0) have no proxy field.
  return xgSignal(m, side, model.proxy ?? { kind: "sot", sot: model.sotToGoals, off: 0, sotOnly: model.sotToGoals });
}

/** The blended goal signal the model is rated on. */
function signal(m: MatchInput, side: "h" | "a", model: LeagueModel): number {
  const g = side === "h" ? m.hg : m.ag;
  const x = xgOf(m, side, model);
  return x ? model.goalsWeight * g + (1 - model.goalsWeight) * x.v : g;
}

function sortedBefore(history: MatchInput[], date: string): MatchInput[] {
  const d = toDayNumber(date);
  return history.filter((m) => toDayNumber(m.date) < d).sort((a, b) => toDayNumber(b.date) - toDayNumber(a.date));
}

// ---------------------------------------------------------------------------
// 1. Form (recency-weighted, venue-specific) vs model expectation
// ---------------------------------------------------------------------------

function formFactor(model: LeagueModel, ctx: FactorContext, past: MatchInput[]): Factor | null {
  const windows = [5, 10, 15], wts = [0.5, 0.3, 0.2];
  const anyRealXg = past.some((m) => m.hxg != null);
  const label = anyRealXg ? "xG" : "shot-based xG";

  // Venue-specific residuals: home side's home games, away side's away games.
  const resid = (team: string, venue: "home" | "away") => {
    const games = past.filter((m) => (venue === "home" ? m.home === team : m.away === team)).slice(0, 15);
    if (games.length < 3) return null;
    let att = 0, def = 0, tw = 0;
    let last5For = 0, last5Exp = 0, n5 = 0;
    windows.forEach((n, i) => {
      const g = games.slice(0, n);
      if (g.length < Math.min(n, 3)) return;
      let fo = 0, ag = 0, efo = 0, eag = 0;
      for (const m of g) {
        const e = expectedGoals(model, m.home, m.away);
        if (venue === "home") { fo += signal(m, "h", model); ag += signal(m, "a", model); efo += e.home; eag += e.away; }
        else { fo += signal(m, "a", model); ag += signal(m, "h", model); efo += e.away; eag += e.home; }
      }
      if (i === 0) { last5For = fo / g.length; last5Exp = efo / g.length; n5 = g.length; }
      att += wts[i] * (fo / efo - 1);
      def += wts[i] * (ag / eag - 1);
      tw += wts[i];
    });
    if (tw === 0) return null;
    return { att: att / tw, def: def / tw, last5For, last5Exp, n5 };
  };

  const h = resid(ctx.home, "home"), a = resid(ctx.away, "away");
  if (!h && !a) return null;
  const k = 0.25; // damping: the model already weights recent games via time decay
  const hAtt = h?.att ?? 0, hDef = h?.def ?? 0, aAtt = a?.att ?? 0, aDef = a?.def ?? 0;
  const homeMult = 1 + k * (hAtt + aDef) / 2;
  const awayMult = 1 + k * (aAtt + hDef) / 2;

  // Explain the larger attacking deviation.
  const hn = ctx.names?.home ?? ctx.home, an = ctx.names?.away ?? ctx.away;
  let text: string;
  if (h && (!a || Math.abs(hAtt) >= Math.abs(aAtt))) {
    text = `${hn}'s ${label} over the last ${h.n5} home games is ${f1(h.last5For)} per game vs ${f1(h.last5Exp)} the season model expects`;
  } else {
    text = `${an}'s ${label} over the last ${a!.n5} away games is ${f1(a!.last5For)} per game vs ${f1(a!.last5Exp)} the season model expects`;
  }
  return makeFactor("form", homeMult, awayMult, text);
}

// ---------------------------------------------------------------------------
// 2. xG vs goals luck (regression to the mean)
// ---------------------------------------------------------------------------

function luckFactor(model: LeagueModel, ctx: FactorContext, past: MatchInput[]): Factor | null {
  const luck = (team: string) => {
    const games = past.filter((m) => m.home === team || m.away === team).slice(0, 10);
    let g = 0, xg = 0, ga = 0, xga = 0, n = 0, real = false;
    for (const m of games) {
      const isH = m.home === team;
      const x = xgOf(m, isH ? "h" : "a", model);
      const xa = xgOf(m, isH ? "a" : "h", model);
      if (!x || !xa) continue;
      real = real || x.real;
      g += isH ? m.hg : m.ag; ga += isH ? m.ag : m.hg; xg += x.v; xga += xa.v; n++;
    }
    if (n < 6) return null;
    return { att: (g - xg) / Math.max(xg, 1), def: (ga - xga) / Math.max(xga, 1), g, xg, ga, xga, n, real };
  };
  const h = luck(ctx.home), a = luck(ctx.away);
  if (!h || !a) return null;
  // Over-performing finishing (att > 0) tends to fade; so does under-performing defence.
  const k = 0.15;
  const homeMult = 1 - k * h.att - k * a.def;
  const awayMult = 1 - k * a.att - k * h.def;
  const hn = ctx.names?.home ?? ctx.home, an = ctx.names?.away ?? ctx.away;
  const label = h.real ? "xG" : "shot-based xG";
  // Explain the biggest single deviation.
  const cands = [
    { v: h.att, t: `${hn} scored ${h.g} from ${f1(h.xg)} ${label} in their last ${h.n} games` },
    { v: a.att, t: `${an} scored ${a.g} from ${f1(a.xg)} ${label} in their last ${a.n} games` },
    { v: h.def, t: `${hn} conceded ${h.ga} from ${f1(h.xga)} ${label} against in their last ${h.n} games` },
    { v: a.def, t: `${an} conceded ${a.ga} from ${f1(a.xga)} ${label} against in their last ${a.n} games` },
  ].sort((x, y) => Math.abs(y.v) - Math.abs(x.v));
  const top = cands[0];
  if (Math.abs(top.v) < 0.1) return null; // nothing notable
  const text = `${top.t}; expect that to even out (${top.v > 0 ? "running hot" : "running cold"})`;
  return makeFactor("luck", homeMult, awayMult, text);
}

// ---------------------------------------------------------------------------
// 3. Elo (simple goal-based Elo across seasons)
// ---------------------------------------------------------------------------

export interface EloOptions {
  k?: number;
  /** Home advantage in Elo points. */
  hfa?: number;
  /** Fraction pulled back to the mean at a season break (gap > 45 days). */
  seasonRegress?: number;
  /** Rating gap below the league mean for a team first seen mid-history (promoted). */
  newTeamGap?: number;
}

/** Build Elo ratings from past matches (processed in date order). */
export function buildElo(history: MatchInput[], opts: EloOptions = {}): EloTable {
  const K = opts.k ?? 20, hfa = opts.hfa ?? 65, reg = opts.seasonRegress ?? 0.2, gap = opts.newTeamGap ?? 100;
  const ratings: Record<string, number> = {}, games: Record<string, number> = {};
  const ms = [...history].sort((a, b) => toDayNumber(a.date) - toDayNumber(b.date));
  let lastDay: number | null = null;
  const firstDay = ms.length ? toDayNumber(ms[0].date) : 0;
  const mean = () => {
    const v = Object.values(ratings);
    return v.length ? v.reduce((s, x) => s + x, 0) / v.length : 1500;
  };
  for (const m of ms) {
    const d = toDayNumber(m.date);
    if (lastDay != null && d - lastDay > 45) {
      const mu = mean();
      for (const t in ratings) ratings[t] = ratings[t] + reg * (mu - ratings[t]);
    }
    lastDay = d;
    for (const t of [m.home, m.away]) {
      if (ratings[t] == null) {
        // Teams seen in the first two weeks of history start at 1500; later
        // arrivals (promoted sides) start below the current league mean.
        ratings[t] = d - firstDay > 14 ? mean() - gap : 1500;
        games[t] = 0;
      }
    }
    const dr = ratings[m.home] - ratings[m.away] + hfa;
    const e = 1 / (1 + Math.pow(10, -dr / 400));
    const w = m.hg > m.ag ? 1 : m.hg === m.ag ? 0.5 : 0;
    const margin = Math.abs(m.hg - m.ag);
    const mult = margin <= 1 ? 1 : margin === 2 ? 1.5 : (11 + margin) / 8;
    const delta = K * mult * (w - e);
    ratings[m.home] += delta;
    ratings[m.away] -= delta;
    games[m.home]++; games[m.away]++;
  }
  return { ratings, games };
}

export function eloExpected(rHome: number, rAway: number, hfa = 65): number {
  return 1 / (1 + Math.pow(10, -(rHome - rAway + hfa) / 400));
}

function eloFactor(model: LeagueModel, ctx: FactorContext): Factor | null {
  const elo = ctx.elo ?? (ctx.history ? buildElo(ctx.history) : null);
  if (!elo) return null;
  const rh = elo.ratings[ctx.home], ra = elo.ratings[ctx.away];
  if (rh == null || ra == null || (elo.games[ctx.home] ?? 0) < 10 || (elo.games[ctx.away] ?? 0) < 10) return null;
  const base = predict(model, ctx.home, ctx.away);
  const eModel = base.pHome + 0.5 * base.pDraw;
  const eElo = eloExpected(rh, ra);
  const diff = eElo - eModel;
  if (Math.abs(diff) < 0.01) return null;
  const k = 0.4;
  const hn = ctx.names?.home ?? ctx.home, an = ctx.names?.away ?? ctx.away;
  const gap = Math.round(rh - ra);
  const text = `Elo rates ${hn} ${Math.round(rh)} vs ${an} ${Math.round(ra)} (${gap >= 0 ? "+" : ""}${gap}): ` +
    `Elo gives ${hn} ${Math.round(eElo * 100)}% expected points share vs ${Math.round(eModel * 100)}% from the goals model`;
  return makeFactor("elo", 1 + k * diff, 1 - k * diff, text);
}

// ---------------------------------------------------------------------------
// 4. Head-to-head (last 6 meetings, low weight, decaying)
// ---------------------------------------------------------------------------

function h2hFactor(model: LeagueModel, ctx: FactorContext, past: MatchInput[]): Factor | null {
  const meets = past.filter((m) =>
    (m.home === ctx.home && m.away === ctx.away) || (m.home === ctx.away && m.away === ctx.home)
  ).slice(0, 6);
  if (meets.length < 3) return null;
  let r = 0, tw = 0, hw = 0, aw = 0, dr = 0;
  meets.forEach((m, i) => {
    const w = Math.pow(0.8, i);
    const e = expectedGoals(model, m.home, m.away);
    const sign = m.home === ctx.home ? 1 : -1; // from our home side's point of view
    r += w * sign * ((m.hg - m.ag) - (e.home - e.away));
    tw += w;
    const ourGoals = sign === 1 ? m.hg : m.ag, theirGoals = sign === 1 ? m.ag : m.hg;
    if (ourGoals > theirGoals) hw++; else if (ourGoals < theirGoals) aw++; else dr++;
  });
  r /= tw;
  if (Math.abs(r) < 0.25) return null;
  const k = 0.02;
  const hn = ctx.names?.home ?? ctx.home, an = ctx.names?.away ?? ctx.away;
  const text = `Head-to-head over the last ${meets.length} meetings: ${hn} ${hw} wins, ${dr} draws, ${an} ${aw} wins ` +
    `(${r > 0 ? hn : an} have done better than ratings predicted; small weight)`;
  return makeFactor("h2h", 1 + k * r, 1 - k * r, text, 0.04);
}

// ---------------------------------------------------------------------------
// 5. Key absences
// ---------------------------------------------------------------------------

function absenceFactor(ctx: FactorContext): Factor | null {
  const list = ctx.absences;
  if (!list || (!list.home?.length && !list.away?.length)) return null;
  const per = 0.04;
  const tally = (xs: Absence[] = []) => {
    let att = 0, def = 0;
    const names: string[] = [];
    for (const x of xs) {
      if (!x.is_key) continue;
      const w = (x.kind ?? "").toLowerCase() === "doubtful" ? 0.5 : 1;
      const pos = (x.position ?? "").toUpperCase();
      if (pos === "GK" || pos === "DEF" || pos === "D") def += per * w; else att += per * w;
      names.push(x.player);
    }
    return { att: Math.min(att, FACTOR_CAP), def: Math.min(def, FACTOR_CAP), names };
  };
  const h = tally(list.home), a = tally(list.away);
  if (!h.names.length && !a.names.length) return null;
  // Home attack falls with home attacking absences, rises with away defensive ones.
  const homeMult = (1 - h.att) * (1 + a.def);
  const awayMult = (1 - a.att) * (1 + h.def);
  const hn = ctx.names?.home ?? ctx.home, an = ctx.names?.away ?? ctx.away;
  const parts: string[] = [];
  if (h.names.length) parts.push(`${hn} missing ${h.names.join(", ")}`);
  if (a.names.length) parts.push(`${an} missing ${a.names.join(", ")}`);
  return makeFactor("absences", homeMult, awayMult, `Key absences: ${parts.join("; ")}`);
}

// ---------------------------------------------------------------------------
// 6. Rest days and fixture congestion
// ---------------------------------------------------------------------------

function restFactor(ctx: FactorContext, past: MatchInput[]): Factor | null {
  const day = toDayNumber(ctx.date);
  const datesFor = (team: string, given?: string[]) =>
    (given ?? past.filter((m) => m.home === team || m.away === team).map((m) => m.date))
      .map(toDayNumber).filter((d) => d < day).sort((a, b) => b - a);
  const hd = datesFor(ctx.home, ctx.recentMatchDates?.home);
  const ad = datesFor(ctx.away, ctx.recentMatchDates?.away);
  const rest = {
    home: ctx.restDays?.home ?? (hd.length ? day - hd[0] : undefined),
    away: ctx.restDays?.away ?? (ad.length ? day - ad[0] : undefined),
  };
  // Matches in the 8 days ending on this fixture (this one included).
  const congested = (ds: number[]) => 1 + ds.filter((d) => day - d < 8).length >= 3;

  let homeMult = 1, awayMult = 1;
  const notes: string[] = [];
  const hn = ctx.names?.home ?? ctx.home, an = ctx.names?.away ?? ctx.away;
  const apply = (side: "home" | "away", attPen: number, defPen: number) => {
    if (side === "home") { homeMult *= 1 - attPen; awayMult *= 1 + defPen; }
    else { awayMult *= 1 - attPen; homeMult *= 1 + defPen; }
  };
  for (const side of ["home", "away"] as const) {
    const r = rest[side], nm = side === "home" ? hn : an;
    if (r != null && r < 3) { apply(side, 0.03, 0.02); notes.push(`${nm} have only ${r} days' rest`); }
    if (congested(side === "home" ? hd : ad)) { apply(side, 0.02, 0.01); notes.push(`${nm} play a 3rd match in 8 days`); }
  }
  if (!notes.length) return null;
  return makeFactor("rest", homeMult, awayMult, notes.join("; "));
}

// ---------------------------------------------------------------------------
// 7. Travel distance (away side)
// ---------------------------------------------------------------------------

function travelFactor(ctx: FactorContext): Factor | null {
  const km = ctx.travelKm;
  if (km == null || km < 300) return null;
  const pen = Math.min(0.04, 0.01 * (km / 500));
  const an = ctx.names?.away ?? ctx.away;
  return makeFactor("travel", 1, 1 - pen, `${an} travel about ${Math.round(km)} km`);
}

// ---------------------------------------------------------------------------
// 8. Manager change (uncertainty only, no directional push)
// ---------------------------------------------------------------------------

function managerFactor(ctx: FactorContext): Factor | null {
  const mc = ctx.managerChange;
  if (!mc) return null;
  const day = toDayNumber(ctx.date);
  const recent = (d?: string) => d != null && day - toDayNumber(d) >= 0 && day - toDayNumber(d) <= 30;
  const who: string[] = [];
  if (recent(mc.home)) who.push(ctx.names?.home ?? ctx.home);
  if (recent(mc.away)) who.push(ctx.names?.away ?? ctx.away);
  if (!who.length) return null;
  return {
    name: "manager", impact: 0, homeMult: 1, awayMult: 1,
    uncertainty: 0.5 * who.length,
    text: `New manager at ${who.join(" and ")} in the last 30 days: past form is a weaker guide, so confidence is lowered`,
  };
}

// ---------------------------------------------------------------------------

/** Run every factor that has data and combine them into capped adjustments. */
export function computeFactors(model: LeagueModel, ctx: FactorContext): FactorResult {
  const past = ctx.history ? sortedBefore(ctx.history, ctx.date) : [];
  const out: Factor[] = [];
  const tryAdd = (f: () => Factor | null) => {
    try {
      const x = f();
      if (x) out.push(x);
    } catch {
      // A factor must never break a prediction; skip it.
    }
  };
  if (past.length) {
    tryAdd(() => formFactor(model, ctx, past));
    tryAdd(() => luckFactor(model, ctx, past));
    tryAdd(() => h2hFactor(model, ctx, past));
  }
  if (ctx.elo || past.length) tryAdd(() => eloFactor(model, { ...ctx, history: past }));
  tryAdd(() => absenceFactor(ctx));
  tryAdd(() => restFactor(ctx, past));
  tryAdd(() => travelFactor(ctx));
  tryAdd(() => managerFactor(ctx));

  let homeMult = 1, awayMult = 1, unc = 0;
  for (const f of out) { homeMult *= f.homeMult; awayMult *= f.awayMult; unc += f.uncertainty ?? 0; }
  homeMult = capMult(homeMult, TOTAL_CAP);
  awayMult = capMult(awayMult, TOTAL_CAP);
  const uncertainty = Math.min(1, unc);
  return {
    factors: out,
    adjustments: { home: homeMult, away: awayMult, uncertainty },
    homeMult, awayMult, uncertainty,
  };
}

/** Human-readable summary of a factor's effect, e.g. "home +4%, away -2%". */
export function describeEffect(f: Factor): string {
  return `home ${pct(f.homeMult - 1)}, away ${pct(f.awayMult - 1)}`;
}
