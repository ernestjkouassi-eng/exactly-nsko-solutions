import type { BankrollTx, Bet, BetStatus, Profile } from './types'

export const SETTLED: BetStatus[] = ['won', 'lost', 'void', 'half_won', 'half_lost', 'cashed_out']

export function isSettled(b: Pick<Bet, 'status'>) {
  return b.status !== 'pending'
}

/** Total return (stake included) for a settled bet. Cashed out uses the entered amount. */
export function computePayout(status: BetStatus, stake: number, odds: number, cashout?: number | null): number | null {
  switch (status) {
    case 'won':
      return round2(stake * odds)
    case 'lost':
      return 0
    case 'void':
      return round2(stake)
    case 'half_won':
      return round2((stake / 2) * odds + stake / 2)
    case 'half_lost':
      return round2(stake / 2)
    case 'cashed_out':
      return cashout != null && isFinite(cashout) ? round2(cashout) : null
    default:
      return null
  }
}

export function profit(b: Bet): number {
  if (!isSettled(b)) return 0
  const payout = b.payout ?? computePayout(b.status, b.stake, b.odds) ?? 0
  return round2(payout - b.stake)
}

export function round2(n: number) {
  return Math.round(n * 100) / 100
}

export function txDelta(t: BankrollTx) {
  const a = Number(t.amount) || 0
  if (t.kind === 'deposit') return Math.abs(a)
  if (t.kind === 'withdrawal') return -Math.abs(a)
  return a
}

export interface BankrollSummary {
  start: number
  deposits: number
  withdrawals: number
  adjustments: number
  settledPL: number
  pendingStake: number
  balance: number
}

export function bankrollSummary(profile: Profile | null, txs: BankrollTx[], bets: Bet[]): BankrollSummary {
  const start = Number(profile?.bankroll_start ?? 0) || 0
  let deposits = 0
  let withdrawals = 0
  let adjustments = 0
  for (const t of txs) {
    if (t.kind === 'deposit') deposits += Math.abs(Number(t.amount))
    else if (t.kind === 'withdrawal') withdrawals += Math.abs(Number(t.amount))
    else adjustments += Number(t.amount)
  }
  let settledPL = 0
  let pendingStake = 0
  for (const b of bets) {
    if (isSettled(b)) settledPL += profit(b)
    else pendingStake += Number(b.stake)
  }
  const balance = round2(start + deposits - withdrawals + adjustments + settledPL)
  return { start, deposits, withdrawals, adjustments, settledPL: round2(settledPL), pendingStake: round2(pendingStake), balance }
}

export interface BetStats {
  count: number
  settled: number
  staked: number
  pl: number
  roi: number | null
  hitRate: number | null
  avgOdds: number | null
  clv: number | null
  clvCount: number
}

export function betStats(bets: Bet[]): BetStats {
  const settled = bets.filter(isSettled)
  const graded = settled.filter((b) => b.status !== 'void')
  const staked = graded.reduce((s, b) => s + Number(b.stake), 0)
  const pl = settled.reduce((s, b) => s + profit(b), 0)
  const wins = graded.filter((b) => profit(b) > 0).length
  const withClose = bets.filter((b) => b.closing_odds != null && Number(b.closing_odds) > 1)
  const clv = withClose.length
    ? withClose.reduce((s, b) => s + (Number(b.odds) / Number(b.closing_odds) - 1), 0) / withClose.length
    : null
  return {
    count: bets.length,
    settled: settled.length,
    staked: round2(staked),
    pl: round2(pl),
    roi: staked > 0 ? pl / staked : null,
    hitRate: graded.length ? wins / graded.length : null,
    avgOdds: bets.length ? bets.reduce((s, b) => s + Number(b.odds), 0) / bets.length : null,
    clv,
    clvCount: withClose.length,
  }
}

/** Bankroll over time: start, then each transaction and each settled bet in date order. */
export function equityCurve(profile: Profile | null, txs: BankrollTx[], bets: Bet[]) {
  const start = Number(profile?.bankroll_start ?? 0) || 0
  const events: { t: number; d: number }[] = []
  for (const t of txs) events.push({ t: new Date(t.created_at).getTime(), d: txDelta(t) })
  for (const b of bets) if (isSettled(b)) events.push({ t: new Date(b.settled_at ?? b.placed_at).getTime(), d: profit(b) })
  events.sort((a, b) => a.t - b.t)
  const first = events.length ? events[0].t - 3600_000 : Date.now()
  const pts = [{ x: first, y: start }]
  let v = start
  for (const e of events) {
    v += e.d
    pts.push({ x: e.t, y: round2(v) })
  }
  return pts
}

