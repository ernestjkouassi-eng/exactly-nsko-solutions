import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { makeCloudAtlas, makeShaftTexture } from './textures';
import { damp, ease, lerp, mulberry } from '../lib/math';
import { tier } from '../lib/device';
import type { Progress } from '../lib/useProgress';

const CLOUD_VS = /* glsl */ `
attribute vec4 aData; // atlas index, alpha, side (-1 / 1), spin
uniform float uPart;
uniform float uTime;
varying vec2 vUv;
varying float vAlpha;
void main(){
  vec4 wp = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
  // part: push clouds away from the centre line
  vec2 dir = normalize(wp.xy + vec2(aData.z * 0.001, 0.0001));
  wp.xy += dir * uPart * (6.0 + abs(wp.z) * 0.12);
  wp.x += sin(uTime * 0.05 + aData.w * 10.0) * 0.6;
  vec4 mv = viewMatrix * wp;
  vec2 sc = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
  float c = cos(aData.w), s = sin(aData.w);
  vec2 q = mat2(c,-s,s,c) * position.xy;
  mv.xy += q * sc;
  gl_Position = projectionMatrix * mv;
  float depth = -mv.z;
  float a = aData.y;
  a *= smoothstep(0.8, 6.0, depth);       // fade as we pass through
  a *= 1.0 - smoothstep(38.0, 60.0, depth); // fade in from the distance
  vAlpha = a;
  float idx = aData.x;
  vUv = (uv + vec2(mod(idx, 2.0), floor(idx / 2.0))) * 0.5;
}`;
const CLOUD_FS = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uTint;
varying vec2 vUv;
varying float vAlpha;
void main(){
  vec4 c = texture2D(uMap, vUv);
  float lum = mix(0.62, 1.06, smoothstep(0.15, 0.85, fract(vUv.y * 2.0)));
  gl_FragColor = vec4(c.rgb * uTint * lum, min(1.0, c.a * vAlpha * 1.25));
  #include <colorspace_fragment>
}`;

function beam(a: THREE.Vector3, b: THREE.Vector3, t: number, m: THREE.Matrix4) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.compose(mid, q, new THREE.Vector3(t, len, t));
  return m;
}

/** a steel-truss hall: portal frames, roof trusses, purlins, racks, a window wall at the far end */
function buildGym() {
  const g = new THREE.Group();
  const mats: THREE.Matrix4[] = [];
  const add = (a: [number, number, number], b: [number, number, number], t: number) => mats.push(beam(new THREE.Vector3(...a), new THREE.Vector3(...b), t, new THREE.Matrix4()));
  const z0 = -62;
  const frames = tier === 0 ? 8 : 11;
  const W = 9;
  const H = 9;
  for (let f = 0; f < frames; f++) {
    const z = z0 - f * 6;
    add([-W, 0, z], [-W, H, z], 0.45);
    add([W, 0, z], [W, H, z], 0.45);
    // truss: bottom chord, sloped top chords, warren web
    add([-W, H, z], [W, H, z], 0.22);
    add([-W, H, z], [0, H + 3.2, z], 0.22);
    add([0, H + 3.2, z], [W, H, z], 0.22);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const x0 = -W + (i / n) * 2 * W;
      const x1 = -W + ((i + 1) / n) * 2 * W;
      const top = (x: number) => H + 3.2 * (1 - Math.abs(x) / W);
      const up = i % 2 === 0;
      add([up ? x0 : x0, up ? H : top(x0), z], [x1, up ? top(x1) : H, z], 0.1);
      add([x1, H, z], [x1, top(x1), z], 0.08);
    }
    // knee braces
    add([-W, H - 2, z], [-W + 2, H, z], 0.14);
    add([W, H - 2, z], [W - 2, H, z], 0.14);
  }
  const zEnd = z0 - (frames - 1) * 6;
  for (const x of [-W, -W / 2, 0, W / 2, W]) {
    const top = H + 3.2 * (1 - Math.abs(x) / W);
    add([x, top, z0], [x, top, zEnd], 0.14);
  }
  add([-W, 3.2, z0], [-W, 3.2, zEnd], 0.12);
  add([W, 3.2, z0], [W, 3.2, zEnd], 0.12);
  // squat racks + a loaded bar (silhouettes, no people)
  for (const [x, z] of [
    [-4.5, z0 - 14],
    [4.5, z0 - 20],
    [-4.5, z0 - 30],
  ] as const) {
    for (const dx of [-1, 1]) for (const dz of [-0.6, 0.6]) add([x + dx, 0, z + dz], [x + dx, 4.2, z + dz], 0.12);
    add([x - 1, 4.2, z - 0.6], [x + 1, 4.2, z - 0.6], 0.1);
    add([x - 1, 4.2, z + 0.6], [x + 1, 4.2, z + 0.6], 0.1);
    add([x - 1.8, 2.6, z], [x + 1.8, 2.6, z], 0.06);
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  const steel = new THREE.MeshStandardMaterial({ color: '#050609', roughness: 0.55, metalness: 0.7 });
  const inst = new THREE.InstancedMesh(box, steel, mats.length);
  mats.forEach((m, i) => inst.setMatrixAt(i, m));
  g.add(inst);
  // plates on the bars
  const plateGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.22, 28);
  plateGeo.rotateZ(Math.PI / 2);
  for (const [x, z] of [
    [-4.5, z0 - 14],
    [4.5, z0 - 20],
    [-4.5, z0 - 30],
  ] as const)
    for (const dx of [-1.45, 1.45]) {
      const p = new THREE.Mesh(plateGeo, steel);
      p.position.set(x + dx, 2.6, z);
      g.add(p);
    }

  // far wall: a big window of light, divided by mullions
  const zw = zEnd - 4;
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2 * W + 2, H + 4), new THREE.MeshBasicMaterial({ color: new THREE.Color('#E9EAEC').multiplyScalar(1.6), fog: false }));
  win.position.set(0, (H + 4) / 2, zw);
  g.add(win);
  const mull: THREE.Matrix4[] = [];
  for (let i = -4; i <= 4; i++) mull.push(beam(new THREE.Vector3(i * 2.25, 0, zw + 0.1), new THREE.Vector3(i * 2.25, H + 4, zw + 0.1), 0.18, new THREE.Matrix4()));
  for (let j = 1; j < 5; j++) mull.push(beam(new THREE.Vector3(-W - 1, j * 2.6, zw + 0.1), new THREE.Vector3(W + 1, j * 2.6, zw + 0.1), 0.14, new THREE.Matrix4()));
  const mi = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: '#050609' }), mull.length);
  mull.forEach((m, i) => mi.setMatrixAt(i, m));
  g.add(mi);
  // cobalt dawn above the window line
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2 * W + 2, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color('#2B3CFF').multiplyScalar(1.4), fog: false, transparent: true, opacity: 0.85 }));
  sky.position.set(0, H + 4 + 1.5, zw - 0.05);
  g.add(sky);

  // floor: dark, glossy
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * W + 4, 90), new THREE.MeshStandardMaterial({ color: '#22252E', roughness: 0.85, metalness: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, z0 - 30);
  g.add(floor);
  // reflection streak of the window on the floor
  const streak = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 60),
    new THREE.MeshBasicMaterial({ map: makeShaftTexture(), color: '#AAB2FF', transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
  );
  streak.rotation.x = -Math.PI / 2;
  streak.rotation.z = Math.PI;
  streak.position.set(0, 0.02, zw + 30);
  g.add(streak);

  // side walls: dark cladding with a row of high clerestory windows
  const wallMat = new THREE.MeshStandardMaterial({ color: '#14161C', roughness: 0.9, metalness: 0.1 });
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#E9EAEC') });
  const len = (frames - 1) * 6 + 8;
  for (const sx of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(len, H + 1), wallMat);
    wall.position.set(sx * (W + 0.3), (H + 1) / 2, z0 - len / 2 + 4);
    wall.rotation.y = -sx * Math.PI / 2;
    g.add(wall);
    for (let f = 0; f < frames - 1; f++) {
      const wz = z0 - 3 - f * 6;
      const w = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.6), winMat);
      w.position.set(sx * (W + 0.25), H - 1.4, wz);
      w.rotation.y = -sx * Math.PI / 2;
      g.add(w);
    }
  }
  // light shafts falling from the clerestory windows
  const shaftTex = makeShaftTexture();
  const shafts: THREE.Mesh[] = [];
  const nS = tier === 0 ? 6 : 10;
  for (let i = 0; i < nS; i++) {
    const sx = i % 2 ? 1 : -1;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 16),
      new THREE.MeshBasicMaterial({ map: shaftTex, color: '#E9EAEC', transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    );
    const z = z0 - 3 - Math.floor(i / 2) * 12 - (i % 2) * 6;
    m.position.set(sx * (W - 4.2), H - 1.4 - 6.2, z);
    m.rotation.set(0, 0, sx * 0.62);
    g.add(m);
    shafts.push(m);
  }
  return { g, shafts, zEnd };
}

export default function AscentScene({ progress }: { progress: { current: Progress } }) {
  const { scene, camera, gl } = useThree();
  const pd = useRef(0);

  const B = useMemo(() => {
    const root = new THREE.Group();
    const n = tier === 0 ? 40 : tier === 1 ? 56 : 80;
    const rnd = mulberry(3);
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VS,
      fragmentShader: CLOUD_FS,
      transparent: true,
      depthWrite: false,
      uniforms: { uMap: { value: makeCloudAtlas() }, uPart: { value: 0 }, uTime: { value: 0 }, uTint: { value: new THREE.Color('#ffffff') } },
    });
    const clouds = new THREE.InstancedMesh(geo, mat, n);
    const data = new Float32Array(n * 4);
    const m = new THREE.Matrix4();
        for (let i = 0; i < n; i++) {
      // a sea of cloud below the horizon, thickening towards the hall
      const u = (n - 1 - i) / n; // far first, for blending order
      const z = -2 - u * 52 - rnd() * 2;
      const x = (rnd() - 0.5) * (14 + u * 30);
      const y = -2.6 + rnd() * 3.2 + (rnd() < 0.25 ? 2.2 : 0);
      const s = 6 + rnd() * 9 + u * 6;
      m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(s, s * 0.62, s));
      clouds.setMatrixAt(i, m);
      data[i * 4] = Math.floor(rnd() * 4);
      data[i * 4 + 1] = 0.55 + rnd() * 0.45;
      data[i * 4 + 2] = x >= 0 ? 1 : -1;
      data[i * 4 + 3] = (rnd() - 0.5) * 0.4;
    }
    // sort far to near once (camera only moves forward through them)
    clouds.geometry.setAttribute('aData', new THREE.InstancedBufferAttribute(data, 4));
    clouds.frustumCulled = false;
    clouds.renderOrder = 5;
    root.add(clouds);

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(160, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uMix: { value: 1 } },
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform float uMix; varying vec3 vP;
          void main(){
            float h = vP.y;
            vec3 top = vec3(0.078,0.125,0.902);   // cobalt
            vec3 mid = vec3(0.667,0.698,1.0);     // label periwinkle
            vec3 hor = vec3(0.914,0.918,0.925);   // bone
            vec3 c = mix(hor, mid, smoothstep(0.0, 0.18, h));
            c = mix(c, top, smoothstep(0.18, 0.75, h));
            c = mix(c, hor, smoothstep(0.0, -0.2, h));
            float sun = pow(max(dot(vP, normalize(vec3(0.0, 0.05, -1.0))), 0.0), 60.0);
            c += vec3(1.0) * sun * 0.6;
            vec3 hall = vec3(0.078,0.086,0.11);
            gl_FragColor = vec4(mix(hall, c, uMix), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    sky.renderOrder = -1;
    root.add(sky);
    const gym = buildGym();
    root.add(gym.g);

    const sun = new THREE.DirectionalLight('#E9EAEC', 1.2);
    sun.position.set(0, 10, -150);
    sun.target.position.set(0, 0, -40);
    const amb = new THREE.HemisphereLight('#AAB2FF', '#050609', 0.35);
    const cob = new THREE.PointLight('#2B3CFF', 80, 40, 1.5);
    cob.position.set(0, 12, -80);
    root.add(sun, sun.target, amb, cob);
    return { root, clouds, mat, gym, sky };
  }, []);

  useEffect(() => {
    scene.add(B.root);
    const fog = new THREE.Fog('#22252E', 10, 75);
    scene.fog = fog;
    return () => {
      scene.remove(B.root);
      scene.fog = null;
    };
  }, [scene, B]);

  const bg = useMemo(() => ({ c: new THREE.Color(), a: new THREE.Color('#AAB2FF'), b: new THREE.Color('#14161C'), f: new THREE.Color('#AAB2FF') }), []);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    pd.current = damp(pd.current, progress.current.p, 4.5, dt);
    const p = pd.current;
    const t = state.clock.elapsedTime;
    B.mat.uniforms.uTime.value = t;
    // fly forward through the bank, then the cloud parts
    const fly = ease(p, 0.0, 0.78);
    const z = lerp(4, -54, fly);
    const part = ease(p, 0.42, 0.8);
    B.mat.uniforms.uPart.value = part;
    B.gym.g.visible = p > 0.55;
    const dive = ease(p, 0.05, 0.4);
    const camY = lerp(3.4, 0.2, dive) + lerp(0, 2.6, ease(p, 0.55, 0.95));
    camera.position.set(Math.sin(t * 0.2) * 0.15, camY, z);
    const look = new THREE.Vector3(0, lerp(2.6, 0.3, dive) + lerp(0, 4.6, ease(p, 0.55, 1)), z - 10);
    camera.lookAt(look);
    camera.rotation.z = Math.sin(t * 0.3) * 0.01;
    // atmosphere: bright inside the cloud, graphite haze in the hall
    const inCloud = 1 - ease(p, 0.45, 0.82);
    bg.c.copy(bg.b).lerp(bg.f, inCloud);
    gl.setClearColor(bg.c, 1);
    ((B.sky.material as THREE.ShaderMaterial).uniforms.uMix.value = inCloud);
    B.sky.position.copy(camera.position);
    if (scene.fog) {
      (scene.fog as THREE.Fog).color.copy(bg.c);
      (scene.fog as THREE.Fog).near = lerp(2, 10, 1 - inCloud);
      (scene.fog as THREE.Fog).far = lerp(30, 80, 1 - inCloud);
    }
    B.gym.shafts.forEach((s, i) => ((s.material as THREE.MeshBasicMaterial).opacity = (0.2 + 0.07 * Math.sin(t * 0.4 + i)) * (1 - inCloud)));
  });
  return null;
}
