import { useMemo, useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useAsync } from '../lib/useAsync'
import { useToast } from '../lib/toast'
import { betStats, equityCurve, profit, toCSV } from '../lib/betmath'
import { dateTime, money, odds as fmtOdds, pct, shortDate, MARKET_LABEL } from '../lib/format'
import type { Bet } from '../lib/types'
import { Counter, Empty, Modal, Skeleton } from '../components/UI'
import { TiltCard } from '../components/Tilt'
import { LineChart } from '../components/Charts'
import { BetForm } from '../components/BetForm'
import { IconDownload, IconPlus, IconTicket } from '../components/Icons'

const STATUS_PILL: Record<string, string> = { won: 'pill-green', half_won: 'pill-green', lost: 'pill-red', half_lost: 'pill-red', pending: 'pill-amber', void: '', cashed_out: '' }
const STATUS_LABEL: Record<string, string> = { won: 'Won', half_won: 'Half won', lost: 'Lost', half_lost: 'Half lost', pending: 'Pending', void: 'Void', cashed_out: 'Cashed out' }

export default function Bets() {
  const { profile } = useAuth()
  const toast = useToast()
  const cur = profile?.currency || 'GBP'
  const q = useAsync(async () => {
    const [bets, txs] = await Promise.all([api().bets(), api().txs()])
    return { bets, txs }
  }, [])
  const [filter, setFilter] = useState<'all' | 'pending' | 'settled'>('all')
  const [edit, setEdit] = useState<Bet | null>(null)
  const [adding, setAdding] = useState(false)

  const bets = useMemo(() => q.data?.bets ?? [], [q.data])
  const stats = useMemo(() => betStats(bets), [bets])
  const curve = useMemo(() => equityCurve(profile, q.data?.txs ?? [], bets), [profile, q.data, bets])
  const shown = bets.filter((b) => (filter === 'all' ? true : filter === 'pending' ? b.status === 'pending' : b.status !== 'pending'))

  const exportCSV = () => {
    const rows = bets.map((b) => ({
      placed_at: b.placed_at, match: b.match_label, kickoff: b.kickoff ?? '', market: b.market, selection: b.selection, bookmaker: b.bookmaker ?? '',
      odds: b.odds, stake: b.stake, status: b.status, payout: b.payout ?? '', profit: b.status === 'pending' ? '' : profit(b), closing_odds: b.closing_odds ?? '',
      clv: b.closing_odds ? (b.odds / b.closing_odds - 1).toFixed(4) : '', settled_at: b.settled_at ?? '', notes: b.notes ?? '',
    }))
    const blob = new Blob(['﻿' + toCSV(rows)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `gnbets-bets-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const remove = async (b: Bet) => {
    if (!confirm(`Delete the bet on ${b.match_label}? This can’t be undone.`)) return
    try {
      await api().deleteBet(b.id)
      setEdit(null)
      toast.success('Bet deleted.')
      void q.reload()
    } catch (e) {
      toast.error(e)
    }
  }

  const saved = () => {
    setEdit(null)
    setAdding(false)
    void q.reload()
  }

  const kpis = [
    { k: 'Total staked', v: stats.staked, f: (n: number) => money(n, cur, { dp: 0 }) },
    { k: 'Profit / loss', v: stats.pl, f: (n: number) => money(n, cur, { sign: true }), cls: stats.pl > 0 ? 'pos' : stats.pl < 0 ? 'neg' : '' },
    { k: 'ROI', v: stats.roi ?? 0, f: (n: number) => (stats.roi == null ? '–' : pct(n, 1, true)), cls: (stats.roi ?? 0) > 0 ? 'pos' : (stats.roi ?? 0) < 0 ? 'neg' : '' },
    { k: 'Hit rate', v: stats.hitRate ?? 0, f: (n: number) => (stats.hitRate == null ? '–' : pct(n, 1)) },
    { k: 'Average odds', v: stats.avgOdds ?? 0, f: (n: number) => (stats.avgOdds == null ? '–' : n.toFixed(2)) },
    { k: 'CLV', v: stats.clv ?? 0, f: (n: number) => (stats.clv == null ? '–' : pct(n, 1, true)), cls: (stats.clv ?? 0) > 0 ? 'pos' : (stats.clv ?? 0) < 0 ? 'neg' : '', s: stats.clvCount ? `${stats.clvCount} with closing odds` : 'Add closing odds to measure' },
  ]

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">Bet tracker</div>
          <h1>Your bets</h1>
          <p>Every bet you’ve recorded, with results and long-run performance.</p>
        </div>
        <div className="row wrap">
          <button className="btn" onClick={exportCSV} disabled={!bets.length}><IconDownload width={18} height={18} /> Export CSV</button>
          <button className="btn btn-primary" onClick={() => setAdding(true)}><IconPlus width={18} height={18} /> Add bet</button>
        </div>
      </div>

      <div className="grid g3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
        {kpis.map((x) => (
          <TiltCard key={x.k} className="stat">
            <span className="k">{x.k}</span>
            {q.loading && !q.data ? <Skeleton h={30} w="60%" /> : <Counter className={`v ${x.cls ?? ''}`} value={x.v} format={x.f} />}
            <span className="s">{x.s ?? (x.k === 'Hit rate' ? `${stats.settled} settled` : x.k === 'Total staked' ? `${stats.count} bets` : ' ')}</span>
          </TiltCard>
        ))}
      </div>

      <div className="glass pad section">
        <div className="section-head"><h3>Bankroll over time</h3><span className="hint">Starting bankroll, transfers and settled bets</span></div>
        {q.loading && !q.data ? <Skeleton h={220} /> : <LineChart data={curve} baseline={Number(profile?.bankroll_start ?? 0) || undefined} format={(n) => money(n, cur)} xFormat={(x) => shortDate(new Date(x).toISOString())} />}
      </div>

      <div className="section">
        <div className="section-head">
          <h2>History</h2>
          <div className="seg" role="group" aria-label="Show">
            {(['all', 'pending', 'settled'] as const).map((f) => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)} style={{ textTransform: 'capitalize' }}>{f}</button>)}
          </div>
        </div>
        {q.loading && !q.data ? (
          <Skeleton h={240} r={18} />
        ) : !bets.length ? (
          <Empty icon={<IconTicket />} title="No bets logged yet" action={<button className="btn btn-primary" onClick={() => setAdding(true)}>Add your first bet</button>}>
            When you place a bet with your bookmaker, record it here (or press “Log this bet” on a match) to track your results.
          </Empty>
        ) : (
          <>
            <div className="glass bet-table table-wrap">
              <table className="t">
                <thead>
                  <tr><th>Placed</th><th>Match</th><th>Selection</th><th className="r">Odds</th><th className="r">Stake</th><th>Result</th><th className="r">P/L</th><th className="r">Close</th><th /></tr>
                </thead>
                <tbody>
                  {shown.map((b) => {
                    const pl = profit(b)
                    return (
                      <tr key={b.id}>
                        <td className="muted small" style={{ whiteSpace: 'nowrap' }}>{dateTime(b.placed_at)}</td>
                        <td style={{ fontWeight: 600 }}>{b.match_label}</td>
                        <td><div>{b.selection}</div><div className="tiny muted">{MARKET_LABEL[b.market] ?? b.market}{b.bookmaker ? ` · ${b.bookmaker}` : ''}</div></td>
                        <td className="r num">{fmtOdds(b.odds)}</td>
                        <td className="r num">{money(b.stake, cur)}</td>
                        <td><span className={`pill ${STATUS_PILL[b.status]}`}>{STATUS_LABEL[b.status]}</span></td>
                        <td className={`r num ${pl > 0 ? 'pos' : pl < 0 ? 'neg' : 'muted'}`}>{b.status === 'pending' ? '–' : money(pl, cur, { sign: true })}</td>
                        <td className="r num muted">{b.closing_odds ? fmtOdds(b.closing_odds) : '–'}</td>
                        <td className="r"><button className="btn btn-sm" onClick={() => setEdit(b)}>{b.status === 'pending' ? 'Settle' : 'Edit'}</button></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="bet-cards">
              {shown.map((b) => {
                const pl = profit(b)
                return (
                  <div key={b.id} className="glass bet-card">
                    <div className="row between"><strong>{b.match_label}</strong><span className={`pill ${STATUS_PILL[b.status]}`}>{STATUS_LABEL[b.status]}</span></div>
                    <div className="small">{b.selection} <span className="muted">· {MARKET_LABEL[b.market] ?? b.market}</span></div>
                    <div className="row between small">
                      <span className="num">{fmtOdds(b.odds)} · {money(b.stake, cur)}</span>
                      <span className={`num ${pl > 0 ? 'pos' : pl < 0 ? 'neg' : 'muted'}`}>{b.status === 'pending' ? dateTime(b.placed_at) : money(pl, cur, { sign: true })}</span>
                    </div>
                    <button className="btn btn-sm" onClick={() => setEdit(b)}>{b.status === 'pending' ? 'Settle' : 'Edit'}</button>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add a bet">
        {adding && <BetForm draft={{ match_label: '', market: '1X2', selection: '', odds: '' }} onSaved={saved} onCancel={() => setAdding(false)} />}
      </Modal>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.status === 'pending' ? 'Settle bet' : 'Edit bet'}>
        {edit && (
          <>
            <BetForm existing={edit} onSaved={saved} onCancel={() => setEdit(null)} />
            <hr className="divider" />
            <button className="btn btn-danger btn-sm" onClick={() => void remove(edit)}>Delete this bet</button>
          </>
        )}
      </Modal>
    </div>
  )
}
