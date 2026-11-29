/**
 * Sanity tests. Run: node --experimental-strip-types --test test/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { MatchInput } from "../src/model.ts";
import { fitLeague, predict, scoreMatrix } from "../src/model.ts";
import { computeFactors } from "../src/factors.ts";
import { MIN_EDGE, analyseQuote, evaluateQuote, kellyFraction, shin } from "../src/value.ts";
import { walkForward } from "../src/walkforward.ts";
import { predictMatch } from "../src/engine.ts";
import { marketPrices, parseFootballDataCsv } from "../src/data.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Deterministic PRNG and Poisson sampler. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
function poisson(r: () => number, mean: number) {
  const L = Math.exp(-mean);
  let k = 0, p = 1;
  do { k++; p *= r(); } while (p > L);
  return k - 1;
}

/** Synthetic double round-robin league; team T0 is much stronger than the rest. */
function synthLeague(seasons = 2, seed = 7): MatchInput[] {
  const r = rng(seed);
  const teams = Array.from({ length: 10 }, (_, i) => `T${i}`);
  const att = teams.map((_, i) => (i === 0 ? 0.6 : -0.05 * i));
  const def = teams.map((_, i) => (i === 0 ? -0.5 : 0.04 * i));
  const out: MatchInput[] = [];
  let day = Date.parse("2022-08-01T00:00:00Z") / 86_400_000;
  for (let s = 0; s < seasons; s++) {
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < teams.length; i++) {
        for (let j = 0; j < teams.length; j++) {
          if (i === j) continue;
          const [h, a] = round === 0 ? [i, j] : [j, i];
          const lh = Math.exp(0.25 + 0.2 + att[h] + def[a]);
          const la = Math.exp(0.25 + att[a] + def[h]);
          const hg = poisson(r, lh), ag = poisson(r, la);
          out.push({
            date: new Date(day * 86_400_000).toISOString().slice(0, 10),
            home: teams[h], away: teams[a], hg, ag,
            hst: hg + poisson(r, 3), ast: ag + poisson(r, 3),
            hc: poisson(r, 5.5), ac: poisson(r, 4.5),
          });
          if (out.length % 5 === 0) day += 3;
        }
      }
    }
    day += 60;
  }
  return out;
}

test("probabilities sum to 1", () => {
  const model = fitLeague(synthLeague());
  for (const [h, a] of [["T0", "T5"], ["T3", "T0"], ["T2", "T9"], ["T1", "Unknown FC"]]) {
    const p = predict(model, h, a);
    const tot = p.matrix.flat().reduce((x, y) => x + y, 0);
    assert.ok(Math.abs(tot - 1) < 1e-9, "matrix sums to 1");
    assert.ok(Math.abs(p.pHome + p.pDraw + p.pAway - 1) < 1e-9, "1X2 sums to 1");
    assert.ok(Math.abs(p.pOver25 + p.pUnder25 - 1) < 1e-9);
    assert.ok(Math.abs(p.pBttsYes + p.pBttsNo - 1) < 1e-9);
    assert.ok(p.corners && Math.abs(p.corners.pOver + p.corners.pUnder - 1) < 1e-9);
    assert.equal(p.matrix.length, 10);
    assert.equal(p.matrix[0].length, 10);
  }
  const m = scoreMatrix(1.4, 1.1, -0.1);
  assert.ok(Math.abs(m.flat().reduce((x, y) => x + y, 0) - 1) < 1e-12);
  const s = shin([1.5, 4.2, 6.5]).probs;
  assert.ok(Math.abs(s[0] + s[1] + s[2] - 1) < 1e-9, "Shin sums to 1");
});

test("a strong team is favoured", () => {
  const model = fitLeague(synthLeague());
  const home = predict(model, "T0", "T5");
  const away = predict(model, "T5", "T0");
  assert.ok(home.pHome > 0.6, `T0 at home should be a clear favourite (${home.pHome})`);
  assert.ok(away.pAway > away.pHome, "T0 favoured away too");
  assert.ok(home.xgHome > home.xgAway);
  assert.ok(model.teams["T0"].att > model.teams["T5"].att);
  assert.ok(model.teams["T0"].def < model.teams["T5"].def);
});

