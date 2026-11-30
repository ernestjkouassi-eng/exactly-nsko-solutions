import { memo } from 'react';

// 5x7 dot font. '#' = lit. Narrow glyphs are fewer columns wide.
const G: Record<string, string[]> = {
  '0': [' ### ', '#   #', '#  ##', '# # #', '##  #', '#   #', ' ### '],
  '1': ['  #  ', ' ##  ', '  #  ', '  #  ', '  #  ', '  #  ', ' ### '],
  '2': [' ### ', '#   #', '    #', '   # ', '  #  ', ' #   ', '#####'],
  '3': ['#####', '   # ', '  #  ', '   # ', '    #', '#   #', ' ### '],
  '4': ['   # ', '  ## ', ' # # ', '#  # ', '#####', '   # ', '   # '],
  '5': ['#####', '#    ', '#### ', '    #', '    #', '#   #', ' ### '],
  '6': ['  ## ', ' #   ', '#    ', '#### ', '#   #', '#   #', ' ### '],
  '7': ['#####', '    #', '   # ', '  #  ', ' #   ', ' #   ', ' #   '],
  '8': [' ### ', '#   #', '#   #', ' ### ', '#   #', '#   #', ' ### '],
  '9': [' ### ', '#   #', '#   #', ' ####', '    #', '   # ', ' ##  '],
  '#': [' # # ', ' # # ', '#####', ' # # ', '#####', ' # # ', ' # # '],
  '/': ['    #', '   # ', '   # ', '  #  ', ' #   ', ' #   ', '#    '],
  '+': ['     ', '  #  ', '  #  ', '#####', '  #  ', '  #  ', '     '],
  '-': ['   ', '   ', '   ', '###', '   ', '   ', '   '],
  ':': [' ', ' ', '#', ' ', '#', ' ', ' '],
  '.': [' ', ' ', ' ', ' ', ' ', ' ', '#'],
  ',': [' ', ' ', ' ', ' ', ' ', '#', '#'],
  ' ': ['  ', '  ', '  ', '  ', '  ', '  ', '  '],
};

type Props = {
  value: string | number;
  dot?: number; // dot pitch in px
  color?: string;
  glow?: boolean;
  dim?: number; // opacity of unlit dots
  className?: string;
  label?: string;
};

function DotMatrixBase({ value, dot = 6, color = '#FFFFFF', glow = true, dim = 0.13, className, label }: Props) {
  const chars = String(value).split('');
  const r = dot * 0.36;
  let x = 0;
  const lit: [number, number][] = [];
  const off: [number, number][] = [];
  chars.forEach((ch, ci) => {
    const g = G[ch] ?? G[' '];
    const w = g[0].length;
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < w; col++) {
        const cx = (x + col) * dot + dot / 2;
        const cy = row * dot + dot / 2;
        (g[row][col] === '#' ? lit : off).push([cx, cy]);
      }
    }
    x += w + (ci < chars.length - 1 ? 1 : 0);
  });
  const width = x * dot;
  const height = 7 * dot;
  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label ?? String(value)}
      style={{ overflow: 'visible', display: 'block' }}
    >
      <g fill={color} opacity={dim}>
        {off.map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r={r * 0.92} />
        ))}
      </g>
      <g fill={color} style={glow ? { filter: `drop-shadow(0 0 ${Math.max(2, dot * 0.7)}px ${color}88)` } : undefined}>
        {lit.map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} />
        ))}
      </g>
    </svg>
  );
}

export const DotMatrix = memo(DotMatrixBase);
