export type Plan = 'founder' | 'free' | 'pro' | 'elite'
export type Role = 'user' | 'admin'
export type StakingMode = 'percent' | 'quarter_kelly'

export interface Profile {
  id: string
  name: string | null
  email: string | null
  age_confirmed_18: boolean
  role: Role
  status: 'active' | 'disabled'
  plan: Plan
  subscription_status: string | null
  stripe_customer_id: string | null
  current_period_end: string | null
  bankroll_start: number | null
  currency: string
  staking_mode: StakingMode
  stake_pct: number
  kelly_cap_pct: number
  daily_loss_limit: number | null
  weekly_loss_limit: number | null
  self_excluded_until: string | null
  created_at: string
}

export interface League {
  id: number | string
  name: string
  country: string | null
}

export interface Fixture {
  id: number | string
  league_id: number | string
  season: string | number | null
  kickoff: string
  status: string
  home_team: string
  away_team: string
  home_goals: number | null
  away_goals: number | null
  home_xg: number | null
  away_xg: number | null
  home_shots: number | null
  away_shots: number | null
  home_sot: number | null
  away_sot: number | null
  home_corners: number | null
  away_corners: number | null
  venue: string | null
  referee: string | null
  lineups_confirmed: boolean | null
  updated_at: string | null
}

export type TeamNewsKind = 'injury' | 'suspension' | 'doubtful' | 'lineup' | 'manager'
export interface TeamNews {
  fixture_id: Fixture['id']
  team: string
  kind: TeamNewsKind
  player: string | null
  detail: string | null
  is_key: boolean | null
}

export type Market = '1X2' | 'OU25' | 'BTTS' | 'CORNERS'
export interface Odds {
  fixture_id: Fixture['id']
  bookmaker: string
  market: Market
  selection: string
  line: number | null
  price: number
  is_closing: boolean | null
  captured_at: string
}

export interface Factor {
  name: string
  impact: number
  text: string
}

export interface Prediction {
  fixture_id: Fixture['id']
  model_version: string | null
  exp_home_goals: number | null
  exp_away_goals: number | null
  p_home: number | null
  p_draw: number | null
  p_away: number | null
  p_over25: number | null
  p_under25: number | null
  p_btts_yes: number | null
  p_btts_no: number | null
  exp_corners: number | null
  corners_line: number | null
  p_corners_over: number | null
  /** Either a 2D array [home][away] of probabilities, or a list of {h,a,p}. */
  score_matrix: unknown
  factors: Factor[] | null
  updated_at: string | null
}

export type Confidence = 'low' | 'med' | 'high'
export interface ValuePick {
  id: number | string
  fixture_id: Fixture['id']
  market: Market
  selection: string
  line: number | null
  model_prob: number
  fair_odds: number | null
  best_odds: number
  bookmaker: string | null
  edge: number
  confidence: Confidence
  reasons: string[] | null
  kelly_fraction: number | null
  status: string | null
  closing_odds: number | null
  model_version: string | null
  created_at: string
}

export type BetStatus = 'pending' | 'won' | 'lost' | 'void' | 'half_won' | 'half_lost' | 'cashed_out'
export interface Bet {
  id: string
  user_id?: string
  pick_id: ValuePick['id'] | null
  fixture_id: Fixture['id'] | null
  match_label: string
  kickoff: string | null
  market: string
  selection: string
  odds: number
  stake: number
  bookmaker: string | null
  status: BetStatus
  payout: number | null
  closing_odds: number | null
  notes: string | null
  placed_at: string
  settled_at: string | null
}

export interface BankrollTx {
  id: string
  user_id?: string
  kind: 'deposit' | 'withdrawal' | 'adjustment'
  amount: number
  note: string | null
  created_at: string
}

export interface BacktestRun {
  id: number | string
  run_at: string
  model_version: string | null
  seasons: unknown
  leagues: unknown
  summary: Record<string, unknown> | null
  by_market: Record<string, unknown>[] | Record<string, Record<string, unknown>> | null
  by_league: Record<string, unknown>[] | Record<string, Record<string, unknown>> | null
  equity_curve: { date: string; bankroll: number }[] | null
  calibration: unknown
  notes: string | null
}

export interface IngestLog {
  run_at: string
  job: string
  ok: boolean
  detail: string | null
}

export interface AdminUser {
  id: string
  name: string | null
  email: string | null
  role: Role
  status: 'active' | 'disabled'
  plan: Plan
  subscription_status: string | null
  created_at: string
  bets_count: number | null
  last_bet_at: string | null
}
