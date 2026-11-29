import { useMemo, useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useAsync } from '../lib/useAsync'
import { useToast } from '../lib/toast'
import { dateTime, money, pct, shortDate } from '../lib/format'
import type { AdminUser } from '../lib/types'
import { Empty, Skeleton, Switch } from '../components/UI'
import { TiltCard } from '../components/Tilt'
import { CalibrationChart, LineChart } from '../components/Charts'
import { IconChart, IconDatabase, IconUser } from '../components/Icons'

const PCT_KEYS = /roi|rate|clv|drawdown|yield|edge|pct|percent/i
const MONEY_KEYS = /profit|staked|pnl|p_l|bankroll/i
const LABELS: Record<string, string> = { roi: 'ROI', clv: 'CLV', hit_rate: 'Hit rate', avg_odds: 'Avg odds', max_drawdown: 'Max drawdown', brier: 'Brier score', bets: 'Bets', staked: 'Staked', profit: 'Profit' }

function fmtVal(k: string, v: unknown) {
  if (typeof v === 'number') {
    if (PCT_KEYS.test(k)) return pct(v, 1, /roi|clv|yield|edge/i.test(k))
    if (MONEY_KEYS.test(k)) return money(v, 'GBP', { dp: 0 })
    return Number.isInteger(v) ? v.toLocaleString('en-GB') : v.toFixed(3)
  }
  if (v == null) return '–'
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}
const label = (k: string) => LABELS[k] ?? k.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

function toRows(x: unknown, keyName: string): Record<string, unknown>[] {
  if (!x) return []
  if (Array.isArray(x)) return x as Record<string, unknown>[]
  if (typeof x === 'object') return Object.entries(x as Record<string, Record<string, unknown>>).map(([k, v]) => ({ [keyName]: k, ...(typeof v === 'object' ? v : { value: v }) }))
  return []
}

