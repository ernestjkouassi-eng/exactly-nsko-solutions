import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useState, type FormEvent } from 'react'
import { isSelfExcluded, useAuth } from '../lib/auth'
import { api } from '../lib/api'
import { useToast } from '../lib/toast'
import { Logo } from './Logo'
import { BEGAMBLEAWARE_URL, GAMCARE_URL, GAMSTOP_URL, SUPPORT_EMAIL } from '../config'
import { longDate } from '../lib/format'
import { AppShell } from './Layouts'
import { Background } from './Background'

export function Splash() {
  return (
    <div className="center-screen" aria-busy="true" aria-label="Loading">
      <div style={{ display: 'grid', justifyItems: 'center', gap: 18 }}>
        <Logo size={40} />
        <div className="skel" style={{ width: 160, height: 4, borderRadius: 4 }} />
      </div>
    </div>
  )
}

export function RequireAuth() {
  const { ready, session, profile, profileLoading } = useAuth()
  const loc = useLocation()
  if (!ready || (session && profileLoading && !profile)) return <Splash />
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  if (!profile) return <CompleteProfile />
  if (profile.status === 'disabled') return <Splash />
  if (isSelfExcluded(profile)) return <TakingABreak until={profile.self_excluded_until as string} />
  return <AppShell />
}

export function RequireAdmin() {
  const { profile } = useAuth()
  if (profile?.role !== 'admin') return <Navigate to="/app" replace />
  return <Outlet />
}

function CompleteProfile() {
  const { user, setProfile, signOut } = useAuth()
  const toast = useToast()
  const [name, setName] = useState((user?.user_metadata?.name as string | undefined) ?? '')
  const [adult, setAdult] = useState(false)
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !adult || !name.trim()) return
    setBusy(true)
    try {
      const p = await api().createProfile({ id: user.id, name: name.trim(), email: user.email ?? '', age_confirmed_18: true })
      setProfile(p)
      toast.success('Welcome to GN BETS.')
    } catch (err) {
      toast.error(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="center-screen">
      <Background />
      <div className="glass pad-lg auth-card">
        <Logo size={30} />
        <h1 style={{ marginTop: 24 }}>Complete your GN BETS profile</h1>
        <p className="muted" style={{ marginTop: 8 }}>
          You’re signed in with your NSKO account{user?.email ? ` (${user.email})` : ''}. We just need a couple of details before you start.
        </p>
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="cp-name">Your name</label>
            <input id="cp-name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} />
          </div>
          <label className="check">
            <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} required />
            <span>I confirm I am 18 or over.</span>
          </label>
          <button className="btn btn-primary btn-lg btn-block" disabled={busy || !adult || !name.trim()}>
            {busy ? 'Saving…' : 'Continue'}
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={() => void signOut()}>
            Not you? Log out
          </button>
        </form>
      </div>
    </div>
  )
}

export function TakingABreak({ until }: { until: string }) {
  const { signOut } = useAuth()
  return (
    <div className="center-screen">
      <Background />
      <div className="glass pad-lg calm">
        <div className="orb" aria-hidden />
        <h1 style={{ fontSize: 32 }}>You’re taking a break until {longDate(until)}</h1>
        <p className="muted">
          Good call. While your break is on, GN BETS won’t show any picks or analysis, and your break can’t be shortened. It ends automatically on the date above.
        </p>
        <p className="muted">If gambling is worrying you, free and confidential help is available 24/7:</p>
        <div className="stack-sm" style={{ justifyItems: 'center' }}>
          <a href={BEGAMBLEAWARE_URL} target="_blank" rel="noopener noreferrer">BeGambleAware.org</a>
          <a href={GAMCARE_URL} target="_blank" rel="noopener noreferrer">GamCare.org.uk (National Gambling Helpline 0808 8020 133)</a>
          <a href={GAMSTOP_URL} target="_blank" rel="noopener noreferrer">GAMSTOP.co.uk (self-exclude from all UK gambling sites)</a>
        </div>
        <p className="tiny muted">Questions about your account: {SUPPORT_EMAIL}</p>
        <button className="btn" onClick={() => void signOut()}>Log out</button>
      </div>
    </div>
  )
}

export function AccountDisabled() {
  const { clearDisabledNotice } = useAuth()
  return (
    <div className="center-screen">
      <Background />
      <div className="glass pad-lg calm">
        <Logo size={34} />
        <h1 style={{ fontSize: 30, marginTop: 8 }}>Account disabled</h1>
        <p className="muted">
          This GN BETS account has been disabled and you’ve been signed out. If you think this is a mistake, please contact support at{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
        <a className="btn" href="/gnbets/" onClick={() => clearDisabledNotice()}>Back to home</a>
      </div>
    </div>
  )
}
