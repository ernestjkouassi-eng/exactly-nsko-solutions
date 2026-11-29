import { supabase } from './supabase'
import type {
  AdminUser,
  BacktestRun,
  BankrollTx,
  Bet,
  Fixture,
  IngestLog,
  League,
  Odds,
  Prediction,
  Profile,
  TeamNews,
  ValuePick,
} from './types'

export type ProfilePatch = Partial<
  Pick<
    Profile,
    | 'name'
    | 'bankroll_start'
    | 'currency'
    | 'staking_mode'
    | 'stake_pct'
    | 'kelly_cap_pct'
    | 'daily_loss_limit'
    | 'weekly_loss_limit'
    | 'self_excluded_until'
  >
>

export type BetInput = Omit<Bet, 'id' | 'user_id' | 'placed_at'> & { placed_at?: string }

export interface Backend {
  getProfile(uid: string): Promise<Profile | null>
  createProfile(row: { id: string; name: string; email: string; age_confirmed_18: true }): Promise<Profile>
  updateProfile(uid: string, patch: ProfilePatch): Promise<Profile>
  hasAccess(): Promise<boolean | null>

  leagues(): Promise<League[]>
  fixtures(fromISO: string, toISO: string): Promise<Fixture[]>
  fixture(id: string): Promise<Fixture | null>
  teamNews(fixtureId: string): Promise<TeamNews[]>
  odds(fixtureIds: Fixture['id'][]): Promise<Odds[]>
  predictions(fixtureIds: Fixture['id'][]): Promise<Prediction[]>
  valuePicks(fixtureIds: Fixture['id'][]): Promise<ValuePick[]>
  lastIngest(): Promise<string | null>

  bets(): Promise<Bet[]>
  addBet(b: BetInput): Promise<Bet>
  updateBet(id: string, patch: Partial<BetInput>): Promise<Bet>
  deleteBet(id: string): Promise<void>

  txs(): Promise<BankrollTx[]>
  addTx(t: Pick<BankrollTx, 'kind' | 'amount' | 'note'>): Promise<BankrollTx>
  deleteTx(id: string): Promise<void>

  adminUsers(): Promise<AdminUser[]>
  setUserStatus(id: string, status: 'active' | 'disabled'): Promise<void>
  latestBacktest(): Promise<BacktestRun | null>
  ingestLog(): Promise<IngestLog[]>
}

function must<T>(r: { data: T | null; error: unknown }): T {
  if (r.error) throw r.error
  return r.data as T
}

const inList = (ids: Fixture['id'][]) => ids.map(String)