export function startOfToday(now = new Date()) {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  return d
}

/** Monday 00:00 local time. */
export function startOfWeek(now = new Date()) {
  const d = startOfToday(now)
  const day = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - day)
  return d
}

/** Net loss (positive number) from bets settled since `since`. Wins offset losses. */
export function netLossSince(bets: Bet[], since: Date) {
  const t = since.getTime()
  const pl = bets
    .filter((b) => isSettled(b) && new Date(b.settled_at ?? b.placed_at).getTime() >= t)
    .reduce((s, b) => s + profit(b), 0)
  return Math.max(0, round2(-pl))
}

export interface LimitCheck {
  ok: boolean
  message?: string
  dailyLoss: number
  weeklyLoss: number
}

export function checkLossLimits(profile: Profile | null, bets: Bet[], stake: number, currencyFmt: (n: number) => string): LimitCheck {
  const dailyLoss = netLossSince(bets, startOfToday())
  const weeklyLoss = netLossSince(bets, startOfWeek())
  const dl = profile?.daily_loss_limit != null ? Number(profile.daily_loss_limit) : null
  const wl = profile?.weekly_loss_limit != null ? Number(profile.weekly_loss_limit) : null
  if (dl != null && dl > 0 && dailyLoss >= dl)
    return { ok: false, dailyLoss, weeklyLoss, message: `You've reached your daily loss limit of ${currencyFmt(dl)}. That's the plan working. Take the rest of the day off and come back tomorrow.` }
  if (wl != null && wl > 0 && weeklyLoss >= wl)
    return { ok: false, dailyLoss, weeklyLoss, message: `You've reached your weekly loss limit of ${currencyFmt(wl)}. Your limit resets on Monday. Sticking to it is what keeps betting fun.` }
  if (dl != null && dl > 0 && stake > dl - dailyLoss)
    return { ok: false, dailyLoss, weeklyLoss, message: `This stake could take you past today's loss limit. You have ${currencyFmt(dl - dailyLoss)} of headroom left today; try a smaller stake.` }
  if (wl != null && wl > 0 && stake > wl - weeklyLoss)
    return { ok: false, dailyLoss, weeklyLoss, message: `This stake could take you past this week's loss limit. You have ${currencyFmt(wl - weeklyLoss)} of headroom left this week; try a smaller stake.` }
  return { ok: true, dailyLoss, weeklyLoss }
}

/** Full Kelly fraction for decimal odds `o` and win probability `p`. */
export function kelly(p: number, o: number) {
  if (!(o > 1) || !(p > 0)) return 0
  return (p * o - 1) / (o - 1)
}

export interface StakeSuggestion {
  stake: number
  explain: string
}

export function suggestStake(profile: Profile | null, balance: number, modelProb: number | null, odds: number): StakeSuggestion {
  const bank = Math.max(0, balance)
  if (!profile || bank <= 0) return { stake: 0, explain: 'Set a starting bankroll on the Bankroll page to get a suggested stake.' }
  if (profile.staking_mode === 'quarter_kelly' && modelProb != null) {
    const f = kelly(modelProb, odds)
    if (f <= 0) return { stake: 0, explain: 'At these odds the model sees no edge, so Kelly suggests no stake.' }
    const cap = (Number(profile.kelly_cap_pct) || 1) / 100
    const q = f / 4
    const used = Math.min(q, cap)
    return {
      stake: round2(bank * used),
      explain: `Quarter-Kelly: ${(q * 100).toFixed(2)}% of bankroll${q > cap ? `, capped at ${(cap * 100).toFixed(2)}%` : ''}.`,
    }
  }
  const p = (Number(profile.stake_pct) || 1) / 100
  return { stake: round2(bank * p), explain: `Flat staking: ${(p * 100).toFixed(2)}% of your current bankroll.` }
}

export function toCSV(rows: Record<string, unknown>[]) {
  if (!rows.length) return ''
  const cols = Object.keys(rows[0])
  const esc = (v: unknown) => {
    if (v == null) return ''
    let s = String(v)
    // Guard against spreadsheet formula injection.
    if (/^[=+\-@\t\r]/.test(s) && isNaN(Number(s))) s = "'" + s
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\r\n')
}
