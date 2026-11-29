import { AnimatePresence, m as motion } from 'framer-motion'
import { Link, NavLink, useLocation, useOutlet } from 'react-router-dom'
import { Suspense } from 'react'
import { Logo } from './Logo'
import { Footer } from './Footer'
import { CookieNotice } from './CookieNotice'
import { IconChart, IconHome, IconLogout, IconSettings, IconShield, IconTicket, IconWallet } from './Icons'
import { useAuth } from '../lib/auth'
import { useReducedMotion } from '../lib/motion'
import { Skeleton } from './UI'

/** Animates between routes. Captures the outlet so the exiting page keeps its own content. */
export function PageTransition() {
  const loc = useLocation()
  const outlet = useOutlet()
  const reduced = useReducedMotion()
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={loc.pathname}
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14, filter: 'blur(4px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8, filter: 'blur(2px)' }}
        transition={{ duration: reduced ? 0.1 : 0.28, ease: [0.16, 1, 0.3, 1] }}
      >
        {outlet}
      </motion.div>
    </AnimatePresence>
  )
}

export function PageFallback() {
  return (
    <div style={{ display: 'grid', gap: 16 }} aria-busy="true">
      <Skeleton h={34} w="45%" />
      <Skeleton h={16} w="30%" />
      <div className="grid g4" style={{ marginTop: 12 }}>
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} h={96} r={18} />)}
      </div>
      <Skeleton h={220} r={18} />
    </div>
  )
}

export function PublicLayout() {
  const { session } = useAuth()
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="pubnav">
        <Link to="/" aria-label="GN BETS home" style={{ textDecoration: 'none' }}>
          <Logo size={28} />
        </Link>
        <nav className="row" aria-label="Account">
          {session ? (
            <Link className="btn btn-primary btn-sm" to="/app">Open dashboard</Link>
          ) : (
            <>
              <Link className="btn btn-ghost btn-sm" to="/login">Log in</Link>
              <Link className="btn btn-primary btn-sm" to="/signup">Create account</Link>
            </>
          )}
        </nav>
      </header>
      <main id="main">
        <Suspense fallback={<div className="pub-wrap" style={{ paddingTop: 40 }}><PageFallback /></div>}>
          <PageTransition />
        </Suspense>
      </main>
      <Footer />
      <CookieNotice />
    </>
  )
}

const NAV = [
  { to: '/app', label: 'Dashboard', short: 'Today', icon: IconHome, end: true },
  { to: '/app/bets', label: 'Bet tracker', short: 'Bets', icon: IconTicket },
  { to: '/app/bankroll', label: 'Bankroll', short: 'Bankroll', icon: IconWallet },
  { to: '/app/settings', label: 'Settings', short: 'Profile', icon: IconSettings },
]

export function AppShell() {
  const { profile, signOut, sample } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const items = isAdmin ? [...NAV, { to: '/admin', label: 'Admin', short: 'Admin', icon: IconShield, end: false }] : NAV
  const initial = (profile?.name || profile?.email || '?').trim()[0]?.toUpperCase()
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <aside className="sidebar" aria-label="Main navigation">
        <Link to="/app" style={{ textDecoration: 'none', padding: '0 4px' }} aria-label="GN BETS dashboard">
          <Logo size={30} />
        </Link>
        <nav className="nav">
          {items.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}>
              <n.icon /> {n.label}
            </NavLink>
          ))}
        </nav>
        {sample && <span className="pill pill-amber" style={{ alignSelf: 'start' }}>Dev sample data</span>}
        <div className="me">
          <span className="avatar" aria-hidden>{initial}</span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{profile?.name || 'Member'}</div>
            <div className="tiny muted" style={{ textTransform: 'capitalize' }}>{profile?.plan ?? ''} plan</div>
          </div>
          <button className="icon-btn" onClick={() => void signOut()} aria-label="Log out" title="Log out">
            <IconLogout width={18} height={18} />
          </button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <Link to="/app" style={{ textDecoration: 'none' }} aria-label="GN BETS dashboard">
            <Logo size={26} />
          </Link>
          <div className="row">
            {sample && <span className="pill pill-amber">Sample</span>}
            {isAdmin && (
              <Link to="/admin" className="icon-btn" aria-label="Admin"><IconChart width={18} height={18} /></Link>
            )}
            <button className="icon-btn" onClick={() => void signOut()} aria-label="Log out"><IconLogout width={18} height={18} /></button>
          </div>
        </header>
        <main id="main" className="content">
          <Suspense fallback={<PageFallback />}>
            <PageTransition />
          </Suspense>
        </main>
        <Footer inApp />
      </div>
      <nav className="tabbar" aria-label="Main navigation">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}>
            <n.icon /> <span>{n.short}</span>
          </NavLink>
        ))}
      </nav>
      <CookieNotice inApp />
    </div>
  )
}
