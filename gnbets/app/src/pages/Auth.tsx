import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, getRememberDefault, setRemember, arrivedFromRecovery, initialAuthHash } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { friendlyError, useToast } from '../lib/toast'
import { CONFIRM_REDIRECT, RESET_REDIRECT } from '../config'

function AuthCard({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="auth-wrap">
      <div className="glass pad-lg auth-card">
        <h1>{title}</h1>
        {sub && <p className="muted" style={{ marginTop: 8 }}>{sub}</p>}
        {children}
      </div>
    </div>
  )
}

function Password({ id, label, value, onChange, autoComplete, describedBy }: { id: string; label: string; value: string; onChange: (v: string) => void; autoComplete: string; describedBy?: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="pw-wrap">
        <input id={id} className="input" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} required aria-describedby={describedBy} />
        <button type="button" className="pw-toggle" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
    </div>
  )
}

export function passwordScore(pw: string) {
  let s = 0
  if (pw.length >= 10) s++
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++
  if (/\d/.test(pw)) s++
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 16) s++
  if (pw.length < 10) s = Math.min(s, 1)
  return s
}

function Strength({ pw }: { pw: string }) {
  const s = passwordScore(pw)
  const colors = ['#FF2E3E', '#FF2E3E', '#FFB547', '#2BD47D', '#2BD47D']
  const words = ['Too short', 'Weak', 'Okay', 'Strong', 'Very strong']
  const hint = pw.length < 10 ? `At least 10 characters (${pw.length}/10).` : s < 3 ? 'Add capitals, numbers or symbols to make it stronger.' : 'Nice. That’s a strong password.'
  return (
    <div id="pw-hint" aria-live="polite">
      <div className="strength" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} style={{ background: pw && i < Math.max(1, s) ? colors[s] : undefined }} />
        ))}
      </div>
      <div className="hint" style={{ marginTop: 6 }}>
        {pw ? <strong style={{ color: colors[s] }}>{words[s]}. </strong> : null}
        {hint}
      </div>
    </div>
  )
}

export function SignUp() {
  const { session } = useAuth()
  const toast = useToast()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [adult, setAdult] = useState(false)
  const [terms, setTerms] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  if (session && !sent) return <Navigate to="/app" replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErr(null)
    if (pw.length < 10) return setErr('Your password needs at least 10 characters.')
    if (pw !== pw2) return setErr('The two passwords don’t match.')
    if (!adult) return setErr('You must be 18 or over to use GN BETS.')
    if (!terms) return setErr('Please accept the Terms and Privacy Policy.')
    setBusy(true)
    try {
      setRemember(true)
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: pw,
        options: { data: { app: 'gnbets', name: name.trim(), age_confirmed_18: true }, emailRedirectTo: CONFIRM_REDIRECT },
      })
      if (error) throw error
      if (!data.session) setSent(true)
      else toast.success('Account created. Welcome to GN BETS.')
    } catch (e2) {
      setErr(friendlyError(e2))
    } finally {
      setBusy(false)
    }
  }

  if (sent)
    return (
      <AuthCard title="Check your email to confirm your account" sub={<>We’ve sent a confirmation link to <strong style={{ color: '#fff' }}>{email}</strong>. Open it on this device to finish setting up GN BETS.</>}>
        <div className="stack" style={{ marginTop: 22 }}>
          <p className="hint">Can’t see it? Check your spam or promotions folder. The link expires after 24 hours.</p>
          <Link to="/login" className="btn btn-block">Back to log in</Link>
        </div>
      </AuthCard>
    )

  return (
    <AuthCard title="Create your account" sub="Free to join for founding members. 18+ only.">
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="su-name">Name</label>
          <input id="su-name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} />
        </div>
        <div className="field">
          <label htmlFor="su-email">Email</label>
          <input id="su-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" required />
        </div>
        <div className="stack-sm">
          <Password id="su-pw" label="Password" value={pw} onChange={setPw} autoComplete="new-password" describedBy="pw-hint" />
          <Strength pw={pw} />
        </div>
        <Password id="su-pw2" label="Confirm password" value={pw2} onChange={setPw2} autoComplete="new-password" />
        {pw2 && pw !== pw2 && <div className="err">Passwords don’t match yet.</div>}
        <label className="check">
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} required />
          <span>I am 18 or over.</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} required />
          <span>
            I agree to the <Link to="/terms" target="_blank">Terms</Link> and have read the <Link to="/privacy" target="_blank">Privacy Policy</Link>.
          </span>
        </label>
        {err && <div className="notice danger" role="alert">{err}</div>}
        <button className="btn btn-primary btn-lg btn-block" disabled={busy || !name.trim() || !email.trim() || pw.length < 10 || pw !== pw2 || !adult || !terms}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>
        <p className="small muted" style={{ textAlign: 'center' }}>
          Already a member? <Link to="/login">Log in</Link>
        </p>
      </form>
    </AuthCard>
  )
}

