// Lazy-loaded: this module (and three.js) is only fetched by the landing page.
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Sparkles } from '@react-three/drei'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

const PHI = (1 + Math.sqrt(5)) / 2

function icosa() {
  const v = [
    [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
    [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
    [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z))
  const edge = v[0].distanceTo(v[1])
  const nb = v.map((a) => v.filter((b) => b !== a && Math.abs(a.distanceTo(b) - edge) < 1e-6))
  return { v, nb }
}

/** Great-circle points between two unit vectors. */
function arc(a: THREE.Vector3, b: THREE.Vector3, r: number, n = 8) {
  const out: THREE.Vector3[] = []
  for (let i = 0; i <= n; i++) out.push(a.clone().lerp(b, i / n).normalize().multiplyScalar(r))
  return out
}

function buildBall() {
  const { v, nb } = icosa()
  // Truncation points: 1/3 along every edge from each vertex.
  const pentagons: THREE.Vector3[][] = []
  const pts: THREE.Vector3[] = []
  v.forEach((a, i) => {
    const c = a.clone().normalize()
    const ring = nb[i].map((b) => a.clone().lerp(b, 1 / 3).normalize())
    // Order around the centre.
    const t = new THREE.Vector3().crossVectors(c, Math.abs(c.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize()
    const bt = new THREE.Vector3().crossVectors(c, t)
    ring.sort((p, q) => Math.atan2(p.dot(bt), p.dot(t)) - Math.atan2(q.dot(bt), q.dot(t)))
    pentagons.push(ring)
    pts.push(...ring)
  })
  // Edges of the truncated icosahedron = pairs at the minimum distance.
  let min = Infinity
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) min = Math.min(min, pts[i].distanceTo(pts[j]))
  const seam: number[] = []
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++)
      if (pts[i].distanceTo(pts[j]) < min * 1.05) {
        const a = arc(pts[i], pts[j], 1.006)
        for (let k = 0; k < a.length - 1; k++) seam.push(a[k].x, a[k].y, a[k].z, a[k + 1].x, a[k + 1].y, a[k + 1].z)
      }
  // Pentagon patches: subdivided triangle fans projected onto the sphere.
  const pos: number[] = []
  const N = 6
  for (let p = 0; p < pentagons.length; p++) {
    const c = v[p].clone().normalize()
    const ring = pentagons[p]
    for (let i = 0; i < 5; i++) {
      const A = c, B = ring[i], C = ring[(i + 1) % 5]
      const P = (u: number, w: number) => A.clone().multiplyScalar(1 - u - w).add(B.clone().multiplyScalar(u)).add(C.clone().multiplyScalar(w)).normalize().multiplyScalar(1.003)
      for (let a = 0; a < N; a++)
        for (let b = 0; b < N - a; b++) {
          const q1 = P(a / N, b / N), q2 = P((a + 1) / N, b / N), q3 = P(a / N, (b + 1) / N)
          pos.push(q1.x, q1.y, q1.z, q2.x, q2.y, q2.z, q3.x, q3.y, q3.z)
          if (b < N - a - 1) {
            const q4 = P((a + 1) / N, (b + 1) / N)
            pos.push(q2.x, q2.y, q2.z, q4.x, q4.y, q4.z, q3.x, q3.y, q3.z)
          }
        }
    }
  }
  const pg = new THREE.BufferGeometry()
  pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  pg.computeVertexNormals()
  const sg = new THREE.BufferGeometry()
  sg.setAttribute('position', new THREE.Float32BufferAttribute(seam, 3))
  return { pg, sg }
}

const rimVert = `varying vec3 vN; varying vec3 vV;
void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`
const rimFrag = `uniform vec3 uColor; uniform float uPower; uniform float uStrength; varying vec3 vN; varying vec3 vV;
void main(){ float f = pow(1.0 - max(dot(vN, vV), 0.0), uPower); gl_FragColor = vec4(uColor * f * uStrength, f); }`

function glowTexture(inner: string, outer: string) {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d') as CanvasRenderingContext2D
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  grd.addColorStop(0, inner)
  grd.addColorStop(0.4, outer)
  grd.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 256, 256)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function Ball({ animate }: { animate: boolean }) {
  const g = useRef<THREE.Group>(null)
  const { pg, sg } = useMemo(buildBall, [])
  const rim = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: rimVert,
        fragmentShader: rimFrag,
        uniforms: { uColor: { value: new THREE.Color('#FF2E3E') }, uPower: { value: 2.6 }, uStrength: { value: 1.6 } },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  )
  useFrame((s, dt) => {
    if (!g.current || !animate) return
    g.current.rotation.y += dt * 0.45
    g.current.rotation.x = Math.sin(s.clock.elapsedTime * 0.5) * 0.25 + 0.35
    g.current.position.y = 0.95 + Math.sin(s.clock.elapsedTime * 1.3) * 0.08
  })
  return (
    <group>
      <group ref={g} position={[0, 0.95, 0]} rotation={[0.35, 0.6, 0.1]}>
        <mesh>
          <sphereGeometry args={[1, 64, 48]} />
          <meshStandardMaterial color="#eef0f3" roughness={0.42} metalness={0.05} />
        </mesh>
        <mesh geometry={pg}>
          <meshStandardMaterial color="#0d0f12" roughness={0.5} metalness={0.2} emissive="#3a050b" emissiveIntensity={0.4} />
        </mesh>
        <lineSegments geometry={sg}>
          <lineBasicMaterial color="#1b1e23" transparent opacity={0.85} />
        </lineSegments>
      </group>
      <BallRim material={rim} target={g} />
    </group>
  )
}

function BallRim({ material, target }: { material: THREE.ShaderMaterial; target: React.RefObject<THREE.Group | null> }) {
  const m = useRef<THREE.Mesh>(null)
  useFrame(() => {
    if (m.current && target.current) m.current.position.copy(target.current.position)
  })
  return (
    <mesh ref={m} position={[0, 0.95, 0]} material={material}>
      <sphereGeometry args={[1.07, 48, 32]} />
    </mesh>
  )
}

function Pitch({ animate }: { animate: boolean }) {
  const lines = useMemo(() => {
    const L = 10.5, W = 6.8
    const s: number[] = []
    const seg = (a: [number, number], b: [number, number]) => s.push(a[0], 0, a[1], b[0], 0, b[1])
    const rect = (x0: number, z0: number, x1: number, z1: number) => {
      seg([x0, z0], [x1, z0]); seg([x1, z0], [x1, z1]); seg([x1, z1], [x0, z1]); seg([x0, z1], [x0, z0])
    }
    rect(-L / 2, -W / 2, L / 2, W / 2)
    seg([0, -W / 2], [0, W / 2])
    rect(-L / 2, -2.0, -L / 2 + 1.65, 2.0)
    rect(L / 2 - 1.65, -2.0, L / 2, 2.0)
    rect(-L / 2, -0.9, -L / 2 + 0.55, 0.9)
    rect(L / 2 - 0.55, -0.9, L / 2, 0.9)
    const circ = (cx: number, r: number, a0 = 0, a1 = Math.PI * 2, n = 64) => {
      for (let i = 0; i < n; i++) {
        const t0 = a0 + ((a1 - a0) * i) / n, t1 = a0 + ((a1 - a0) * (i + 1)) / n
        seg([cx + Math.cos(t0) * r, Math.sin(t0) * r], [cx + Math.cos(t1) * r, Math.sin(t1) * r])
      }
    }
    circ(0, 0.92)
    circ(-L / 2 + 1.1, 0.92, -0.93, 0.93, 20)
    circ(L / 2 - 1.1, 0.92, Math.PI - 0.93, Math.PI + 0.93, 20)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(s, 3))
    return g
  }, [])
  const glow = useMemo(() => glowTexture('rgba(255,70,85,0.95)', 'rgba(197,18,31,0.35)'), [])
  const mat = useRef<THREE.LineBasicMaterial>(null)
  useFrame((s) => {
    if (mat.current && animate) mat.current.opacity = 0.55 + Math.sin(s.clock.elapsedTime * 1.6) * 0.15
  })
  return (
    <group position={[0, -0.25, 0]} rotation={[0, -0.5, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[12, 8.2]} />
        <meshStandardMaterial color="#0c0d10" roughness={0.9} metalness={0.1} transparent opacity={0.9} />
      </mesh>
      <lineSegments geometry={lines}>
        <lineBasicMaterial ref={mat} color="#FF2E3E" transparent opacity={0.65} />
      </lineSegments>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={[5, 5]} />
        <meshBasicMaterial map={glow} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.9} />
      </mesh>
    </group>
  )
}

