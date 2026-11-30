/** Flat SVG mark: two strands crossing twice. */
export function HelixMark({ size = 24, a = '#2B3CFF', b = '#E9EAEC', className, title }: { size?: number; a?: string; b?: string; className?: string; title?: string }) {
  const pathA = 'M4 2 C 4 14, 20 16, 20 24 S 4 34, 4 46';
  const pathB = 'M20 2 C 20 14, 4 16, 4 24 S 20 34, 20 46';
  return (
    <svg className={className} width={size * 0.5} height={size} viewBox="0 0 24 48" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path d={pathB} stroke={b} strokeWidth="3.6" strokeLinecap="round" fill="none" opacity="0.92" />
      <path d={pathA} stroke={a} strokeWidth="3.6" strokeLinecap="round" fill="none" />
      <circle cx="4" cy="2.4" r="2.4" fill={b} />
      <circle cx="20" cy="45.6" r="2.4" fill={b} />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={'wordmark ' + (className ?? '')}>
      <HelixMark size={22} />
      <span>THE OBJECTIVE SPECIMEN</span>
    </span>
  );
}

export function Arrow({ dir = 'right', size = 16 }: { dir?: 'right' | 'down' | 'up'; size?: number }) {
  const r = dir === 'down' ? 90 : dir === 'up' ? -90 : 0;
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden style={{ transform: `rotate(${r}deg)` }}>
      <path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="square" />
    </svg>
  );
}
