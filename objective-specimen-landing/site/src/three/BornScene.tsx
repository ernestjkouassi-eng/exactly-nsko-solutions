import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { buildEnvironment } from './env';
import { makeGlyphAtlas } from './textures';
import { damp, mulberry } from '../lib/math';
import { isMobile, tier } from '../lib/device';
import type { Progress } from '../lib/useProgress';

const P_VS = /* glsl */ `
attribute vec3 aOrigin;
attribute vec4 aSeed; // speed, glyph, size, phase
uniform float uTime;
uniform float uSpin;
uniform float uPx;
varying float vA;
varying float vGlyph;
varying float vTint;
void main(){
  float life = fract(uTime * aSeed.x + aSeed.w);
  float c = cos(uSpin), s = sin(uSpin);
  vec3 o = vec3(c*aOrigin.x + s*aOrigin.z, aOrigin.y, -s*aOrigin.x + c*aOrigin.z);
  vec3 outward = normalize(vec3(o.x, 0.0, o.z) + 0.0001);
  vec3 p = o + outward * life * (1.2 + aSeed.z * 1.5) + vec3(0.0, life * 0.9, 0.0);
  p.x += sin(life * 6.0 + aSeed.w * 20.0) * 0.12;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPx * (0.6 + aSeed.z) * (1.0 - life * 0.5) / -mv.z;
  vA = smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.55, 1.0, life));
  vGlyph = aSeed.y;
  vTint = fract(aSeed.w * 7.0);
}`;
const P_FS = /* glsl */ `
uniform sampler2D uMap;
varying float vA;
varying float vGlyph;
varying float vTint;
void main(){
  vec2 uv = vec2((gl_PointCoord.x + vGlyph) * 0.5, 1.0 - gl_PointCoord.y);
  float a = texture2D(uMap, uv).a;
  vec3 col = vTint < 0.55 ? vec3(0.302,0.357,1.0) : (vTint < 0.85 ? vec3(0.667,0.698,1.0) : vec3(0.914,0.918,0.925));
  gl_FragColor = vec4(col * 1.4, a * vA * 0.85);
}`;

