import { lazy, Suspense, useEffect, useRef } from 'react';
import { Stage } from '../three/Stage';
import { useProgress } from '../lib/useProgress';
import { ease, seg } from '../lib/math';
import { playFilm, scrollToId } from '../lib/scroll';
import { Arrow } from '../components/HelixMark';
import { isMobile } from '../lib/device';

const HeroScene = lazy(() => import('../three/HeroScene'));

const PHASES = [
  { at: 0, n: '01', t: 'At rest' },
  { at: 0.2, n: '02', t: 'Taken' },
  { at: 0.48, n: '03', t: 'Charged' },
  { at: 0.7, n: '04', t: 'Encoded' },
];

export function Hero() {
  const sec = useRef<HTMLElement>(null);
  const block = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLHeadingElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const phaseN = useRef<HTMLSpanElement>(null);
  const phaseT = useRef<HTMLSpanElement>(null);
  const cue = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const last = useRef(-1);

  const progress = useProgress(sec, {
    reducedValue: 1,
    onUpdate: (p) => {
      const b = ease(p, 0.76, 0.93);
      if (block.current) block.current.style.transform = `translate3d(-36%,0,0) scaleY(${b})`;
      if (word.current) {
        const dim = Math.sin(Math.PI * seg(p, 0.1, 0.72));
        word.current.style.opacity = String(1 - dim * 0.55);
        word.current.style.transform = `translate3d(0, ${(-p * 6).toFixed(2)}vh, 0) scale(${1 + p * 0.06})`;
      }
      if (bar.current) bar.current.style.transform = `scaleX(${p})`;
      if (cue.current) cue.current.style.opacity = String(1 - seg(p, 0, 0.05));
      let idx = 0;
      PHASES.forEach((ph, i) => p >= ph.at && (idx = i));
      if (idx !== last.current) {
        last.current = idx;
        if (phaseN.current) phaseN.current.textContent = PHASES[idx].n;
        if (phaseT.current) phaseT.current.textContent = PHASES[idx].t;
      }
    },
  });

  useEffect(() => {
    if (isMobile) return;
    const on = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', on, { passive: true });
    return () => window.removeEventListener('pointermove', on);
  }, []);

  return (
    <section id="top" ref={sec} className="hero pin-section" style={{ height: 'var(--hero-h)' }}>
      <div className="stage">
        <div className="hero-bg" />
        <div className="hero-block" ref={block} />
        <h1 className="hero-word" ref={word} aria-label="Encoded.">
          {'ENCODED.'.split('').map((c, i) => (
            <span key={i} className="char" style={{ animationDelay: `${0.25 + i * 0.06}s` }}>
              {c}
            </span>
          ))}
        </h1>
        <Stage eager className="canvas-fill" camera={{ fov: 35, position: [0, 1.55, 5.1], near: 0.1, far: 60 }}>
          <Suspense fallback={null}>
            <HeroScene progress={progress} pointer={pointer} />
          </Suspense>
        </Stage>
        <div className="sweep" />

        <div className="hero-ui">
          <div className="hero-left">
            <p className="mono-label">
              <span className="dot-live" /> The Objective Specimen · Launching Q4 2026
            </p>
            <div className="cta-row">
              <button className="btn-cobalt" onClick={() => scrollToId('waitlist')}>
                <span>Join the waitlist</span>
                <span className="btn-arrow">
                  <Arrow />
                </span>
              </button>
              <button
                className="btn-ghost"
                onClick={() => {
                  playFilm();
                  scrollToId('founder', { offset: isMobile ? -40 : -80 });
                }}
              >
                <span className="play-tri" aria-hidden />
                Watch the film
              </button>
            </div>
          </div>
          <div className="hero-right">
            <div className="phase">
              <span className="phase-n" ref={phaseN}>
                01
              </span>
              <span className="phase-of">/04</span>
              <span className="phase-t mono-label" ref={phaseT}>
                At rest
              </span>
            </div>
            <div className="hero-bar">
              <div ref={bar} />
            </div>
          </div>
        </div>
        <div className="side-text left">Where boys become men</div>
        <div className="side-text right">Private · By invitation · MMXXVI</div>
        <div className="scroll-cue" ref={cue}>
          <span className="mono-label">Scroll to decode</span>
          <span className="cue-line" />
        </div>
      </div>
    </section>
  );
}
