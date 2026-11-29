import { m as motion, useMotionValue, useSpring, useTransform } from 'framer-motion'
import { useRef, type ReactNode, type PointerEvent, type CSSProperties } from 'react'
import { isCoarsePointer, useReducedMotion } from '../lib/motion'

/** Glass card that tilts toward the pointer with a spring. Off on touch devices and with reduced motion. */
export function TiltCard({ children, className = '', max = 7, style }: { children: ReactNode; className?: string; max?: number; style?: CSSProperties }) {
  const reduced = useReducedMotion()
  const enabled = !reduced && !isCoarsePointer()
  const ref = useRef<HTMLDivElement>(null)
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const sx = useSpring(px, { stiffness: 220, damping: 20, mass: 0.6 })
  const sy = useSpring(py, { stiffness: 220, damping: 20, mass: 0.6 })
  const rotateY = useTransform(sx, [-0.5, 0.5], [-max, max])
  const rotateX = useTransform(sy, [-0.5, 0.5], [max, -max])
  const glowX = useTransform(sx, [-0.5, 0.5], ['0%', '100%'])
  const glowY = useTransform(sy, [-0.5, 0.5], ['0%', '100%'])

  const bg = useTransform([glowX, glowY], ([x, y]) => `radial-gradient(400px circle at ${x} ${y}, rgba(255,255,255,0.07), transparent 45%)`)

  const move = (e: PointerEvent) => {
    if (!enabled || e.pointerType !== 'mouse') return
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    px.set((e.clientX - r.left) / r.width - 0.5)
    py.set((e.clientY - r.top) / r.height - 0.5)
  }
  const leave = () => {
    px.set(0)
    py.set(0)
  }

  if (!enabled)
    return (
      <div className={`glass ${className}`} style={style}>
        {children}
      </div>
    )

  return (
    <motion.div
      ref={ref}
      className={`glass tilt ${className}`}
      onPointerMove={move}
      onPointerLeave={leave}
      style={{ ...style, rotateX, rotateY, transformPerspective: 900 }}
      whileHover={{ y: -3 }}
      transition={{ type: 'spring', stiffness: 300, damping: 24 }}
    >
      <motion.span
        aria-hidden
        style={{
          position: 'absolute', inset: 0, borderRadius: 'inherit', pointerEvents: 'none',
          background: bg,
        }}
      />
      {children}
    </motion.div>
  )
}
