import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { buildEnvironment } from './env';
import { buildHelixMark } from './helixGeo';
import { makeDotTexture } from './textures';
import { mulberry } from '../lib/math';
import { tier } from '../lib/device';

/** the mark, standing, glowing in the dark: waitlist backdrop */
export default function GlowHelixScene() {
  const { scene, gl, camera } = useThree();
  const B = useMemo(() => {
    const env = buildEnvironment(gl, { cobalt: 3.4 });
    const root = new THREE.Group();
    const { group, materials } = buildHelixMark({ length: 4.2, radius: 0.62, tube: 0.16, axis: 'y', seg: tier === 0 ? 100 : 180 });
    materials[0].emissiveIntensity = 1.6;
    root.add(group);
    const dot = makeDotTexture();
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: '#2B3CFF', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(7, 9, 1);
    halo.position.z = -1.5;
    root.add(halo);
    const n = tier === 0 ? 120 : 260;
    const pos = new Float32Array(n * 3);
    const rnd = mulberry(77);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 0.9 + rnd() * 2.6;
      pos.set([Math.cos(a) * r, (rnd() - 0.5) * 6, Math.sin(a) * r], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dust = new THREE.Points(g, new THREE.PointsMaterial({ map: dot, color: '#AAB2FF', size: 0.07, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    root.add(dust);
    const rim = new THREE.PointLight('#2B3CFF', 50, 12, 2);
    rim.position.set(0, 0, -2);
    root.add(rim, new THREE.DirectionalLight('#E9EAEC', 1.2));
    return { env, root, group, dust, halo };
  }, [gl]);
  useEffect(() => {
    scene.add(B.root);
    scene.environment = B.env;
    camera.position.set(0, 0, 9);
    camera.lookAt(0, 0, 0);
    return () => {
      scene.remove(B.root);
      scene.environment = null;
    };
  }, [scene, B, camera]);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    B.group.rotation.set(0.12, t * 0.35, -0.22);
    B.group.position.y = Math.sin(t * 0.7) * 0.1;
    B.dust.rotation.y = -t * 0.05;
    (B.halo.material as THREE.SpriteMaterial).opacity = 0.42 + Math.sin(t * 1.3) * 0.08;
  });
  return null;
}