test("Kelly is never negative and is capped", () => {
  const r = rng(1);
  for (let i = 0; i < 10_000; i++) {
    const p = r(), o = 1.01 + r() * 20;
    const f = kellyFraction(p, o, 0.02);
    assert.ok(f >= 0, "never negative");
    assert.ok(f <= 0.02 + 1e-12, "capped at 2%");
  }
  assert.equal(kellyFraction(0.3, 2.0), 0, "negative edge -> 0");
  assert.equal(kellyFraction(0.9, 3.0, 0.02), 0.02, "big edge -> cap");
  // Uncapped quarter-Kelly: 0.25 * (0.55*2 - 1)/(2 - 1) = 0.025 -> cap 0.02; with cap 0.05 -> 0.025
  assert.ok(Math.abs(kellyFraction(0.55, 2.0, 0.05) - 0.025) < 1e-12);
});

test("no pick when the edge is below 5%", () => {
  const model = fitLeague(synthLeague());
  const pred = predict(model, "T2", "T7");
  // Price each selection so the best edge is just under / just over 5%.
  const just = (e: number) => [pred.pHome, pred.pDraw, pred.pAway].map((p) => (1 + e) / p);
  const ref = [pred.pHome, pred.pDraw, pred.pAway].map((p) => 1 / p);
  assert.equal(evaluateQuote(pred, { market: "1X2", best: just(0.049), reference: ref }), null);
  const pick = evaluateQuote(pred, { market: "1X2", best: just(0.051), reference: ref });
  assert.ok(pick && pick.edge >= MIN_EDGE);
  // A caller cannot lower the threshold below 5%.
  assert.equal(evaluateQuote(pred, { market: "1X2", best: just(0.03), reference: ref }, { minEdge: 0.01 }), null);
  const ou = [pred.pOver25, pred.pUnder25].map((p) => 1.04 / p);
  assert.equal(evaluateQuote(pred, { market: "OU", line: 2.5, best: ou }), null);
});

test("the walk-forward has no lookahead", () => {
  const ms = synthLeague();
  const from = ms[Math.floor(ms.length * 0.6)].date;
  const before: Record<string, number> = {};
  walkForward(ms, { from, factors: true }, (s) => {
    assert.ok(s.trainMaxDate != null && s.trainMaxDate < s.match.date, "train data strictly before match date");
    before[`${s.match.date}|${s.match.home}|${s.match.away}`] = s.adjusted!.pHome;
  });
  assert.ok(Object.keys(before).length > 50);

  // Scramble every result from a cut-off onwards: predictions before the cut-off must not change.
  const cutoff = ms[Math.floor(ms.length * 0.8)].date;
  const tampered = ms.map((m) => (m.date >= cutoff ? { ...m, hg: 9, ag: 0, hst: 20, ast: 0 } : m));
  let compared = 0;
  walkForward(tampered, { from, factors: true }, (s) => {
    if (s.match.date < cutoff) {
      assert.equal(s.adjusted!.pHome, before[`${s.match.date}|${s.match.home}|${s.match.away}`]);
      compared++;
    }
  });
  assert.ok(compared > 20);

  // fitLeague itself ignores matches on or after asOf.
  const a = fitLeague(ms, cutoff);
  const b = fitLeague(tampered, cutoff);
  assert.deepEqual(a.teams, b.teams);
});

test("factors skip gracefully and stay capped", () => {
  const ms = synthLeague();
  const model = fitLeague(ms);
  const empty = computeFactors(model, { home: "T1", away: "T2", date: "2030-01-01" });
  assert.equal(empty.factors.length, 0);
  assert.equal(empty.homeMult, 1);
  const full = computeFactors(model, {
    home: "T1", away: "T2", date: "2030-01-01", history: ms,
    absences: { home: Array.from({ length: 8 }, (_, i) => ({ player: `P${i}`, is_key: true, kind: "injury" })) },
    restDays: { home: 2 }, travelKm: 900, managerChange: { away: "2029-12-20" },
  });
  for (const f of full.factors) {
    assert.ok(f.homeMult >= 0.88 - 1e-9 && f.homeMult <= 1.12 + 1e-9, `${f.name} home capped`);
    assert.ok(f.awayMult >= 0.88 - 1e-9 && f.awayMult <= 1.12 + 1e-9, `${f.name} away capped`);
    assert.ok(typeof f.text === "string" && f.text.length > 0);
  }
  const mgr = full.factors.find((f) => f.name === "manager");
  assert.ok(mgr && mgr.impact === 0 && full.uncertainty > 0, "manager change: uncertainty only");
});

