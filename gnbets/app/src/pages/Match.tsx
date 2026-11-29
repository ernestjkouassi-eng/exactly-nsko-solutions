import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { m as motion } from 'framer-motion'
import { api } from '../lib/api'
import { clientHasAccess, useAuth } from '../lib/auth'
import { useAsync } from '../lib/useAsync'
import { isFinished, isLive, longDate, MARKET_LABEL, num, odds as fmtOdds, pct, selectionLabel } from '../lib/format'
import { marketComparison, readMatrix, topScorelines, type MarketRow } from '../lib/model'
import type { Market, Odds, ValuePick } from '../lib/types'
import { ConfidencePill, Crest, Empty, LiveTag, Modal, Skeleton, UpdatedChip } from '../components/UI'
import { TiltCard } from '../components/Tilt'
import { IconArrowLeft, IconBall, IconPlus } from '../components/Icons'
import { BetForm, type BetDraft } from '../components/BetForm'
import { useReducedMotion } from '../lib/motion'

function Bars({ rows }: { rows: MarketRow[] }) {
  const reduced = useReducedMotion()
  const grow = (w: number) => (reduced ? { style: { width: `${w * 100}%` } } : { initial: { width: 0 }, animate: { width: `${w * 100}%` }, transition: { duration: 0.9, ease: [0.16, 1, 0.3, 1] as const } })
  return (
    <div className="cmp">
      {rows.map((r) => {
        const value = r.model != null && r.implied != null && r.model > r.implied
        return (
          <div className="cmp-row" key={r.key}>
            <div>
              <div className="cmp-label" title={r.label}>{r.label}</div>
              <div className="tiny muted num">{r.best ? `${fmtOdds(r.best)} best` : 'no price'}</div>
            </div>
            <div className="cmp-bars">
              <div className="bar model" aria-label={`Model ${pct(r.model)}`}>
                <motion.span {...grow(r.model ?? 0)} />
                <b style={{ left: `${(r.model ?? 0) * 100}%`, right: 'auto', transform: 'translate(8px,-50%)', color: value ? '#fff' : undefined }}>{pct(r.model)}</b>
              </div>
              <div className="bar market" aria-label={`Market implied ${pct(r.implied)}`}>
                <motion.span {...grow(r.implied ?? 0)} />
                <b className="muted" style={{ left: `${(r.implied ?? 0) * 100}%`, right: 'auto', transform: 'translate(8px,-50%)' }}>{pct(r.implied)}</b>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Heatmap({ m, home, away }: { m: number[][]; home: string; away: string }) {
  const n = Math.min(m.length, 6)
  const max = Math.max(...m.slice(0, n).flatMap((r) => r.slice(0, n)))
  return (
    <div>
      <div className="row between tiny muted" style={{ marginBottom: 6 }}>
        <span>↓ {home} goals</span>
        <span>{away} goals →</span>
      </div>
      <div className="heat" style={{ gridTemplateColumns: `22px repeat(${n}, 1fr)` }} role="table" aria-label="Score probability heatmap">
        <span />
        {Array.from({ length: n }, (_, a) => <span key={a} className="axis">{a}</span>)}
        {Array.from({ length: n }, (_, h) => (
          <div key={h} style={{ display: 'contents' }} role="row">
            <span className="axis">{h}</span>
            {Array.from({ length: n }, (_, a) => {
              const p = m[h]?.[a] ?? 0
              const t = max ? p / max : 0
              return (
                <span key={a} role="cell" className="cell" title={`${h}-${a}: ${(p * 100).toFixed(1)}%`}
                  style={{ background: `rgba(255,46,62,${0.06 + t * 0.85})`, boxShadow: t > 0.75 ? '0 0 18px rgba(255,46,62,0.5)' : undefined, color: t > 0.3 ? '#fff' : 'rgba(255,255,255,0.55)' }}>
                  {(p * 100).toFixed(p >= 0.1 ? 0 : 1)}
                </span>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

const MARKETS: Market[] = ['1X2', 'OU25', 'BTTS', 'CORNERS']

export default function MatchPage() {
  const { id = '' } = useParams()
  const { profile } = useAuth()
  const access = clientHasAccess(profile)
  const [logging, setLogging] = useState<BetDraft | null>(null)
  const [tab, setTab] = useState<Market>('1X2')

  const q = useAsync(async () => {
    const f = await api().fixture(id)
    if (!f) return null
    const [news, odds, preds, picks, leagues] = await Promise.all([api().teamNews(id), api().odds([f.id]), api().predictions([f.id]), api().valuePicks([f.id]), api().leagues()])
    return { f, news, odds, pred: preds[0] ?? null, picks: picks.sort((a, b) => b.edge - a.edge), league: leagues.find((l) => String(l.id) === String(f.league_id)) ?? null }
  }, [id], { enabled: access })

  const d = q.data
  const comps = useMemo(() => {
    if (!d) return null
    const o = {} as Record<Market, MarketRow[]>
    for (const mk of MARKETS) o[mk] = marketComparison(mk, d.pred, d.odds, d.f.home_team, d.f.away_team, d.pred?.corners_line)
    return o
  }, [d])
  const matrix = useMemo(() => (d?.pred ? readMatrix(d.pred.score_matrix) : null), [d])
  const books = useMemo(() => {
    if (!d) return [] as { book: string; prices: Record<string, Odds> }[]
    const latest = d.odds.filter((o) => !o.is_closing && o.market === tab)
    const m = new Map<string, Record<string, Odds>>()
    for (const o of latest) {
      const r = m.get(o.bookmaker) ?? {}
      const k = o.selection.toLowerCase()
      if (!r[k] || new Date(o.captured_at) > new Date(r[k].captured_at)) r[k] = o
      m.set(o.bookmaker, r)
    }
    return [...m.entries()].map(([book, prices]) => ({ book, prices })).sort((a, b) => a.book.localeCompare(b.book))
  }, [d, tab])

  const openLog = (p: ValuePick) => {
    if (!d) return
    setLogging({
      pick_id: p.id,
      fixture_id: d.f.id,
      match_label: `${d.f.home_team} v ${d.f.away_team}`,
      kickoff: d.f.kickoff,
      market: p.market,
      selection: selectionLabel(p.market, p.selection, p.line, d.f.home_team, d.f.away_team),
      odds: p.best_odds,
      bookmaker: p.bookmaker,
      model_prob: p.model_prob,
    })
  }

  const back = <Link to="/app" className="btn btn-ghost btn-sm" style={{ marginBottom: 14, marginLeft: -8 }}><IconArrowLeft width={16} height={16} /> Dashboard</Link>

  if (!access)
    return <div>{back}<Empty icon={<IconBall />} title="Analysis isn’t included on your plan" action={<Link className="btn" to="/plans">See plans</Link>}>Match analysis is available on the Founder, Pro and Elite plans.</Empty></div>
  if (q.loading && !d)
    return (
      <div className="stack">{back}<Skeleton h={160} r={18} /><div className="grid g2"><Skeleton h={300} r={18} /><Skeleton h={300} r={18} /></div></div>
    )
  if (!d)
    return (
      <div>{back}<Empty icon={<IconBall />} title="Match not found">This fixture isn’t available yet. Fixtures load automatically once the live data feed is connected. Next refresh: hourly.</Empty></div>
    )

  const { f, pred } = d
  const live = isLive(f.status)
  const done = isFinished(f.status)
  const selKeys = tab === '1X2' ? ['home', 'draw', 'away'] : tab === 'BTTS' ? ['yes', 'no'] : ['over', 'under']
  const selNames = tab === '1X2' ? ['1', 'X', '2'] : tab === 'BTTS' ? ['Yes', 'No'] : ['Over', 'Under']
  const alias: Record<string, string[]> = { home: ['home', '1'], draw: ['draw', 'x'], away: ['away', '2'], yes: ['yes', 'y'], no: ['no', 'n'], over: ['over', 'o'], under: ['under', 'u'] }
  const priceOf = (r: Record<string, Odds>, k: string) => alias[k].map((a) => r[a]).find(Boolean)
  const bestBy = selKeys.map((k) => Math.max(0, ...books.map((b) => priceOf(b.prices, k)?.price ?? 0)))
  const factors = (pred?.factors ?? []).slice().sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact))
  const maxImpact = Math.max(0.01, ...factors.map((x) => Math.abs(x.impact)))
  const newsBy = [f.home_team, f.away_team].map((t) => ({ team: t, items: d.news.filter((n) => n.team === t).sort((a, b) => Number(!!b.is_key) - Number(!!a.is_key)) }))

  return (
    <div>
      {back}
      <TiltCard className={`pad-lg ${d.picks.length ? 'value' : ''}`} max={3}>
        <div className="row between wrap" style={{ marginBottom: 18 }}>
          <div className="row wrap">
            {live ? <LiveTag /> : done ? <span className="pill">Full time</span> : <span className="pill">{!f.status || ['NS', 'TBD', 'SCHEDULED'].includes(f.status.toUpperCase()) ? 'Scheduled' : f.status}</span>}
            <span className="small muted">{d.league?.name ?? ''} · {longDate(f.kickoff)}</span>
          </div>
          <UpdatedChip at={pred?.updated_at ?? f.updated_at} label="Model updated" />
        </div>
        <div className="teams">
          <div className="team"><Crest name={f.home_team} /><span className="team-name" style={{ fontSize: 18 }}>{f.home_team}</span></div>
          <div className="vs" style={{ fontSize: 34 }}>
            {(live || done) && f.home_goals != null ? <span>{f.home_goals}<span className="muted">–</span>{f.away_goals}</span> : <span className="muted" style={{ fontSize: 20 }}>v</span>}
          </div>
          <div className="team"><Crest name={f.away_team} /><span className="team-name" style={{ fontSize: 18 }}>{f.away_team}</span></div>
        </div>
        <div className="grid g4" style={{ marginTop: 22 }}>
          <div className="stat" style={{ padding: 0 }}><span className="k">Model xG</span><span className="v">{num(pred?.exp_home_goals, 2)} – {num(pred?.exp_away_goals, 2)}</span></div>
          <div className="stat" style={{ padding: 0 }}><span className="k">Exp. corners</span><span className="v">{num(pred?.exp_corners, 1)}</span></div>
          {(live || done) && f.home_xg != null ? (
            <div className="stat" style={{ padding: 0 }}><span className="k">Match xG</span><span className="v">{num(f.home_xg, 2)} – {num(f.away_xg, 2)}</span></div>
          ) : (
            <div className="stat" style={{ padding: 0 }}><span className="k">Venue</span><span className="v" style={{ fontSize: 16, fontFamily: 'var(--font-text)' }}>{f.venue ?? '–'}</span></div>
          )}
          <div className="stat" style={{ padding: 0 }}><span className="k">Referee</span><span className="v" style={{ fontSize: 16, fontFamily: 'var(--font-text)' }}>{f.referee ?? '–'}</span></div>
        </div>
      </TiltCard>

      <section className="section" aria-labelledby="vp">
        <div className="section-head"><h2 id="vp">Value picks</h2><span className="hint">Analysis only. You decide whether to bet.</span></div>
        {d.picks.length === 0 ? (
          <div className="glass pad muted">No value found at current prices. Prices move, so check again closer to kick-off.</div>
        ) : (
          <div className="cards">
            {d.picks.map((p) => (
              <TiltCard key={p.id} className="pad value">
                <div className="row between" style={{ marginBottom: 10 }}>
                  <span className="pill">{MARKET_LABEL[p.market] ?? p.market}</span>
                  <ConfidencePill c={p.confidence} />
                </div>
                <h3 style={{ fontSize: 20 }}>{selectionLabel(p.market, p.selection, p.line, f.home_team, f.away_team)}</h3>
                <div className="grid g3" style={{ gap: 10, marginTop: 14, gridTemplateColumns: 'repeat(3, 1fr)' }}>
                  <div><div className="tiny muted">Edge</div><div className="edge" style={{ fontSize: 20 }}>+{(p.edge * 100).toFixed(1)}%</div></div>
                  <div><div className="tiny muted">Best odds</div><div className="num" style={{ fontSize: 20, fontWeight: 600 }}>{fmtOdds(p.best_odds)}</div></div>
                  <div><div className="tiny muted">Fair odds</div><div className="num muted" style={{ fontSize: 20 }}>{fmtOdds(p.fair_odds ?? 1 / p.model_prob)}</div></div>
                </div>
                <div className="tiny muted" style={{ marginTop: 6 }}>Model {pct(p.model_prob)}{p.bookmaker ? ` · best price at ${p.bookmaker}` : ''}</div>
                {p.reasons?.length ? (
                  <ul style={{ margin: '14px 0 0', paddingLeft: 18, display: 'grid', gap: 6, color: 'var(--text2)', fontSize: 13.5 }}>
                    {p.reasons.slice(0, 3).map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                ) : null}
                <button className="btn btn-primary btn-block" style={{ marginTop: 16 }} onClick={() => openLog(p)}>
                  <IconPlus width={18} height={18} /> Log this bet
                </button>
              </TiltCard>
            ))}
          </div>
        )}
      </section>

      <div className="grid g2 section" style={{ alignItems: 'start' }}>
        <div className="glass pad">
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h3>Model vs market</h3>
            <div className="legend"><span><i style={{ background: 'var(--red)' }} />Model</span><span><i style={{ background: '#8a9099' }} />Market (no margin)</span></div>
          </div>
          {!pred && <p className="muted small" style={{ marginBottom: 12 }}>Model probabilities appear once the prediction run completes.</p>}
          <div className="stack" style={{ gap: 22 }}>
            {MARKETS.map((mk) => (
              <div key={mk}>
                <div className="label" style={{ marginBottom: 10 }}>{mk === 'CORNERS' ? `Corners ${pred?.corners_line ?? ''}` : MARKET_LABEL[mk]}</div>
                {comps && <Bars rows={comps[mk]} />}
              </div>
            ))}
          </div>
        </div>
        <div className="stack">
          <div className="glass pad">
            <h3 style={{ marginBottom: 12 }}>Score probabilities</h3>
            {matrix ? (
              <>
                <Heatmap m={matrix} home={f.home_team} away={f.away_team} />
                <div className="row wrap" style={{ marginTop: 14, gap: 8 }}>
                  {topScorelines(matrix, 5).map((s) => (
                    <span key={`${s.h}-${s.a}`} className="pill" style={{ textTransform: 'none' }}><span className="num" style={{ color: '#fff' }}>{s.h}-{s.a}</span> {pct(s.p)}</span>
                  ))}
                </div>
              </>
            ) : <p className="muted small">The score matrix appears once the prediction run completes.</p>}
          </div>
          <div className="glass pad">
            <h3 style={{ marginBottom: 12 }}>What’s driving the model</h3>
            {factors.length ? (
              <div className="stack">
                {factors.map((x) => (
                  <div key={x.name} className="stack-sm" style={{ gap: 6 }}>
                    <div className="row between"><strong style={{ fontSize: 14 }}>{x.name}</strong><span className={`num small ${x.impact > 0 ? 'pos' : x.impact < 0 ? 'neg' : 'muted'}`}>{x.impact > 0 ? '+' : ''}{x.impact.toFixed(2)}</span></div>
                    <div className="impact" aria-hidden>
                      <div className="neg-side">{x.impact < 0 && <span style={{ width: `${(Math.abs(x.impact) / maxImpact) * 100}%`, background: 'linear-gradient(270deg, #ff6b76, var(--red-deep))', boxShadow: '0 0 10px var(--red-glow)' }} />}</div>
                      <div>{x.impact > 0 && <span style={{ width: `${(x.impact / maxImpact) * 100}%`, background: 'linear-gradient(90deg, #1f9e5e, var(--green))' }} />}</div>
                    </div>
                    <p className="small muted">{x.text}</p>
                  </div>
                ))}
                <p className="tiny muted">Positive values favour {f.home_team}; negative favour {f.away_team}.</p>
              </div>
            ) : <p className="muted small">No factors yet.</p>}
          </div>
        </div>
      </div>

      <div className="grid g2 section" style={{ alignItems: 'start' }}>
        <div className="glass pad">
          <h3 style={{ marginBottom: 12 }}>Team news</h3>
          {d.news.length === 0 ? <p className="muted small">No team news yet. It updates as clubs report injuries and line-ups.</p> : (
            <div className="grid g2" style={{ gap: 18 }}>
              {newsBy.map((t) => (
                <div key={t.team} className="stack-sm">
                  <strong>{t.team}</strong>
                  {t.items.length === 0 ? <span className="small muted">Nothing reported.</span> : t.items.map((n, i) => (
                    <div key={i} className="row" style={{ alignItems: 'flex-start', gap: 8 }}>
                      <span className={`pill ${n.kind === 'injury' || n.kind === 'suspension' ? 'pill-red' : n.kind === 'doubtful' ? 'pill-amber' : ''}`} style={{ flex: 'none' }}>{n.kind}</span>
                      <div className="small">
                        <div style={{ fontWeight: 600 }}>{n.player ?? 'Team'} {n.is_key && <span className="pill pill-high" style={{ height: 18, fontSize: 10, marginLeft: 4 }}>Key</span>}</div>
                        {n.detail && <div className="muted">{n.detail}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="glass pad">
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h3>Odds by bookmaker</h3>
            <div className="seg" role="group" aria-label="Market">
              {MARKETS.map((mk) => <button key={mk} aria-pressed={tab === mk} onClick={() => setTab(mk)}>{mk === 'OU25' ? 'O/U 2.5' : mk === 'CORNERS' ? 'Corners' : mk}</button>)}
            </div>
          </div>
          {books.length === 0 ? <p className="muted small">No prices captured for this market yet.</p> : (
            <div className="table-wrap">
              <table className="t">
                <thead><tr><th>Bookmaker</th>{selNames.map((s) => <th key={s} className="r">{s}</th>)}</tr></thead>
                <tbody>
                  {books.map((b) => (
                    <tr key={b.book}>
                      <td>{b.book}</td>
                      {selKeys.map((k, i) => {
                        const p = priceOf(b.prices, k)
                        return <td key={k} className={`r num ${p && p.price === bestBy[i] ? 'best' : ''}`}>{p ? fmtOdds(p.price) : '–'}</td>
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="tiny muted" style={{ marginTop: 8 }}>Highlighted: best available price. Prices change quickly; always check with the bookmaker.</p>
            </div>
          )}
        </div>
      </div>

      <Modal open={!!logging} onClose={() => setLogging(null)} title="Log this bet">
        {logging && <BetForm draft={logging} onSaved={() => setLogging(null)} onCancel={() => setLogging(null)} />}
      </Modal>
    </div>
  )
}
