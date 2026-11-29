import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { clientHasAccess, useAuth } from '../lib/auth'
import { useAsync } from '../lib/useAsync'
import { bankrollSummary } from '../lib/betmath'
import { isLive, money, pct, MARKET_LABEL, shortDate } from '../lib/format'
import type { Fixture, League, Prediction, ValuePick } from '../lib/types'
import { MatchCard } from '../components/MatchCard'
import { CardSkeletons, Counter, Empty, Skeleton, UpdatedChip } from '../components/UI'
import { TiltCard } from '../components/Tilt'
import { IconBall, IconClock, IconShield } from '../components/Icons'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

interface Board {
  fixtures: Fixture[]
  leagues: League[]
  preds: Prediction[]
  picks: ValuePick[]
  updated: string | null
}

export default function Dashboard() {
  const { profile } = useAuth()
  const access = clientHasAccess(profile)
  const cur = profile?.currency || 'GBP'
  const [league, setLeague] = useState('all')
  const [market, setMarket] = useState('all')
  const [valueOnly, setValueOnly] = useState(false)

  const board = useAsync<Board>(async () => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const end = new Date(start.getTime() + 3 * 86400000)
    const [fixtures, leagues, updated] = await Promise.all([api().fixtures(start.toISOString(), end.toISOString()), api().leagues(), api().lastIngest()])
    const ids = fixtures.map((f) => f.id)
    const [preds, picks] = await Promise.all([api().predictions(ids), api().valuePicks(ids)])
    return { fixtures, leagues, preds, picks, updated }
  }, [], { enabled: access })

  const money$ = useAsync(async () => {
    const [bets, txs] = await Promise.all([api().bets(), api().txs()])
    return { bets, txs }
  }, [])

  // Quiet refresh every 5 minutes while the tab is visible.
  useEffect(() => {
    if (!access) return
    const t = setInterval(() => { if (!document.hidden) void board.reload() }, 5 * 60_000)
    return () => clearInterval(t)
  }, [access, board.reload]) // eslint-disable-line react-hooks/exhaustive-deps

  const sum = useMemo(() => bankrollSummary(profile, money$.data?.txs ?? [], money$.data?.bets ?? []), [profile, money$.data])

  const view = useMemo(() => {
    const d = board.data
    if (!d) return null
    const predBy = new Map(d.preds.map((p) => [String(p.fixture_id), p]))
    const picksBy = new Map<string, ValuePick[]>()
    for (const p of d.picks) {
      if (market !== 'all' && p.market !== market) continue
      const k = String(p.fixture_id)
      picksBy.set(k, [...(picksBy.get(k) ?? []), p].sort((a, b) => b.edge - a.edge))
    }
    const leagueBy = new Map(d.leagues.map((l) => [String(l.id), l]))
    const today = new Date()
    today.setHours(23, 59, 59, 999)
    let list = d.fixtures.filter((f) => league === 'all' || String(f.league_id) === league)
    if (valueOnly) list = list.filter((f) => picksBy.has(String(f.id)))
    const todays = list.filter((f) => new Date(f.kickoff) <= today)
    const later = list.filter((f) => new Date(f.kickoff) > today)
    const group = (fs: Fixture[]) => {
      const m = new Map<string, Fixture[]>()
      for (const f of fs) m.set(String(f.league_id), [...(m.get(String(f.league_id)) ?? []), f])
      return [...m.entries()].map(([id, items]) => ({ league: leagueBy.get(id) ?? { id, name: 'Other', country: null }, items }))
    }
    const todayAll = d.fixtures.filter((f) => new Date(f.kickoff) <= today)
    const todayIds = new Set(todayAll.map((f) => String(f.id)))
    const todayPicks = d.picks.filter((p) => todayIds.has(String(p.fixture_id)))
    return {
      predBy,
      picksBy,
      todayGroups: group(todays),
      later: group(later),
      stats: {
        fixtures: todayAll.length,
        picks: todayPicks.length,
        avgEdge: todayPicks.length ? todayPicks.reduce((s, p) => s + p.edge, 0) / todayPicks.length : null,
        live: todayAll.filter((f) => isLive(f.status)).length,
      },
    }
  }, [board.data, league, market, valueOnly])

  const firstName = (profile?.name || '').split(' ')[0]

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          <h1>{greeting()}{firstName ? `, ${firstName}` : ''}.</h1>
          <p>Today’s fixtures, model probabilities and value against the market.</p>
        </div>
        {access && <UpdatedChip at={board.data?.updated} />}
      </div>

      <div className="grid g4">
        <TiltCard className="stat big" style={{ gridColumn: 'span 2' }}>
          <span className="k">Current bankroll</span>
          {money$.loading ? <Skeleton h={40} w="60%" /> : <Counter className="v" value={sum.balance} format={(n) => money(n, cur)} />}
          <span className="s">
            Start {money(sum.start, cur, { dp: 0 })} · Transfers {money(sum.deposits - sum.withdrawals + sum.adjustments, cur, { sign: true, dp: 0 })} · Settled P/L{' '}
            <span className={sum.settledPL > 0 ? 'pos' : sum.settledPL < 0 ? 'neg' : ''}>{money(sum.settledPL, cur, { sign: true })}</span>
            {sum.pendingStake > 0 && <> · In play {money(sum.pendingStake, cur)}</>}
          </span>
          {!profile?.bankroll_start && !money$.loading && (
            <Link to="/app/bankroll" className="small" style={{ marginTop: 4 }}>Set your starting bankroll →</Link>
          )}
        </TiltCard>
        <TiltCard className="stat">
          <span className="k">Fixtures today</span>
          {board.loading && access ? <Skeleton h={30} w="40%" /> : <Counter className="v" value={view?.stats.fixtures ?? 0} format={(n) => Math.round(n).toString()} />}
          <span className="s">{view?.stats.live ? <><span className="neg">●</span> {view.stats.live} live now</> : 'Across all leagues'}</span>
        </TiltCard>
        <TiltCard className="stat">
          <span className="k">Value picks</span>
          {board.loading && access ? <Skeleton h={30} w="40%" /> : <Counter className="v" value={view?.stats.picks ?? 0} format={(n) => Math.round(n).toString()} />}
          <span className="s">Avg edge {view?.stats.avgEdge != null ? pct(view.stats.avgEdge, 1, true) : '–'}</span>
        </TiltCard>
      </div>

      {!access ? (
        <div className="section">
          <Empty icon={<IconShield />} title="Analysis isn’t included on your plan yet" action={<Link className="btn" to="/plans">See plans</Link>}>
            Your account is active, but match analysis is available on the Founder, Pro and Elite plans. You can still use the bet tracker and bankroll tools.
          </Empty>
        </div>
      ) : (
        <>
          {!!board.data?.fixtures.length && <div className="glass filters section" role="group" aria-label="Filters">
            <label className="sr-only" htmlFor="f-league">League</label>
            <select id="f-league" className="select" value={league} onChange={(e) => setLeague(e.target.value)}>
              <option value="all">All leagues</option>
              {board.data?.leagues.map((l) => <option key={l.id} value={String(l.id)}>{l.name}</option>)}
            </select>
            <label className="sr-only" htmlFor="f-market">Market</label>
            <select id="f-market" className="select" value={market} onChange={(e) => setMarket(e.target.value)}>
              <option value="all">All markets</option>
              {Object.entries(MARKET_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <label className="check">
              <input type="checkbox" checked={valueOnly} onChange={(e) => setValueOnly(e.target.checked)} />
              <span>Value only</span>
            </label>
          </div>}

          {board.loading && !board.data ? (
            <div className="section"><CardSkeletons n={3} /></div>
          ) : !board.data?.fixtures.length ? (
            <div className="section">
              <Empty icon={<IconBall />} title="No fixtures yet">
                Fixtures load automatically once the live data feed is connected. Next refresh: hourly.
              </Empty>
            </div>
          ) : (
            <>
              {view && view.todayGroups.length === 0 && (
                <div className="section">
                  <Empty icon={<IconClock />} title={valueOnly || league !== 'all' || market !== 'all' ? 'Nothing matches these filters today' : 'No fixtures today'}>
                    {valueOnly ? 'No value picks match right now. Prices move, so check back closer to kick-off.' : 'Upcoming fixtures are listed below.'}
                  </Empty>
                </div>
              )}
              {view?.todayGroups.map((g) => (
                <section className="league-block" key={String(g.league.id)} aria-label={g.league.name}>
                  <div className="league-title"><span className="flagdot" aria-hidden />{g.league.name}{g.league.country ? <span className="muted">· {g.league.country}</span> : null}</div>
                  <div className="cards">
                    {g.items.map((f) => <MatchCard key={f.id} f={f} pred={view.predBy.get(String(f.id))} picks={view.picksBy.get(String(f.id)) ?? []} />)}
                  </div>
                </section>
              ))}
              {view && view.later.length > 0 && (
                <div className="section">
                  <div className="section-head"><h2>Coming up</h2></div>
                  {view.later.map((g) => (
                    <section className="league-block" key={'l' + String(g.league.id)} aria-label={g.league.name}>
                      <div className="league-title"><span className="flagdot" aria-hidden />{g.league.name}</div>
                      <div className="cards">
                        {g.items.map((f) => (
                          <div key={f.id} style={{ display: 'grid', gap: 6 }}>
                            <span className="tiny muted">{shortDate(f.kickoff)}</span>
                            <MatchCard f={f} pred={view.predBy.get(String(f.id))} picks={view.picksBy.get(String(f.id)) ?? []} />
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
