import { useId } from 'react'

/** GN BETS wordmark with a glowing red ball-chevron mark. */
export function Logo({ size = 28, sub = true, className = '' }: { size?: number; sub?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '')
  return (
    <span className={`logo ${className}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
        <defs>
          <radialGradient id={`lg${id}`} cx="40%" cy="35%" r="70%">
            <stop offset="0" stopColor="#FF6A75" />
            <stop offset="0.5" stopColor="#FF2E3E" />
            <stop offset="1" stopColor="#C5121F" />
          </radialGradient>
          <filter id={`gl${id}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g filter={`url(#gl${id})`}>
          <circle cx="20" cy="20" r="13" fill={`url(#lg${id})`} />
        </g>
        <path d="M20 12.8l5.2 3.8-2 6.1h-6.4l-2-6.1z" fill="#0B0C0F" />
        <path d="M20 12.8V7.5M25.2 16.6l5-1.6M23.2 22.7l3.1 4.3M16.8 22.7l-3.1 4.3M14.8 16.6l-5-1.6" stroke="#0B0C0F" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
      <span style={{ display: 'grid', lineHeight: 1, whiteSpace: 'nowrap' }}>
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: size * 0.72, letterSpacing: '-0.02em', color: '#fff' }}>
          GN<span style={{ color: 'var(--red)', textShadow: '0 0 16px rgba(255,46,62,0.55)' }}> BETS</span>
        </span>
        {sub && (
          <span style={{ fontSize: Math.max(8.5, size * 0.32), fontWeight: 600, letterSpacing: '0.2em', color: 'var(--muted)', marginTop: 4, whiteSpace: 'nowrap' }}>
            BY NSKO SOLUTIONS
          </span>
        )}
      </span>
      <span className="sr-only">GN BETS by NSKO Solutions</span>
    </span>
  )
}
