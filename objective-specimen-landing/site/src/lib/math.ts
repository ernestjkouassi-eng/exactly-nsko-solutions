export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** remap v from [a,b] to [0,1], clamped */
export const seg = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const ease = (v: number, a: number, b: number) => smooth(seg(v, a, b));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** frame-rate independent damping */
const QA = typeof window !== 'undefined' && /[?&]still\b/.test(window.location.search);
export const damp = (cur: number, target: number, lambda: number, dt: number) =>
  QA ? target : lerp(cur, target, 1 - Math.exp(-lambda * dt));
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
