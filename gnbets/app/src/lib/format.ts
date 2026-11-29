export function money(v: number | null | undefined, currency = 'GBP', opts: { sign?: boolean; dp?: number } = {}) {
  if (v == null || !isFinite(v)) return '–'
  const dp = opts.dp ?? 2
  const s = new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency,
    minimumFractionDigits: dp,
    maximumFractionDigits: dp,
  }).format(Math.abs(v))
  if (opts.sign) return (v > 0 ? '+' : v < 0 ? '−' : '') + s
  return v < 0 ? '−' + s : s
}

export function pct(v: number | null | undefined, dp = 1, sign = false) {
  if (v == null || !isFinite(v)) return '–'
  const n = v * 100
  const s = Math.abs(n).toFixed(dp) + '%'
  if (sign) return (n > 0 ? '+' : n < 0 ? '−' : '') + s
  return n < 0 ? '−' + s : s
}

export function odds(v: number | null | undefined) {
  if (v == null || !isFinite(v)) return '–'
  return v.toFixed(2)
}

export function num(v: number | null | undefined, dp = 2) {
  if (v == null || !isFinite(v)) return '–'
  return v.toFixed(dp)
}

export function kickoffTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

export function shortDate(iso: string | null | undefined) {
  if (!iso) return '–'
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export function longDate(iso: string | null | undefined) {
  if (!iso) return '–'
  return new Date(iso).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function dateTime(iso: string | null | undefined) {
  if (!iso) return '–'
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function ago(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return 'never'
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return `${d} d ago`
}

export const MARKET_LABEL: Record<string, string> = {
  '1X2': 'Match result',
  OU25: 'Over/Under 2.5',
  BTTS: 'Both teams to score',
  CORNERS: 'Corners',
}

export function selectionLabel(market: string, selection: string, line?: number | null, home?: string, away?: string) {
  const s = selection.toLowerCase()
  if (market === '1X2') {
    if (s === 'home' || s === '1') return home ? `${home} to win` : 'Home'
    if (s === 'away' || s === '2') return away ? `${away} to win` : 'Away'
    if (s === 'draw' || s === 'x') return 'Draw'
  }
  if (market === 'OU25') return s.startsWith('o') ? 'Over 2.5 goals' : 'Under 2.5 goals'
  if (market === 'BTTS') return s.startsWith('y') ? 'BTTS: Yes' : 'BTTS: No'
  if (market === 'CORNERS') {
    const l = line != null ? ` ${line}` : ''
    return s.startsWith('o') ? `Over${l} corners` : `Under${l} corners`
  }
  return selection
}

export function isLive(status: string | null | undefined) {
  if (!status) return false
  const s = status.toUpperCase()
  return ['LIVE', '1H', '2H', 'HT', 'ET', 'P', 'BT', 'INPLAY', 'IN_PLAY'].includes(s)
}

export function isFinished(status: string | null | undefined) {
  if (!status) return false
  return ['FT', 'AET', 'PEN', 'FINISHED'].includes(status.toUpperCase())
}
