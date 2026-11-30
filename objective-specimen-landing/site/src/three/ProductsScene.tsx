import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { buildEnvironment } from './env';
import { buildTub, capsuleGeometry } from './tub';
import { damp, mulberry } from '../lib/math';
import { tier } from '../lib/device';
import type { Progress } from '../lib/useProgress';

function lights(scene: THREE.Scene) {
  const key = new THREE.DirectionalLight('#E9EAEC', 2.0);
  key.position.set(-3, 4, 5);
  const fill = new THREE.DirectionalLight('#AAB2FF', 0.6);
  fill.position.set(4, 1, 3);
  const rim = new THREE.PointLight('#2B3CFF', 30, 10, 2);
  rim.position.set(1.5, 1.5, -2.5);
  scene.add(key, fill, rim, new THREE.AmbientLight('#E9EAEC', 0.18));
}

function rockGeometry() {
  const g = new THREE.IcosahedronGeometry(1, tier === 0 ? 2 : 3);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const rnd = mulberry(5);
  const bumps = Array.from({ length: 9 }, () => [new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), 0.08 + rnd() * 0.12] as const);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    let d = 1;
    for (const [b, a] of bumps) d += a * Math.max(0, n.dot(b)) ** 3;
    d += Math.sin(n.x * 9) * Math.sin(n.y * 7) * Math.sin(n.z * 8) * 0.05;
    v.multiplyScalar(d);
    v.y = Math.min(v.y, 0.42);
    v.x *= 1.25;
    v.z *= 1.1;
    v.y *= 0.62;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  const ng = g.index ? g.toNonIndexed() : g;
  ng.computeVertexNormals();
  return ng;
}

type Item = { scene: THREE.Scene; cam: THREE.PerspectiveCamera; pivot: THREE.Group; extra?: (t: number) => void };

