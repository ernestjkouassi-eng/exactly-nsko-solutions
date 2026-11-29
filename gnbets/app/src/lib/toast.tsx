import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, m as motion } from 'framer-motion'

type Kind = 'error' | 'success' | 'info'
interface Toast {
  id: number
  kind: Kind
  text: string
}
interface ToastApi {
  show: (text: string, kind?: Kind) => void
  error: (e: unknown, fallback?: string) => void
  success: (text: string) => void
}

const Ctx = createContext<ToastApi | null>(null)

/** Turn Supabase / network errors into plain English. */
export function friendlyError(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const msg =
    typeof e === 'string'
      ? e
      : e && typeof e === 'object' && 'message' in e
        ? String((e as { message: unknown }).message)
        : ''
  if (!msg) return fallback
  const m = msg.toLowerCase()
  if (m.includes('self-exclusion cannot be shortened')) return 'A break can be extended but not shortened.'
  if (m.includes('invalid login credentials')) return 'That email and password don’t match. Check them and try again.'
  if (m.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox for the link.'
  if (m.includes('user already registered')) return 'An account with this email already exists. Try logging in instead.'
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many attempts. Please wait a minute and try again.'
  if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('load failed'))
    return 'We couldn’t reach the server. Check your connection and try again.'
  if (m.includes('jwt') && m.includes('expired')) return 'Your session has expired. Please log in again.'
  if (m.includes('row-level security') || m.includes('permission denied'))
    return 'You don’t have permission to do that.'
  if (m.includes('password should be') || m.includes('weak password')) return msg
  if (m.includes('new password should be different')) return 'Your new password must be different from the old one.'
  return msg.length < 160 ? msg : fallback
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const idRef = useRef(1)
  const show = useCallback((text: string, kind: Kind = 'info') => {
    const id = idRef.current++
    setItems((x) => [...x.filter((t) => t.text !== text), { id, kind, text }].slice(-4))
    window.setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), kind === 'error' ? 6500 : 4000)
  }, [])
  const api = useMemo<ToastApi>(
    () => ({
      show,
      error: (e, fb) => {
        if (import.meta.env.DEV) console.error(e)
        show(friendlyError(e, fb), 'error')
      },
      success: (t) => show(t, 'success'),
    }),
    [show],
  )
  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        <AnimatePresence initial={false}>
          {items.map((t) => (
            <motion.div
              key={t.id}
              className={`toast toast-${t.kind}`}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            >
              <span className="toast-dot" aria-hidden />
              <span>{t.text}</span>
              <button className="toast-x" aria-label="Dismiss" onClick={() => setItems((x) => x.filter((i) => i.id !== t.id))}>
                ×
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  )
}

export function useToast() {
  const c = useContext(Ctx)
  if (!c) throw new Error('ToastProvider missing')
  return c
}
