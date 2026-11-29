import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useAsync } from '../lib/useAsync'
import { useToast } from '../lib/toast'
import { bankrollSummary, netLossSince, startOfToday, startOfWeek } from '../lib/betmath'
import { dateTime, longDate, money } from '../lib/format'
import type { StakingMode } from '../lib/types'
import { Counter, Modal, Skeleton } from '../components/UI'
import { TiltCard } from '../components/Tilt'
import { BEGAMBLEAWARE_URL, GAMCARE_URL, GAMSTOP_URL } from '../config'

const BREAKS = [
  { k: '24h', label: '24 hours', ms: 86400000 },
  { k: '7d', label: '7 days', ms: 7 * 86400000 },
  { k: '30d', label: '30 days', ms: 30 * 86400000 },
  { k: '6m', label: '6 months', ms: 0 },
] as const

function breakUntil(k: (typeof BREAKS)[number]['k']) {
  const d = new Date()
  if (k === '6m') d.setMonth(d.getMonth() + 6)
  else d.setTime(d.getTime() + (BREAKS.find((b) => b.k === k)?.ms ?? 0))
  return d
}

const numOrNull = (s: string) => (s.trim() === '' ? null : Number(s))

export default function Bankroll() {
  const { profile, updateProfile } = useAuth()
  const toast = useToast()
  const cur = profile?.currency || 'GBP'
  const q = useAsync(async () => {
    const [bets, txs] = await Promise.all([api().bets(), api().txs()])
    return { bets, txs }
  }, [])
  const sum = useMemo(() => bankrollSummary(profile, q.data?.txs ?? [], q.data?.bets ?? []), [profile, q.data])

  const [start, setStart] = useState('')
  const [mode, setMode] = useState<StakingMode>('percent')
  const [stakePct, setStakePct] = useState('1')
  const [cap, setCap] = useState('2')
  const [dl, setDl] = useState('')
  const [wl, setWl] = useState('')
  const [saving, setSaving] = useState<string | null>(null)
  useEffect(() => {
    if (!profile) return
    setStart(profile.bankroll_start != null ? String(profile.bankroll_start) : '')
    setMode(profile.staking_mode ?? 'percent')
    setStakePct(String(profile.stake_pct ?? 1))
    setCap(String(profile.kelly_cap_pct ?? 2))
    setDl(profile.daily_loss_limit != null ? String(profile.daily_loss_limit) : '')
    setWl(profile.weekly_loss_limit != null ? String(profile.weekly_loss_limit) : '')
  }, [profile])

  const [txKind, setTxKind] = useState<'deposit' | 'withdrawal'>('deposit')
  const [txAmt, setTxAmt] = useState('')
  const [txNote, setTxNote] = useState('')
  const [brk, setBrk] = useState<(typeof BREAKS)[number] | null>(null)
  const [ack, setAck] = useState(false)

  const save = async (key: string, patch: Parameters<typeof updateProfile>[0], ok: string) => {
    setSaving(key)
    try {
      await updateProfile(patch)
      toast.success(ok)
    } catch (e) {
      toast.error(e)
    } finally {
      setSaving(null)
    }
  }

  const saveStart = (e: FormEvent) => {
    e.preventDefault()
    const v = Number(start)
    if (!(v >= 0)) return toast.show('Enter a starting bankroll of zero or more.', 'error')
    void save('start', { bankroll_start: v }, 'Starting bankroll saved.')
  }
  const saveStaking = (e: FormEvent) => {
    e.preventDefault()
    const sp = Number(stakePct), kc = Number(cap)
    if (!(sp >= 0.25 && sp <= 2)) return toast.show('Stake percentage must be between 0.25% and 2%.', 'error')
    if (!(kc >= 0.25 && kc <= 5)) return toast.show('Kelly cap must be between 0.25% and 5%.', 'error')
    void save('staking', { staking_mode: mode, stake_pct: sp, kelly_cap_pct: kc }, 'Staking settings saved.')
  }
  const saveLimits = (e: FormEvent) => {
    e.preventDefault()
    const d = numOrNull(dl), w = numOrNull(wl)
    if ((d != null && !(d > 0)) || (w != null && !(w > 0))) return toast.show('Limits must be above zero, or left blank for no limit.', 'error')
    void save('limits', { daily_loss_limit: d, weekly_loss_limit: w }, 'Loss limits saved.')
  }
  const addTx = async (e: FormEvent) => {
    e.preventDefault()
    const a = Number(txAmt)
    if (!(a > 0)) return toast.show('Enter an amount above zero.', 'error')
    setSaving('tx')
    try {
      await api().addTx({ kind: txKind, amount: a, note: txNote.trim() || null })
      setTxAmt('')
      setTxNote('')
      toast.success(txKind === 'deposit' ? 'Deposit recorded.' : 'Withdrawal recorded.')
      void q.reload()
    } catch (err) {
      toast.error(err)
    } finally {
      setSaving(null)
    }
  }
  const delTx = async (id: string) => {
    if (!confirm('Remove this transaction?')) return
    try {
      await api().deleteTx(id)
      void q.reload()
    } catch (err) {
      toast.error(err)
    }
  }
  const confirmBreak = async () => {
    if (!brk) return
    const until = breakUntil(brk.k)
    const existing = profile?.self_excluded_until ? new Date(profile.self_excluded_until) : null
    const target = existing && existing > until ? existing : until
    setSaving('break')
    try {
      await updateProfile({ self_excluded_until: target.toISOString() })
      setBrk(null)
    } catch (err) {
      toast.error(err)
    } finally {
      setSaving(null)
    }
  }

  const dailyLoss = netLossSince(q.data?.bets ?? [], startOfToday())
  const weeklyLoss = netLossSince(q.data?.bets ?? [], startOfWeek())
  const loading = q.loading && !q.data

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">Bankroll</div>
          <h1>Bankroll & limits</h1>
          <p>Your betting money, how much to stake, and the guard-rails that keep it fun.</p>
        </div>
      </div>

      <div className="grid g4">
        <TiltCard className="stat big" style={{ gridColumn: 'span 2' }}>
          <span className="k">Current balance</span>
          {loading ? <Skeleton h={40} w="60%" /> : <Counter className="v" value={sum.balance} format={(n) => money(n, cur)} />}
          <span className="s">Start + deposits − withdrawals + settled profit/loss{sum.pendingStake > 0 ? ` · ${money(sum.pendingStake, cur)} in pending bets` : ''}</span>
        </TiltCard>
        <TiltCard className="stat"><span className="k">Deposits</span><Counter className="v" value={sum.deposits} format={(n) => money(n, cur, { dp: 0 })} /><span className="s">Withdrawn {money(sum.withdrawals, cur, { dp: 0 })}</span></TiltCard>
        <TiltCard className="stat"><span className="k">Settled P/L</span><Counter className={`v ${sum.settledPL > 0 ? 'pos' : sum.settledPL < 0 ? 'neg' : ''}`} value={sum.settledPL} format={(n) => money(n, cur, { sign: true })} /><span className="s">From settled bets</span></TiltCard>
      </div>

      <div className="grid g2 section" style={{ alignItems: 'start' }}>
        <div className="stack">
          <form className="glass pad stack" onSubmit={saveStart}>
            <h3>Starting bankroll</h3>
            <p className="small muted">The amount you’ve set aside for betting. Only money you can afford to lose.</p>
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <div className="field" style={{ flex: 1 }}>
                <label htmlFor="bk-start">Amount ({cur})</label>
                <input id="bk-start" className="input input-num" inputMode="decimal" value={start} onChange={(e) => setStart(e.target.value)} />
              </div>
              <button className="btn btn-primary" disabled={saving === 'start'}>{saving === 'start' ? 'Saving…' : 'Save'}</button>
            </div>
          </form>

          <form className="glass pad stack" onSubmit={addTx}>
            <h3>Deposits and withdrawals</h3>
            <div className="seg" role="group" aria-label="Type">
              <button type="button" aria-pressed={txKind === 'deposit'} onClick={() => setTxKind('deposit')}>Deposit</button>
              <button type="button" aria-pressed={txKind === 'withdrawal'} onClick={() => setTxKind('withdrawal')}>Withdrawal</button>
            </div>
            <div className="grid g2" style={{ gap: 12 }}>
              <div className="field"><label htmlFor="tx-amt">Amount ({cur})</label><input id="tx-amt" className="input input-num" inputMode="decimal" value={txAmt} onChange={(e) => setTxAmt(e.target.value)} /></div>
              <div className="field"><label htmlFor="tx-note">Note (optional)</label><input id="tx-note" className="input" value={txNote} onChange={(e) => setTxNote(e.target.value)} maxLength={120} /></div>
            </div>
            <button className="btn" disabled={saving === 'tx'}>{saving === 'tx' ? 'Saving…' : `Record ${txKind}`}</button>
            {(q.data?.txs.length ?? 0) > 0 && (
              <div className="table-wrap">
                <table className="t">
                  <tbody>
                    {q.data?.txs.map((t) => (
                      <tr key={t.id}>
                        <td className="small muted">{dateTime(t.created_at)}</td>
                        <td style={{ textTransform: 'capitalize' }}>{t.kind}{t.note ? <span className="muted"> · {t.note}</span> : null}</td>
                        <td className={`r num ${t.kind === 'withdrawal' ? 'neg' : 'pos'}`}>{t.kind === 'withdrawal' ? '−' : '+'}{money(Math.abs(t.amount), cur)}</td>
                        <td className="r"><button type="button" className="btn btn-sm btn-ghost" onClick={() => void delTx(t.id)} aria-label="Remove transaction">Remove</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </form>
        </div>

        <div className="stack">
          <form className="glass pad stack" onSubmit={saveStaking}>
            <h3>Staking</h3>
            <div className="seg" role="group" aria-label="Staking mode">
              <button type="button" aria-pressed={mode === 'percent'} onClick={() => setMode('percent')}>Flat percent</button>
              <button type="button" aria-pressed={mode === 'quarter_kelly'} onClick={() => setMode('quarter_kelly')}>Quarter-Kelly</button>
            </div>
            {mode === 'percent' ? (
              <div className="field">
                <label htmlFor="st-pct">Stake per bet: <span className="num" style={{ color: '#fff' }}>{Number(stakePct).toFixed(2)}%</span> of bankroll</label>
                <input id="st-pct" type="range" min={0.25} max={2} step={0.25} value={stakePct} onChange={(e) => setStakePct(e.target.value)} style={{ accentColor: '#FF2E3E' }} />
                <span className="hint">1–2% is a common, sensible range. At 1% of {money(sum.balance, cur)} that’s {money(sum.balance * 0.01, cur)} a bet.</span>
              </div>
            ) : (
              <div className="field">
                <label htmlFor="st-cap">Maximum stake (cap): <span className="num" style={{ color: '#fff' }}>{Number(cap).toFixed(2)}%</span> of bankroll</label>
                <input id="st-cap" type="range" min={0.25} max={5} step={0.25} value={cap} onChange={(e) => setCap(e.target.value)} style={{ accentColor: '#FF2E3E' }} />
                <span className="hint">Quarter-Kelly sizes each stake by the model’s edge, then takes a quarter of it to reduce swings. The cap stops any single bet getting too big.</span>
              </div>
            )}
            <button className="btn btn-primary" disabled={saving === 'staking'}>{saving === 'staking' ? 'Saving…' : 'Save staking'}</button>
          </form>

          <form className="glass pad stack" onSubmit={saveLimits}>
            <h3>Loss limits</h3>
            <p className="small muted">When you reach a limit, GN BETS stops you logging new bets until it resets. Leave blank for no limit.</p>
            <div className="grid g2" style={{ gap: 12 }}>
              <div className="field">
                <label htmlFor="ll-d">Daily limit ({cur})</label>
                <input id="ll-d" className="input input-num" inputMode="decimal" value={dl} onChange={(e) => setDl(e.target.value)} />
                <span className="hint">Today: {money(dailyLoss, cur)} net loss</span>
              </div>
              <div className="field">
                <label htmlFor="ll-w">Weekly limit ({cur})</label>
                <input id="ll-w" className="input input-num" inputMode="decimal" value={wl} onChange={(e) => setWl(e.target.value)} />
                <span className="hint">This week: {money(weeklyLoss, cur)} net loss</span>
              </div>
            </div>
            <button className="btn btn-primary" disabled={saving === 'limits'}>{saving === 'limits' ? 'Saving…' : 'Save limits'}</button>
          </form>

          <div className="glass pad stack">
            <h3>Take a break</h3>
            <p className="small muted">Self-exclusion hides all picks and analysis for the period you choose. Once started, it can be extended but not shortened.</p>
            {profile?.self_excluded_until && new Date(profile.self_excluded_until) > new Date() && <div className="notice">Break active until {longDate(profile.self_excluded_until)}.</div>}
            <div className="row wrap">
              {BREAKS.map((b) => <button key={b.k} type="button" className="btn btn-sm" onClick={() => { setAck(false); setBrk(b) }}>{b.label}</button>)}
            </div>
            <p className="small">
              Free support: <a href={BEGAMBLEAWARE_URL} target="_blank" rel="noopener noreferrer">BeGambleAware.org</a> ·{' '}
              <a href={GAMSTOP_URL} target="_blank" rel="noopener noreferrer">GAMSTOP</a> (block all UK gambling sites) ·{' '}
              <a href={GAMCARE_URL} target="_blank" rel="noopener noreferrer">GamCare</a>
            </p>
          </div>
        </div>
      </div>

      <Modal open={!!brk} onClose={() => setBrk(null)} title={`Take a ${brk?.label ?? ''} break?`}>
        {brk && (
          <div className="stack">
            <p className="muted">
              Until <strong style={{ color: '#fff' }}>{longDate(breakUntil(brk.k).toISOString())}</strong>, you won’t see any picks or analysis in GN BETS.
            </p>
            <div className="notice warn"><strong>This can’t be undone early.</strong> Not by you, and not by our support team. You can extend it later, but never shorten it.</div>
            <p className="small muted">To block gambling everywhere in the UK, you can also register with <a href={GAMSTOP_URL} target="_blank" rel="noopener noreferrer">GAMSTOP</a>.</p>
            <label className="check"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /><span>I understand my break can’t be shortened.</span></label>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setBrk(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={!ack || saving === 'break'} onClick={() => void confirmBreak()}>{saving === 'break' ? 'Starting…' : 'Start my break'}</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
