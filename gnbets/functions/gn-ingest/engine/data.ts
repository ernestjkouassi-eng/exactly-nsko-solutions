/**
 * Parser for football-data.co.uk CSV files. Pure TS (no Node APIs).
 * Turns each row into a MatchInput plus the odds the backtest needs.
 */

import type { MatchInput } from "./model.ts";

type O3 = [number, number, number] | null;
type O2 = [number, number] | null;

/**
 * Raw odds columns. Not every season has every book: 2022/23-2024/25 carry
 * Pinnacle (PS*), the 2026/27 files do not (they have Avg*, BFE* = Betfair
 * exchange, B365*). Use `marketPrices()` to get the fallbacks applied.
 */
export interface OddsRow {
  /** Pre-match ("opening" in football-data terms) 1X2 [home, draw, away]. */
  b365: O3; ps: O3; avg: O3; bfe: O3;
  /** Closing 1X2. */
  b365c: O3; psc: O3; avgc: O3; bfec: O3;
  /** Over/under 2.5 [over, under], pre-match and closing. */
  b365ou: O2; psou: O2; avgou: O2; bfeou: O2;
  b365cou: O2; pscou: O2; avgcou: O2; bfecou: O2;
}

export interface MarketPrices<T> {
  /** Best pre-match price per selection across the available books. */
  best: T;
  /** One book's full pre-match set for the fair market probability. */
  reference: T;
  referenceSource: string;
  /** Sharp / exchange pre-match set for the fair-edge filter: Betfair exchange, else the reference. */
  sharp: T;
  sharpSource: string;
  /** Closing set for closing-line value (null for fixtures not yet played). */
  closing: T | null;
  closingSource: string | null;
}

function bestOf<T extends number[]>(...sets: (T | null)[]): T | null {
  const xs = sets.filter((x): x is T => x != null);
  if (!xs.length) return null;
  return xs[0].map((_, i) => Math.max(...xs.map((s) => s[i]))) as T;
}

function firstOf<T>(pairs: [T | null, string][]): [T, string] | [null, null] {
  for (const [v, n] of pairs) if (v) return [v, n];
  return [null, null];
}

/**
 * Prices with the fallbacks applied:
 *   available ("best") = best of B365 and Pinnacle pre-match (B365 and Avg when Pinnacle is missing);
 *   reference (fair market) = Pinnacle, else Betfair exchange, else market average, else B365;
 *   closing = Pinnacle closing, else Betfair exchange closing, else average closing, else B365 closing.
 */
export function marketPrices(o: OddsRow): {
  x12: MarketPrices<[number, number, number]> | null;
  ou25: MarketPrices<[number, number]> | null;
} {
  const best3 = o.ps ? bestOf(o.b365, o.ps) : bestOf(o.b365, o.avg);
  const [ref3, ref3s] = firstOf<[number, number, number]>([[o.ps, "Pinnacle"], [o.bfe, "Betfair"], [o.avg, "Average"], [o.b365, "Bet365"]]);
  const [cl3, cl3s] = firstOf<[number, number, number]>([[o.psc, "Pinnacle"], [o.bfec, "Betfair"], [o.avgc, "Average"], [o.b365c, "Bet365"]]);
  const best2 = o.psou ? bestOf(o.b365ou, o.psou) : bestOf(o.b365ou, o.avgou);
  const [ref2, ref2s] = firstOf<[number, number]>([[o.psou, "Pinnacle"], [o.bfeou, "Betfair"], [o.avgou, "Average"], [o.b365ou, "Bet365"]]);
  const [cl2, cl2s] = firstOf<[number, number]>([[o.pscou, "Pinnacle"], [o.bfecou, "Betfair"], [o.avgcou, "Average"], [o.b365cou, "Bet365"]]);
  return {
    x12: best3 && ref3 ? {
      best: best3, reference: ref3, referenceSource: ref3s!,
      sharp: o.bfe ?? ref3, sharpSource: o.bfe ? "Betfair" : ref3s!,
      closing: cl3, closingSource: cl3s,
    } : null,
    ou25: best2 && ref2 ? {
      best: best2, reference: ref2, referenceSource: ref2s!,
      sharp: o.bfeou ?? ref2, sharpSource: o.bfeou ? "Betfair" : ref2s!,
      closing: cl2, closingSource: cl2s,
    } : null,
  };
}