export const supabaseBackend: Backend = {
  async getProfile(uid) {
    const r = await supabase.from('gn_profiles').select('*').eq('id', uid).maybeSingle()
    return must(r) as Profile | null
  },
  async createProfile(row) {
    const r = await supabase.from('gn_profiles').insert(row).select('*').single()
    return must(r) as Profile
  },
  async updateProfile(uid, patch) {
    const r = await supabase.from('gn_profiles').update(patch).eq('id', uid).select('*').single()
    return must(r) as Profile
  },
  async hasAccess() {
    const r = await supabase.rpc('gn_has_access')
    if (r.error) return null
    return !!r.data
  },

  async leagues() {
    return must(await supabase.from('gn_leagues').select('*').order('name')) as League[]
  },
  async fixtures(fromISO, toISO) {
    const r = await supabase
      .from('gn_fixtures')
      .select('*')
      .gte('kickoff', fromISO)
      .lt('kickoff', toISO)
      .order('kickoff', { ascending: true })
      .limit(400)
    return must(r) as Fixture[]
  },
  async fixture(id) {
    return must(await supabase.from('gn_fixtures').select('*').eq('id', id).maybeSingle()) as Fixture | null
  },
  async teamNews(fixtureId) {
    return must(await supabase.from('gn_team_news').select('*').eq('fixture_id', fixtureId)) as TeamNews[]
  },
  async odds(ids) {
    if (!ids.length) return []
    const r = await supabase.from('gn_odds').select('*').in('fixture_id', inList(ids)).order('captured_at', { ascending: false }).limit(5000)
    return must(r) as Odds[]
  },
  async predictions(ids) {
    if (!ids.length) return []
    return must(await supabase.from('gn_predictions').select('*').in('fixture_id', inList(ids))) as Prediction[]
  },
  async valuePicks(ids) {
    if (!ids.length) return []
    const r = await supabase.from('gn_value_picks').select('*').in('fixture_id', inList(ids)).order('edge', { ascending: false })
    return must(r) as ValuePick[]
  },
  async lastIngest() {
    const r = await supabase.from('gn_fixtures').select('updated_at').order('updated_at', { ascending: false, nullsFirst: false }).limit(1)
    if (r.error) return null
    return (r.data?.[0]?.updated_at as string | undefined) ?? null
  },

  async bets() {
    return must(await supabase.from('gn_bets').select('*').order('placed_at', { ascending: false }).limit(2000)) as Bet[]
  },
  async addBet(b) {
    return must(await supabase.from('gn_bets').insert(b).select('*').single()) as Bet
  },
  async updateBet(id, patch) {
    return must(await supabase.from('gn_bets').update(patch).eq('id', id).select('*').single()) as Bet
  },
  async deleteBet(id) {
    const r = await supabase.from('gn_bets').delete().eq('id', id)
    if (r.error) throw r.error
  },

  async txs() {
    return must(await supabase.from('gn_bankroll_tx').select('*').order('created_at', { ascending: false })) as BankrollTx[]
  },
  async addTx(t) {
    return must(await supabase.from('gn_bankroll_tx').insert(t).select('*').single()) as BankrollTx
  },
  async deleteTx(id) {
    const r = await supabase.from('gn_bankroll_tx').delete().eq('id', id)
    if (r.error) throw r.error
  },

  async adminUsers() {
    return must(await supabase.from('gn_admin_users').select('*').order('created_at', { ascending: false }).limit(1000)) as AdminUser[]
  },
  async setUserStatus(id, status) {
    const r = await supabase.from('gn_profiles').update({ status }).eq('id', id)
    if (r.error) throw r.error
  },
  async latestBacktest() {
    const r = await supabase.from('gn_backtest_runs').select('*').order('run_at', { ascending: false }).limit(1).maybeSingle()
    return must(r) as BacktestRun | null
  },
  async ingestLog() {
    return must(await supabase.from('gn_ingest_log').select('*').order('run_at', { ascending: false }).limit(20)) as IngestLog[]
  },
}

// ---- Dev-only sample mode -------------------------------------------------
// `?sample=1` (full demo data) or `?sample=empty` (signed-in, no data) in `npm run dev` only.
// In production builds import.meta.env.DEV is false, so this branch and the
// sample module are removed entirely by the bundler.

export type SampleMode = 'full' | 'empty' | null

export function sampleMode(): SampleMode {
  if (!import.meta.env.DEV) return null
  try {
    const q = new URLSearchParams(window.location.search).get('sample')
    if (q === '1' || q === 'full') sessionStorage.setItem('gnbets.sample', 'full')
    else if (q === 'empty') sessionStorage.setItem('gnbets.sample', 'empty')
    else if (q === '0' || q === 'off') sessionStorage.removeItem('gnbets.sample')
    const v = sessionStorage.getItem('gnbets.sample')
    return v === 'full' || v === 'empty' ? v : null
  } catch {
    return null
  }
}

let backend: Backend = supabaseBackend

export async function initBackend(): Promise<SampleMode> {
  if (import.meta.env.DEV) {
    const mode = sampleMode()
    if (mode) {
      const m = await import('../dev/sample')
      backend = m.createSampleBackend(mode)
      return mode
    }
  }
  return null
}

export function api(): Backend {
  return backend
}
