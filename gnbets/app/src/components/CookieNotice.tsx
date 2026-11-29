import { useState } from 'react'
import { Link } from 'react-router-dom'

const KEY = 'gnbets.cookieNotice'

/** Informational notice only: we use essential storage (the sign-in session), so no consent wall. */
export function CookieNotice({ inApp = false }: { inApp?: boolean }) {
  const [seen, setSeen] = useState(() => {
    try { return localStorage.getItem(KEY) === '1' } catch { return true }
  })
  if (seen) return null
  return (
    <div className={`glass cookie ${inApp ? 'in-app' : ''}`} role="region" aria-label="Cookie notice">
      <p style={{ flex: 1 }}>
        We only use essential storage to keep you signed in. No ads, no tracking. <Link to="/cookies">More</Link>
      </p>
      <button
        className="btn btn-sm"
        onClick={() => {
          try { localStorage.setItem(KEY, '1') } catch { /* ignore */ }
          setSeen(true)
        }}
      >
        OK
      </button>
    </div>
  )
}
