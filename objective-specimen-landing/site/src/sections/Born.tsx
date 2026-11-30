import { lazy, Suspense, useEffect, useRef } from 'react';
import { Stage } from '../three/Stage';
import { useProgress } from '../lib/useProgress';
import { isMobile } from '../lib/device';

const BornScene = lazy(() => import('../three/BornScene'));

export function Born() {
  const sec = useRef<HTMLElement>(null);
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const progress = useProgress(sec, {
    reducedValue: 0.5,
    onUpdate: (p) => {
      const k = isMobile ? 3 : 5;
      const x = (p - 0.5) * 2 * k;
      if (a.current) a.current.style.transform = `translate3d(${(-x).toFixed(2)}vw,0,0)`;
      if (b.current) b.current.style.transform = `translate3d(${x.toFixed(2)}vw,0,0)`;
    },
  });
  useEffect(() => {
    const el = sec.current;
    if (!el) return;
    const on = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    el.addEventListener('pointermove', on, { passive: true });
    return () => el.removeEventListener('pointermove', on);
  }, []);
  return (
    <section id="born" ref={sec} className="born pin-section" style={{ height: 'var(--born-h)' }}>
      <div className="stage">
        <div className="born-glow" />
        <div className="born-type" aria-label="Born of discipline">
          <div className="born-a" ref={a}>
            BORN OF
          </div>
          <div className="born-b" ref={b}>
            DISCIPLINE
          </div>
        </div>
        <Stage className="canvas-fill" camera={{ fov: 32, position: [0, 0, 9.5], near: 0.1, far: 60 }}>
          <Suspense fallback={null}>
            <BornScene progress={progress} pointer={pointer} />
          </Suspense>
        </Stage>
        <div className="sec-label">
          <span className="mono-label">004</span>
          <span className="mono-label">The Code</span>
        </div>
        <div className="born-notes">
          <span className="mono-label">Strand A · Glass</span>
          <span className="mono-label">Strand B · Chrome</span>
          <span className="mono-label">Rungs · Cobalt</span>
        </div>
        <div className="side-text right">Encoded · Not inherited</div>
      </div>
    </section>
  );
}
