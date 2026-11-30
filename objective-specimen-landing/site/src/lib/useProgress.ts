import { useEffect, useRef, type RefObject } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { reducedMotion } from './device';

gsap.registerPlugin(ScrollTrigger);

export type Progress = { p: number; v: number; active: boolean };

/**
 * Scroll progress (0..1) of a tall section while its sticky stage is pinned.
 * Writes into a mutable object so WebGL frames and DOM writers can read it without React renders.
 */
export function useProgress(
  ref: RefObject<HTMLElement | null>,
  opts: { start?: string; end?: string; onUpdate?: (p: number) => void; reducedValue?: number } = {},
) {
  const state = useRef<Progress>({ p: 0, v: 0, active: false });
  const cb = useRef(opts.onUpdate);
  cb.current = opts.onUpdate;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reducedMotion && opts.reducedValue !== undefined) {
      state.current.p = opts.reducedValue;
      cb.current?.(opts.reducedValue);
      return;
    }
    const st = ScrollTrigger.create({
      trigger: el,
      start: opts.start ?? 'top top',
      end: opts.end ?? 'bottom bottom',
      onUpdate: (self) => {
        state.current.p = self.progress;
        state.current.v = self.getVelocity();
        cb.current?.(self.progress);
      },
      onToggle: (self) => {
        state.current.active = self.isActive;
      },
    });
    state.current.p = st.progress;
    cb.current?.(st.progress);
    return () => st.kill();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return state;
}

/** true while the element is within (or near) the viewport */
export function useInView(ref: RefObject<HTMLElement | null>, margin = '0px', cb: (v: boolean) => void) {
  const fn = useRef(cb);
  fn.current = cb;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => fn.current(e[0].isIntersecting), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin]);
}
