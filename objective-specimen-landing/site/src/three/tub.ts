import * as THREE from 'three';
import { makeLabelTexture, makeLidTexture, type LabelSpec } from './textures';

function lathe(points: [number, number][], seg: number) {
  const g = new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  g.computeVertexNormals();
  return g;
}

function roundedCorner(out: [number, number][], cx: number, cy: number, r: number, a0: number, a1: number, n = 6) {
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
}

export type Tub = {
  group: THREE.Group;
  body: THREE.MeshPhysicalMaterial;
  sleeve: THREE.MeshStandardMaterial;
  lid: THREE.Group;
  height: number;
};

/**
 * Supplement tub: matte body, lid, wrap-around label sleeve (canvas texture), and lid-top mark.
 * Origin is the tub's centre.
 */
export function buildTub(opts: {
  radius?: number;
  height?: number;
  color?: string;
  label: LabelSpec;
  open?: boolean;
  seg?: number;
}): Tub {
  const r = opts.radius ?? 0.62;
  const H = opts.height ?? 1.3;
  const seg = opts.seg ?? 64;
  const group = new THREE.Group();
  const body = new THREE.MeshPhysicalMaterial({
    color: opts.color ?? '#0c0e13',
    roughness: 0.55,
    metalness: 0.15,
    clearcoat: 0.25,
    clearcoatRoughness: 0.5,
    side: THREE.DoubleSide,
  });
  const pts: [number, number][] = [[0, 0]];
  roundedCorner(pts, r - 0.07, 0.07, 0.07, -Math.PI / 2, 0);
  pts.push([r, H - 0.02], [r - 0.025, H], [r - 0.025, H + 0.05]);
  if (opts.open) pts.push([r - 0.06, H + 0.05], [r - 0.06, 0.1], [0, 0.1]);
  else pts.push([0, H + 0.05]);
  const bodyMesh = new THREE.Mesh(lathe(pts, seg), body);
  bodyMesh.position.y = -H / 2;
  group.add(bodyMesh);

  // label sleeve: front centre (u = .5) faces +Z
  const labelTex = makeLabelTexture(opts.label);
  const sleeve = new THREE.MeshStandardMaterial({
    map: labelTex,
    transparent: true,
    roughness: 0.45,
    metalness: 0.2,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const lh = H * 0.8;
  const sleeveMesh = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.003, r + 0.003, lh, seg, 1, true, Math.PI, Math.PI * 2), sleeve);
  sleeveMesh.position.y = -H / 2 + 0.1 + lh / 2;
  sleeveMesh.renderOrder = 2;
  group.add(sleeveMesh);

  // lid
  const lid = new THREE.Group();
  const lr = r + 0.025;
  const lp: [number, number][] = [
    [lr - 0.03, -0.02],
    [lr, 0],
  ];
  lp.push([lr, 0.24]);
  roundedCorner(lp, lr - 0.05, 0.24, 0.05, 0, Math.PI / 2);
  lp.push([0, 0.29]);
  const lidMat = body.clone();
  lidMat.roughness = 0.42;
  const lidMesh = new THREE.Mesh(lathe(lp, seg), lidMat);
  lid.add(lidMesh);
  // ribbed grip: fine vertical lines read as a darker band
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(lr + 0.002, lr + 0.002, 0.16, seg, 1, true),
    new THREE.MeshStandardMaterial({ color: '#050609', roughness: 0.8, transparent: true, opacity: 0.35 }),
  );
  grip.position.y = 0.12;
  lid.add(grip);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(lr - 0.08, 48),
    new THREE.MeshStandardMaterial({ map: makeLidTexture(), transparent: true, roughness: 0.5, depthWrite: false }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.291;
  lid.add(disc);
  lid.position.y = H / 2 - 0.02 + 0.03;
  group.add(lid);

  return { group, body, sleeve, lid, height: H + 0.3 };
}

/** two-part capsule (cobalt / bone halves) */
export function capsuleGeometry() {
  const g = new THREE.CapsuleGeometry(0.075, 0.18, 4, 12);
  return g;
}
