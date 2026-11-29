import { Link } from 'react-router-dom'
import type { Fixture, Prediction, ValuePick } from '../lib/types'
import { TiltCard } from './Tilt'
import { ConfidencePill, Crest, LiveTag } from './UI'
import { isFinished, isLive, kickoffTime, odds, pct, selectionLabel, MARKET_LABEL } from '../lib/format'

export function MatchCard({ f, pred, picks }: { f: Fixture; pred?: Prediction; picks: ValuePick[] }) {
  const live = isLive(f.status)
  const done = isFinished(f.status)
  const top = picks[0]
  const hasScore = (live || done) && f.home_goals != null
  return (
    <TiltCard className={`match-wrap ${top ? 'value' : ''}`}>
      <Link to={`/app/match/${f.id}`} className="match tilt-inner" aria-label={`${f.home_team} v ${f.away_team}${top ? ', value pick available' : ''}`}>
        <div className="match-top">
          <div className="row" style={{ gap: 8 }}>
            {live ? <LiveTag /> : done ? <span className="pill">Full time</span> : <span className="pill">{kickoffTime(f.kickoff)}</span>}
            {f.lineups_confirmed && <span className="pill pill-green">Line-ups</span>}
          </div>
          {top ? <span className="pill pill-high">Value</span> : null}
        </div>
        <div className="teams">
          <div className="team">
            <Crest name={f.home_team} />
            <span className="team-name">{f.home_team}</span>
          </div>
          <div className="vs">
            {hasScore ? (
              <span>{f.home_goals}<span className="muted"> – </span>{f.away_goals}</span>
            ) : (
              <span className="ko">{kickoffTime(f.kickoff)}</span>
            )}
            {pred?.exp_home_goals != null && (
              <div className="tiny muted" style={{ marginTop: 4 }} title="Model expected goals">
                xG {pred.exp_home_goals.toFixed(1)}–{pred.exp_away_goals?.toFixed(1)}
              </div>
            )}
          </div>
          <div className="team">
            <Crest name={f.away_team} />
            <span className="team-name">{f.away_team}</span>
          </div>
        </div>
        {pred?.p_home != null && pred.p_draw != null && pred.p_away != null ? (
          <>
            <div className="probbar" aria-hidden>
              <span className="h" style={{ width: `${pred.p_home * 100}%` }} />
              <span className="d" style={{ width: `${pred.p_draw * 100}%` }} />
              <span className="a" style={{ width: `${pred.p_away * 100}%` }} />
            </div>
            <div className="problabels">
              <span>1 {pct(pred.p_home, 0)}</span>
              <span>X {pct(pred.p_draw, 0)}</span>
              <span>2 {pct(pred.p_away, 0)}</span>
            </div>
          </>
        ) : (
          <div className="nopick">Model probabilities appear once the prediction run completes.</div>
        )}
        {top ? (
          <div className="vpick">
            <div className="row between">
              <span className="sel">{selectionLabel(top.market, top.selection, top.line, f.home_team, f.away_team)}</span>
              <span className="edge">+{(top.edge * 100).toFixed(1)}%</span>
            </div>
            <div className="meta">
              <span>{MARKET_LABEL[top.market] ?? top.market}</span>
              <span>Best <strong className="num" style={{ color: '#fff' }}>{odds(top.best_odds)}</strong>{top.bookmaker ? ` · ${top.bookmaker}` : ''}</span>
              <ConfidencePill c={top.confidence} />
            </div>
            {picks.length > 1 && <span className="tiny muted">+{picks.length - 1} more value pick{picks.length > 2 ? 's' : ''}</span>}
          </div>
        ) : pred ? (
          <div className="nopick">No value found at current prices.</div>
        ) : null}
      </Link>
    </TiltCard>
  )
}
