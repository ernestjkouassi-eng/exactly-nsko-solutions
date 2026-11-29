import { useId, useMemo, useState } from 'react'
import { m as motion } from 'framer-motion'
import { useReducedMotion } from '../lib/motion'

interface Pt { x: number; y: number }

/** Glowing area/line chart in plain SVG. x is a timestamp (or index). */
export function LineChart({ data, height = 220, format = (n: number) => n.toFixed(0), xFormat, baseline }: { data: Pt[]; height?: number; format?: (n: number) => string; xFormat?: (x: number) => string; baseline?: number }) {
  const id = useId().replace(/:/g, '')
  const reduced = useReducedMotion()
  const [hover, setHover] = useState<number | null>(null)
  const W = 800
  const H = height
  const P = { l: 8, r: 8, t: 16, b: 22 }
  const calc = useMemo(() => {
    if (data.length < 2) return null
    const xs = data.map((d) => d.x)
    const ys = data.map((d) => d.y)
    const x0 = Math.min(...xs), x1 = Math.max(...xs)
    let y0 = Math.min(...ys, baseline ?? Infinity), y1 = Math.max(...ys, baseline ?? -Infinity)
    const pad = (y1 - y0) * 0.12 || 1
    y0 -= pad
    y1 += pad
    const sx = (x: number) => P.l + ((x - x0) / (x1 - x0 || 1)) * (W - P.l - P.r)
    const sy = (y: number) => P.t + (1 - (y - y0) / (y1 - y0 || 1)) * (H - P.t - P.b)
    const pts = data.map((d) => [sx(d.x), sy(d.y)] as const)
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
    const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${H - P.b} L${pts[0][0].toFixed(1)},${H - P.b} Z`
    const up = data[data.length - 1].y >= (baseline ?? data[0].y)
    return { pts, line, area, sy, up, y0, y1 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, H, baseline])

  if (!calc) return <div className="muted small" style={{ height, display: 'grid', placeItems: 'center' }}>Not enough data yet</div>
  const color = calc.up ? '#2BD47D' : '#FF2E3E'
  const hp = hover != null ? calc.pts[hover] : null

  return (
    <div className="chart-box" onMouseLeave={() => setHover(null)}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Chart from ${format(data[0].y)} to ${format(data[data.length - 1].y)}`}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
          const x = ((e.clientX - r.left) / r.width) * W
          let best = 0
          calc.pts.forEach((p, i) => { if (Math.abs(p[0] - x) < Math.abs(calc.pts[best][0] - x)) best = i })
          setHover(best)
        }}
      >
        <defs>
          <linearGradient id={`a${id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.32" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
          <filter id={`g${id}`} x="-10%" y="-30%" width="120%" height="160%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={P.l} x2={W - P.r} y1={P.t + f * (H - P.t - P.b)} y2={P.t + f * (H - P.t - P.b)} stroke="rgba(255,255,255,0.06)" strokeDasharray="3 6" />
        ))}
        {baseline != null && <line x1={P.l} x2={W - P.r} y1={calc.sy(baseline)} y2={calc.sy(baseline)} stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" />}
        <path d={calc.area} fill={`url(#a${id})`} />
        <path d={calc.line} fill="none" stroke={color} strokeWidth="6" opacity="0.5" filter={`url(#g${id})`} />
        <motion.path
          d={calc.line}
          fill="none"
          stroke={color}
          strokeWidth="2.4"
          strokeLinejoin="round"
          initial={reduced ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
        />
        {hp && (
          <g>
            <line x1={hp[0]} x2={hp[0]} y1={P.t} y2={H - P.b} stroke="rgba(255,255,255,0.2)" />
            <circle cx={hp[0]} cy={hp[1]} r="5" fill={color} stroke="#07080A" strokeWidth="2" />
          </g>
        )}
        <text x={P.l} y={H - 4} fill="#8A9099" fontSize="12" fontFamily="var(--font-mono)">{xFormat ? xFormat(data[0].x) : ''}</text>
        <text x={W - P.r} y={H - 4} fill="#8A9099" fontSize="12" textAnchor="end" fontFamily="var(--font-mono)">{xFormat ? xFormat(data[data.length - 1].x) : ''}</text>
      </svg>
      {hp && hover != null && (
        <div className="tooltip" style={{ left: `${(hp[0] / W) * 100}%`, top: `${(hp[1] / H) * 100}%` }}>
          {format(data[hover].y)}
          {xFormat ? <span className="muted"> · {xFormat(data[hover].x)}</span> : null}
        </div>
      )}
    </div>
  )
}

/** Reliability diagram: predicted vs observed with the perfect-calibration diagonal. */
export function CalibrationChart({ bins }: { bins: { predicted: number; observed: number; n?: number }[] }) {
  const S = 300
  const P = 30
  const sc = (v: number) => P + v * (S - P * 2)
  const sy = (v: number) => S - P - v * (S - P * 2)
  const maxN = Math.max(1, ...bins.map((b) => b.n ?? 1))
  return (
    <div className="chart-box" style={{ maxWidth: 380 }}>
      <svg viewBox={`0 0 ${S} ${S}`} role="img" aria-label="Calibration chart: predicted probability against observed frequency">
        <rect x={P} y={P} width={S - 2 * P} height={S - 2 * P} fill="rgba(255,255,255,0.02)" stroke="rgba(255,255,255,0.08)" />
        <line x1={sc(0)} y1={sy(0)} x2={sc(1)} y2={sy(1)} stroke="rgba(255,255,255,0.3)" strokeDasharray="4 4" />
        <polyline fill="none" stroke="#FF2E3E" strokeWidth="2.2" points={bins.map((b) => `${sc(b.predicted)},${sy(b.observed)}`).join(' ')} style={{ filter: 'drop-shadow(0 0 6px rgba(255,46,62,0.6))' }} />
        {bins.map((b, i) => (
          <circle key={i} cx={sc(b.predicted)} cy={sy(b.observed)} r={3 + 4 * Math.sqrt((b.n ?? 1) / maxN)} fill="#FF2E3E" fillOpacity="0.85" stroke="#07080A">
            <title>{`Predicted ${(b.predicted * 100).toFixed(0)}% → observed ${(b.observed * 100).toFixed(0)}%${b.n ? ` (n=${b.n})` : ''}`}</title>
          </circle>
        ))}
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <text x={sc(v)} y={S - 10} fill="#8A9099" fontSize="11" textAnchor="middle">{v * 100}%</text>
            <text x={12} y={sy(v) + 4} fill="#8A9099" fontSize="11" textAnchor="middle">{v * 100}%</text>
          </g>
        ))}
      </svg>
      <div className="legend" style={{ justifyContent: 'center' }}>
        <span>x: predicted</span>
        <span>y: observed</span>
        <span><i style={{ background: 'rgba(255,255,255,0.3)' }} />perfect</span>
      </div>
    </div>
  )
}
