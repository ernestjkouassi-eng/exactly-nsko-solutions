/**
 * Everything a Supabase Edge Function needs, in one import:
 *
 *   import { fitLeague, predictMatch, MODEL_VERSION, CONFIG } from "./engine/src/edge-entry.ts";
 *
 *   const fitted = fitLeague(rows, new Date());              // one league, ~3 seasons, ~5 ms
 *   const out = predictMatch(fitted, home, away, { date, history: rows, odds, absences, restDays });
 *   // out.picks: publishable picks; out.analysis: every quoted market with its status
 *
 * fitLeague and predictMatch here apply CONFIG (the backtested v1.1 settings) by default.
 * Pure TS with relative .ts imports: runs in Deno and Node.
 */

export { fitLeague, predictMatch } from "./engine.ts";
export type { MatchContext, MatchOutput } from "./engine.ts";
export { CONFIG, CONFIG_V1_0 } from "./config.ts";
export type { EngineConfig } from "./config.ts";
export { MODEL_VERSION, predict } from "./model.ts";
export type { LeagueModel, MatchInput, MatchRow, Prediction } from "./model.ts";
export type { Absence, Factor } from "./factors.ts";
export { MIN_EDGE, kellyFraction, flatStake } from "./value.ts";
export type { Market, MarketAnalysis, MarketQuote, Pick } from "./value.ts";
export { marketPrices, parseFootballDataCsv } from "./data.ts";
export type { HistMatch, OddsRow } from "./data.ts";