const THROTTLE_KEY = 'gnbets.loginThrottle'
const MAX_FAILS = 5
const COOLDOWN_MS = 60_000

function readThrottle(): { fails: number; until: number } {
  try {
    const v = JSON.parse(localStorage.getItem(THROTTLE_KEY) || '{}')
    return { fails: Number(v.fails) || 0, until: Number(v.until) || 0 }
  } catch {
    return { fails: 0, until: 0 }
  }
}
function writeThrottle(v: { fails: number; until: number }) {
  try { localStorage.setItem(THROTTLE_KEY, JSON.stringify(v)) } catch { /* ignore */ }
}

export function Login() {
  const { session, ready } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [remember, setRem] = useState(getRememberDefault)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [thr, setThr] = useState(readThrottle)
  const [now, setNow] = useState(Date.now())
  const left = Math.max(0, Math.ceil((thr.until - now) / 1000))

  useEffect(() => {
    if (thr.until <= Date.now()) return
    const t = setInterval(() => {
      const n = Date.now()
      setNow(n)
      if (n >= thr.until) {
        const reset = { fails: 0, until: 0 }
        writeThrottle(reset)
        setThr(reset)
        setErr(null)
      }
    }, 250)
    return () => clearInterval(t)
  }, [thr.until])

  const next = useMemo(() => {
    const n = params.get('next')
    return n && n.startsWith('/') && !n.startsWith('//') ? n : '/app'
  }, [params])

  if (ready && session) return <Navigate to={next} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (left > 0) return
    setErr(null)
    setBusy(true)
    try {
      setRemember(remember)
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw })
      if (error) throw error
      writeThrottle({ fails: 0, until: 0 })
      navigate(next, { replace: true })
    } catch (e2) {
      const msg = friendlyError(e2)
      const isCred = /match|credentials/i.test(msg)
      if (isCred || /invalid/i.test(String((e2 as { message?: string })?.message))) {
        const fails = thr.fails + 1
        const v = fails >= MAX_FAILS ? { fails, until: Date.now() + COOLDOWN_MS } : { fails, until: 0 }
        writeThrottle(v)
        setThr(v)
        setNow(Date.now())
        setErr(fails >= MAX_FAILS ? 'Too many failed attempts.' : `${msg} ${MAX_FAILS - fails} attempt${MAX_FAILS - fails === 1 ? '' : 's'} left before a short pause.`)
      } else setErr(msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard title="Welcome back" sub={params.get('confirmed') ? 'Email confirmed. Log in to get started.' : 'Log in to see today’s analysis.'}>
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="li-email">Email</label>
          <input id="li-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" required />
        </div>
        <Password id="li-pw" label="Password" value={pw} onChange={setPw} autoComplete="current-password" />
        <div className="row between wrap">
          <label className="check" style={{ alignItems: 'center' }}>
            <input type="checkbox" checked={remember} onChange={(e) => setRem(e.target.checked)} />
            <span>Remember me</span>
          </label>
          <Link to="/forgot" className="small">Forgot password?</Link>
        </div>
        {!remember && <p className="hint" style={{ marginTop: -6 }}>You’ll be signed out when you close this tab.</p>}
        {left > 0 ? (
          <div className="notice warn" role="alert">
            Too many failed attempts. For your security, please wait <strong className="num">{left}s</strong> before trying again.
          </div>
        ) : (
          err && <div className="notice danger" role="alert">{err}</div>
        )}
        <button className="btn btn-primary btn-lg btn-block" disabled={busy || left > 0 || !email.trim() || !pw}>
          {left > 0 ? `Try again in ${left}s` : busy ? 'Logging in…' : 'Log in'}
        </button>
        <p className="small muted" style={{ textAlign: 'center' }}>
          New to GN BETS? <Link to="/signup">Create an account</Link>
        </p>
      </form>
    </AuthCard>
  )
}

