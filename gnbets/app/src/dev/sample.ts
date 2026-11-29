// DEV ONLY. Demo data for building and screenshotting the UI with `npm run dev` + ?sample=1.
// This module is only reachable behind `import.meta.env.DEV`, so it is never in production builds.
import type { Backend } from '../lib/api'
import type { AdminUser, BacktestRun, BankrollTx, Bet, Fixture, IngestLog, League, Odds, Prediction, Profile, TeamNews, ValuePick } from '../lib/types'
import { poissonMatrix } from '../lib/model'

let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
const r2 = (n: number) => Math.round(n * 100) / 100

const leagues: League[] = [
  { id: 1, name: 'Sample Premier Division', country: 'England' },
  { id: 2, name: 'Sample Liga', country: 'Spain' },
  { id: 3, name: 'Sample Serie', country: 'Italy' },
]
const teams: Record<number, string[]> = {
  1: ['Northbridge', 'Ashford Town', 'Kingsmere', 'Redhaven', 'Ellisport', 'Marlow City', 'Brookvale', 'Harrowgate'],
  2: ['Costa Azul', 'Real Montaña', 'Atlético Sierra', 'Valle Verde', 'Puerto Rojo', 'San Lorenzo CF'],
  3: ['Lago Nero', 'Torre Alta', 'Monte Blu', 'Porto Vecchio'],
}
const BOOKS = ['Bet365', 'William Hill', 'Betfair Sportsbook', 'Sky Bet', 'Paddy Power']

const now = new Date()
const today = (h: number, m = 0) => {
  const d = new Date(now)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}

const fixtures: Fixture[] = []
const preds: Prediction[] = []
const odds: Odds[] = []
const picks: ValuePick[] = []
const news: TeamNews[] = []

let fid = 1000
const slots: [number, number, number][] = [
  [1, 12, 30], [1, 15, 0], [1, 15, 0], [1, 17, 30], [1, 20, 0],
  [2, 13, 0], [2, 18, 30], [2, 21, 0],
  [3, 14, 0], [3, 19, 45],
]
const hourNow = now.getHours() + now.getMinutes() / 60

