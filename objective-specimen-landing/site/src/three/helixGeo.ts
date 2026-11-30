import * as THREE from 'three';

/** Points of one strand of the double-helix mark along X (lying down) or Y (standing). */
export function helixCurve(opts: { length: number; radius: number; turns: number; phase: number; axis?: 'x' | 'y' }) {
  const { length, radius, turns, phase } = opts;
  const pts: THREE.Vector3[] = [];
  const n = 80;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * Math.PI * 2 * turns + phase;
    const s = (t - 0.5) * length;
    if (opts.axis === 'y') pts.push(new THREE.Vector3(Math.cos(a) * radius, s, Math.sin(a) * radius));
    else pts.push(new THREE.Vector3(s, Math.cos(a) * radius, Math.sin(a) * radius));
  }
  return new THREE.CatmullRomCurve3(pts);
}

/** The mark: two tubes crossing twice (one full turn), capped with spheres. */
export function buildHelixMark(opts: { length?: number; radius?: number; tube?: number; axis?: 'x' | 'y'; seg?: number } = {}) {
  const length = opts.length ?? 1.8;
  const radius = opts.radius ?? 0.26;
  const tube = opts.tube ?? 0.075;
  const seg = opts.seg ?? 120;
  const group = new THREE.Group();
  const a = helixCurve({ length, radius, turns: 1.05, phase: 0.35, axis: opts.axis });
  const b = helixCurve({ length, radius, turns: 1.05, phase: 0.35 + Math.PI, axis: opts.axis });
  const ga = new THREE.TubeGeometry(a, seg, tube, 14, false);
  const gb = new THREE.TubeGeometry(b, seg, tube, 14, false);
  const cobalt = new THREE.MeshPhysicalMaterial({
    color: '#2B3CFF',
    metalness: 0.65,
    roughness: 0.18,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    emissive: new THREE.Color('#1420E6'),
    emissiveIntensity: 0.25,
  });
  const chrome = new THREE.MeshPhysicalMaterial({ color: '#E9EAEC', metalness: 1, roughness: 0.12, clearcoat: 0.6 });
  const ma = new THREE.Mesh(ga, cobalt);
  const mb = new THREE.Mesh(gb, chrome);
  group.add(ma, mb);
  const cap = new THREE.SphereGeometry(tube * 1.35, 16, 12);
  for (const [c, m] of [
    [a, chrome],
    [b, chrome],
  ] as const) {
    for (const t of [0, 1]) {
      const s = new THREE.Mesh(cap, m);
      s.position.copy(c.getPoint(t));
      group.add(s);
    }
  }
  return { group, materials: [cobalt, chrome] };
}