test("predictMatch end to end, with xG on some matches only", () => {
  const ms = synthLeague().map((m, i) => (i % 2 ? { ...m, hxg: m.hg * 0.8 + 0.3, axg: m.ag * 0.8 + 0.3 } : m));
  const fitted = fitLeague(ms, new Date("2030-01-01"));
  const out = predictMatch(fitted, "T0", "T6", {
    date: "2030-01-01", history: ms,
    odds: [{ market: "1X2", best: [1.2, 9, 20], reference: [1.18, 8.5, 18] }, { market: "OU", line: 2.5, best: [1.9, 2.0] }],
  });
  assert.equal(out.model_version, "gn-dc-1.1");
  for (const p of out.picks) {
    assert.ok(p.edge >= MIN_EDGE);
    assert.ok(p.reasons.length > 0 && p.reasons.length <= 3);
  }
});

test("loader falls back when Pinnacle columns are missing (2026/27 format)", () => {
  const f = join(ROOT, "data", "live", "2627_E0.csv");
  if (!existsSync(f)) return; // optional fixture
  const ms = parseFootballDataCsv(readFileSync(f, "utf8"), "E0", "2627");
  assert.ok(ms.length > 50);
  assert.ok(ms.every((m) => m.hxg != null && m.axg != null), "xG parsed");
  const mp = marketPrices(ms[0].odds);
  assert.ok(mp.x12 && mp.x12.referenceSource !== "Pinnacle");
  assert.ok(mp.x12.closing && mp.x12.closingSource === "Betfair");
});

test("v1.1 filters and analysis-only markets", () => {
  const model = fitLeague(synthLeague());
  const pred = predict(model, "T5", "T0"); // T0 away is a big favourite, so "home" is a longshot
  const ref = [pred.pHome, pred.pDraw, pred.pAway].map((p) => 1 / p);
  const best = ref.map((o, i) => (i === 0 ? o * 1.2 : o)); // 20% edge on the home longshot only
  assert.ok(best[0] > 4);
  const q = { market: "1X2" as const, best, reference: ref };
  assert.ok(evaluateQuote(pred, q), "no filters: longshot is a pick");
  const capped = analyseQuote(pred, q, { filters: { maxOdds: { "1X2": 4 } } })!;
  assert.equal(capped.pick, null);
  assert.equal(capped.status, "no_value");
  assert.ok(capped.blocked.some((b) => b.includes("max 4")));
  const off = analyseQuote(pred, q, { marketsEnabled: ["OU"] })!;
  assert.equal(off.status, "analysis_only");
  assert.equal(off.pick, null);
  // Disagreement cap uses the raw model vs the fair market.
  const even = predict(model, "T2", "T3");
  const mk = [even.pHome - 0.2, even.pDraw + 0.1, even.pAway + 0.1]; // market 20 points below the model on home
  const farQ = { market: "1X2" as const, best: mk.map((p) => 1 / p), reference: mk.map((p) => 1 / p) };
  assert.ok(evaluateQuote(even, farQ)?.selection === "home", "without the cap it is a pick");
  const far = analyseQuote(even, farQ, { filters: { maxDisagreement: { "1X2": 0.1 } } })!;
  assert.equal(far.pick, null);
  assert.ok(far.blocked.some((b) => b.includes("points apart")));
});

test("config, version and edge entry", async () => {
  const entry = await import("../src/edge-entry.ts");
  assert.equal(entry.MODEL_VERSION, "gn-dc-1.1");
  assert.equal(entry.CONFIG.model_version, "gn-dc-1.1");
  assert.equal(entry.CONFIG_V1_0.model_version, "gn-dc-1.0");
  assert.equal(typeof entry.fitLeague, "function");
  assert.equal(typeof entry.predictMatch, "function");
  const ms = synthLeague();
  const fitted = entry.fitLeague(ms, new Date("2030-01-01"));
  assert.equal(fitted.proxy.kind, entry.CONFIG.fit.xgProxy);
  assert.equal(fitted.xi, entry.CONFIG.fit.xi);
  const out = entry.predictMatch(fitted, "T0", "T6", {
    date: "2030-01-01", history: ms,
    odds: [{ market: "1X2", best: [1.3, 9, 20] }, { market: "OU", line: 2.5, best: [1.9, 2.0] }],
  });
  for (const a of out.analysis) {
    const enabled = entry.CONFIG.markets_enabled.includes(a.market);
    if (!enabled) assert.notEqual(a.status, "pick");
  }
  assert.ok(out.picks.every((p) => entry.CONFIG.markets_enabled.includes(p.market)));
});