for (const [lg, h, m] of slots) {
  const pool = [...teams[lg]]
  const home = pool.splice(Math.floor(rnd() * pool.length), 1)[0]
  const away = pool.splice(Math.floor(rnd() * pool.length), 1)[0]
  teams[lg] = pool.length >= 2 ? pool : [...pool, home, away]
  const id = fid++
  const live = fixtures.length === 1
  const done = fixtures.length === 0
  const lh = r2(0.9 + rnd() * 1.4)
  const la = r2(0.6 + rnd() * 1.2)
  const ko = live ? new Date(now.getTime() - 62 * 60000).toISOString() : done ? new Date(now.getTime() - 3 * 3600000).toISOString() : today(Math.max(h, Math.ceil(hourNow) + (fixtures.length % 4)), m)
  fixtures.push({
    id, league_id: lg, season: '2026/27', kickoff: ko,
    status: live ? '2H' : done ? 'FT' : 'NS',
    home_team: home, away_team: away,
    home_goals: live ? 1 : done ? 2 : null, away_goals: live ? 1 : done ? 0 : null,
    home_xg: live ? 1.12 : done ? 1.84 : null, away_xg: live ? 0.71 : done ? 0.62 : null,
    home_shots: live ? 9 : null, away_shots: live ? 6 : null, home_sot: live ? 4 : null, away_sot: live ? 2 : null,
    home_corners: live ? 5 : null, away_corners: live ? 3 : null,
    venue: `${home} Stadium`, referee: pick(['A. Marsh', 'P. Okafor', 'L. Brennan', 'R. Vidal']),
    lineups_confirmed: rnd() > 0.5, updated_at: new Date(now.getTime() - 7 * 60000).toISOString(),
  })
  const M = poissonMatrix(lh, la, 6)
  let ph = 0, pd = 0, pa = 0, po = 0, pb = 0
  M.forEach((row, i) => row.forEach((p, j) => {
    if (i > j) ph += p; else if (i === j) pd += p; else pa += p
    if (i + j > 2) po += p
    if (i > 0 && j > 0) pb += p
  }))
  const tot = ph + pd + pa
  ph /= tot; pd /= tot; pa /= tot
  const expC = r2(8.5 + rnd() * 3)
  const pco = r2(0.35 + rnd() * 0.3)
  preds.push({
    fixture_id: id, model_version: 'dc-1.3.0', exp_home_goals: lh, exp_away_goals: la,
    p_home: ph, p_draw: pd, p_away: pa, p_over25: po, p_under25: 1 - po, p_btts_yes: pb, p_btts_no: 1 - pb,
    exp_corners: expC, corners_line: 9.5, p_corners_over: pco, score_matrix: M,
    factors: [
      { name: 'Attack strength (Dixon-Coles)', impact: r2(0.2 + rnd() * 0.6), text: `${home} create ${(1.4 + rnd()).toFixed(1)} xG per home game this season.` },
      { name: 'Recent form', impact: r2(-0.4 + rnd() * 0.8), text: `${away} have taken ${Math.floor(rnd() * 8) + 4} points from the last 5.` },
      { name: 'Key absences', impact: r2(-0.6 + rnd() * 0.3), text: `${away} miss their first-choice centre-back.` },
      { name: 'Rest days', impact: r2(-0.2 + rnd() * 0.4), text: `${home} had ${3 + Math.floor(rnd() * 4)} days' rest, ${away} ${2 + Math.floor(rnd() * 3)}.` },
      { name: 'Home advantage', impact: r2(0.1 + rnd() * 0.2), text: 'League-average home edge, adjusted for travel.' },
    ],
    updated_at: new Date(now.getTime() - 9 * 60000).toISOString(),
  })
  const sels: [Odds['market'], string, number, number | null][] = [
    ['1X2', 'home', ph, null], ['1X2', 'draw', pd, null], ['1X2', 'away', pa, null],
    ['OU25', 'over', po, null], ['OU25', 'under', 1 - po, null],
    ['BTTS', 'yes', pb, null], ['BTTS', 'no', 1 - pb, null],
    ['CORNERS', 'over', pco, 9.5], ['CORNERS', 'under', 1 - pco, 9.5],
  ]
  for (const b of BOOKS) for (const [mk, s, p, line] of sels) {
    const mkt = p * (0.84 + rnd() * 0.24)
    odds.push({ fixture_id: id, bookmaker: b, market: mk, selection: s, line, price: r2(Math.max(1.05, 1 / (mkt * 1.05))), is_closing: false, captured_at: new Date(now.getTime() - 6 * 60000).toISOString() })
  }
  for (const [mk, s, p, line] of sels) {
    const cands = odds.filter((o) => o.fixture_id === id && o.market === mk && o.selection === s)
    const best = cands.reduce((a, b) => (b.price > a.price ? b : a))
    const edge = p * best.price - 1
    if (edge > 0.04 && !done && rnd() < 0.2) {
      picks.push({
        id: `p${id}${mk}${s}`, fixture_id: id, market: mk, selection: s, line, model_prob: p, fair_odds: r2(1 / p),
        best_odds: best.price, bookmaker: best.bookmaker, edge, confidence: edge > 0.09 ? 'high' : edge > 0.055 ? 'med' : 'low',
        reasons: [
          `Model makes this ${(p * 100).toFixed(0)}% against a market price implying ${((1 / best.price) * 100).toFixed(0)}%.`,
          mk === '1X2' ? `${s === 'home' ? home : away} xG difference is top-4 in the league over the last 8.` : `Both sides' shot volume points to an open game.`,
          `${away} are without a key starter (confirmed this morning).`,
          'Price has drifted since opening while the model has not moved.',
        ],
        kelly_fraction: (p * best.price - 1) / (best.price - 1), status: 'open', closing_odds: null, model_version: 'dc-1.3.0',
        created_at: new Date(now.getTime() - 40 * 60000).toISOString(),
      })
    }
  }
  news.push(
    { fixture_id: id, team: away, kind: 'injury', player: 'J. Hartley', detail: 'Hamstring, out 3 weeks', is_key: true },
    { fixture_id: id, team: home, kind: 'doubtful', player: 'M. Ferreira', detail: 'Late fitness test (knock)', is_key: false },
    { fixture_id: id, team: home, kind: 'suspension', player: 'D. Owusu', detail: 'Fifth booking of the season', is_key: rnd() > 0.5 },
    { fixture_id: id, team: away, kind: 'manager', player: null, detail: 'Interim head coach, second match in charge', is_key: false },
  )
}

