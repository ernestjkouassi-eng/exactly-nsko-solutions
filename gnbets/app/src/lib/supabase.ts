import { createClient, type SupportedStorage } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from '../config'

/** localStorage key that records the "Remember me" choice. '1' = persistent, '0' = this tab only. */
export const REMEMBER_KEY = 'gnbets.remember'
/** User preference for the default state of the Remember me checkbox. */
export const REMEMBER_DEFAULT_KEY = 'gnbets.rememberDefault'
const AUTH_STORAGE_KEY = 'gnbets-auth'

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn()
  } catch {
    return fallback
  }
}

export function getRemember(): boolean {
  return safe(() => localStorage.getItem(REMEMBER_KEY), null) !== '0'
}

export function getRememberDefault(): boolean {
  return safe(() => localStorage.getItem(REMEMBER_DEFAULT_KEY), null) !== '0'
}

export function setRememberDefault(v: boolean) {
  safe(() => localStorage.setItem(REMEMBER_DEFAULT_KEY, v ? '1' : '0'), undefined)
}

/**
 * Switch where the session lives. Call BEFORE signInWithPassword so the new
 * session is written to the right place. Clears the session from the other store.
 */
export function setRemember(v: boolean) {
  safe(() => {
    localStorage.setItem(REMEMBER_KEY, v ? '1' : '0')
    const other = v ? sessionStorage : localStorage
    for (const k of Object.keys(other)) if (k.startsWith(AUTH_STORAGE_KEY)) other.removeItem(k)
  }, undefined)
}

/** Storage adapter: localStorage when "Remember me" is on, sessionStorage otherwise. */
const switchingStorage: SupportedStorage = {
  getItem(key) {
    return safe(() => (getRemember() ? localStorage : sessionStorage).getItem(key), null)
  },
  setItem(key, value) {
    safe(() => (getRemember() ? localStorage : sessionStorage).setItem(key, value), undefined)
  },
  removeItem(key) {
    safe(() => {
      localStorage.removeItem(key)
      sessionStorage.removeItem(key)
    }, undefined)
  },
}

/** Captured before the client parses (and clears) the URL hash. */
export const initialAuthHash: string = typeof window !== 'undefined' ? window.location.hash : ''
export const arrivedFromRecovery = /type=recovery/.test(initialAuthHash)

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: switchingStorage,
    storageKey: AUTH_STORAGE_KEY,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'implicit',
  },
})
