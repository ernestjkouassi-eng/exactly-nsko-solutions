/**
 * Walk-forward driver with no lookahead: for every match date, the model is
 * fitted ONLY on matches played strictly before that date, then the fixtures
 * on that date are predicted. Pure TS (no Node APIs).
 */

import type { FitOptions, LeagueModel, MatchInput, Prediction } from "./model.ts";
import { fitLeague, predict, toDayNumber } from "./model.ts";
import type { FactorResult } from "./factors.ts";
import { buildElo, computeFactors } from "./factors.ts";

export interface WalkForwardOptions {
  fit?: FitOptions;
  /** Only predict matches on or after this date (ISO). */
  from?: string;
  /** Only predict matches on or before this date (ISO). */
  to?: string;
  /** Only predict matches for which this returns true (e.g. a season filter). */
  include?: (m: MatchInput) => boolean;
  /** Also run the factor layer. Default true. */
  factors?: boolean;
  /** Corners line for the prediction. Default 9.5. */
  cornersLine?: number;
}

export interface WalkForwardStep<M extends MatchInput> {
  match: M;
  /** Base model prediction (no factors). */
  base: Prediction;
  /** Prediction with the factor layer applied (null if factors are off). */
  adjusted: Prediction | null;
  factorResult: FactorResult | null;
  model: LeagueModel;
  /** Latest date in the training data (must be < match.date). */
  trainMaxDate: string | null;
  trainSize: number;
}

/**
 * Run the walk-forward over one league's matches. `matches` may be in any order.
 * The callback receives each predicted match in date order.
 */
export function walkForward<M extends MatchInput>(
  matches: M[],
  opts: WalkForwardOptions,
  onStep: (s: WalkForwardStep<M>) => void,
): { fits: number; fitMs: number } {
  const sorted = [...matches].sort((a, b) => toDayNumber(a.date) - toDayNumber(b.date));
  const from = opts.from ? toDayNumber(opts.from) : -Infinity;
  const to = opts.to ? toDayNumber(opts.to) : Infinity;
  const useFactors = opts.factors ?? true;

  // Group fixtures to predict by date.
  const byDay = new Map<number, M[]>();
  for (const m of sorted) {
    const d = toDayNumber(m.date);
    if (d < from || d > to) continue;
    if (opts.include && !opts.include(m)) continue;
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d)!.push(m);
  }

  let fits = 0, fitMs = 0;
  let cut = 0; // sorted[0..cut) are strictly before the current day
  for (const [day, fixtures] of [...byDay.entries()].sort((a, b) => a[0] - b[0])) {
    while (cut < sorted.length && toDayNumber(sorted[cut].date) < day) cut++;
    const train = sorted.slice(0, cut);
    if (train.length < 30) continue; // not enough history to fit
    const dateIso = fixtures[0].date;

    const t0 = Date.now();
    const model = fitLeague(train, {
      ...opts.fit,
      refDate: dateIso,
      extraTeams: fixtures.flatMap((f) => [f.home, f.away]),
    });
    fitMs += Date.now() - t0;
    fits++;

    const elo = useFactors ? buildElo(train) : undefined;
    const trainMaxDate = train.length ? train[train.length - 1].date : null;

    for (const m of fixtures) {
      const base = predict(model, m.home, m.away, {}, { cornersLine: opts.cornersLine });
      let adjusted: Prediction | null = null;
      let fr: FactorResult | null = null;
      if (useFactors) {
        fr = computeFactors(model, { home: m.home, away: m.away, date: m.date, history: train, elo });
        adjusted = predict(model, m.home, m.away, fr.adjustments, { cornersLine: opts.cornersLine });
      }
      onStep({ match: m, base, adjusted, factorResult: fr, model, trainMaxDate, trainSize: train.length });
    }
  }
  return { fits, fitMs };
}
