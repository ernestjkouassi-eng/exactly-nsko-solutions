import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../lib/motion'

/** Cheap parallax: CSS grid + glows, and a small canvas of drifting particles. */
export function Background() {
  const ref = useRef<HTMLDivElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const reduced = prefersReducedMotion()
    const el = ref.current
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => el?.style.setProperty('--py', `${Math.min(window.scrollY * 0.15, 200)}px`))
    }
    if (!reduced) window.addEventListener('scroll', onScroll, { passive: true })

    const c = cv.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    let w = 0
    let h = 0
    const resize = () => {
      w = c.clientWidth
      h = c.clientHeight
      c.width = w * dpr
      c.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)
    const N = Math.round(Math.min(46, (w * h) / 32000))
    const ps = Array.from({ length: N }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 1.4 + 0.4,
      vx: (Math.random() - 0.5) * 0.12,
      vy: -Math.random() * 0.18 - 0.03,
      red: Math.random() < 0.3,
      a: Math.random() * 0.5 + 0.2,
    }))
    let loop = 0
    let last = 0
    const draw = (t: number) => {
      loop = requestAnimationFrame(draw)
      if (t - last < 33) return // ~30fps is plenty
      last = t
      ctx.clearRect(0, 0, w, h)
      for (const p of ps) {
        p.x += p.vx
        p.y += p.vy
        if (p.y < -5) { p.y = h + 5; p.x = Math.random() * w }
        if (p.x < -5) p.x = w + 5
        if (p.x > w + 5) p.x = -5
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fillStyle = p.red ? `rgba(255,46,62,${p.a})` : `rgba(255,255,255,${p.a * 0.6})`
        ctx.fill()
      }
    }
    if (reduced) {
      draw(100)
      cancelAnimationFrame(loop)
    } else loop = requestAnimationFrame(draw)
    const vis = () => {
      if (document.hidden) cancelAnimationFrame(loop)
      else if (!reduced) loop = requestAnimationFrame(draw)
    }
    document.addEventListener('visibilitychange', vis)
    return () => {
      cancelAnimationFrame(loop)
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [])

  return (
    <div className="bg-fx" ref={ref} aria-hidden>
      <div className="bg-glow a" />
      <div className="bg-glow b" />
      <div className="bg-grid" />
      <canvas className="bg-canvas" ref={cv} />
    </div>
  )
}
