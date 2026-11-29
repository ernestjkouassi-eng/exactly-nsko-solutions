import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { api, type BetInput } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { bankrollSummary, checkLossLimits, computePayout, suggestStake } from '../lib/betmath'
import { money, MARKET_LABEL } from '../lib/format'
import type { BankrollTx, Bet, BetStatus } from '../lib/types'

export interface BetDraft {
  pick_id?: Bet['pick_id']
  fixture_id?: Bet['fixture_id']
  match_label: string
  kickoff?: string | null
  market: string
  selection: string
  odds: number | ''
  bookmaker?: string | null
  model_prob?: number | null
}

const STATUSES: { v: BetStatus; label: string }[] = [
  { v: 'pending', label: 'Pending' },
  { v: 'won', label: 'Won' },
  { v: 'lost', label: 'Lost' },
  { v: 'void', label: 'Void' },
  { v: 'half_won', label: 'Half won' },
  { v: 'half_lost', label: 'Half lost' },
  { v: 'cashed_out', label: 'Cashed out' },
]

export function BetForm({ draft, existing, onSaved, onCancel }: { draft?: BetDraft; existing?: Bet; onSaved: (b: Bet) => void; onCancel: () => void }) {
  const { profile } = useAuth()
  const toast = useToast()
  const cur = profile?.currency || 'GBP'
  const [ctx, setCtx] = useState<{ bets: Bet[]; txs: BankrollTx[] } | null>(null)
  const [label, setLabel] = useState(existing?.match_label ?? draft?.match_label ?? '')
  const [market, setMarket] = useState(existing?.market ?? draft?.market ?? '1X2')
  const [selection, setSelection] = useState(existing?.selection ?? draft?.selection ?? '')
  const [oddsV, setOdds] = useState<string>(() => { const v = existing?.odds ?? draft?.odds; return typeof v === 'number' ? v.toFixed(2) : '' })
  const [stake, setStake] = useState<string>(existing ? String(existing.stake) : '')
  const [bookmaker, setBookmaker] = useState(existing?.bookmaker ?? draft?.bookmaker ?? '')
  const [status, setStatus] = useState<BetStatus>(existing?.status ?? 'pending')
  const [cashout, setCashout] = useState<string>(existing?.status === 'cashed_out' && existing.payout != null ? String(existing.payout) : '')
  const [closing, setClosing] = useState<string>(existing?.closing_odds != null ? String(existing.closing_odds) : '')
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [busy, setBusy] = useState(false)
  const [block, setBlock] = useState<string | null>(null)

  useEffect(() => {
    let on = true
    Promise.all([api().bets(), api().txs()])
      .then(([bets, txs]) => on && setCtx({ bets, txs }))
      .catch((e) => toast.error(e))
    return () => { on = false }
  }, [toast])

  const o = Number(oddsV)
  const s = Number(stake)
  const balance = useMemo(() => (ctx ? bankrollSummary(profile, ctx.txs, ctx.bets).balance : 0), [ctx, profile])
  const suggestion = useMemo(() => (o > 1 ? suggestStake(profile, balance, draft?.model_prob ?? null, o) : null), [o, profile, balance, draft?.model_prob])

  // Prefill the suggested stake for new bets.
  useEffect(() => {
    if (!existing && suggestion && stake === '' && suggestion.stake > 0) setStake(suggestion.stake.toFixed(2))
  }, [suggestion]) // eslint-disable-line react-hooks/exhaustive-deps

  const payout = status === 'pending' ? null : computePayout(status, s || 0, o || 0, cashout === '' ? null : Number(cashout))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBlock(null)
    if (!label.trim() || !selection.trim()) return setBlock('Add the match and your selection.')
    if (!(o > 1)) return setBlock('Odds must be decimal odds above 1.00, for example 2.10.')
    if (!(s > 0)) return setBlock('Enter a stake above zero.')
    if (status === 'cashed_out' && !(Number(cashout) >= 0 && cashout !== '')) return setBlock('Enter the cash-out amount you received.')
    if (!existing) {
      if (!ctx) return setBlock('Still loading your bets. Try again in a moment.')
      const check = checkLossLimits(profile, ctx.bets, s, (n) => money(n, cur))
      if (!check.ok) return setBlock(check.message ?? 'Loss limit reached.')
    }
    const now = new Date().toISOString()
    const row: Partial<BetInput> = {
      match_label: label.trim(),
      market,
      selection: selection.trim(),
      odds: o,
      stake: s,
      bookmaker: bookmaker.trim() || null,
      status,
      payout,
      closing_odds: closing === '' ? null : Number(closing),
      notes: notes.trim() || null,
      settled_at: status === 'pending' ? null : existing?.settled_at ?? now,
    }
    setBusy(true)
    try {
      const saved = existing
        ? await api().updateBet(existing.id, row)
        : await api().addBet({ ...(row as BetInput), pick_id: draft?.pick_id ?? null, fixture_id: draft?.fixture_id ?? null, kickoff: draft?.kickoff ?? null })
      toast.success(existing ? 'Bet updated.' : 'Bet logged. Good luck, and stick to the plan.')
      onSaved(saved)
    } catch (err) {
      toast.error(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="stack">
      <p className="hint" style={{ marginTop: -6 }}>
        GN BETS doesn’t place bets. Place it yourself with your bookmaker, then record it here.
      </p>
      <div className="field">
        <label htmlFor="bf-label">Match</label>
        <input id="bf-label" className="input" value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={120} placeholder="Home v Away" />
      </div>
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor="bf-market">Market</label>
          <select id="bf-market" className="select" value={market} onChange={(e) => setMarket(e.target.value)}>
            {Object.entries(MARKET_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            <option value="OTHER">Other</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="bf-sel">Selection</label>
          <input id="bf-sel" className="input" value={selection} onChange={(e) => setSelection(e.target.value)} required maxLength={80} />
        </div>
        <div className="field">
          <label htmlFor="bf-odds">Odds (decimal)</label>
          <input id="bf-odds" className="input input-num" inputMode="decimal" value={oddsV} onChange={(e) => setOdds(e.target.value.replace(',', '.'))} required />
        </div>
        <div className="field">
          <label htmlFor="bf-stake">Stake ({cur})</label>
          <input id="bf-stake" className="input input-num" inputMode="decimal" value={stake} onChange={(e) => setStake(e.target.value.replace(',', '.'))} required aria-describedby="bf-sugg" />
        </div>
      </div>
      {!existing && (
        <div id="bf-sugg" className="notice">
          {suggestion ? (
            <>
              Suggested stake: <strong className="num" style={{ color: '#fff' }}>{money(suggestion.stake, cur)}</strong>{' '}
              {suggestion.stake > 0 && Number(stake) !== suggestion.stake && (
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setStake(suggestion.stake.toFixed(2))} style={{ height: 26 }}>Use</button>
              )}
              <div className="hint" style={{ marginTop: 4 }}>{suggestion.explain} Bankroll {money(balance, cur)}.</div>
            </>
          ) : (
            <span className="hint">Enter the odds to see a suggested stake.</span>
          )}
        </div>
      )}
      <div className="field">
        <label htmlFor="bf-book">Bookmaker (optional)</label>
        <input id="bf-book" className="input" value={bookmaker ?? ''} onChange={(e) => setBookmaker(e.target.value)} maxLength={60} />
      </div>
      {existing && (
        <>
          <div className="field">
            <span className="label" id="bf-status-l">Result</span>
            <div className="seg" role="group" aria-labelledby="bf-status-l">
              {STATUSES.map((x) => (
                <button key={x.v} type="button" aria-pressed={status === x.v} onClick={() => setStatus(x.v)}>{x.label}</button>
              ))}
            </div>
          </div>
          {status === 'cashed_out' && (
            <div className="field">
              <label htmlFor="bf-cash">Cash-out amount received ({cur})</label>
              <input id="bf-cash" className="input input-num" inputMode="decimal" value={cashout} onChange={(e) => setCashout(e.target.value.replace(',', '.'))} />
            </div>
          )}
          {status !== 'pending' && (
            <div className="notice">
              Return <strong className="num" style={{ color: '#fff' }}>{money(payout, cur)}</strong> · Profit{' '}
              <strong className={`num ${payout != null && payout - s > 0 ? 'pos' : payout != null && payout - s < 0 ? 'neg' : ''}`}>{payout != null ? money(payout - s, cur, { sign: true }) : '–'}</strong>
            </div>
          )}
        </>
      )}
      <div className="field">
        <label htmlFor="bf-close">Closing odds (optional)</label>
        <input id="bf-close" className="input input-num" inputMode="decimal" value={closing} onChange={(e) => setClosing(e.target.value.replace(',', '.'))} aria-describedby="bf-close-h" />
        <span id="bf-close-h" className="hint">The final price just before kick-off. Used to measure closing-line value (CLV).</span>
      </div>
      <div className="field">
        <label htmlFor="bf-notes">Notes (optional)</label>
        <textarea id="bf-notes" className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
      </div>
      {block && <div className="notice warn" role="alert">{block}</div>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : existing ? 'Save changes' : 'Log this bet'}</button>
      </div>
    </form>
  )
}
