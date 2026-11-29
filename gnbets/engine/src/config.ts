/**
 * Engine configuration. The live system (Edge Function) and the backtest both
 * read this file, so what is published is exactly what was backtested.
 *
 * v1.1 values were chosen by `npm run tune`, which looks ONLY at 2022/23
 * (with 2021/22 as history). 2023/24 and 2024/25 were not used to choose
 * anything. See out/tuning.json and out/backtest.md.
 */

import type { FitOptions } from "./model.ts";
import { MODEL_VERSION } from "./model.ts";
import type { Market, PickFilters } from "./value.ts";

export interface EngineConfig {
  model_version: string;
  /** Options passed to fitLeague. */
  fit: FitOptions;
  value: {
    /** Pooling weight on the fair market price, per market (0 = pure model). */
    marketWeight: Partial<Record<Market, number>>;
    filters: PickFilters;
    minEdge: number;
    kellyCap: number;
    flatPct: number;
  };
  /** Markets that may publish picks. Others are shown as "analysis only, no pick". */
  markets_enabled: Market[];
  /** Seasons of history the backtest loads for this config. */
  history_seasons: string[];
  tuned_on: string;
}

/** v1.0, as first backtested (kept for comparison). */
export const CONFIG_V1_0: EngineConfig = {
  model_version: "gn-dc-1.0",
  fit: { xi: 0.003, goalsWeight: 0.3, priorMatches: 2, xgProxy: "sot" },
  value: {
    marketWeight: { "1X2": 0.75, OU: 0.75 },
    filters: {},
    minEdge: 0.05,
    kellyCap: 0.02,
    flatPct: 0.01,
  },
  markets_enabled: ["1X2", "OU", "BTTS", "CORNERS"],
  history_seasons: ["2223"],
  tuned_on: "2022/23 from 2022-11-01 (history: earlier 2022/23 only)",
};

/**
 * v1.1, from `npm run tune` (out/tuning.json), 2022/23 only:
 *  - ratings: shots-based xG proxy, goals weight 0.5, xi 0.003, prior 2 matches
 *    (best of 72 settings by 1X2 + O/U log loss; only a tiny gain over v1.0);
 *  - 1X2 rule: market weight 0.75, max odds 4.0 (best average CLV of 144 rules,
 *    but that CLV was still negative, -1.1%), so 1X2 is analysis only;
 *  - O/U 2.5 rule: market weight 0.75, no extra filters (CLV +2.6%, ROI +7.4%,
 *    44 bets on 2022/23), so O/U 2.5 is the only market that publishes picks.
 */
export const CONFIG: EngineConfig = {
  model_version: MODEL_VERSION, // "gn-dc-1.1"
  fit: { xi: 0.003, goalsWeight: 0.5, priorMatches: 2, xgProxy: "shots" },
  value: {
    marketWeight: { "1X2": 0.75, OU: 0.75 },
    filters: { maxOdds: { "1X2": 4 } },
    minEdge: 0.05,
    kellyCap: 0.02,
    flatPct: 0.01,
  },
  markets_enabled: ["OU"],
  history_seasons: ["2122", "2223"],
  tuned_on: "2022/23 full season, predicted walk-forward with 2021/22 as history",
};