const profile: Profile = {
  id: 'sample-user', name: 'Ernest', email: 'demo@example.com', age_confirmed_18: true, role: 'admin', status: 'active', plan: 'founder',
  subscription_status: null, stripe_customer_id: null, current_period_end: null, bankroll_start: 1000, currency: 'GBP',
  staking_mode: 'quarter_kelly', stake_pct: 1, kelly_cap_pct: 2, daily_loss_limit: 50, weekly_loss_limit: 150, self_excluded_until: null,
  created_at: new Date(now.getTime() - 40 * 86400000).toISOString(),
}

const day = 86400000
let bets: Bet[] = Array.from({ length: 26 }, (_, i) => {
  const o = r2(1.6 + rnd() * 2.2)
  const st = r2(10 + rnd() * 15)
  const status = i < 2 ? 'pending' : pick(['won', 'lost', 'won', 'lost', 'void', 'half_won', 'lost', 'won'] as Bet['status'][])
  const payout = status === 'won' ? r2(st * o) : status === 'lost' ? 0 : status === 'void' ? st : status === 'half_won' ? r2(st / 2 * o + st / 2) : status === 'pending' ? null : st / 2
  const t = new Date(now.getTime() - (26 - i) * 1.4 * day).toISOString()
  return {
    id: `b${i}`, pick_id: null, fixture_id: null, match_label: `${pick(teams[1])} v ${pick(teams[2])}`, kickoff: t,
    market: pick(['1X2', 'OU25', 'BTTS']), selection: pick(['Home', 'Over 2.5 goals', 'BTTS: Yes', 'Away']), odds: o, stake: st,
    bookmaker: pick(BOOKS), status, payout, closing_odds: rnd() > 0.3 ? r2(o * (0.9 + rnd() * 0.14)) : null, notes: null,
    placed_at: t, settled_at: status === 'pending' ? null : t,
  }
}).reverse()

let txs: BankrollTx[] = [
  { id: 't1', kind: 'deposit', amount: 200, note: 'Top-up', created_at: new Date(now.getTime() - 20 * day).toISOString() },
  { id: 't2', kind: 'withdrawal', amount: 75, note: 'Took some profit', created_at: new Date(now.getTime() - 6 * day).toISOString() },
]

const users: AdminUser[] = [
  { id: 'sample-user', name: 'Ernest', email: 'demo@example.com', role: 'admin', status: 'active', plan: 'founder', subscription_status: null, created_at: profile.created_at, bets_count: bets.length, last_bet_at: bets[0].placed_at },
  ...['Amara Osei', 'Tom Riley', 'Priya Shah', 'Luca Bianchi', 'Sam Carter'].map((n, i) => ({
    id: `u${i}`, name: n, email: n.split(' ')[0].toLowerCase() + '@example.com', role: 'user' as const, status: (i === 3 ? 'disabled' : 'active') as 'active' | 'disabled',
    plan: (['founder', 'founder', 'free', 'pro', 'founder'] as const)[i], subscription_status: null,
    created_at: new Date(now.getTime() - (i + 2) * 5 * day).toISOString(), bets_count: Math.floor(rnd() * 60), last_bet_at: new Date(now.getTime() - i * day).toISOString(),
  })),
]

