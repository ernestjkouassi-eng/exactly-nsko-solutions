import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { BILLING_ENABLED, startCheckout, type PaidPlan } from '../billing'
import { useToast } from '../lib/toast'
import { TiltCard } from '../components/Tilt'

const PLANS: { id: 'founder' | PaidPlan; name: string; blurb: string; features: string[] }[] = [
  { id: 'founder', name: 'Founder', blurb: 'For our first members, while we launch.', features: ['Daily fixtures and model probabilities', 'Value picks with reasons', 'Bet tracker and CSV export', 'Bankroll tools, limits and breaks'] },
  { id: 'pro', name: 'Pro', blurb: 'More leagues and markets.', features: ['Everything in Founder', 'Extra leagues', 'Corners and more markets', 'Price-move alerts'] },
  { id: 'elite', name: 'Elite', blurb: 'For the most serious analysts.', features: ['Everything in Pro', 'Full model factor breakdowns', 'Backtest reports', 'Priority support'] },
]

export default function Plans() {
  const { profile } = useAuth()
  const toast = useToast()
  const current = profile?.plan ?? null
  return (
    <div className="pub-wrap" style={{ padding: '48px 0 72px' }}>
      <div className="pub-wrap" style={{ padding: 0 }}>
        <div className="kicker">Plans</div>
        <h1 style={{ marginTop: 10 }}>Simple plans, no hard sell</h1>
        <p className="muted" style={{ marginTop: 10, maxWidth: '60ch' }}>GN BETS is analysis only. No plan guarantees profit, and you can cancel any time once paid plans launch.</p>
        <div className="grid g3" style={{ marginTop: 30 }}>
          {PLANS.map((p) => {
            const isCurrent = current === p.id || (!current && p.id === 'founder')
            return (
              <TiltCard key={p.id} className={`plan ${isCurrent ? 'current' : ''}`}>
                <div className="row between"><h2>{p.name}</h2>{isCurrent ? <span className="pill pill-high">Current</span> : <span className="pill">Coming soon</span>}</div>
                <p className="muted">{p.blurb}</p>
                <ul>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
                {p.id === 'founder' ? (
                  profile ? <Link to="/app" className="btn">Go to dashboard</Link> : <Link to="/signup" className="btn btn-primary">Join as a founder</Link>
                ) : (
                  <button className="btn" disabled={!BILLING_ENABLED} onClick={() => startCheckout(p.id as PaidPlan).catch((e) => toast.error(e))}>
                    {BILLING_ENABLED ? `Choose ${p.name}` : 'Coming soon'}
                  </button>
                )}
              </TiltCard>
            )
          })}
        </div>
      </div>
    </div>
  )
}