function Rig({ animate }: { animate: boolean }) {
  const { camera, pointer, size } = useThree()
  const group = useRef<THREE.Group>(null)
  const wide = size.width > 800
  useFrame(() => {
    if (!animate) return
    camera.position.x += (pointer.x * 0.5 - camera.position.x) * 0.04
    camera.position.y += (2.1 + pointer.y * 0.25 - camera.position.y) * 0.04
    camera.lookAt(0, 0.6, 0)
  })
  return (
    <group ref={group} position={[wide ? 1.9 : 0, wide ? 0 : 0.15, 0]} scale={wide ? 1 : 0.86}>
      <Ball animate={animate} />
      <Pitch animate={animate} />
      <Sparkles count={animate ? 60 : 30} scale={[9, 3, 6]} position={[0, 1, 0]} size={2.2} speed={animate ? 0.3 : 0} color="#FF4A57" opacity={0.6} />
    </group>
  )
}

export default function Hero3D({ reduced }: { reduced: boolean }) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [0, 2.1, 6.2], fov: 38 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      frameloop={reduced ? 'demand' : 'always'}
      onCreated={({ camera }) => camera.lookAt(0, 0.6, 0)}
      aria-hidden
    >
      <ambientLight intensity={0.35} />
      <directionalLight position={[3, 5, 4]} intensity={1.6} color="#ffffff" />
      <pointLight position={[-3, 1.6, -2.5]} intensity={40} distance={12} color="#FF2E3E" />
      <pointLight position={[2.5, 0.3, -3]} intensity={25} distance={10} color="#C5121F" />
      <spotLight position={[0, 6, 1]} angle={0.5} penumbra={0.8} intensity={30} color="#ffffff" />
      <Rig animate={!reduced} />
    </Canvas>
  )
}