let bank = 1000
const equity = Array.from({ length: 60 }, (_, i) => {
  bank *= 1 + (rnd() - 0.46) * 0.03
  return { date: new Date(now.getTime() - (60 - i) * 5 * day).toISOString().slice(0, 10), bankroll: r2(bank) }
})
const backtest: BacktestRun = {
  id: 1, run_at: new Date(now.getTime() - 2 * day).toISOString(), model_version: 'dc-1.3.0', seasons: ['2023/24', '2024/25', '2025/26'], leagues: [1, 2, 3],
  summary: { bets: 2184, staked: 21840, profit: r2(bank - 1000), roi: (bank - 1000) / 21840, hit_rate: 0.452, avg_odds: 2.31, clv: 0.021, max_drawdown: 0.142, brier: 0.198 },
  by_market: [
    { market: '1X2', bets: 812, roi: 0.031, hit_rate: 0.39, clv: 0.024 },
    { market: 'OU25', bets: 644, roi: 0.018, hit_rate: 0.53, clv: 0.019 },
    { market: 'BTTS', bets: 498, roi: -0.006, hit_rate: 0.51, clv: 0.011 },
    { market: 'CORNERS', bets: 230, roi: 0.044, hit_rate: 0.49, clv: 0.027 },
  ],
  by_league: leagues.map((l, i) => ({ league: l.name, bets: 900 - i * 200, roi: [0.029, 0.012, -0.004][i], hit_rate: [0.46, 0.45, 0.44][i] })),
  equity_curve: equity,
  calibration: Array.from({ length: 10 }, (_, i) => ({ bin: (i + 0.5) / 10, predicted: (i + 0.5) / 10, observed: Math.min(1, Math.max(0, (i + 0.5) / 10 + (rnd() - 0.5) * 0.06)), n: 80 + Math.floor(rnd() * 200) })),
  notes: 'Walk-forward, refit weekly. Closing odds from Pinnacle where available.',
}
const ingest: IngestLog[] = Array.from({ length: 20 }, (_, i) => ({
  run_at: new Date(now.getTime() - i * 3600000).toISOString(), job: pick(['fixtures', 'odds', 'team_news', 'predictions', 'value_picks']),
  ok: i !== 4, detail: i === 4 ? 'Odds feed timeout after 30s; retried next hour' : `${Math.floor(rnd() * 400) + 20} rows upserted`,
}))

const delay = <T,>(v: T, ms = 250) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), ms))
const ids = (x: Fixture['id'][]) => new Set(x.map(String))

export function createSampleBackend(mode: 'full' | 'empty'): Backend {
  const full = mode === 'full'
  let prof = { ...profile, bankroll_start: full ? 1000 : null, role: 'admin' as const }
  if (!full) { bets = []; txs = [] }
  return {
    getProfile: async () => delay(prof),
    createProfile: async (r) => delay({ ...prof, ...r }),
    updateProfile: async (_u, patch) => {
      if (patch.self_excluded_until && prof.self_excluded_until && new Date(patch.self_excluded_until) < new Date(prof.self_excluded_until)) throw new Error('self-exclusion cannot be shortened')
      prof = { ...prof, ...patch }
      return delay(prof)
    },
    hasAccess: async () => true,
    leagues: async () => delay(full ? leagues : []),
    fixtures: async (from, to) => delay(full ? fixtures.filter((f) => f.kickoff >= new Date(new Date(from).getTime() - 5 * 3600000).toISOString() && f.kickoff < to) : []),
    fixture: async (id) => delay(full ? fixtures.find((f) => String(f.id) === id) ?? null : null),
    teamNews: async (id) => delay(full ? news.filter((n) => String(n.fixture_id) === id) : []),
    odds: async (x) => delay(full ? odds.filter((o) => ids(x).has(String(o.fixture_id))) : []),
    predictions: async (x) => delay(full ? preds.filter((o) => ids(x).has(String(o.fixture_id))) : []),
    valuePicks: async (x) => delay(full ? picks.filter((o) => ids(x).has(String(o.fixture_id))) : []),
    lastIngest: async () => delay(full ? new Date(now.getTime() - 7 * 60000).toISOString() : null),
    bets: async () => delay(bets),
    addBet: async (b) => {
      const nb: Bet = { ...b, id: `b${Date.now()}`, placed_at: b.placed_at ?? new Date().toISOString() } as Bet
      bets = [nb, ...bets]
      return delay(nb)
    },
    updateBet: async (id, patch) => {
      bets = bets.map((b) => (b.id === id ? ({ ...b, ...patch } as Bet) : b))
      return delay(bets.find((b) => b.id === id) as Bet)
    },
    deleteBet: async (id) => { bets = bets.filter((b) => b.id !== id) },
    txs: async () => delay(txs),
    addTx: async (t) => {
      const nt: BankrollTx = { ...t, id: `t${Date.now()}`, created_at: new Date().toISOString() }
      txs = [nt, ...txs]
      return delay(nt)
    },
    deleteTx: async (id) => { txs = txs.filter((t) => t.id !== id) },
    adminUsers: async () => delay(full ? users : users.slice(0, 1)),
    setUserStatus: async (id, status) => {
      const u = users.find((x) => x.id === id)
      if (u) u.status = status
    },
    latestBacktest: async () => delay(full ? backtest : null),
    ingestLog: async () => delay(full ? ingest : []),
  }
}