export default function ProductsScene({ slots, progress }: { slots: RefObject<HTMLDivElement | null>[]; progress: { current: Progress } }) {
  const { gl } = useThree();
  const pd = useRef(0);

  const items = useMemo<Item[]>(() => {
    const env = buildEnvironment(gl, { cobalt: 1.6 });
    const seg = tier === 0 ? 48 : 64;
    const mk = () => {
      const scene = new THREE.Scene();
      scene.environment = env;
      lights(scene);
      const cam = new THREE.PerspectiveCamera(28, 0.8, 0.1, 50);
      cam.position.set(0, 0.55, 6.3);
      cam.lookAt(0, 0.0, 0);
      const pivot = new THREE.Group();
      scene.add(pivot);
      return { scene, cam, pivot };
    };

    // 001 ENCODE: matte black tub
    const a = mk();
    const t1 = buildTub({ label: { name: 'ENCODE', sub: 'Creatine Monohydrate', index: '001', specs: ['5 g per serving', '60 servings', 'Micronised · Unflavoured', 'Net wt 300 g'] }, seg });
    a.pivot.add(t1.group);

    // 002 SPECIMEN: stacked pair, the top one open with capsules
    const b = mk();
    const lab2 = { name: 'SPECIMEN', sub: 'Daily Capsules', index: '002', specs: ['2 capsules daily', '60 capsules', 'Vitamin D3 · Zinc · Magnesium', '30-day supply'] };
    const low = buildTub({ label: lab2, radius: 0.5, height: 0.82, seg });
    low.group.position.y = -0.72;
    const top = buildTub({ label: lab2, radius: 0.5, height: 0.82, open: true, seg, color: '#151820' });
    top.group.position.set(0.04, 0.3, 0);
    top.group.rotation.set(0.12, 0.4, -0.04);
    top.lid.position.set(0.75, 0.62, 0.1);
    top.lid.rotation.set(0.35, 0, -0.9);
    b.pivot.add(low.group, top.group);
    const nc = tier === 0 ? 10 : 16;
    const caps = new THREE.InstancedMesh(
      capsuleGeometry(),
      new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.18, clearcoat: 1, metalness: 0 }),
      nc,
    );
    const rnd = mulberry(21);
    const capData = Array.from({ length: nc }, () => ({
      x: (rnd() - 0.5) * 0.8,
      y: 0.78 + rnd() * 0.75,
      z: (rnd() - 0.5) * 0.6 + 0.2,
      r: new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3),
      ph: rnd() * 6,
    }));
    const cobalt = new THREE.Color('#2B3CFF');
    const bone = new THREE.Color('#E9EAEC');
    capData.forEach((_, i) => caps.setColorAt(i, i % 3 === 0 ? bone : cobalt));
    b.pivot.add(caps);
    const m4 = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const v4 = new THREE.Vector3();
    const e4 = new THREE.Euler();
    const capsAnim = (t: number) => {
      capData.forEach((c, i) => {
        v4.set(c.x + Math.sin(t * 0.7 + c.ph) * 0.05, c.y + Math.sin(t * 0.9 + c.ph) * 0.07, c.z);
        e4.set(c.r.x + t * 0.3, c.r.y + t * 0.2, c.r.z);
        q4.setFromEuler(e4);
        caps.setMatrixAt(i, m4.compose(v4, q4, one));
      });
      caps.instanceMatrix.needsUpdate = true;
    };
    b.cam.position.set(0, 0.85, 7.3);
    b.cam.lookAt(0, 0.2, 0);

    // 003 SHRED: graphite tub on a rock plinth
    const c = mk();
    const t3 = buildTub({ label: { name: 'SHRED', sub: 'Thermogenic Formula', index: '003', specs: ['1 scoop pre-session', '40 servings', 'Caffeine · L-Carnitine', 'Net wt 240 g'] }, color: '#22252E', seg, height: 1.15, radius: 0.56 });
    t3.body.roughness = 0.5;
    t3.group.position.y = 0.32;
    const rock = new THREE.Mesh(rockGeometry(), new THREE.MeshStandardMaterial({ color: '#22252E', roughness: 0.92, metalness: 0.05, flatShading: true }));
    rock.scale.setScalar(0.95);
    rock.position.y = -0.6;
    c.pivot.add(t3.group, rock);
    c.cam.position.set(0, 0.65, 6.7);
    c.cam.lookAt(0, -0.05, 0);

    return [
      { ...a },
      { ...b, extra: capsAnim },
      { ...c },
    ];
  }, [gl]);

  useEffect(() => () => gl.setScissorTest(false), [gl]);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const t = state.clock.elapsedTime;
    pd.current = damp(pd.current, progress.current.p, 4, dt);
    const p = pd.current;
    const cr = gl.domElement.getBoundingClientRect();
    gl.setScissorTest(false);
    gl.setClearColor(0x000000, 0);
    gl.clear();
    gl.setScissorTest(true);
    items.forEach((it, i) => {
      const el = slots[i].current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.bottom < cr.top || r.top > cr.bottom || r.width < 2) return;
      const left = r.left - cr.left;
      const bottom = cr.bottom - r.bottom;
      gl.setViewport(left, bottom, r.width, r.height);
      gl.setScissor(left, bottom, r.width, r.height);
      it.cam.aspect = r.width / r.height;
      // keep products framed on tall phone slots
      it.cam.zoom = Math.min(1, it.cam.aspect / 0.62);
      it.cam.updateProjectionMatrix();
      it.pivot.position.y = Math.sin(t * 0.9 + i * 1.7) * 0.08;
      it.pivot.rotation.set(0.05 * Math.sin(t * 0.5 + i), (p - 0.45) * 2.6 + Math.sin(t * 0.3 + i) * 0.15 - (i - 1) * 0.25, 0.04 * Math.sin(t * 0.7 + i));
      it.extra?.(t);
      gl.render(it.scene, it.cam);
    });
    gl.setScissorTest(false);
  }, 1);
  return null;
}
