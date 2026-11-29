/**
 * One-call entry points for the Edge Function, with the backtested config
 * (src/config.ts) applied by default:
 *
 *   const fitted = fitLeague(rows, new Date());   // CONFIG.fit applied
 *   const out = predictMatch(fitted, "Arsenal", "Chelsea", { date, history: rows, odds, absences });
 *
 * predictMatch runs the factor layer, the Dixon-Coles prediction and the value
 * layer. Markets not in CONFIG.markets_enabled are returned as
 * "analysis_only" (shown, never published as picks). Pure TS (Node and Deno).
 */

import type { FitOptions, LeagueModel, MatchInput, Prediction } from "./model.ts";
import { fitLeague as fitLeagueRaw, predict, toDayNumber } from "./model.ts";
import type { Factor, FactorContext } from "./factors.ts";
import { computeFactors } from "./factors.ts";
import type { Market, MarketAnalysis, MarketQuote, Pick, PickFilters, ValueContext } from "./value.ts";
import { analyseQuote } from "./value.ts";
import type { EngineConfig } from "./config.ts";
import { CONFIG } from "./config.ts";

/**
 * fitLeague with the config's fit options as defaults. Only matches strictly
 * before `asOf` are used. One league per call; about 5 ms for 1,100 matches.
 */
export function fitLeague(
  matches: MatchInput[], asOf?: Date | string, opts?: FitOptions, config: EngineConfig = CONFIG,
): LeagueModel {
  return fitLeagueRaw(matches, asOf, { ...config.fit, ...opts });
}

export interface MatchContext extends Omit<FactorContext, "home" | "away" | "date"> {
  /** Fixture date (ISO or Date). Defaults to the model's reference date. */
  date?: string | Date;
  /** Extra past meetings of these two teams (e.g. other competitions); merged into history for H2H. */
  h2h?: MatchInput[];
  /** Prices to evaluate. */
  odds?: MarketQuote[];
  lineupsConfirmed?: boolean;
  bankroll?: number;
  /** Overrides of the config (normally leave unset). */
  flatPct?: number;
  kellyCap?: number;
  minEdge?: number;
  marketWeight?: number | Partial<Record<Market, number>>;
  filters?: PickFilters;
  marketsEnabled?: Market[];
  cornersLine?: number;
  /** Config to use. Default: CONFIG (the backtested v1.1 settings). */
  config?: EngineConfig;
}

export interface MatchOutput {
  model_version: string;
  prediction: Prediction;
  factors: Factor[];
  /** Published picks only (enabled markets that pass every rule). */
  picks: Pick[];
  /** One entry per quoted market: "pick", "analysis_only" or "no_value", with reasons. */
  analysis: MarketAnalysis[];
  markets_enabled: Market[];
}

export function predictMatch(fitted: LeagueModel, home: string, away: string, ctx: MatchContext = {}): MatchOutput {
  const cfg = ctx.config ?? CONFIG;
  const date = ctx.date instanceof Date ? ctx.date.toISOString().slice(0, 10) : (ctx.date ?? fitted.refDate);
  // Merge h2h into history, dropping duplicates (same date and teams).
  const seen = new Set<string>();
  const history = [...(ctx.history ?? []), ...(ctx.h2h ?? [])].filter((m) => {
    const k = `${m.date}|${m.home}|${m.away}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const fr = computeFactors(fitted, { ...ctx, home, away, date, history });
  const prediction = predict(fitted, home, away, fr.adjustments, { cornersLine: ctx.cornersLine });

  // Real xG present in most of both teams' recent matches?
  const recent = history
    .filter((m) => m.home === home || m.away === home || m.home === away || m.away === away)
    .sort((a, b) => toDayNumber(a.date) - toDayNumber(b.date))
    .slice(-20);
  const xgPresent = recent.length > 0 && recent.filter((m) => m.hxg != null).length / recent.length >= 0.8;

  const marketsEnabled = ctx.marketsEnabled ?? cfg.markets_enabled;
  const vctx: ValueContext = {
    factors: fr.factors,
    xgPresent,
    lineupsConfirmed: ctx.lineupsConfirmed,
    uncertainty: fr.uncertainty,
    names: ctx.names,
    bankroll: ctx.bankroll,
    flatPct: ctx.flatPct ?? cfg.value.flatPct,
    kellyCap: ctx.kellyCap ?? cfg.value.kellyCap,
    minEdge: ctx.minEdge ?? cfg.value.minEdge,
    marketWeight: ctx.marketWeight ?? cfg.value.marketWeight,
    filters: ctx.filters ?? cfg.value.filters,
    marketsEnabled,
  };
  const analysis = (ctx.odds ?? [])
    .map((q) => analyseQuote(prediction, q, vctx))
    .filter((a): a is MarketAnalysis => a != null);
  const picks = analysis.map((a) => a.pick).filter((p): p is Pick => p != null).sort((a, b) => b.edge - a.edge);
  return {
    model_version: cfg.model_version, prediction, factors: fr.factors, picks, analysis,
    markets_enabled: marketsEnabled,
  };
}
