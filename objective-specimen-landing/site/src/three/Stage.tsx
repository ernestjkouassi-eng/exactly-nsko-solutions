import { Canvas, useThree, type CanvasProps } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { DPR, isMobile, reducedMotion } from '../lib/device';

/** invalidates once after mount so reduced-motion ('demand') canvases still paint */
function Kick() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let n = 0;
    const id = window.setInterval(() => {
      invalidate();
      if (++n > 20) window.clearInterval(id);
    }, 250);
    return () => window.clearInterval(id);
  }, [invalidate]);
  return null;
}

/**
 * WebGL stage that mounts when near the viewport and pauses its frame loop when offscreen.
 */
export function Stage({
  children,
  className,
  style,
  eager = false,
  camera,
  mountMargin = '120% 0px',
  activeMargin = '10% 0px',
  gl,
  dpr,
  watch,
}: {
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
  eager?: boolean;
  camera?: CanvasProps['camera'];
  mountMargin?: string;
  activeMargin?: string;
  gl?: Partial<THREE.WebGLRendererParameters>;
  dpr?: [number, number];
  /** observe this element for visibility instead of the stage itself (for fixed stages) */
  watch?: React.RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(eager);
  const [active, setActive] = useState(eager);
  useEffect(() => {
    const el = watch?.current ?? ref.current;
    if (!el) return;
    const io1 = new IntersectionObserver((e) => e[0].isIntersecting && setMounted(true), { rootMargin: mountMargin });
    const io2 = new IntersectionObserver((e) => setActive(e[0].isIntersecting), { rootMargin: activeMargin });
    io1.observe(el);
    io2.observe(el);
    const onVis = () => setActive((a) => (document.hidden ? false : a));
    document.addEventListener('visibilitychange', onVis);
    return () => {
      io1.disconnect();
      io2.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [mountMargin, activeMargin, watch]);
  return (
    <div ref={ref} className={className} style={{ ...style, visibility: watch && !active ? 'hidden' : undefined }} aria-hidden>
      {mounted && (
        <Canvas
          dpr={dpr ?? DPR}
          frameloop={reducedMotion ? 'demand' : active ? 'always' : 'never'}
          camera={camera ?? { fov: 35, position: [0, 0, 6], near: 0.1, far: 200 }}
          gl={{
            antialias: !isMobile,
            alpha: true,
            powerPreference: 'high-performance',
            stencil: false,
            ...gl,
          }}
          onCreated={({ gl: r }) => {
            r.toneMapping = THREE.ACESFilmicToneMapping;
            r.toneMappingExposure = 1.05;
            r.setClearColor(0x000000, 0);
          }}
        >
          {reducedMotion && <Kick />}
          {children}
        </Canvas>
      )}
    </div>
  );
}
