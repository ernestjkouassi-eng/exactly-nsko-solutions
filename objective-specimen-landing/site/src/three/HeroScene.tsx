import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { buildEnvironment } from './env';
import { buildHelixMark } from './helixGeo';
import { buildTub } from './tub';
import { makeDotTexture } from './textures';
import { damp, ease, lerp, mulberry, seg, smooth } from '../lib/math';
import { tier } from '../lib/device';
import type { Progress } from '../lib/useProgress';

const LIQ = {
  color: new THREE.Color('#050609'),
  roughness: 0.06,
  metalness: 0.0,
  clearcoat: 1,
  clearcoatRoughness: 0.03,
  envMapIntensity: 1.35,
};

const HEIGHT_GLSL = /* glsl */ `
uniform float uTime, uMound, uRing, uRingAmp, uBase, uDip, uTub;
uniform vec2 uBasePos;
varying float vPoolR;
float hgt(vec2 p){
  float r = length(p);
  float h = 0.0;
  float calm = 0.55 + 0.45 * smoothstep(0.6, 3.0, r);
  h += calm * 0.011*sin(p.x*1.25 + uTime*0.55) * sin(p.y*1.05 - uTime*0.42);
  h += calm * 0.004*sin(p.x*3.1 - p.y*2.3 + uTime*1.1);
  h += 0.0025*sin(r*9.0 - uTime*1.4) * exp(-r*0.35);
  h += uMound * 0.30 * exp(-r*r*1.5);
  float d = r - uRing;
  h += uRingAmp * 0.085 * exp(-d*d*9.0) * cos(d*13.0);
  h -= uDip * 0.14 * exp(-r*r*4.0);
  vec2 q = p - uBasePos;
  h += uBase * 0.20 * exp(-dot(q,q)*12.0);
  h += uTub * 0.42 * exp(-pow(max(r-0.62,0.0),2.0)*30.0);
  return h;
}
`;