function DynTable({ rows }: { rows: Record<string, unknown>[] }) {
  if (!rows.length) return <p className="muted small">No data in this run.</p>
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))))
  return (
    <div className="table-wrap">
      <table className="t">
        <thead><tr>{cols.map((c, i) => <th key={c} className={i ? 'r' : ''}>{label(c)}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {cols.map((c, j) => {
                const v = r[c]
                const cls = typeof v === 'number' && /roi|clv/i.test(c) ? (v > 0 ? 'pos' : v < 0 ? 'neg' : '') : ''
                return <td key={c} className={`${j ? 'r num' : ''} ${cls}`} style={j ? undefined : { fontWeight: 600 }}>{fmtVal(c, v)}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function readCalibration(x: unknown): { predicted: number; observed: number; n?: number }[] {
  const arr = Array.isArray(x) ? x : x && typeof x === 'object' && Array.isArray((x as { bins?: unknown }).bins) ? (x as { bins: unknown[] }).bins : []
  return (arr as Record<string, number>[])
    .map((b) => ({ predicted: Number(b.predicted ?? b.pred ?? b.p ?? b.bin), observed: Number(b.observed ?? b.obs ?? b.actual ?? b.freq), n: b.n != null ? Number(b.n) : b.count != null ? Number(b.count) : undefined }))
    .filter((b) => isFinite(b.predicted) && isFinite(b.observed))
}

export default function Admin() {
  const { profile } = useAuth()
  const toast = useToast()
  const users = useAsync(() => api().adminUsers(), [])
  const bt = useAsync(() => api().latestBacktest(), [])
  const log = useAsync(() => api().ingestLog(), [])
  const [busy, setBusy] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const toggle = async (u: AdminUser) => {
    if (u.id === profile?.id) return toast.show('You can’t disable your own account.', 'error')
    const next = u.status === 'active' ? 'disabled' : 'active'
    setBusy(u.id)
    try {
      await api().setUserStatus(u.id, next)
      users.setData((list) => list?.map((x) => (x.id === u.id ? { ...x, status: next } : x)))
      toast.success(`${u.name || u.email} ${next === 'active' ? 'enabled' : 'disabled'}.`)
    } catch (e) {
      toast.error(e)
    } finally {
      setBusy(null)
    }
  }

  const run = bt.data
  const curve = useMemo(() => (run?.equity_curve ?? []).map((p) => ({ x: new Date(p.date).getTime(), y: Number(p.bankroll) })), [run])
  const cal = useMemo(() => readCalibration(run?.calibration), [run])
  const list = (users.data ?? []).filter((u) => !search || `${u.name} ${u.email}`.toLowerCase().includes(search.toLowerCase()))

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">Admin</div>
          <h1>Control room</h1>
          <p>Members, model performance and data feed health.</p>
        </div>
      </div>

      <section aria-labelledby="bt">
        <div className="section-head">
          <h2 id="bt">Backtest results</h2>
          {run && <span className="chip">Run {dateTime(run.run_at)} · {run.model_version ?? 'model'}</span>}
        </div>
        {bt.loading && !bt.data ? <Skeleton h={200} r={18} /> : !run ? (
          <Empty icon={<IconChart />} title="No backtest runs yet">Results appear here after the first backtest job writes to gn_backtest_runs.</Empty>
        ) : (
          <>
            <div className="grid g4">
              {Object.entries(run.summary ?? {}).slice(0, 8).map(([k, v]) => (
                <TiltCard key={k} className="stat">
                  <span className="k">{label(k)}</span>
                  <span className={`v ${typeof v === 'number' && /roi|clv|profit/i.test(k) ? (v > 0 ? 'pos' : v < 0 ? 'neg' : '') : ''}`}>{fmtVal(k, v)}</span>
                </TiltCard>
              ))}
            </div>
            <div className="glass pad section">
              <div className="section-head"><h3>Equity curve</h3>{run.notes && <span className="hint">{run.notes}</span>}</div>
              <LineChart data={curve} baseline={curve[0]?.y} format={(n) => money(n, 'GBP', { dp: 0 })} xFormat={(x) => shortDate(new Date(x).toISOString())} />
            </div>
            <div className="grid g2 section" style={{ alignItems: 'start' }}>
              <div className="stack">
                <div className="glass pad"><h3 style={{ marginBottom: 10 }}>By market</h3><DynTable rows={toRows(run.by_market, 'market')} /></div>
                <div className="glass pad"><h3 style={{ marginBottom: 10 }}>By league</h3><DynTable rows={toRows(run.by_league, 'league')} /></div>
              </div>
              <div className="glass pad">
                <h3 style={{ marginBottom: 10 }}>Calibration</h3>
                {cal.length ? <CalibrationChart bins={cal} /> : <p className="muted small">No calibration data in this run.</p>}
                <p className="tiny muted" style={{ marginTop: 8 }}>Points on the diagonal mean the model’s probabilities match what actually happened.</p>
              </div>
            </div>
          </>
        )}
      </section>

      <section className="section" aria-labelledby="us">
        <div className="section-head">
          <h2 id="us">Members</h2>
          <label className="sr-only" htmlFor="u-search">Search members</label>
          <input id="u-search" className="input" style={{ maxWidth: 260, height: 38 }} placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {users.loading && !users.data ? <Skeleton h={200} r={18} /> : !list.length ? (
          <Empty icon={<IconUser />} title="No members found" />
        ) : (
          <div className="glass table-wrap">
            <table className="t">
              <thead><tr><th>Member</th><th>Role</th><th>Plan</th><th className="r">Bets</th><th>Last bet</th><th>Joined</th><th>Active</th></tr></thead>
              <tbody>
                {list.map((u) => (
                  <tr key={u.id}>
                    <td><div style={{ fontWeight: 600 }}>{u.name || '–'}</div><div className="tiny muted">{u.email}</div></td>
                    <td><span className={`pill ${u.role === 'admin' ? 'pill-high' : ''}`}>{u.role}</span></td>
                    <td style={{ textTransform: 'capitalize' }}>{u.plan}{u.subscription_status ? <span className="tiny muted"> · {u.subscription_status}</span> : null}</td>
                    <td className="r num">{u.bets_count ?? 0}</td>
                    <td className="small muted">{u.last_bet_at ? dateTime(u.last_bet_at) : '–'}</td>
                    <td className="small muted">{shortDate(u.created_at)}</td>
                    <td>
                      <div className="row">
                        <Switch green checked={u.status === 'active'} label={`${u.status === 'active' ? 'Disable' : 'Enable'} ${u.name || u.email}`} disabled={busy === u.id || u.id === profile?.id} onChange={() => void toggle(u)} />
                        <span className={`small ${u.status === 'active' ? 'pos' : 'neg'}`}>{u.status}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="dh">
        <div className="section-head"><h2 id="dh">Data health</h2><span className="hint">Last 20 ingest jobs</span></div>
        {log.loading && !log.data ? <Skeleton h={160} r={18} /> : !log.data?.length ? (
          <Empty icon={<IconDatabase />} title="No ingest runs yet">Jobs appear here once the live data feed is connected. Next refresh: hourly.</Empty>
        ) : (
          <div className="glass table-wrap">
            <table className="t">
              <thead><tr><th>When</th><th>Job</th><th>Status</th><th>Detail</th></tr></thead>
              <tbody>
                {log.data.map((r, i) => (
                  <tr key={i}>
                    <td className="small muted" style={{ whiteSpace: 'nowrap' }}>{dateTime(r.run_at)}</td>
                    <td className="mono small">{r.job}</td>
                    <td><span className={`pill ${r.ok ? 'pill-green' : 'pill-red'}`}>{r.ok ? 'OK' : 'Failed'}</span></td>
                    <td className="small muted">{r.detail ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