export interface HistMatch extends MatchInput {
  league: string;
  season: string;
  /** Kick-off time if given ("HH:MM"), used only for ordering. */
  time?: string;
  odds: OddsRow;
}

/** Split a CSV line, honouring simple double quotes. */
function splitCsv(line: string): string[] {
  if (!line.includes('"')) return line.split(",");
  const out: string[] = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { q = !q; continue; }
    if (ch === "," && !q) { out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  out.push(cur);
  return out;
}

/** "dd/mm/yyyy" or "dd/mm/yy" -> "yyyy-mm-dd". */
export function parseUkDate(s: string): string {
  const [d, m, y] = s.trim().split("/");
  const yyyy = y.length === 2 ? "20" + y : y;
  return `${yyyy}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

export function parseFootballDataCsv(text: string, league: string, season: string): HistMatch[] {
  // The files start with a UTF-8 BOM.
  const clean = text.replace(/^﻿/, "");
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const header = splitCsv(lines[0]).map((h) => h.trim());
  const col = new Map<string, number>();
  header.forEach((h, i) => col.set(h, i));

  const out: HistMatch[] = [];
  for (let r = 1; r < lines.length; r++) {
    const f = splitCsv(lines[r]);
    const get = (name: string): string | undefined => {
      const i = col.get(name);
      if (i == null) return undefined;
      const v = f[i]?.trim();
      return v === "" ? undefined : v;
    };
    const num = (name: string): number | undefined => {
      const v = get(name);
      if (v == null) return undefined;
      const x = Number(v);
      return Number.isFinite(x) ? x : undefined;
    };
    const odds3 = (a: string, b: string, c: string): [number, number, number] | null => {
      const x = num(a), y = num(b), z = num(c);
      return x && y && z && x > 1 && y > 1 && z > 1 ? [x, y, z] : null;
    };
    const odds2 = (a: string, b: string): [number, number] | null => {
      const x = num(a), y = num(b);
      return x && y && x > 1 && y > 1 ? [x, y] : null;
    };

    const date = get("Date"), home = get("HomeTeam"), away = get("AwayTeam");
    const hg = num("FTHG"), ag = num("FTAG");
    if (!date || !home || !away || hg == null || ag == null) continue;

    out.push({
      league, season,
      date: parseUkDate(date),
      time: get("Time"),
      home, away, hg, ag,
      hxg: num("HxG"), axg: num("AxG"),
      hst: num("HST"), ast: num("AST"),
      hShots: num("HS"), aShots: num("AS"),
      hc: num("HC"), ac: num("AC"),
      odds: {
        b365: odds3("B365H", "B365D", "B365A"),
        ps: odds3("PSH", "PSD", "PSA"),
        avg: odds3("AvgH", "AvgD", "AvgA"),
        bfe: odds3("BFEH", "BFED", "BFEA"),
        b365c: odds3("B365CH", "B365CD", "B365CA"),
        psc: odds3("PSCH", "PSCD", "PSCA"),
        avgc: odds3("AvgCH", "AvgCD", "AvgCA"),
        bfec: odds3("BFECH", "BFECD", "BFECA"),
        b365ou: odds2("B365>2.5", "B365<2.5"),
        psou: odds2("P>2.5", "P<2.5"),
        avgou: odds2("Avg>2.5", "Avg<2.5"),
        bfeou: odds2("BFE>2.5", "BFE<2.5"),
        b365cou: odds2("B365C>2.5", "B365C<2.5"),
        pscou: odds2("PC>2.5", "PC<2.5"),
        avgcou: odds2("AvgC>2.5", "AvgC<2.5"),
        bfecou: odds2("BFEC>2.5", "BFEC<2.5"),
      },
    });
  }
  return out;
}