export function Forgot() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: RESET_REDIRECT })
      if (error) throw error
      setDone(true)
    } catch (e2) {
      setErr(friendlyError(e2))
    } finally {
      setBusy(false)
    }
  }
  if (done)
    return (
      <AuthCard title="Check your email" sub={<>If an account exists for <strong style={{ color: '#fff' }}>{email}</strong>, we’ve sent a link to reset your password.</>}>
        <Link to="/login" className="btn btn-block" style={{ marginTop: 22 }}>Back to log in</Link>
      </AuthCard>
    )
  return (
    <AuthCard title="Reset your password" sub="Enter your email and we’ll send you a reset link.">
      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="fp-email">Email</label>
          <input id="fp-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </div>
        {err && <div className="notice danger" role="alert">{err}</div>}
        <button className="btn btn-primary btn-lg btn-block" disabled={busy || !email.trim()}>{busy ? 'Sending…' : 'Send reset link'}</button>
        <p className="small muted" style={{ textAlign: 'center' }}><Link to="/login">Back to log in</Link></p>
      </form>
    </AuthCard>
  )
}

export function Reset() {
  const { session, ready } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [recovery, setRecovery] = useState(arrivedFromRecovery)
  const linkError = useMemo(() => {
    const h = new URLSearchParams(initialAuthHash.replace(/^#/, ''))
    return h.get('error_description') || (h.get('error') ? 'This reset link is invalid or has expired.' : null)
  }, [])

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((ev) => {
      if (ev === 'PASSWORD_RECOVERY') setRecovery(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErr(null)
    if (pw.length < 10) return setErr('Your password needs at least 10 characters.')
    if (pw !== pw2) return setErr('The two passwords don’t match.')
    setBusy(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: pw })
      if (error) throw error
      toast.success('Password updated. You’re signed in.')
      navigate('/app', { replace: true })
    } catch (e2) {
      setErr(friendlyError(e2))
    } finally {
      setBusy(false)
    }
  }

  if (linkError && !session)
    return (
      <AuthCard title="Link expired" sub={linkError.replace(/\+/g, ' ')}>
        <Link to="/forgot" className="btn btn-primary btn-block" style={{ marginTop: 22 }}>Send a new link</Link>
      </AuthCard>
    )
  if (!ready) return <AuthCard title="Checking your link…"><div className="skel" style={{ height: 46, marginTop: 22 }} /></AuthCard>
  if (!session)
    return (
      <AuthCard title="Open the link from your email" sub="To choose a new password, use the reset link we emailed you. Links expire after an hour.">
        <Link to="/forgot" className="btn btn-block" style={{ marginTop: 22 }}>Send a new link</Link>
      </AuthCard>
    )
  return (
    <AuthCard title="Choose a new password" sub={recovery ? 'Your reset link worked. Set a new password below.' : 'Set a new password for your account.'}>
      <form onSubmit={submit} noValidate>
        <div className="stack-sm">
          <Password id="rp-pw" label="New password" value={pw} onChange={setPw} autoComplete="new-password" describedBy="pw-hint" />
          <Strength pw={pw} />
        </div>
        <Password id="rp-pw2" label="Confirm new password" value={pw2} onChange={setPw2} autoComplete="new-password" />
        {err && <div className="notice danger" role="alert">{err}</div>}
        <button className="btn btn-primary btn-lg btn-block" disabled={busy || pw.length < 10 || pw !== pw2}>{busy ? 'Saving…' : 'Update password'}</button>
      </form>
    </AuthCard>
  )
}
