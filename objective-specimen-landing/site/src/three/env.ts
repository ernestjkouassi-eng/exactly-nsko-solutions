import * as THREE from 'three';

/**
 * A studio environment built in code (no HDR files): dark room, white softbox strips,
 * and a cobalt horizon band so glossy black surfaces pick up a cobalt rim.
 */
export function buildEnvironment(gl: THREE.WebGLRenderer, opts: { cobalt?: number; top?: number; strips?: number; bandH?: number } = {}) {
  const scene = new THREE.Scene();
  const room = new THREE.Mesh(
    new THREE.SphereGeometry(20, 32, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#050609'), side: THREE.BackSide }),
  );
  scene.add(room);

  const emit = (hex: string, k: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide });
  const panel = (w: number, h: number, m: THREE.Material, pos: [number, number, number], look: [number, number, number] = [0, 0, 0]) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    p.position.set(...pos);
    p.lookAt(...look);
    scene.add(p);
    return p;
  };
  const top = opts.top ?? 1;
  const strips = opts.strips ?? 1;
  // top softbox
  if (top > 0) panel(10 * Math.min(1, top + 0.3), 6 * Math.min(1, top + 0.3), emit('#E9EAEC', 2.2 * top), [0, 12, 2]);
  // two tall strip lights (classic product highlights)
  panel(1.2, 14, emit('#E9EAEC', 5 * strips), [-9, 3, 5]);
  panel(0.8, 14, emit('#E9EAEC', 3.5 * strips), [9, 3, 4]);
  // back fill, faint
  panel(14, 3, emit('#AAB2FF', 0.35), [0, 6, -12]);
  // cobalt horizon band all around: grazing reflections turn cobalt
  const c = opts.cobalt ?? 2.6;
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(17, 17, opts.bandH ?? 2.2, 48, 1, true),
    emit('#2B3CFF', c),
  );
  band.position.y = 0.6;
  scene.add(band);
  const band2 = new THREE.Mesh(new THREE.CylinderGeometry(17.5, 17.5, 0.5, 48, 1, true), emit('#4D5BFF', c * 1.8));
  band2.position.y = 1.9;
  scene.add(band2);

  const pm = new THREE.PMREMGenerator(gl);
  const rt = pm.fromScene(scene, 0.035);
  pm.dispose();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    if (m.material) (m.material as THREE.Material).dispose();
  });
  return rt.texture;
}
