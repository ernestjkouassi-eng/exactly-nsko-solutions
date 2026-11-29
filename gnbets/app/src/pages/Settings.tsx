import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { supabase, getRememberDefault, setRememberDefault } from '../lib/supabase'
import { Switch } from '../components/UI'
import { longDate } from '../lib/format'

export default function Settings() {
  const { profile, user, updateProfile, signOut, sample } = useAuth()
  const toast = useToast()
  const [name, setName] = useState(profile?.name ?? '')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [remember, setRem] = useState(getRememberDefault)
  useEffect(() => setName(profile?.name ?? ''), [profile?.name])

  const saveName = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setBusy('name')
    try {
      await updateProfile({ name: name.trim() })
      toast.success('Name saved.')
    } catch (err) {
      toast.error(err)
    } finally {
      setBusy(null)
    }
  }
  const changePw = async (e: FormEvent) => {
    e.preventDefault()
    if (pw.length < 10) return toast.show('Your new password needs at least 10 characters.', 'error')
    if (pw !== pw2) return toast.show('The two passwords don’t match.', 'error')
    if (sample) return toast.show('Sample mode: password change is simulated.')
    setBusy('pw')
    try {
      const { error } = await supabase.auth.updateUser({ password: pw })
      if (error) throw error
      setPw('')
      setPw2('')
      toast.success('Password changed.')
    } catch (err) {
      toast.error(err)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">Settings</div>
          <h1>Profile & security</h1>
        </div>
      </div>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="stack">
          <form className="glass pad stack" onSubmit={saveName}>
            <h3>Profile</h3>
            <div className="field"><label htmlFor="s-name">Name</label><input id="s-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" /></div>
            <div className="field"><label htmlFor="s-email">Email</label><input id="s-email" className="input" value={profile?.email ?? user?.email ?? ''} readOnly aria-describedby="s-email-h" /><span id="s-email-h" className="hint">To change your email, contact hello@nskosolutions.co.uk.</span></div>
            <div className="row wrap small muted">
              <span className="pill" style={{ textTransform: 'capitalize' }}>{profile?.plan} plan</span>
              {profile?.role === 'admin' && <span className="pill pill-high">Admin</span>}
              <span>Member since {longDate(profile?.created_at).split(',').slice(0, 2).join(',')}</span>
            </div>
            <button className="btn btn-primary" disabled={busy === 'name' || !name.trim() || name.trim() === profile?.name}>{busy === 'name' ? 'Saving…' : 'Save'}</button>
          </form>
          <div className="glass pad stack">
            <h3>Sign-in preferences</h3>
            <div className="row between">
              <div>
                <div style={{ fontWeight: 600 }}>Remember me by default</div>
                <div className="hint">Pre-ticks “Remember me” on the log-in page on this device.</div>
              </div>
              <Switch checked={remember} label="Remember me by default" onChange={(v) => { setRem(v); setRememberDefault(v); toast.success('Preference saved on this device.') }} />
            </div>
          </div>
        </div>
        <div className="stack">
          <form className="glass pad stack" onSubmit={changePw}>
            <h3>Change password</h3>
            <div className="field"><label htmlFor="s-pw">New password</label><input id="s-pw" className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /><span className="hint">At least 10 characters.</span></div>
            <div className="field"><label htmlFor="s-pw2">Confirm new password</label><input id="s-pw2" className="input" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></div>
            <button className="btn" disabled={busy === 'pw' || pw.length < 10 || pw !== pw2}>{busy === 'pw' ? 'Saving…' : 'Change password'}</button>
          </form>
          <div className="glass pad stack">
            <h3>Sessions</h3>
            <p className="small muted">Signed in on a shared or lost device? Sign out of GN BETS everywhere. You’ll need to log in again on every device.</p>
            <div className="row wrap">
              <button className="btn" onClick={() => void signOut('local')}>Log out</button>
              <button className="btn btn-danger" onClick={() => void signOut('global')}>Sign out everywhere</button>
            </div>
          </div>
          <div className="glass pad stack">
            <h3>Responsible gambling</h3>
            <p className="small muted">Set loss limits or take a break from the <Link to="/app/bankroll">Bankroll</Link> page.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
