import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { useNavigate } from 'react-router-dom'
import { supabase } from './supabase'
import { api, type ProfilePatch, type SampleMode } from './api'
import type { Profile } from './types'
import { useToast } from './toast'

interface AuthState {
  ready: boolean
  session: Session | null
  user: User | null
  profile: Profile | null
  profileLoading: boolean
  sample: SampleMode
  disabledNotice: boolean
  clearDisabledNotice: () => void
  refreshProfile: () => Promise<void>
  updateProfile: (patch: ProfilePatch) => Promise<Profile>
  setProfile: (p: Profile) => void
  signOut: (scope?: 'local' | 'global') => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function isSelfExcluded(p: Profile | null, now = Date.now()) {
  return !!p?.self_excluded_until && new Date(p.self_excluded_until).getTime() > now
}

/** Mirrors gn_has_access() on the server, for UI decisions only. The database is the real gate. */
export function clientHasAccess(p: Profile | null) {
  if (!p) return false
  if (p.role === 'admin') return true
  return (
    p.status === 'active' &&
    !!p.age_confirmed_18 &&
    !isSelfExcluded(p) &&
    (['founder', 'pro', 'elite'] as string[]).includes(p.plan)
  )
}

export function AuthProvider({ children, sample }: { children: ReactNode; sample: SampleMode }) {
  const toast = useToast()
  const navigate = useNavigate()
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [disabledNotice, setDisabledNotice] = useState(false)
  const uidRef = useRef<string | null>(null)

  const loadProfile = useCallback(
    async (uid: string | null) => {
      if (!uid) {
        setProfile(null)
        return
      }
      setProfileLoading(true)
      try {
        let p = await api().getProfile(uid)
        if (!p) {
          // The sign-up trigger may still be finishing; give it a moment.
          await new Promise((r) => setTimeout(r, 900))
          p = await api().getProfile(uid)
        }
        if (uidRef.current === uid) setProfile(p)
      } catch (e) {
        toast.error(e, 'We couldn’t load your profile.')
      } finally {
        if (uidRef.current === uid) setProfileLoading(false)
      }
    },
    [toast],
  )

  useEffect(() => {
    if (sample) {
      const fake = {
        access_token: 'sample',
        token_type: 'bearer',
        expires_in: 3600,
        refresh_token: 'sample',
        user: { id: 'sample-user', email: 'demo@example.com', app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: new Date().toISOString() },
      } as unknown as Session
      uidRef.current = fake.user.id
      setSession(fake)
      void loadProfile(fake.user.id).then(() => setReady(true))
      return
    }
    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      const s = data.session
      uidRef.current = s?.user.id ?? null
      setSession(s)
      void loadProfile(s?.user.id ?? null).finally(() => mounted && setReady(true))
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (!mounted) return
      if (event === 'PASSWORD_RECOVERY') navigate('/reset', { replace: true })
      const uid = s?.user.id ?? null
      setSession(s)
      if (uid !== uidRef.current) {
        uidRef.current = uid
        setProfile(null)
        if (uid) setProfileLoading(true)
        // Defer so we don't call Supabase inside the auth callback.
        setTimeout(() => void loadProfile(uid), 0)
      }
    })
    return () => {
      mounted = false
      sub.subscription.unsubscribe()
    }
  }, [sample, loadProfile, navigate])

  // Disabled accounts are shown a notice and signed out.
  useEffect(() => {
    if (profile?.status === 'disabled' && !sample) {
      setDisabledNotice(true)
      void supabase.auth.signOut({ scope: 'local' }).then(() => {
        setProfile(null)
        navigate('/disabled', { replace: true })
      })
    }
  }, [profile, sample, navigate])

  const signOut = useCallback(
    async (scope: 'local' | 'global' = 'local') => {
      if (sample) {
        toast.show('Sample mode: sign-out is simulated.')
        return
      }
      const { error } = await supabase.auth.signOut({ scope })
      if (error) toast.error(error)
      uidRef.current = null
      setSession(null)
      setProfile(null)
      navigate('/login', { replace: true })
    },
    [sample, toast, navigate],
  )

  const value = useMemo<AuthState>(
    () => ({
      ready,
      session,
      user: session?.user ?? null,
      profile,
      profileLoading,
      sample,
      disabledNotice,
      clearDisabledNotice: () => setDisabledNotice(false),
      refreshProfile: () => loadProfile(session?.user.id ?? null),
      updateProfile: async (patch) => {
        if (!session) throw new Error('Not signed in')
        const p = await api().updateProfile(session.user.id, patch)
        setProfile(p)
        return p
      },
      setProfile,
      signOut,
    }),
    [ready, session, profile, profileLoading, sample, disabledNotice, loadProfile, signOut],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('AuthProvider missing')
  return c
}
