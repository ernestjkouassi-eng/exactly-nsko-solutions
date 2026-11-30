import type Lenis from 'lenis';

let lenis: Lenis | null = null;
export function setLenis(l: Lenis | null) {
  lenis = l;
}
export function getLenis() {
  return lenis;
}

export function scrollToId(id: string, opts: { offset?: number; immediate?: boolean } = {}) {
  const el = document.getElementById(id);
  if (!el) return;
  if (lenis) {
    lenis.scrollTo(el, { offset: opts.offset ?? 0, duration: 1.8, immediate: opts.immediate });
  } else {
    el.scrollIntoView({ behavior: opts.immediate ? 'auto' : 'smooth' });
  }
}

/** tiny event bus: "Watch the film" asks the founder section to unmute */
type Fn = () => void;
const filmListeners = new Set<Fn>();
export function onPlayFilm(fn: Fn) {
  filmListeners.add(fn);
  return () => filmListeners.delete(fn);
}
export function playFilm() {
  filmListeners.forEach((f) => f());
}