export default function BornScene({ progress, pointer }: { progress: { current: Progress }; pointer: { current: { x: number; y: number } } }) {
  const { scene, gl, camera, size } = useThree();
  const pd = useRef(0);
  const tilt = useRef({ x: 0, y: 0 });

  const B = useMemo(() => {
    const env = buildEnvironment(gl, { cobalt: 3 });
    const root = new THREE.Group();
    const helix = new THREE.Group();
    root.add(helix);
    const turns = 2.6;
    const len = 7.2;
    const R = 1.05;
    const per = tier === 0 ? 70 : tier === 1 ? 100 : 140;
    const beadGeo = new THREE.SphereGeometry(1, tier === 0 ? 12 : 20, tier === 0 ? 8 : 14);
    const glass = isMobile
      ? new THREE.MeshPhysicalMaterial({ color: '#4D5BFF', metalness: 0.2, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.82, envMapIntensity: 1.6 })
      : new THREE.MeshPhysicalMaterial({
          color: '#AAB2FF',
          metalness: 0,
          roughness: 0.04,
          transmission: 1,
          thickness: 0.35,
          ior: 1.5,
          attenuationColor: new THREE.Color('#2B3CFF'),
          attenuationDistance: 0.6,
          clearcoat: 1,
          envMapIntensity: 1.5,
        });
    const chrome = new THREE.MeshPhysicalMaterial({ color: '#E9EAEC', metalness: 1, roughness: 0.1, envMapIntensity: 1.3 });
    const cobalt = new THREE.MeshPhysicalMaterial({ color: '#1420E6', emissive: '#2B3CFF', emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.4, clearcoat: 1 });
    const A = new THREE.InstancedMesh(beadGeo, glass, per);
    const Bm = new THREE.InstancedMesh(beadGeo, chrome, per);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const origins: THREE.Vector3[] = [];
    const rnd = mulberry(9);
    for (let i = 0; i < per; i++) {
      const u = i / (per - 1);
      const a = u * Math.PI * 2 * turns;
      const y = (u - 0.5) * len;
      const s = 0.105 + 0.02 * Math.sin(u * 60);
      const pa = new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R);
      const pb = new THREE.Vector3(Math.cos(a + Math.PI) * R, y, Math.sin(a + Math.PI) * R);
      A.setMatrixAt(i, m.compose(pa, q, new THREE.Vector3(s, s, s)));
      Bm.setMatrixAt(i, m.compose(pb, q, new THREE.Vector3(s * 0.85, s * 0.85, s * 0.85)));
      origins.push(pa, pb);
    }
    helix.add(A, Bm);
    // rungs
    const nr = Math.floor(per / 4);
    const rungGeo = new THREE.CylinderGeometry(0.028, 0.028, 1, 8);
    const rungs = new THREE.InstancedMesh(rungGeo, cobalt, nr);
    for (let k = 0; k < nr; k++) {
      const u = (k * 4 + 2) / (per - 1);
      const a = u * Math.PI * 2 * turns;
      const y = (u - 0.5) * len;
      const pa = new THREE.Vector3(Math.cos(a) * R * 0.92, y, Math.sin(a) * R * 0.92);
      const pb = new THREE.Vector3(Math.cos(a + Math.PI) * R * 0.92, y, Math.sin(a + Math.PI) * R * 0.92);
      const mid = pa.clone().add(pb).multiplyScalar(0.5);
      const dir = pb.clone().sub(pa);
      const qq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      rungs.setMatrixAt(k, m.compose(mid, qq, new THREE.Vector3(1, dir.length(), 1)));
    }
    helix.add(rungs);

    // binary flecks drifting off the strands
    const np = tier === 0 ? 260 : tier === 1 ? 500 : 900;
    const pg = new THREE.BufferGeometry();
    const org = new Float32Array(np * 3);
    const seed = new Float32Array(np * 4);
    for (let i = 0; i < np; i++) {
      const o = origins[Math.floor(rnd() * origins.length)];
      org.set([o.x, o.y, o.z], i * 3);
      seed.set([0.05 + rnd() * 0.12, rnd() < 0.5 ? 0 : 1, rnd(), rnd()], i * 4);
    }
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(np * 3), 3));
    pg.setAttribute('aOrigin', new THREE.BufferAttribute(org, 3));
    pg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    const pm = new THREE.ShaderMaterial({
      vertexShader: P_VS,
      fragmentShader: P_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uSpin: { value: 0 }, uMap: { value: makeGlyphAtlas() }, uPx: { value: 90 } },
    });
    const pts = new THREE.Points(pg, pm);
    pts.frustumCulled = false;
    helix.add(pts);

    const key = new THREE.DirectionalLight('#E9EAEC', 1.2);
    key.position.set(-4, 6, 6);
    const rim = new THREE.PointLight('#2B3CFF', 60, 20, 2);
    rim.position.set(2, 0, -3);
    root.add(key, rim, new THREE.AmbientLight('#AAB2FF', 0.15));
    return { env, root, helix, pm };
  }, [gl]);

  useEffect(() => {
    scene.add(B.root);
    scene.environment = B.env;
    return () => {
      scene.remove(B.root);
      scene.environment = null;
    };
  }, [scene, B]);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const t = state.clock.elapsedTime;
    pd.current = damp(pd.current, progress.current.p, 5, dt);
    const p = pd.current;
    tilt.current.x = damp(tilt.current.x, pointer.current.y * 0.25, 3, dt);
    tilt.current.y = damp(tilt.current.y, pointer.current.x * 0.35, 3, dt);
    const spin = t * 0.22 + p * Math.PI * 1.6;
    B.helix.rotation.set(tilt.current.x, spin, -0.32 + tilt.current.y * 0.4);
    B.helix.position.y = Math.sin(t * 0.6) * 0.08;
    B.pm.uniforms.uTime.value = t;
    B.pm.uniforms.uPx.value = 70 * gl.getPixelRatio();
    const aspect = size.width / size.height;
    const zc = (aspect < 1 ? 11.5 : 9.5) - p * 1.6;
    camera.position.set(0, (0.5 - p) * 0.8, zc);
    camera.lookAt(0, 0, 0);
  });
  return null;
}
