import { lazy, Suspense, useRef } from 'react';
import { Stage } from '../three/Stage';
import { useProgress } from '../lib/useProgress';
import { ease, seg } from '../lib/math';

const AscentScene = lazy(() => import('../three/AscentScene'));

export function Ascent() {
  const sec = useRef<HTMLElement>(null);
  const line = useRef<HTMLHeadingElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const progress = useProgress(sec, {
    reducedValue: 1,
    onUpdate: (p) => {
      const a = ease(p, 0.8, 0.94);
      if (line.current) {
        line.current.style.opacity = String(a);
        line.current.style.transform = `translate3d(0, ${(1 - a) * 4}vh, 0)`;
        line.current.style.setProperty('--reveal', String(a));
      }
      if (label.current) {
        const inC = 1 - seg(p, 0.45, 0.75);
        label.current.style.color = inC > 0.5 ? '#22252E' : '#E9EAEC';
      }
    },
  });
  return (
    <section id="ascent" ref={sec} className="ascent pin-section" style={{ height: 'var(--ascent-h)' }}>
      <div className="stage">
        <Stage className="canvas-fill" camera={{ fov: 50, position: [0, 1.2, 4], near: 0.1, far: 200 }} gl={{ alpha: false }}>
          <Suspense fallback={null}>
            <AscentScene progress={progress} />
          </Suspense>
        </Stage>
        <div className="sec-label" ref={label}>
          <span className="mono-label">002</span>
          <span className="mono-label">The Ascent</span>
        </div>
        <h2 className="ascent-line" ref={line}>
          Where boys
          <br />
          <em>become men.</em>
        </h2>
      </div>
    </section>
  );
}