function liquidMaterial(uniforms: Record<string, THREE.IUniform>) {
  const m = new THREE.MeshPhysicalMaterial({ ...LIQ, transparent: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + HEIGHT_GLSL)
      .replace(
        '#include <beginnormal_vertex>',
        `float h0 = hgt(position.xz);
         float EPS = 0.025;
         float hx = hgt(position.xz + vec2(EPS, 0.0));
         float hz = hgt(position.xz + vec2(0.0, EPS));
         vec3 objectNormal = normalize(vec3(h0 - hx, EPS, h0 - hz));
         vPoolR = length(position.xz);`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, position.y + h0, position.z);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPoolR;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
         gl_FragColor.a *= 1.0 - smoothstep(2.8, 7.0, vPoolR);`,
      );
  };
  return m;
}

/** dense in the centre, sparse at the edges */
function poolGeometry(segs: number, R: number) {
  const g = new THREE.PlaneGeometry(2, 2, segs, segs);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const f = (u: number) => R * (0.22 * u + 0.78 * u * u * u);
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, f(pos.getX(i)));
    pos.setZ(i, f(pos.getZ(i)));
  }
  g.computeBoundingSphere();
  return g;
}

function spikeGeometry() {
  const pts: THREE.Vector2[] = [];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(new THREE.Vector2(0.5 * Math.pow(1 - t, 2.3) + 0.006 * (1 - t), t));
  }
  return new THREE.LatheGeometry(pts, 10);
}

/** CPU tube with a growing, tapering tip, rebuilt each frame */
class Tendril {
  rings: number;
  radial: number;
  geo: THREE.BufferGeometry;
  pos: Float32Array;
  nor: Float32Array;
  constructor(rings: number, radial: number) {
    this.rings = rings;
    this.radial = radial;
    const vc = rings * (radial + 1);
    this.pos = new Float32Array(vc * 3);
    this.nor = new Float32Array(vc * 3);
    const idx: number[] = [];
    for (let i = 0; i < rings - 1; i++)
      for (let j = 0; j < radial; j++) {
        const a = i * (radial + 1) + j;
        const b = a + radial + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    this.geo = new THREE.BufferGeometry();
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6);
  }
  update(curve: THREE.CatmullRomCurve3, grow: number, radius: (t: number) => number) {
    const { rings, radial, pos, nor } = this;
    curve.updateArcLengths();
    const T = new THREE.Vector3();
    const N = new THREE.Vector3();
    const B = new THREE.Vector3();
    const P = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    let k = 0;
    for (let i = 0; i < rings; i++) {
      const t = (grow * i) / (rings - 1);
      curve.getPointAt(Math.min(t, 1), P);
      curve.getTangentAt(Math.min(t, 1), T);
      if (i === 0) {
        N.crossVectors(T, up);
        if (N.lengthSq() < 1e-4) N.set(1, 0, 0);
        N.normalize();
      } else {
        N.sub(T.clone().multiplyScalar(N.dot(T))).normalize();
      }
      B.crossVectors(T, N).normalize();
      const tipT = grow > 0 ? (grow - t) / Math.max(grow, 1e-3) : 0;
      const taper = smooth(Math.min(1, tipT / 0.12));
      const r = radius(t) * (0.15 + 0.85 * taper) * (grow > 0.001 ? 1 : 0);
      for (let j = 0; j <= radial; j++) {
        const a = (j / radial) * Math.PI * 2;
        const cx = Math.cos(a);
        const sy = Math.sin(a);
        const nx = N.x * cx + B.x * sy;
        const ny = N.y * cx + B.y * sy;
        const nz = N.z * cx + B.z * sy;
        pos[k] = P.x + nx * r;
        pos[k + 1] = P.y + ny * r;
        pos[k + 2] = P.z + nz * r;
        nor[k] = nx;
        nor[k + 1] = ny;
        nor[k + 2] = nz;
        k += 3;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
  }
}

type Key = { p: number; pos: [number, number, number]; tgt: [number, number, number] };
const KEYS: Key[] = [
  { p: 0.0, pos: [0, 1.55, 5.1], tgt: [0, 0.3, 0] },
  { p: 0.3, pos: [0.75, 1.3, 4.2], tgt: [0.35, 0.45, 0] },
  { p: 0.48, pos: [0.1, 2.1, 4.6], tgt: [0, 0.15, 0] },
  { p: 0.62, pos: [-0.35, 0.95, 4.3], tgt: [0, 0.5, 0] },
  { p: 0.86, pos: [0, 1.05, 5.3], tgt: [0, 0.95, 0] },
  { p: 1.0, pos: [0, 0.95, 5.1], tgt: [0, 1.0, 0] },
];
function camAt(p: number, outPos: THREE.Vector3, outTgt: THREE.Vector3) {
  let i = 0;
  while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = smooth(seg(p, a.p, b.p));
  outPos.set(lerp(a.pos[0], b.pos[0], t), lerp(a.pos[1], b.pos[1], t), lerp(a.pos[2], b.pos[2], t));
  outTgt.set(lerp(a.tgt[0], b.tgt[0], t), lerp(a.tgt[1], b.tgt[1], t), lerp(a.tgt[2], b.tgt[2], t));
}

export default function HeroScene({ progress, pointer }: { progress: { current: Progress }; pointer: { current: { x: number; y: number } } }) {
  const { gl, scene, camera, size } = useThree();
  const pd = useRef(0);

  const built = useMemo(() => {
    const env = buildEnvironment(gl, { top: 0.25, cobalt: 1.7, bandH: 1.1, strips: 1.2 });
    const root = new THREE.Group();
    const uniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uMound: { value: 0 },
      uRing: { value: 0 },
      uRingAmp: { value: 0 },
      uBase: { value: 0 },
      uDip: { value: 0 },
      uTub: { value: 0 },
      uBasePos: { value: new THREE.Vector2(1.35, 0.55) },
    };
    const segs = tier === 0 ? 130 : tier === 1 ? 170 : 230;
    const pool = new THREE.Mesh(poolGeometry(segs, 12), liquidMaterial(uniforms));
    pool.renderOrder = 1;
    root.add(pool);

    // helix mark resting on the surface
    const helixPivot = new THREE.Group();
    const { group: helix } = buildHelixMark({ length: 1.75, radius: 0.25, tube: 0.07, seg: tier === 0 ? 80 : 140 });
    helixPivot.add(helix);
    root.add(helixPivot);

    // tendril
    const tendril = new Tendril(tier === 0 ? 70 : 110, tier === 0 ? 10 : 14);
    const glossy = new THREE.MeshPhysicalMaterial({ ...LIQ });
    const tendrilMesh = new THREE.Mesh(tendril.geo, glossy);
    tendrilMesh.frustumCulled = false;
    root.add(tendrilMesh);

    // ferrofluid spikes
    const nSp = tier === 0 ? 64 : tier === 1 ? 90 : 120;
    const spikes = new THREE.InstancedMesh(spikeGeometry(), glossy, nSp);
    spikes.frustumCulled = false;
    const rnd = mulberry(11);
    const R = 1.15;
    const sp = Array.from({ length: nSp }, (_, i) => {
      const r = R * Math.sqrt((i + 0.5) / nSp);
      const a = i * 2.39996323;
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        r: r / R,
        h: (1.0 - 0.62 * (r / R) ** 2) * (0.82 + rnd() * 0.32),
        w: 0.2 * (1 - 0.3 * (r / R)) * (0.85 + rnd() * 0.3),
        ph: rnd() * 6.28,
        a,
      };
    });
    root.add(spikes);

    // product
    const tub = buildTub({
      label: {
        name: 'ENCODE',
        sub: 'Creatine Monohydrate',
        index: '001',
        specs: ['5 g per serving', '60 servings', 'Micronised · Unflavoured', 'Net wt 300 g'],
      },
      seg: tier === 0 ? 48 : 72,
    });
    root.add(tub.group);

    // DNA strands coiling around the tub
    const nb = tier === 0 ? 90 : 170;
    const beadGeo = new THREE.SphereGeometry(1, 14, 10);
    const beadA = new THREE.InstancedMesh(
      beadGeo,
      new THREE.MeshPhysicalMaterial({ color: '#2B3CFF', emissive: '#2B3CFF', emissiveIntensity: 1.4, roughness: 0.2, metalness: 0.3, clearcoat: 1 }),
      nb,
    );
    const beadB = new THREE.InstancedMesh(beadGeo, new THREE.MeshPhysicalMaterial({ color: '#E9EAEC', metalness: 1, roughness: 0.12 }), nb);
    beadA.frustumCulled = beadB.frustumCulled = false;
    root.add(beadA, beadB);
    const glowGeo = new THREE.BufferGeometry();
    const glowPos = new Float32Array(nb * 3);
    glowGeo.setAttribute('position', new THREE.BufferAttribute(glowPos, 3));
    const glow = new THREE.Points(
      glowGeo,
      new THREE.PointsMaterial({ map: makeDotTexture(), color: '#4D5BFF', size: 0.42, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }),
    );
    glow.frustumCulled = false;
    root.add(glow);
    const rungGeo = new THREE.BufferGeometry();
    const rungPos = new Float32Array(Math.ceil(nb / 3) * 6);
    rungGeo.setAttribute('position', new THREE.BufferAttribute(rungPos, 3));
    const rungs = new THREE.LineSegments(rungGeo, new THREE.LineBasicMaterial({ color: '#AAB2FF', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    rungs.frustumCulled = false;
    root.add(rungs);

    // lights
    const key = new THREE.DirectionalLight('#E9EAEC', 1.6);
    key.position.set(-3, 5, 4);
    const rim = new THREE.PointLight('#2B3CFF', 40, 12, 2);
    rim.position.set(0.5, 2.2, -2.6);
    const rim2 = new THREE.PointLight('#4D5BFF', 14, 8, 2);
    rim2.position.set(-2.4, 0.6, -1);
    const amb = new THREE.AmbientLight('#AAB2FF', 0.12);
    root.add(key, rim, rim2, amb);

    return { env, root, uniforms, pool, helixPivot, helix, tendril, tendrilMesh, spikes, sp, tub, beadA, beadB, glow, glowPos, rungs, rungPos, nb };
  }, [gl]);

  useEffect(() => {
    scene.add(built.root);
    scene.environment = built.env;
    return () => {
      scene.remove(built.root);
      scene.environment = null;
    };
  }, [scene, built]);

  const tmp = useMemo(
    () => ({
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      e: new THREE.Euler(),
      s: new THREE.Vector3(),
      v: new THREE.Vector3(),
      pos: new THREE.Vector3(),
      tgt: new THREE.Vector3(),
      look: new THREE.Vector3(0, 0.3, 0),
      pts: Array.from({ length: 4 + 26 }, () => new THREE.Vector3()),
      curve: null as THREE.CatmullRomCurve3 | null,
      helixMat: new THREE.Matrix4(),
    }),
    [],
  );

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const t = state.clock.elapsedTime;
    pd.current = damp(pd.current, progress.current.p, 5.5, dt);
    const p = pd.current;
    const B = built;
    const U = B.uniforms;
    U.uTime.value = t;

    // phases
    const grow = ease(p, 0.07, 0.36);
    const pull = ease(p, 0.37, 0.52);
    const spikeIn = seg(p, 0.5, 0.63);
    const spikeOut = ease(p, 0.66, 0.79);
    const rise = ease(p, 0.64, 0.84);
    const matte = ease(p, 0.72, 0.88);
    const coil = ease(p, 0.8, 0.96);

    U.uBase.value = ease(p, 0.05, 0.14) * (1 - ease(p, 0.44, 0.56));
    U.uDip.value = Math.sin(Math.PI * seg(p, 0.4, 0.58));
    U.uRing.value = 0.25 + 3.8 * seg(p, 0.45, 0.66);
    U.uRingAmp.value = Math.sin(Math.PI * seg(p, 0.45, 0.66));
    U.uMound.value = smooth(Math.min(1, spikeIn * 1.6)) * (1 - spikeOut * 0.85);
    U.uTub.value = Math.sin(Math.PI * rise) * 0.9;

    // helix: bobbing on the surface, stops spinning when grabbed, then pulled under
    const grab = ease(p, 0.24, 0.34);
    const lift = ease(p, 0.2, 0.33) * (1 - pull);
    const yaw = -0.38;
    B.helixPivot.position.set(0, 0.1 + Math.sin(t * 0.9) * 0.02 * (1 - grab) + lift * 0.55 - pull * 1.25, 0);
    B.helixPivot.rotation.set(Math.sin(t * 0.5) * 0.04 * (1 - grab), yaw, Math.sin(t * 0.7) * 0.03 * (1 - grab) - pull * 0.35);
    B.helix.rotation.x += dt * 0.35 * (1 - grab);
    B.helixPivot.visible = pull < 0.999;

    // tendril path (world space)
    const pts = tmp.pts;
    const drop = pull * 1.7;
    const up = lift * 0.35;
    pts[0].set(1.35, -0.25, 0.55);
    pts[1].set(1.45, 0.5 + up * 0.6 - drop * 0.6, 0.5);
    pts[2].set(1.32, 1.0 + up - drop * 0.85, 0.3);
    pts[3].set(1.02, 0.95 + up - drop, 0.06);
    B.helixPivot.updateMatrixWorld();
    const coilN = pts.length - 4;
    const tighten = 0.34 - 0.07 * ease(p, 0.32, 0.4);
    for (let i = 0; i < coilN; i++) {
      const u = i / (coilN - 1);
      const a = Math.PI / 2 + u * Math.PI * 2 * 2.1;
      const x = 0.8 - u * 1.55;
      pts[4 + i].set(x, Math.sin(a) * tighten, Math.cos(a) * tighten).applyMatrix4(B.helixPivot.matrixWorld);
    }
    if (!tmp.curve) tmp.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const vis = grow > 0.002 && pull < 0.999;
    B.tendrilMesh.visible = vis;
    if (vis) B.tendril.update(tmp.curve, grow, (u) => lerp(0.115, 0.05, smooth(Math.min(1, u * 1.6))));

    // spikes
    for (let i = 0; i < B.sp.length; i++) {
      const s = B.sp[i];
      const local = Math.max(0, Math.min(1, spikeIn * 1.5 - s.r * 0.5));
      const g = smooth(local) * (1 - spikeOut);
      const breathe = 1 + 0.07 * Math.sin(t * 2.2 + s.ph);
      const h = s.h * g * breathe * 0.95;
      const pullIn = 1 - spikeOut * 0.65;
      const x = s.x * pullIn;
      const z = s.z * pullIn;
      const rr = Math.hypot(x, z);
      const base = 0.3 * U.uMound.value * Math.exp(-rr * rr * 1.5) - 0.03;
      const tilt = s.r * 0.55;
      tmp.e.set(Math.sin(s.a) * tilt, 0, -Math.cos(s.a) * tilt);
      tmp.q.setFromEuler(tmp.e);
      tmp.s.set(s.w * (0.4 + 0.6 * g), Math.max(h, 1e-4), s.w * (0.4 + 0.6 * g));
      tmp.v.set(x, base, z);
      tmp.m.compose(tmp.v, tmp.q, tmp.s);
      B.spikes.setMatrixAt(i, tmp.m);
    }
    B.spikes.instanceMatrix.needsUpdate = true;
    B.spikes.visible = spikeIn > 0 && spikeOut < 1;

    // tub: assembled out of the liquid, glossy until it becomes matte
    const float = Math.sin(t * 0.8) * 0.05 * rise;
    B.tub.group.position.set(0, lerp(-1.7, 1.02, rise) + float, 0);
    B.tub.group.rotation.set(0.04 * Math.sin(t * 0.6), -2.4 * (1 - rise) + Math.sin(t * 0.32) * 0.55 * rise + pointer.current.x * 0.3 * rise, 0.05 * Math.sin(t * 0.5) * rise);
    B.tub.group.visible = rise > 0.001;
    B.tub.body.roughness = lerp(0.05, 0.55, matte);
    B.tub.body.clearcoat = lerp(1, 0.2, matte);
    B.tub.sleeve.opacity = matte;
    B.tub.sleeve.visible = matte > 0.01;

    // DNA coil
    const nb = B.nb;
    const ty = B.tub.group.position.y;
    const showA = coil > 0.001;
    B.beadA.visible = B.beadB.visible = showA;
    for (let i = 0; i < nb; i++) {
      const u = i / (nb - 1);
      const on = smooth(Math.max(0, Math.min(1, (coil * 1.25 - u) * 6)));
      const a = u * Math.PI * 2 * 2.2 + t * 0.55;
      const rad = 0.98 + 0.05 * Math.sin(u * 9 + t);
      const y = ty - 1.0 + u * 2.15;
      const sc = 0.026 * on * (0.85 + 0.3 * Math.sin(u * 60));
      tmp.q.identity();
      tmp.s.setScalar(Math.max(sc, 1e-4));
      tmp.v.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
      tmp.m.compose(tmp.v, tmp.q, tmp.s);
      B.beadA.setMatrixAt(i, tmp.m);
      B.glowPos[i * 3] = tmp.v.x;
      B.glowPos[i * 3 + 1] = tmp.v.y;
      B.glowPos[i * 3 + 2] = tmp.v.z;
      const ax = tmp.v.x,
        ay = tmp.v.y,
        az = tmp.v.z;
      tmp.v.set(Math.cos(a + Math.PI) * rad, y, Math.sin(a + Math.PI) * rad);
      tmp.m.compose(tmp.v, tmp.q, tmp.s);
      B.beadB.setMatrixAt(i, tmp.m);
      if (i % 3 === 0 && (i / 3) * 6 + 5 < B.rungPos.length) {
        const k = (i / 3) * 6;
        const o = on > 0.5 ? 1 : 0;
        B.rungPos[k] = ax;
        B.rungPos[k + 1] = ay;
        B.rungPos[k + 2] = az;
        B.rungPos[k + 3] = o ? tmp.v.x : ax;
        B.rungPos[k + 4] = o ? tmp.v.y : ay;
        B.rungPos[k + 5] = o ? tmp.v.z : az;
      }
    }
    B.beadA.instanceMatrix.needsUpdate = true;
    B.beadB.instanceMatrix.needsUpdate = true;
    (B.glow.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (B.glow.material as THREE.PointsMaterial).opacity = 0.55 * coil;
    (B.rungs.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (B.rungs.material as THREE.LineBasicMaterial).opacity = 0.3 * coil;

    // camera
    camAt(p, tmp.pos, tmp.tgt);
    const aspect = size.width / size.height;
    const back = aspect < 1 ? 1 + (1 - aspect) * 1.05 : 1;
    tmp.pos.sub(tmp.tgt).multiplyScalar(back).add(tmp.tgt);
    tmp.pos.x += pointer.current.x * 0.25;
    tmp.pos.y += pointer.current.y * 0.12;
    camera.position.lerp(tmp.pos, 1 - Math.exp(-6 * dt));
    tmp.look.lerp(tmp.tgt, 1 - Math.exp(-6 * dt));
    camera.lookAt(tmp.look);
  });

  return null;
}
