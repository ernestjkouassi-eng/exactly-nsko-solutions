# GN BETS backtest (gn-dc-1.1)

Seasons tested: 2023/24 and 2024/25. Leagues: Premier League, La Liga, Serie A, Bundesliga, Ligue 1. Everything was chosen on 2022/23 only; the test seasons were not looked at while tuning.

## The short version

- v1.1 publishes picks for: OU. On the test seasons that gave 74 bets, flat ROI 17.7% (+/- 18.1% luck band), quarter-Kelly ROI 29.2%, average CLV -0.1%.
- Across all markets (including analysis-only), v1.1 rules would have made 135 bets: flat ROI -0.8%, CLV -0.4%.
- v1.0 for comparison: 623 bets, flat ROI -24.2%, CLV -3.2%.
- Accuracy (1X2 Brier, lower is better): v1.0 0.5873, v1.1 0.5846, bookmaker 0.5697 pre-match / 0.5679 at close. v1.1 is a little more accurate than v1.0, and both are still behind the market.
- **Did v1.1 help out of sample?** It lost much less than v1.0, mainly because it bets far less (74 vs 623 bets) and skips the longshots. But its average CLV is -0.1%, about zero, so the positive ROI is not evidence of a real edge; it is within the luck band (+/- 18.1%). Treat v1.1 as "roughly break-even against the market", not as a proven winner.

## v1.0 vs v1.1 (test seasons)

| Version | Market | Published? | Bets | Hit rate | ROI flat (+/- s.e.) | ROI quarter-Kelly | Avg edge | Avg CLV |
|---|---|---|---|---|---|---|---|---|
| gn-dc-1.0 | 1X2 | yes | 521 | 13.1% | -33.0% (+/- 8.1%) | -35.0% | 9.0% | -3.8% |
| gn-dc-1.0 | OU25 | yes | 102 | 42.2% | 20.5% (+/- 14.8%) | 22.9% | 8.9% | -0.5% |
| gn-dc-1.1 | 1X2 | analysis only | 61 | 22.9% | -23.3% (+/- 18.3%) | -26.6% | 7.6% | -0.8% |
| gn-dc-1.1 | OU25 | yes | 74 | 39.2% | 17.7% (+/- 18.1%) | 29.2% | 9.5% | -0.1% |

| Version | 1X2 Brier | O/U 2.5 Brier | BTTS Brier (base rate) | Kelly bankroll 100 -> |
|---|---|---|---|---|
| gn-dc-1.0 | 0.5873 (market 0.5697) | 0.2406 (market 0.2362) | 0.2465 (0.2468) | 53.07 (published markets) |
| gn-dc-1.1 | 0.5846 (market 0.5697) | 0.2395 (market 0.2362) | 0.2455 (0.247) | 123.48 (published markets) |

## v1.1 by league

| League | Market | Bets | Hit rate | ROI flat | ROI quarter-Kelly | Avg edge | Avg CLV |
|---|---|---|---|---|---|---|---|
| Premier League | 1X2 (analysis only) | 17 | 41.2% | 35.9% | 19.7% | 7.3% | -0.4% |
| Premier League | OU25 | 22 | 22.7% | -15.2% | -5.0% | 7.9% | 2.1% |
| La Liga | 1X2 (analysis only) | 10 | 30.0% | 7.1% | -4.1% | 6.3% | -6.2% |
| La Liga | OU25 | 30 | 40.0% | 12.8% | 16.0% | 7.3% | -3.4% |
| Serie A | 1X2 (analysis only) | 12 | 8.3% | -70.5% | -48.7% | 8.0% | 3.7% |
| Serie A | OU25 | 4 | 50.0% | 48.8% | 19.4% | 9.5% | 5.4% |
| Bundesliga | 1X2 (analysis only) | 13 | 7.7% | -74.5% | -83.7% | 8.3% | -3.9% |
| Bundesliga | OU25 | 13 | 46.2% | 39.5% | 57.1% | 17.7% | 2.2% |
| Ligue 1 | 1X2 (analysis only) | 9 | 22.2% | -31.7% | -21.3% | 8.1% | 3.2% |
| Ligue 1 | OU25 | 5 | 80.0% | 110.2% | 121.1% | 8.0% | 0.5% |

## v1.1 by price band (diagnostic only)

| Market | Odds | Bets | Hit rate | ROI flat | Avg CLV |
|---|---|---|---|---|---|
| 1X2 | <2.0 | 1 | 0.0% | -100.0% | 6.7% |
| 1X2 | 2.0-3.0 | 10 | 30.0% | -16.0% | -4.7% |
| 1X2 | 3.0-5.0 | 50 | 22.0% | -23.2% | -0.1% |
| OU25 | <2.0 | 5 | 80.0% | 47.4% | -1.5% |
| OU25 | 2.0-3.0 | 19 | 47.4% | 14.3% | -3.1% |
| OU25 | 3.0-5.0 | 48 | 31.3% | 10.4% | 2.3% |
| OU25 | 5.0-10.0 | 2 | 50.0% | 150.0% | -22.7% |

## v1.1 by season (published markets)

