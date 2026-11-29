import { AnimatePresence, m as motion } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useReducedMotion } from '../lib/motion'
import { ago } from '../lib/format'
import type { Confidence } from '../lib/types'
import { IconX } from './Icons'

/** Number that rolls up to its value. */
export function Counter({ value, format, className = '' }: { value: number; format: (n: number) => string; className?: string }) {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(reduced ? value : 0)
  const prev = useRef(reduced ? value : 0)
  useEffect(() => {
    if (reduced) {
      setShown(value)
      prev.current = value
      return
    }
    const from = prev.current
    const t0 = performance.now()
    const dur = 1100
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / dur)
      const e = 1 - Math.pow(1 - k, 4)
      setShown(from + (value - from) * e)
      prev.current = from + (value - from) * e
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, reduced])
  return <span className={`num ${className}`}>{format(shown)}</span>
}

export function Skeleton({ h = 16, w = '100%', r, style }: { h?: number | string; w?: number | string; r?: number; style?: React.CSSProperties }) {
  return <div className="skel" style={{ height: h, width: w, borderRadius: r, ...style }} aria-hidden />
}

export function CardSkeletons({ n = 3, h = 190 }: { n?: number; h?: number }) {
  return (
    <div className="cards" aria-busy="true" aria-label="Loading">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="glass pad" style={{ display: 'grid', gap: 12 }}>
          <Skeleton h={14} w="40%" />
          <Skeleton h={h - 90} />
          <Skeleton h={10} w="70%" />
        </div>
      ))}
    </div>
  )
}

export function Empty({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="glass empty">
      <div className="icon">{icon}</div>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

export function LiveTag() {
  return (
    <span className="pill live" aria-label="Live, in play">
      <span className="dot" /> Live
    </span>
  )
}

export function ConfidencePill({ c }: { c: Confidence }) {
  const label = c === 'high' ? 'High' : c === 'med' ? 'Medium' : 'Low'
  return <span className={`pill pill-${c}`}>{label} confidence</span>
}

export function UpdatedChip({ at, label = 'Last updated' }: { at: string | null | undefined; label?: string }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30_000)
    return () => clearInterval(t)
  }, [])
  return (
    <span className="chip" title={at ? new Date(at).toLocaleString('en-GB') : undefined}>
      <span className={`beat ${at ? '' : 'idle'}`} aria-hidden />
      {at ? `${label} ${ago(at)}` : 'Waiting for the data feed'}
    </span>
  )
}

export function Modal({ open, onClose, title, children, labelledBy = 'modal-title' }: { open: boolean; onClose: () => void; title: string; children: ReactNode; labelledBy?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Tab' && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
        const list = Array.from(f).filter((x) => !x.hasAttribute('disabled'))
        if (!list.length) return
        const first = list[0]
        const last = list[list.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    const t = setTimeout(() => ref.current?.querySelector<HTMLElement>('input, select, textarea, button.btn-primary, button')?.focus(), 30)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      clearTimeout(t)
      document.body.style.overflow = ''
      prev?.focus?.()
    }
  }, [open, onClose])
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            className="glass pad-lg modal"
            initial={{ opacity: 0, y: 30, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            <div className="modal-head">
              <h2 id={labelledBy} style={{ fontSize: 22 }}>{title}</h2>
              <button className="icon-btn" onClick={onClose} aria-label="Close">
                <IconX width={18} height={18} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function Switch({ checked, onChange, label, green, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; green?: boolean; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`switch ${green ? 'green' : ''}`} onClick={() => onChange(!checked)} disabled={disabled} />
  )
}

export function Crest({ name }: { name: string }) {
  const initials = name.replace(/[^A-Za-zÀ-ÿ ]/g, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
  let hsh = 0
  for (const ch of name) hsh = (hsh * 31 + ch.charCodeAt(0)) | 0
  const hue = Math.abs(hsh) % 360
  return (
    <span className="crest" aria-hidden style={{ background: `linear-gradient(145deg, hsla(${hue},40%,40%,0.55), rgba(255,255,255,0.03))` }}>
      {initials || '?'}
    </span>
  )
}
