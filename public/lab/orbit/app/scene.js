/*
 * Orbit 3D view. Everything is modelled in code here (no downloaded models or textures).
 * window.OrbitScene: init(canvas, mission) then the setters below, render(seconds) each frame.
 */
(function () {
  'use strict'
  const THREE = globalThis.THREE
  const PURPLE = 0x7b3ff0, SHELL = 0xe9eaec, GRAPHITE = 0x1a1c20, OBSIDIAN = 0x0b0b0d, STEEL = 0x8c95a0

  // Seeded value noise for micro detail (identical on every load).
  function rng (seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) }
  function noise2 (seed) {
    const r = rng(seed), P = new Float32Array(512)
    for (let i = 0; i < 512; i++) P[i] = r()
    const L = (x, y) => P[((x * 73856093) ^ (y * 19349663)) & 511]
    return (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
      const a = L(ix, iy) + (L(ix + 1, iy) - L(ix, iy)) * sx
      const b = L(ix, iy + 1) + (L(ix + 1, iy + 1) - L(ix, iy + 1)) * sx
      return a + (b - a) * sy
    }
  }
  const nA = noise2(11), nB = noise2(23), nC = noise2(37)
  const fbm = (x, y) => 0.5 * nA(x * 1.3, y * 1.3) + 0.3 * nB(x * 3.1, y * 3.1) + 0.2 * nC(x * 7.7, y * 7.7)

  let M, W, H, renderer, scene, camera, terrain, raycaster, crevSegs = []
  const rovers = new Map(), routes = new Map(), objectives = new Map(), vents = []
  let hazard = null, selected = null, portrait = false
  const EX = 1.0

  const cx2w = (gx) => gx - W / 2 + 0.5
  const cy2w = (gy) => gy - H / 2 + 0.5
  const w2cx = (x) => x + W / 2 - 0.5
  const w2cy = (z) => z + H / 2 - 0.5

  function elevAt (gx, gy) {
    const x = Math.min(W - 1, Math.max(0, gx)), y = Math.min(H - 1, Math.max(0, gy))
    const ix = Math.min(W - 2, Math.floor(x)), iy = Math.min(H - 2, Math.floor(y)), fx = x - ix, fy = y - iy
    const e = M.grid.elev
    const a = e[iy][ix] + (e[iy][ix + 1] - e[iy][ix]) * fx
    const b = e[iy + 1][ix] + (e[iy + 1][ix + 1] - e[iy + 1][ix]) * fx
    return a + (b - a) * fy
  }
  function segDist (px, py, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy
    const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2)) : 0
    return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy)
  }
  function crevDist (gx, gy) {
    let d = 9
    for (const [a, b] of crevSegs) d = Math.min(d, segDist(gx, gy, a, b))
    return d
  }
  // Ground height in world units at continuous cell coordinates (no crevasse cut: for rovers, routes).
  function groundAt (gx, gy) {
    const out = Math.max(0, -gx, gx - (W - 1), -gy, gy - (H - 1))
    return elevAt(gx, gy) * EX + 0.09 * (fbm(gx * 0.9, gy * 0.9) - 0.5) + out * 0.08 * (fbm(gx * 0.2, gy * 0.2) - 0.2)
  }
  function surfaceAt (gx, gy) {
    const d = crevDist(gx, gy)
    const cut = d < 0.62 ? 1.25 * Math.pow(1 - d / 0.62, 1.6) : 0
    return groundAt(gx, gy) - cut
  }

  const TCOL = { f: [0.42, 0.435, 0.455], i: [0.6, 0.615, 0.635], r: [0.345, 0.355, 0.375], c: [0.36, 0.37, 0.39], g: [0.33, 0.34, 0.36], v: [0.42, 0.435, 0.455] }
  function colAt (x, y) {
    const cx = Math.min(W - 1, Math.max(0, x)), cy = Math.min(H - 1, Math.max(0, y))
    return TCOL[M.grid.terrain[cy][cx]]
  }
  function blendCol (gx, gy) {
    const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
    const a = colAt(x0, y0), b = colAt(x0 + 1, y0), c = colAt(x0, y0 + 1), d = colAt(x0 + 1, y0 + 1)
    return [0, 1, 2].map((i) => (a[i] + (b[i] - a[i]) * sx) * (1 - sy) + (c[i] + (d[i] - c[i]) * sx) * sy)
  }

  function buildTerrain () {
    const PAD = 17, SUB = 5
    const geo = new THREE.PlaneGeometry(W + PAD * 2, H + PAD * 2, (W + PAD * 2) * SUB, (H + PAD * 2) * SUB)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const gx = w2cx(pos.getX(i)), gy = w2cy(pos.getZ(i))
      const y = surfaceAt(gx, gy)
      pos.setY(i, y)
      const wx = gx + 1.1 * (nB(gx * 0.7, gy * 0.7) - 0.5), wy = gy + 1.1 * (nC(gx * 0.7 + 9, gy * 0.7) - 0.5)
      let c = blendCol(wx, wy)
      const n = fbm(gx * 2.2, gy * 2.2)
      const k = (0.86 + 0.24 * n) * 0.78
      c = c.map((v) => v * k)
      const d = crevDist(gx, gy)
      if (d < 0.7) { const f = Math.pow(1 - d / 0.7, 1.2); c = c.map((v) => v * (1 - 0.82 * f)) }
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    geo.computeVertexNormals()
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 })
    terrain = new THREE.Mesh(geo, mat)
    terrain.receiveShadow = true
    scene.add(terrain)

    // Survey grid draped on the ice (fine lines, very faint).
    const pts = []
    const step = 0.25
    for (let x = 0; x <= W; x++) for (let y = 0; y < H; y += step) {
      const gx = x - 0.5
      pts.push(cx2w(gx), surfaceAt(gx, y - 0.5) + 0.015, cy2w(y - 0.5), cx2w(gx), surfaceAt(gx, y - 0.5 + step) + 0.015, cy2w(y - 0.5 + step))
    }
    for (let y = 0; y <= H; y++) for (let x = 0; x < W; x += step) {
      const gy = y - 0.5
      pts.push(cx2w(x - 0.5), surfaceAt(x - 0.5, gy) + 0.015, cy2w(gy), cx2w(x - 0.5 + step), surfaceAt(x - 0.5 + step, gy) + 0.015, cy2w(gy))
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    scene.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xf0f0fa, transparent: true, opacity: 0.07, depthWrite: false })))

    // Boulders on rocky ground: instanced, seeded.
    const r = rng(5), rock = new THREE.DodecahedronGeometry(1, 0)
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x6c7077, roughness: 0.95, flatShading: true })
    const list = []
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = M.grid.terrain[y][x]
      const n = t === 'r' ? 4 : t === 'c' ? (r() < 0.5 ? 1 : 0) : t === 'f' ? (r() < 0.12 ? 1 : 0) : 0
      for (let k = 0; k < n; k++) list.push([x + r() - 0.5, y + r() - 0.5, 0.025 + Math.pow(r(), 3) * 0.1, r() * 6])
    }
    const inst = new THREE.InstancedMesh(rock, rockMat, list.length)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
    list.forEach(([gx, gy, s, a], i) => {
      if (crevDist(gx, gy) < 0.7) s = 0.0001
      e.set(a, a * 1.7, a * 0.3); q.setFromEuler(e)
      m4.compose(new THREE.Vector3(cx2w(gx), groundAt(gx, gy) + s * 0.35, cy2w(gy)), q, new THREE.Vector3(s, s * 0.7, s * 1.1))
      inst.setMatrixAt(i, m4)
    })
    inst.castShadow = true; inst.receiveShadow = true
    scene.add(inst)

    // Base pad.
    const [bx, by] = [1.2, 10]
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.25, 0.08, 6), new THREE.MeshStandardMaterial({ color: GRAPHITE, roughness: 0.6, metalness: 0.4 }))
    pad.position.set(cx2w(bx), groundAt(bx, by) + 0.02, cy2w(by)); pad.receiveShadow = true; scene.add(pad)
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.0, 6), new THREE.MeshBasicMaterial({ color: STEEL, transparent: true, opacity: 0.6 }))
    ring.rotation.x = -Math.PI / 2; ring.position.set(pad.position.x, pad.position.y + 0.045, pad.position.z); scene.add(ring)
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.3, 8), new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.8, roughness: 0.35 }))
    mast.position.set(pad.position.x - 0.7, pad.position.y + 0.65, pad.position.z - 0.5); mast.castShadow = true; scene.add(mast)
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 12, 0, Math.PI * 2, 0, 0.9), new THREE.MeshStandardMaterial({ color: SHELL, roughness: 0.45, side: THREE.DoubleSide }))
    dish.position.set(mast.position.x, mast.position.y + 0.62, mast.position.z); dish.rotation.set(-2.2, 0, 0.5); dish.castShadow = true; scene.add(dish)
  }

  function buildVents () {
    for (const v of M.vents) {
      const p = new THREE.Vector3(cx2w(v.x), groundAt(v.x, v.y), cy2w(v.y))
      const pit = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), new THREE.MeshBasicMaterial({ color: 0x101114 }))
      pit.rotation.x = -Math.PI / 2; pit.position.set(p.x, p.y + 0.02, p.z); scene.add(pit)
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 8, 28), new THREE.MeshStandardMaterial({ color: 0x8a8e95, roughness: 0.9 }))
      rim.rotation.x = Math.PI / 2; rim.position.set(p.x, p.y + 0.02, p.z); rim.castShadow = true; scene.add(rim)
      // Plume: soft white particles, normal blending (no glow).
      const N = 260, g = new THREE.BufferGeometry(), arr = new Float32Array(N * 3), seed = new Float32Array(N * 3)
      const r = rng(v.x * 31 + v.y)
      for (let i = 0; i < N; i++) { seed[i * 3] = r(); seed[i * 3 + 1] = r(); seed[i * 3 + 2] = r() }
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3))
      const mat = new THREE.PointsMaterial({ color: 0xf0f0fa, size: 0.07, transparent: true, opacity: 0.0, depthWrite: false, sizeAttenuation: true })
      const pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts)
      vents.push({ v, base: p, pts, seed, strength: 0 })
    }
  }

  function makeRover (id) {
    const g = new THREE.Group()
    const shell = new THREE.MeshPhysicalMaterial({ color: SHELL, roughness: 0.42, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.5 })
    const dark = new THREE.MeshStandardMaterial({ color: 0x222429, roughness: 0.55, metalness: 0.6 })
    const glass = new THREE.MeshPhysicalMaterial({ color: OBSIDIAN, roughness: 0.08, metalness: 0.2, clearcoat: 1 })
    const body = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.52, 0.17, 0.34, 4, 0.05), shell)
    body.position.y = 0.21; g.add(body)
    for (const sz of [-0.2, 0.2]) { const fen = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.5, 0.025, 0.085, 2, 0.01), shell); fen.position.set(0, 0.165, sz); fen.castShadow = true; g.add(fen) }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.01, 0.2), new THREE.MeshPhysicalMaterial({ color: 0x15161a, roughness: 0.25, metalness: 0.3, clearcoat: 1 })); deck.position.set(-0.08, 0.3, 0); g.add(deck)
    const visor = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.03, 0.075, 0.26, 2, 0.012), glass); visor.position.set(0.262, 0.22, 0); g.add(visor)
    const dashMat = new THREE.MeshStandardMaterial({ color: 0x2a2c31, emissive: 0x000000, roughness: 0.4 })
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.012, 0.09), dashMat); dash.position.set(0.278, 0.225, 0); g.add(dash)
    for (const sx of [-0.17, 0, 0.17]) for (const sz of [-0.2, 0.2]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.055, 20), dark)
      w.rotation.x = Math.PI / 2; w.position.set(sx, 0.08, sz); w.castShadow = true; g.add(w)
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.065, 12), new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.9, roughness: 0.3 }))
      hub.rotation.x = Math.PI / 2; hub.position.copy(w.position); g.add(hub)
    }
    const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.02), dark)
    for (const sz of [-0.2, 0.2]) { const rr = rocker.clone(); rr.position.set(0, 0.12, sz); g.add(rr) }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.2, 8), dark); mast.position.set(0.15, 0.38, 0.1); g.add(mast)
    const head = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.07, 0.05, 0.1, 2, 0.012), shell); head.position.set(0.16, 0.49, 0.1); g.add(head)
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.028, 0.07), glass); lens.position.set(0.197, 0.49, 0.1); g.add(lens)
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true } })
    g.scale.setScalar(1.7)
    scene.add(g)
    rovers.set(id, { g, dashMat })
    return g
  }

  // Ribbon draped on the ground along a path of cells. SUB samples per step.
  const SUB = 6
  // Each rover drives its own lane: a fixed sideways shift per rover (same direction for every leg),
  // so where two routes share a corridor they lie side by side instead of on top of each other.
  const LANE = 0.15, lanes = new Map()
  function ribbon (path, lane = 0) {
    const P = [], o = lane * LANE
    for (let i = 0; i < path.length - 1; i++) for (let s = 0; s < SUB; s++) {
      const t = s / SUB
      P.push([path[i][0] + (path[i + 1][0] - path[i][0]) * t + o, path[i][1] + (path[i + 1][1] - path[i][1]) * t + o])
    }
    P.push([path[path.length - 1][0] + o, path[path.length - 1][1] + o])
    const pos = [], idx = []
    const hw = 0.06
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]
      let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l
      const nx = -dy * hw, ny = dx * hw, [gx, gy] = P[i]
      pos.push(cx2w(gx + nx), groundAt(gx + nx, gy + ny) + 0.06, cy2w(gy + ny), cx2w(gx - nx), groundAt(gx - nx, gy - ny) + 0.06, cy2w(gy - ny))
      if (i < P.length - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
    return { g, samples: P.length }
  }

  function setRoute (id, path, t0) {
    const old = routes.get(id)
    if (old) { scene.remove(old.ahead, old.behind); old.ahead.geometry.dispose() }
    if (!path || path.length < 2) { routes.delete(id); return }
    const { g, samples } = ribbon(path, lanes.get(id) || 0)
    const ahead = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: SHELL, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))
    const behind = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: SHELL, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))
    ahead.renderOrder = 2; behind.renderOrder = 1
    scene.add(ahead, behind)
    routes.set(id, { ahead, behind, t0, steps: path.length - 1, samples, reveal: 1 })
    applySelection()
  }
  // progress: steps driven along this route (float). reveal: 0..1 how much of the route is drawn.
  function setRouteProgress (id, progress, reveal = 1) {
    const r = routes.get(id); if (!r) return
    const tris = (r.samples - 1) * 6
    const done = Math.max(0, Math.min(r.samples - 1, Math.round(progress * SUB)))
    const shown = Math.max(done, Math.min(r.samples - 1, Math.round((r.samples - 1) * reveal)))
    r.behind.visible = done > 0
    r.ahead.visible = shown > done
    r.behind.userData.range = [0, done * 6]
    r.ahead.userData.range = [done * 6, (shown - done) * 6]
    r.tris = tris
  }

  function setRoverPose (id, gx, gy, heading, bob = 0) {
    if (!rovers.has(id)) makeRover(id)
    const R = rovers.get(id)
    const o = (lanes.get(id) || 0) * LANE; gx += o; gy += o // drive in its own lane, on its route
    // Sit on the ground: average height under the wheels, pitch to the slope.
    const fx = Math.cos(heading), fy = Math.sin(heading)
    const hF = groundAt(gx + fx * 0.3, gy + fy * 0.3), hB = groundAt(gx - fx * 0.3, gy - fy * 0.3)
    const hL = groundAt(gx - fy * 0.27, gy + fx * 0.27), hR = groundAt(gx + fy * 0.27, gy - fx * 0.27)
    R.g.position.set(cx2w(gx), (hF + hB + hL + hR) / 4 + bob, cy2w(gy))
    R.g.rotation.set(0, 0, 0)
    R.g.rotation.order = 'YZX'
    R.g.rotation.y = -heading
    R.g.rotation.z = Math.atan2(hF - hB, 0.44 * 1.7) * 0.9
    R.g.rotation.x = Math.atan2(hL - hR, 0.4 * 1.7) * 0.9
  }

  function applySelection () {
    for (const [id, r] of rovers) {
      const on = id === selected
      r.dashMat.color.setHex(on ? PURPLE : 0x2a2c31)
      r.dashMat.emissive.setHex(on ? PURPLE : 0x000000)
      r.dashMat.emissiveIntensity = on ? 1.6 : 0
    }
    for (const [id, r] of routes) {
      const on = id === selected
      // The selected route is solid and drawn last, so nothing white ever blends over the purple.
      r.ahead.material.color.setHex(on ? PURPLE : SHELL)
      r.ahead.material.opacity = on ? 1 : 0.7
      r.ahead.renderOrder = on ? 6 : 2
      r.behind.renderOrder = on ? 5 : 1
      r.ahead.material.polygonOffsetFactor = r.ahead.material.polygonOffsetUnits = on ? -8 : -4
    }
  }
  function setSelected (id) { selected = id; applySelection() }

  function setObjectives (list) {
    for (const o of list) {
      if (objectives.has(o.id)) continue
      const gy0 = groundAt(o.x, o.y)
      const grp = new THREE.Group(); grp.position.set(cx2w(o.x), gy0, cy2w(o.y))
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.31, 40), new THREE.MeshBasicMaterial({ color: 0xf0f0fa, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }))
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; grp.add(ring)
      const fill = new THREE.Mesh(new THREE.CircleGeometry(0.26, 40), new THREE.MeshBasicMaterial({ color: 0xf0f0fa, transparent: true, opacity: 0.0, depthWrite: false }))
      fill.rotation.x = -Math.PI / 2; fill.position.y = 0.035; grp.add(fill)
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.7, 6), new THREE.MeshBasicMaterial({ color: 0xf0f0fa, transparent: true, opacity: 0.55 }))
      pole.position.y = 0.38; grp.add(pole)
      scene.add(grp)
      objectives.set(o.id, { o, grp, ring, fill, pole, done: false })
    }
  }
  function setObjectiveDone (id, done) {
    const r = objectives.get(id); if (!r) return
    r.done = done
    r.fill.material.opacity = done ? 0.35 : 0
    r.ring.material.opacity = done ? 0.4 : 0.9
    r.pole.visible = !done
  }

  function setHazard (cell, strength) {
    if (!hazard) {
      const grp = new THREE.Group()
      const dashes = new THREE.Group()
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2
        const d = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.035), new THREE.MeshBasicMaterial({ color: SHELL, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }))
        d.rotation.x = -Math.PI / 2; d.rotation.z = -a; d.position.set(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95)
        dashes.add(d)
      }
      grp.add(dashes)
      const sq = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.9), new THREE.MeshBasicMaterial({ color: SHELL, transparent: true, opacity: 0.07, depthWrite: false }))
      sq.rotation.x = -Math.PI / 2; sq.position.y = -0.01; grp.add(sq)
      scene.add(grp)
      hazard = { grp, dashes, sq }
    }
    hazard.grp.visible = !!cell && strength > 0
    if (!cell) return
    hazard.grp.position.set(cx2w(cell[0]), groundAt(cell[0], cell[1]) + 0.06, cy2w(cell[1]))
    const s = 0.6 + 0.4 * Math.min(1, strength)
    hazard.grp.scale.setScalar(s)
    hazard.dashes.children.forEach((d) => (d.material.opacity = 0.9 * Math.min(1, strength)))
    hazard.sq.material.opacity = 0.07 * Math.min(1, strength)
  }

  function setVents (tick) {
    for (const V of vents) {
      const st = globalThis.OrbitPlanner.ventAt({ s: { erupt: M.settings.eruption_ticks } }, V.v, Math.max(0, Math.floor(tick)))
      V.target = st.active ? 1 : 0
    }
  }

  function updatePlumes (time, dt) {
    for (const V of vents) {
      V.strength += ((V.target || 0) - V.strength) * Math.min(1, dt * 1.5)
      const a = V.pts.geometry.attributes.position, s = V.seed
      for (let i = 0; i < a.count; i++) {
        const life = (s[i * 3] + time * (0.18 + 0.1 * s[i * 3 + 1])) % 1
        const ang = s[i * 3 + 2] * Math.PI * 2, rad = 0.05 + life * (0.35 + 0.3 * s[i * 3 + 1])
        const hgt = life * (1.6 + 1.2 * s[i * 3 + 1]) * (0.3 + 0.7 * V.strength)
        a.setXYZ(i, V.base.x + Math.cos(ang) * rad + life * 0.35, V.base.y + 0.05 + hgt, V.base.z + Math.sin(ang) * rad)
      }
      a.needsUpdate = true
      V.pts.material.opacity = 0.42 * V.strength
    }
  }

  function worldOf (gx, gy, lift = 0) { return new THREE.Vector3(cx2w(gx), groundAt(gx, gy) + lift, cy2w(gy)) }

  function project (v) {
    const p = v.clone().project(camera)
    const c = renderer.domElement
    return { x: (p.x * 0.5 + 0.5) * c.clientWidth, y: (-p.y * 0.5 + 0.5) * c.clientHeight, vis: p.z < 1 }
  }

  let camBase = { az: 0, el: 0, dist: 0 }
  function layout () {
    const c = renderer.domElement, w = c.clientWidth, h = c.clientHeight
    renderer.setSize(w, h, false)
    portrait = h > w
    camera.aspect = w / h
    camera.fov = portrait ? 46 : 30
    const hfov = 2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect)
    const span = portrait ? H + 1.5 : W + 3
    camBase = { az: portrait ? -Math.PI / 2 + 0.12 : -0.16, el: portrait ? 1.0 : 0.8, dist: (span / 2) / Math.tan(hfov / 2) * (portrait ? 1.12 : 1.06) }
    scene.fog.density = 0.42 / camBase.dist
    camera.clearViewOffset()
    // Tall screens: the base sits at the top end of the map, so the map is pulled down clear of the status bar.
    if (portrait) camera.setViewOffset(w, h, 0, h * 0.022, w, h)
    else camera.setViewOffset(w, h, w * 0.075, -h * 0.01, w, h)
    camera.updateProjectionMatrix()
  }

  function placeCamera (orbit = 0, push = 0) {
    const az = camBase.az + orbit, el = camBase.el, d = camBase.dist * (1 - push)
    const tx = portrait ? 0.3 : 0.2, tz = portrait ? 0 : 0.5
    camera.position.set(tx + Math.sin(az) * Math.cos(el) * d * -1, Math.sin(el) * d, tz + Math.cos(az) * Math.cos(el) * d)
    camera.lookAt(tx, 0.3, tz)
  }

  function pick (clientX, clientY) {
    const c = renderer.domElement, r = c.getBoundingClientRect()
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
    raycaster.setFromCamera(ndc, camera)
    const hit = raycaster.intersectObject(terrain)[0]
    if (!hit) return null
    const gx = Math.round(w2cx(hit.point.x)), gy = Math.round(w2cy(hit.point.z))
    if (gx < 0 || gy < 0 || gx >= W || gy >= H) return null
    return [gx, gy]
  }

  let last = 0
  function render (time, orbit = 0, push = 0) {
    const dt = Math.min(0.1, Math.max(0, time - last)); last = time
    updatePlumes(time, dt || 1 / 60)
    if (hazard && hazard.grp.visible) hazard.dashes.rotation.y = time * 0.25
    placeCamera(orbit, push)
    renderer.render(scene, camera)
  }

  function init (canvas, mission, opts = {}) {
    M = mission; W = M.grid.w; H = M.grid.h
    // Crevasse centre-line segments: consecutive crevasse cells, never across a crossing.
    const cells = []
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (M.grid.terrain[y][x] === 'v') cells.push([x, y])
    for (const a of cells) for (const b of cells) if (b[1] === a[1] + 1 && Math.abs(b[0] - a[0]) <= 2) crevSegs.push([a, b])
    for (const a of cells) if (!crevSegs.some(([p, q]) => p === a || q === a)) crevSegs.push([a, a])

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: !!opts.record, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.5
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    scene = new THREE.Scene()
    scene.background = new THREE.Color(OBSIDIAN)
    scene.fog = new THREE.FogExp2(OBSIDIAN, 0.028)
    const pm = new THREE.PMREMGenerator(renderer)
    scene.environment = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture
    scene.environmentIntensity = 0.12
    camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400)
    raycaster = new THREE.Raycaster()

    const key = new THREE.DirectionalLight(0xf4f6fa, 3.2)
    key.position.set(-16, 5.2, -7)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    const sc = key.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 60
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02
    scene.add(key)
    const rim = new THREE.DirectionalLight(0xdfe3ea, 0.5); rim.position.set(16, 6, 12); scene.add(rim)
    scene.add(new THREE.HemisphereLight(0xc8ccd4, 0x0b0b0d, 0.16))

    buildTerrain()
    buildVents()
    M.rovers.forEach((r, i) => lanes.set(r.id, i - (M.rovers.length - 1) / 2))
    for (const r of M.rovers) { makeRover(r.id); setRoverPose(r.id, r.start[0], r.start[1], 0) }
    setObjectives(M.objectives)

    // Per-mesh draw ranges on a shared ribbon geometry.
    const origRender = renderer.render.bind(renderer)
    renderer.render = (s, c) => {
      for (const [, r] of routes) {
        for (const m of [r.ahead, r.behind]) {
          const rg = m.userData.range
          if (!rg) continue
          m.onBeforeRender = (rr, ss, cc, geo) => geo.setDrawRange(rg[0], rg[1])
        }
      }
      origRender(s, c)
    }

    layout()
    window.addEventListener('resize', layout)
    return { cx2w, cy2w }
  }

  window.OrbitScene = { init, layout, render, setRoute, setRouteProgress, setRoverPose, setSelected, setObjectives, setObjectiveDone, setHazard, setVents, worldOf, project, pick, isPortrait: () => portrait }
})()