| Season | Bets | ROI flat | ROI quarter-Kelly | Avg CLV |
|---|---|---|---|---|
| 2023/24 | 41 | 6.1% | 18.1% | 1.4% |
| 2024/25 | 33 | 32.1% | 45.1% | -1.8% |

## What tuning chose (2022/23 only)

- Ratings (72 settings tried, by log loss): {"xi":0.003,"goalsWeight":0.5,"priorMatches":2,"xgProxy":"shots"}.
- 1X2 pick rule (144 tried, best average CLV with 40+ bets): market weight 0.75, filters {"maxOdds":{"1X2":4}}. On 2022/23: 64 bets, ROI 20.7%, CLV -1.1%.
- OU25 pick rule (48 tried, best average CLV with 40+ bets): market weight 0.75, filters {}. On 2022/23: 44 bets, ROI 7.4%, CLV 2.5%.
- Markets enabled from that: OU.

## Markets without odds (calibration only)

- Both teams to score: model Brier 0.2455 vs 0.247 for the league average rate.
- Corners over 9.5: model 0.245 vs base rate 0.2472; over 10.5: 0.2345 vs 0.2358.

## Calibration (v1.1, 1X2, all outcomes)

| Predicted | Matches | Avg predicted | Actually happened |
|---|---|---|---|
| 0.0-0.1 | 119 | 8.0% | 5.0% |
| 0.1-0.2 | 1209 | 16.3% | 11.2% |
| 0.2-0.3 | 4472 | 25.4% | 25.0% |
| 0.3-0.4 | 1786 | 34.5% | 33.5% |
| 0.4-0.5 | 1354 | 44.7% | 47.1% |
| 0.5-0.6 | 906 | 54.5% | 56.2% |
| 0.6-0.7 | 484 | 64.1% | 71.7% |
| 0.7-0.8 | 157 | 73.9% | 84.1% |
| 0.8-0.9 | 25 | 83.3% | 80.0% |

## Speed

- Premier League: full fit on 1140 matches about 4.7 ms (cold 6.4 ms).
- La Liga: full fit on 1140 matches about 4.2 ms (cold 4.5 ms).
- Serie A: full fit on 1140 matches about 3.8 ms (cold 3.9 ms).
- Bundesliga: full fit on 918 matches about 3.1 ms (cold 3.4 ms).
- Ligue 1: full fit on 992 matches about 3.1 ms (cold 4.2 ms).

## Things to keep in mind

- Walk-forward with no lookahead: 1184 refits for v1.1, one per league per match date, each trained only on matches strictly before that date (guarded in code and in tests).
- v1.1 was tuned on 2022/23 only (whole season predicted walk-forward, with 2021/22 as history). Stage A chose the rating settings by log loss; stage B chose the pick rules per market by average CLV with at least 40 bets. 2023/24 and 2024/25 were not used to choose anything.
- Markets that may publish picks in v1.1: OU. A market is enabled only if its chosen rule was non-negative on 2022/23 on both flat ROI and average CLV. BTTS and corners have no odds in these files, so they cannot pass that test and stay analysis-only.
- Results for disabled markets are still shown (marked "analysis only") so nothing is hidden.
- The enable rule asks for ROI >= 0 AND CLV >= 0 on 2022/23. With ROI alone, 1X2 would have been enabled: its chosen rule made +20.7% ROI on 64 bets in 2022/23 but with -1.1% CLV, and on the test seasons it lost (see the 1X2 analysis-only row).
- The shots + SOT proxy uses fixed relative weights (0.07 per shot, 0.25 per SOT) scaled to league goals. A least-squares fit to goals put no weight on off-target shots, so it could not be used. The gain from the new proxy on 2022/23 was tiny (log loss 1.6729 vs 1.6733).
- These CSVs have no xG. v1.0 used shots on target x goals-per-SOT; v1.1 can use a fitted shots + SOT proxy (see config). Real xG (2026/27 files) is used automatically when present.
- Available price = best of Bet365 and Pinnacle pre-match columns (collected shortly before kick-off, not true openers). Fair market = Pinnacle pre-match (Shin for 1X2). The 'fair sharp price' filter uses the Betfair exchange pre-match price where the file has it (2024/25 only), otherwise Pinnacle.
- CLV = odds taken x fair Pinnacle closing probability - 1.
- O/U price check: parsed B365/Pinnacle/closing O/U prices match the raw CSV by header name in all 20 files (0 mismatches). Prices of 3.0+ are real: they are the Under in lopsided, high-total games (e.g. Liverpool v Bournemouth 2023-08-19: Over 1.33 / Under 3.40). 3.7% of all O/U prices are 3.0 or more.
- Why the published O/U picks average odds above 3: 63 of the 74 v1.1 picks are Unders, 47 of them at 3.0+, in games with a strong favourite. The model (still a little flat, see calibration) expects fewer goals than the market in mismatches, so it keeps finding 'value' on those Unders. This is model bias, not a data error. Treat it as a known weakness.
- Factors available in the backtest: form, luck (shot-based), Elo, head-to-head, rest/congestion (league games only). Absences, travel and manager changes have no historical data here.
- Past results do not guarantee future results. The '+/- s.e.' figures show how far ROI can move from luck alone. Closing-line value is the better guide to real skill; negative average CLV means the picks were on average worse than the final market price.
