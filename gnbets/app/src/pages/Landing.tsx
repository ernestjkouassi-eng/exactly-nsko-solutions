import { lazy, Suspense, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { m as motion } from 'framer-motion'
import { TiltCard } from '../components/Tilt'
import { IconBall, IconBrain, IconChart, IconScale, IconShield, IconTicket } from '../components/Icons'
import { useReducedMotion } from '../lib/motion'
import { useAuth } from '../lib/auth'
import { BEGAMBLEAWARE_URL } from '../config'

const Hero3D = lazy(() => import('../components/Hero3D'))

function webglOK() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

function useIdleMount() {
  const [go, setGo] = useState(false)
  useEffect(() => {
    if (!webglOK()) return
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(() => setGo(true), { timeout: 900 })
      return () => (window as Window & { cancelIdleCallback?: (n: number) => void }).cancelIdleCallback?.(id)
    }
    const t = setTimeout(() => setGo(true), 300)
    return () => clearTimeout(t)
  }, [])
  return go
}

const FEATURES = [
  { icon: IconBrain, title: 'A model, not a hunch', text: 'A Dixon-Coles goals model adjusted for form, expected goals (xG), injuries and suspensions, rest days, home advantage and more.' },
  { icon: IconScale, title: 'Model vs market', text: 'We compare our probabilities with the bookmakers’ prices. When our number is higher than the price implies, that’s a potential value bet.' },
  { icon: IconTicket, title: 'Track every bet', text: 'Log the bets you choose to place, settle them, and see your profit, ROI and closing-line value over time.' },
  { icon: IconShield, title: 'Discipline built in', text: 'Suggested stakes from your bankroll, daily and weekly loss limits, and self-exclusion when you need a break.' },
]

export default function Landing() {
  const reduced = useReducedMotion()
  const go = useIdleMount()
  const { session } = useAuth()
  const fade = (d = 0) => (reduced ? {} : { initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.7, delay: d, ease: [0.16, 1, 0.3, 1] as const } })
  return (
    <>
      <section className="hero" aria-label="Introduction">
        <div className="hero-fallback" aria-hidden />
        <div className="hero-canvas">
          {go && (
            <Suspense fallback={null}>
              <Hero3D reduced={reduced} />
            </Suspense>
          )}
        </div>
        <div className="hero-shade" aria-hidden />
        <div className="pub-wrap" style={{ width: '100%' }}>
          <div className="hero-copy">
            <motion.div className="kicker" {...fade(0)}>Football match analysis · 18+</motion.div>
            <motion.h1 style={{ marginTop: 14 }} {...fade(0.05)}>
              Find the value. <em>Bet with discipline.</em>
            </motion.h1>
            <motion.p className="lede" {...fade(0.12)}>
              GN BETS models every fixture, compares the probabilities with the bookmakers’ odds and highlights where the price looks too generous. Analysis only: you review the picks and place your own bets.
            </motion.p>
            <motion.div className="hero-cta" {...fade(0.2)}>
              {session ? (
                <Link to="/app" className="btn btn-primary btn-lg">Open your dashboard</Link>
              ) : (
                <>
                  <Link to="/signup" className="btn btn-primary btn-lg">Create account</Link>
                  <Link to="/login" className="btn btn-lg">Log in</Link>
                </>
              )}
            </motion.div>
            <motion.div className="hero-note" {...fade(0.28)}>
              <span className="badge18" aria-hidden>18+</span>
              <span>For adults 18 and over in the UK. No guarantees: betting involves risk.</span>
            </motion.div>
          </div>
        </div>
      </section>

      <section className="pub-wrap section" aria-labelledby="what">
        <div className="kicker">What it does</div>
        <h2 id="what" style={{ marginTop: 10, maxWidth: 680 }}>Clear numbers for every match, so you decide with your eyes open.</h2>
        <div className="grid g4 features" style={{ marginTop: 26, perspective: 1200 }}>
          {FEATURES.map((f) => (
            <TiltCard key={f.title} className="feature">
              <div className="ic"><f.icon /></div>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </TiltCard>
          ))}
        </div>
      </section>

      <section className="pub-wrap section" aria-labelledby="how" style={{ marginTop: 64 }}>
        <div className="grid g2" style={{ alignItems: 'start', gap: 28 }}>
          <div>
            <div className="kicker">How the model works</div>
            <h2 id="how" style={{ marginTop: 10 }}>From raw data to a fair price</h2>
            <p className="muted" style={{ marginTop: 12, maxWidth: '52ch' }}>
              Bookmakers build a margin into every price. We estimate the true chances independently, then look for the gaps. Every pick shows its reasons, so nothing is a black box.
            </p>
          </div>
          <div className="glass pad-lg">
            <ol className="steps" style={{ margin: 0, padding: 0 }}>
              <li><div><strong>Goals model.</strong> <span className="muted">A Dixon-Coles model estimates each team’s attack and defence strength and the chance of every scoreline.</span></div></li>
              <li><div><strong>Adjustments.</strong> <span className="muted">Recent form, expected goals (xG), finishing luck, Elo strength, head-to-head, injuries and suspensions, and rest days. Confirmed line-ups raise confidence.</span></div></li>
              <li><div><strong>Market comparison.</strong> <span className="muted">Our probabilities against the best available odds for 1X2, over/under 2.5, both teams to score and corners.</span></div></li>
              <li><div><strong>Value and staking.</strong> <span className="muted">Where the edge is big enough we flag it, with a confidence level and a suggested stake sized to your bankroll.</span></div></li>
            </ol>
          </div>
        </div>
      </section>

      <section className="pub-wrap section" style={{ marginTop: 64, marginBottom: 72 }}>
        <TiltCard className="pad-lg" max={4}>
          <div className="grid g2" style={{ alignItems: 'center', gap: 24 }}>
            <div className="stack">
              <div className="row" style={{ gap: 12 }}>
                <span className="feature" style={{ padding: 0 }}><span className="ic"><IconBall /></span></span>
                <h2>Analysis only. You place your own bets.</h2>
              </div>
              <p className="muted">
                GN BETS never connects to, logs into or places bets with any bookmaker. Probabilities are estimates and losing runs happen, even with an edge. Only bet what you can afford to lose. Need support? Visit{' '}
                <a href={BEGAMBLEAWARE_URL} target="_blank" rel="noopener noreferrer">BeGambleAware.org</a>.
              </p>
            </div>
            <div className="row wrap" style={{ justifyContent: 'flex-end', gap: 12 }}>
              {!session && <Link to="/signup" className="btn btn-primary btn-lg">Create account</Link>}
              <Link to="/responsible-gambling" className="btn btn-lg"><IconChart width={18} height={18} /> Responsible gambling</Link>
            </div>
          </div>
        </TiltCard>
      </section>
    </>
  )
}
