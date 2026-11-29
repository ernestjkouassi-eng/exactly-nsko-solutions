import type { Odds, Prediction } from './types'

export function poisson(k: number, l: number) {
  let f = 1
  for (let i = 2; i <= k; i++) f *= i
  return (Math.exp(-l) * Math.pow(l, k)) / f
}

/** Independent-Poisson score matrix [home][away], 0..max goals. */
export function poissonMatrix(lh: number, la: number, max = 6) {
  const m: number[][] = []
  for (let h = 0; h <= max; h++) {
    m.push([])
    for (let a = 0; a <= max; a++) m[h].push(poisson(h, lh) * poisson(a, la))
  }
  return m
}

/** Normalise the score_matrix jsonb to a 2D [home][away] array. */
export function readMatrix(raw: unknown): number[][] | null {
  if (!raw) return null
  if (Array.isArray(raw) && raw.length && Array.isArray(raw[0])) return raw as number[][]
  if (Array.isArray(raw) && raw.length && typeof raw[0] === 'object') {
    const cells = raw as { h?: number; a?: number; home?: number; away?: number; p?: number; prob?: number }[]
    let max = 0
    for (const c of cells) max = Math.max(max, c.h ?? c.home ?? 0, c.a ?? c.away ?? 0)
    const m = Array.from({ length: max + 1 }, () => Array(max + 1).fill(0) as number[])
    for (const c of cells) m[c.h ?? c.home ?? 0][c.a ?? c.away ?? 0] = c.p ?? c.prob ?? 0
    return m
  }
  if (typeof raw === 'object') {
    // {"1-0": 0.11, ...}
    const entries = Object.entries(raw as Record<string, number>).filter(([k]) => /^\d+-\d+$/.test(k))
    if (!entries.length) return null
    let max = 0
    for (const [k] of entries) for (const n of k.split('-')) max = Math.max(max, Number(n))
    const m = Array.from({ length: max + 1 }, () => Array(max + 1).fill(0) as number[])
    for (const [k, v] of entries) {
      const [h, a] = k.split('-').map(Number)
      m[h][a] = Number(v)
    }
    return m
  }
  return null
}

export function topScorelines(m: number[][], n = 6) {
  const out: { h: number; a: number; p: number }[] = []
  m.forEach((row, h) => row.forEach((p, a) => out.push({ h, a, p })))
  return out.sort((x, y) => y.p - x.p).slice(0, n)
}

export interface MarketRow {
  key: string
  label: string
  model: number | null
  implied: number | null
  best: number | null
  bookmaker: string | null
}

/** Best price per selection, and the margin-free implied probability from the best book prices. */
export function marketComparison(market: Odds['market'], pred: Prediction | null, odds: Odds[], home: string, away: string, line?: number | null): MarketRow[] {
  const rows = odds.filter((o) => o.market === market && !o.is_closing && (market !== 'CORNERS' || line == null || o.line == null || Number(o.line) === Number(line)))
  const def: { key: string; label: string; match: string[]; model: number | null }[] =
    market === '1X2'
      ? [
          { key: 'home', label: home, match: ['home', '1'], model: pred?.p_home ?? null },
          { key: 'draw', label: 'Draw', match: ['draw', 'x'], model: pred?.p_draw ?? null },
          { key: 'away', label: away, match: ['away', '2'], model: pred?.p_away ?? null },
        ]
      : market === 'OU25'
        ? [
            { key: 'over', label: 'Over 2.5', match: ['over', 'o'], model: pred?.p_over25 ?? null },
            { key: 'under', label: 'Under 2.5', match: ['under', 'u'], model: pred?.p_under25 ?? null },
          ]
        : market === 'BTTS'
          ? [
              { key: 'yes', label: 'Yes', match: ['yes', 'y'], model: pred?.p_btts_yes ?? null },
              { key: 'no', label: 'No', match: ['no', 'n'], model: pred?.p_btts_no ?? null },
            ]
          : [
              { key: 'over', label: `Over ${line ?? ''}`.trim(), match: ['over', 'o'], model: pred?.p_corners_over ?? null },
              { key: 'under', label: `Under ${line ?? ''}`.trim(), match: ['under', 'u'], model: pred?.p_corners_over != null ? 1 - pred.p_corners_over : null },
            ]
  const best = def.map((d) => {
    const cands = rows.filter((o) => d.match.includes(o.selection.toLowerCase()))
    let top: Odds | null = null
    for (const c of cands) if (!top || c.price > top.price) top = c
    return top
  })
  const invSum = best.every((b) => b) ? best.reduce((s, b) => s + 1 / (b as Odds).price, 0) : null
  return def.map((d, i) => ({
    key: d.key,
    label: d.label,
    model: d.model,
    best: best[i]?.price ?? null,
    bookmaker: best[i]?.bookmaker ?? null,
    implied: best[i] ? (1 / (best[i] as Odds).price) / (invSum ?? 1) : null,
  }))
}
