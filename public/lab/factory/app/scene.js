/*
 * NSKO Factory: the 3D floor.
 *
 * Written for NSKO. Draws the line the simulation engine runs: white satin
 * machines with a black glass visor and one dash, black belts, a graphite
 * plinth on a dark reflective floor. The bottleneck is the only purple thing.
 * three.js r185 (MIT) from vendor/three.bundle.js.
 */
;(function (root) {
  'use strict'
  const T = root.THREE

  const C = {
    obsidian: 0x0b0b0d, graphite: 0x1a1c20, shell: 0xe9eaec, spectral: 0xf0f0fa, steel: 0x8c95a0,
    purple: 0x7b3ff0,
  }

  /* ------------------------------------------------- small textures */
  // fine noise for satin shells and brushed metal, drawn once in a canvas
  function canvasTex(w, h, draw, repeat) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h
    draw(cv.getContext('2d'), w, h)
    const t = new T.CanvasTexture(cv)
    t.wrapS = t.wrapT = T.RepeatWrapping
    if (repeat) t.repeat.set(repeat[0], repeat[1])
    t.anisotropy = 4
    return t
  }
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  function satinRough() {
    return canvasTex(256, 256, (x, w, h) => {
      const img = x.createImageData(w, h)
      for (let i = 0; i < w * h; i++) { const v = 150 + (rnd() - 0.5) * 34; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255 }
      x.putImageData(img, 0, 0)
    }, [3, 3])
  }
  function brushedRough() {
    return canvasTex(512, 64, (x, w, h) => {
      x.fillStyle = '#6a6a6a'; x.fillRect(0, 0, w, h)
      for (let i = 0; i < 900; i++) { const y = rnd() * h, g = 80 + rnd() * 70; x.fillStyle = `rgba(${g},${g},${g},0.35)`; x.fillRect(0, y, w, 0.6 + rnd()) }
    }, [2, 2])
  }
  function beltTex(along) {
    // rubber belt with cross slats; along = 'u' (belt runs along x) or 'v' (along z)
    return canvasTex(along === 'u' ? 64 : 8, along === 'u' ? 8 : 64, (x, w, h) => {
      x.fillStyle = '#16171a'; x.fillRect(0, 0, w, h)
      x.fillStyle = '#060607'
      if (along === 'u') x.fillRect(0, 0, 6, h); else x.fillRect(0, 0, w, 6)
    })
  }

  /* ------------------------------------------------------- materials */
  function makeMaterials() {
    const M = {}
    const sr = satinRough(), br = brushedRough()
    M.shell = new T.MeshPhysicalMaterial({ color: C.shell, roughness: 0.48, roughnessMap: sr, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.5, sheen: 0.15, sheenRoughness: 0.7 })
    M.glass = new T.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04, reflectivity: 0.5 })
    M.metal = new T.MeshPhysicalMaterial({ color: 0x2b2e33, roughness: 0.38, roughnessMap: br, metalness: 0.9, anisotropy: 0.6 })
    M.steel = new T.MeshPhysicalMaterial({ color: 0x9aa1aa, roughness: 0.32, roughnessMap: br, metalness: 1, anisotropy: 0.7 })
    M.black = new T.MeshPhysicalMaterial({ color: 0x111214, roughness: 0.45, clearcoat: 0.25, clearcoatRoughness: 0.5 })
    M.rubber = new T.MeshStandardMaterial({ color: 0x0f1012, roughness: 0.9, metalness: 0 })
    M.graphite = new T.MeshStandardMaterial({ color: C.graphite, roughness: 0.82, metalness: 0.05 })
    M.seam = new T.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.85 })
    M.dashOff = new T.MeshStandardMaterial({ color: 0x1d1f23, roughness: 0.4, metalness: 0.2 })
    // the one purple: matt, exact brand colour, no glow
    M.dashOn = new T.MeshBasicMaterial({ color: C.purple, toneMapped: false })
    M.inner = new T.MeshStandardMaterial({ color: 0x000000, emissive: 0xe6e8f0, emissiveIntensity: 0.0, roughness: 1 })
    M.token = new T.MeshPhysicalMaterial({ color: 0xd9dce1, roughness: 0.5, roughnessMap: sr, clearcoat: 0.1 })
    M.outline = new T.MeshBasicMaterial({ color: C.spectral, transparent: true, opacity: 0.75, toneMapped: false })
    M.beltU = new T.MeshStandardMaterial({ map: beltTex('u'), roughness: 0.85 })
    M.beltV = new T.MeshStandardMaterial({ map: beltTex('v'), roughness: 0.85 })
    return M
  }

  const rbox = (w, h, d, r = 0.06, seg = 3) => new T.RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3))
  const box = (w, h, d) => new T.BoxGeometry(w, h, d)
  const cyl = (r, h, s = 28) => new T.CylinderGeometry(r, r, h, s)
  function mesh(geo, mat, x = 0, y = 0, z = 0, cast = true) {
    const m = new T.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = cast
    m.receiveShadow = true
    return m
  }

  /* ---------------------------------------------- hard-surface detail */
  // Every NSKO product carries the same face: black glass band, one dash.
  function visor(g, M, w, y, z, parts) {
    g.add(mesh(rbox(w + 0.03, 0.23, 0.03, 0.03), M.seam, 0, y, z - 0.008, false)) // gasket
    g.add(mesh(rbox(w, 0.2, 0.05, 0.03), M.glass, 0, y, z, false))
    const dash = mesh(box(Math.min(0.34, w * 0.3), 0.05, 0.012), M.dashOff, 0, y, z + 0.03, false)
    g.add(dash)
    parts.dashes.push(dash)
  }
  // a panel gap: four dark hairlines around a rectangle on the +z face
  function gapZ(g, M, cx, cy, z, w, h, t = 0.01) {
    g.add(mesh(box(w, t, 0.006), M.seam, cx, cy + h / 2, z, false))
    g.add(mesh(box(w, t, 0.006), M.seam, cx, cy - h / 2, z, false))
    g.add(mesh(box(t, h, 0.006), M.seam, cx - w / 2, cy, z, false))
    g.add(mesh(box(t, h, 0.006), M.seam, cx + w / 2, cy, z, false))
  }
  // the same on a ±x face
  function gapX(g, M, x, cy, cz, d, h, t = 0.01) {
    g.add(mesh(box(0.006, t, d), M.seam, x, cy + h / 2, cz, false))
    g.add(mesh(box(0.006, t, d), M.seam, x, cy - h / 2, cz, false))
    g.add(mesh(box(0.006, h, t), M.seam, x, cy, cz - d / 2, false))
    g.add(mesh(box(0.006, h, t), M.seam, x, cy, cz + d / 2, false))
  }
  // a split line all the way round a body
  function ring(g, M, w, d, y, r = 0.08) { g.add(mesh(rbox(w + 0.006, 0.012, d + 0.006, Math.min(r, 0.005)), M.seam, 0, y, 0, false)) }
  function screwsZ(g, M, pts, z) {
    const geo = cyl(0.016, 0.01, 12)
    for (const [x, y] of pts) { const s = mesh(geo, M.steel, x, y, z, false); s.rotation.x = Math.PI / 2; g.add(s) }
  }
  function screwsX(g, M, pts, x) {
    const geo = cyl(0.016, 0.01, 12)
    for (const [z, y] of pts) { const s = mesh(geo, M.steel, x, y, z, false); s.rotation.z = Math.PI / 2; g.add(s) }
  }
  // louvred vent in a dark recessed frame on a ±x face
  function ventX(g, M, x, cy, cz, d, h, n) {
    const s = Math.sign(x) || 1
    g.add(mesh(box(0.008, h, d), M.seam, x, cy, cz, false))
    for (let i = 0; i < n; i++) g.add(mesh(box(0.014, 0.012, d - 0.04), M.metal, x + s * 0.004, cy - h / 2 + (i + 0.5) * h / n, cz, false))
  }
  function ventZ(g, M, cx, cy, z, w, h, n) {
    g.add(mesh(box(w, h, 0.008), M.seam, cx, cy, z, false))
    for (let i = 0; i < n; i++) g.add(mesh(box(w - 0.04, 0.012, 0.014), M.metal, cx, cy - h / 2 + (i + 0.5) * h / n, z + 0.004, false))
  }
  // a blank steel rating plate (no text)
  function plateX(g, M, x, y, z) { g.add(mesh(box(0.008, 0.09, 0.15), M.steel, x, y, z, false)) }
  function handleZ(g, M, x, y, z, h) {
    g.add(mesh(cyl(0.014, h, 12), M.steel, x, y, z + 0.05, false))
    for (const s of [-1, 1]) { const st = mesh(cyl(0.01, 0.05, 8), M.steel, x, y + s * (h / 2 - 0.03), z + 0.025, false); st.rotation.x = Math.PI / 2; g.add(st) }
  }
  // brushed base with levelling feet
  function plinth(g, M, w, d) {
    g.add(mesh(rbox(w - 0.1, 0.1, d - 0.1, 0.02), M.metal, 0, 0.07, 0))
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      g.add(mesh(cyl(0.035, 0.03, 16), M.rubber, sx * (w / 2 - 0.12), 0.015, sz * (d / 2 - 0.12), false))
      g.add(mesh(cyl(0.012, 0.03, 8), M.steel, sx * (w / 2 - 0.12), 0.04, sz * (d / 2 - 0.12), false))
    }
  }
  // a cable conduit from the back of a machine down to the floor
  function conduit(g, M, x, y, z) {
    const curve = new T.CatmullRomCurve3([new T.Vector3(x, y, z), new T.Vector3(x, y + 0.25, z - 0.2), new T.Vector3(x, y + 0.2, z - 0.55), new T.Vector3(x, 0.02, z - 0.7)])
    g.add(mesh(new T.TubeGeometry(curve, 24, 0.025, 8), M.rubber, 0, 0, 0, false))
  }

  /* ------------------------------------------------------- machines */
  // Each returns { group, w, d, parts: { dashes, inner, anim(p, state, t) } }
  const B0 = 0.12 // top of the plinth
  const BUILD = {
    cell(M) {
      const g = new T.Group(), w = 1.9, d = 1.5, h = 1.75, parts = { dashes: [], inner: [] }
      plinth(g, M, w, d)
      g.add(mesh(rbox(w, h, d, 0.07, 4), M.shell, 0, B0 + h / 2, 0))
      ring(g, M, w, d, B0 + 0.2); ring(g, M, w, d, B0 + h - 0.38)
      // door with window, gasket and handle
      const fz = d / 2 + 0.003
      gapZ(g, M, -0.18, B0 + 0.82, fz, 1.3, 1.02)
      g.add(mesh(rbox(1.08, 0.78, 0.02, 0.03), M.seam, -0.18, B0 + 0.86, fz + 0.002, false))
      g.add(mesh(rbox(1.04, 0.74, 0.03, 0.028), M.glass, -0.18, B0 + 0.86, fz + 0.01, false))
      const inner = mesh(box(0.9, 0.05, 0.01), M.inner.clone(), -0.18, B0 + 1.15, d / 2 - 0.02, false)
      g.add(inner); parts.inner.push(inner)
      handleZ(g, M, 0.38, B0 + 0.86, fz, 0.42)
      gapZ(g, M, 0.72, B0 + 0.82, fz, 0.26, 1.02)
      screwsZ(g, M, [[0.63, B0 + 0.4], [0.81, B0 + 0.4], [0.63, B0 + 1.24], [0.81, B0 + 1.24]], fz + 0.004)
      visor(g, M, 1.5, B0 + h - 0.19, d / 2 + 0.005, parts)
      // side: service panel, vents, plate
      const sx = w / 2 + 0.003
      gapX(g, M, sx, B0 + 0.82, -0.15, 0.9, 1.02)
      ventX(g, M, sx, B0 + 0.82, 0.48, 0.32, 0.8, 10)
      screwsX(g, M, [[-0.56, B0 + 0.36], [0.26, B0 + 0.36], [-0.56, B0 + 1.28], [0.26, B0 + 1.28]], sx + 0.004)
      plateX(g, M, sx + 0.004, B0 + 1.18, -0.15)
      // roof: extraction fan housing with a grille
      g.add(mesh(cyl(0.24, 0.1, 40), M.metal, 0.4, B0 + h + 0.05, -0.2))
      for (let i = 0; i < 4; i++) g.add(mesh(new T.TorusGeometry(0.06 + i * 0.05, 0.006, 6, 40), M.steel, 0.4, B0 + h + 0.102, -0.2, false).rotateX(Math.PI / 2))
      g.add(mesh(rbox(0.5, 0.06, 0.3, 0.02), M.metal, -0.45, B0 + h + 0.03, -0.35))
      conduit(g, M, -0.45, B0 + h + 0.06, -0.48)
      return { group: g, w, d, parts }
    },
    press(M) {
      const g = new T.Group(), w = 1.5, d = 1.35, h = 2.35, parts = { dashes: [], inner: [] }
      plinth(g, M, w, d)
      g.add(mesh(rbox(w, 0.7, d, 0.06), M.shell, 0, B0 + 0.35, 0))
      g.add(mesh(rbox(w, 0.6, d, 0.06), M.shell, 0, B0 + h - 0.3, 0))
      ring(g, M, w, d, B0 + 0.18); ring(g, M, w, d, B0 + h - 0.42)
      for (const sx of [-1, 1]) {
        g.add(mesh(rbox(0.22, h - 1.2, d * 0.8, 0.04), M.shell, sx * (w / 2 - 0.11), B0 + 0.7 + (h - 1.3) / 2, 0))
        ventX(g, M, sx * (w / 2 + 0.003), B0 + 1.2, 0, 0.6, 0.5, 7)
        // guide columns behind the glass
        g.add(mesh(cyl(0.035, h - 1.3, 20), M.steel, sx * 0.36, B0 + 0.7 + (h - 1.3) / 2, 0.15, false))
      }
      g.add(mesh(rbox(w - 0.46, h - 1.28, 0.02, 0.01), M.seam, 0, B0 + 0.7 + (h - 1.3) / 2, d * 0.4 - 0.012, false))
      g.add(mesh(box(w - 0.5, h - 1.32, 0.03), M.glass, 0, B0 + 0.7 + (h - 1.3) / 2, d * 0.4, false))
      const ram = mesh(rbox(0.62, 0.3, 0.62, 0.03), M.metal, 0, B0 + h - 0.8, 0.05)
      g.add(ram)
      const rod = mesh(cyl(0.07, 0.6, 24), M.steel, 0, B0 + h - 0.5, 0.05); g.add(rod)
      ram.userData.live = rod.userData.live = true
      g.add(mesh(rbox(0.7, 0.05, 0.7, 0.01), M.steel, 0, B0 + 0.725, 0.05)) // die plate
      const inner = mesh(box(0.85, 0.04, 0.01), M.inner.clone(), 0, B0 + 0.78, d * 0.4 - 0.02, false)
      g.add(inner); parts.inner.push(inner)
      gapZ(g, M, 0, B0 + 0.36, d / 2 + 0.003, w - 0.3, 0.42)
      screwsZ(g, M, [[-0.55, B0 + 0.2], [0.55, B0 + 0.2], [-0.55, B0 + 0.52], [0.55, B0 + 0.52]], d / 2 + 0.006)
      visor(g, M, 1.1, B0 + h - 0.3, d / 2 + 0.005, parts)
      // hydraulic pack on the roof with cooling fins
      g.add(mesh(rbox(0.8, 0.26, 0.5, 0.03), M.metal, 0, B0 + h + 0.13, -0.25))
      for (let i = 0; i < 9; i++) g.add(mesh(box(0.012, 0.2, 0.46), M.steel, -0.34 + i * 0.085, B0 + h + 0.14, -0.25, false))
      conduit(g, M, 0.3, B0 + h + 0.2, -0.5)
      parts.anim = (p, st) => {
        const k = st === 'busy' ? Math.max(0, Math.sin(p * Math.PI * 6)) * 0.42 : 0
        ram.position.y = B0 + h - 0.8 - k; rod.position.y = B0 + h - 0.5 - k
      }
      return { group: g, w, d, parts }
    },
    robot(M) {
      const g = new T.Group(), w = 1.6, d = 1.6, parts = { dashes: [], inner: [] }
      // bolted base plate and pedestal
      g.add(mesh(rbox(1.5, 0.1, 1.5, 0.02), M.metal, 0, 0.05, 0))
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.add(mesh(cyl(0.025, 0.03, 10), M.steel, Math.cos(a) * 0.5, 0.115, Math.sin(a) * 0.5, false)) }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(cyl(0.03, 0.02, 10), M.steel, sx * 0.66, 0.11, sz * 0.66, false))
      g.add(mesh(cyl(0.4, 0.06, 48), M.black, 0, 0.13, 0))
      g.add(mesh(cyl(0.36, 0.42, 48), M.shell, 0, 0.37, 0))
      g.add(mesh(cyl(0.365, 0.012, 48), M.seam, 0, 0.24, 0, false))
      const collar = mesh(cyl(0.366, 0.13, 48), M.glass, 0, 0.47, 0, false)
      g.add(collar)
      const dash = mesh(box(0.2, 0.04, 0.02), M.dashOff, 0, 0.47, 0.366, false)
      g.add(dash); parts.dashes.push(dash)
      const turret = new T.Group(); turret.position.y = 0.58; g.add(turret)
      turret.add(mesh(cyl(0.33, 0.05, 48), M.metal, 0, 0.025, 0))
      turret.add(mesh(rbox(0.58, 0.36, 0.52, 0.14, 4), M.shell, 0, 0.23, 0))
      turret.add(mesh(rbox(0.585, 0.012, 0.525, 0.006), M.seam, 0, 0.2, 0, false))
      const capGeo = cyl(0.2, 0.08, 40), ringGeo = new T.TorusGeometry(0.2, 0.012, 8, 40)
      const sh = new T.Group(); sh.position.set(0, 0.34, 0); turret.add(sh)
      for (const s of [-1, 1]) {
        const c = mesh(capGeo, M.black, s * 0.31, 0, 0); c.rotation.z = Math.PI / 2; sh.add(c)
        const r = mesh(ringGeo, M.steel, s * 0.352, 0, 0, false); r.rotation.y = Math.PI / 2; sh.add(r)
        const hub = mesh(cyl(0.06, 0.02, 24), M.steel, s * 0.355, 0, 0, false); hub.rotation.z = Math.PI / 2; sh.add(hub)
      }
      const up = mesh(new T.CapsuleGeometry(0.15, 0.72, 8, 24), M.shell, 0, 0.5, 0); up.scale.set(1.05, 1, 0.82); sh.add(up)
      const upSeam = mesh(cyl(0.153, 0.012, 32), M.seam, 0, 0.62, 0, false); upSeam.scale.set(1.05, 1, 0.82); sh.add(upSeam)
      sh.add(mesh(cyl(0.018, 0.7, 8), M.rubber, 0, 0.5, -0.15, false)) // cable on the back
      const el = new T.Group(); el.position.set(0, 1.0, 0); sh.add(el)
      for (const s of [-1, 1]) {
        const c = mesh(cyl(0.14, 0.07, 36), M.black, s * 0.17, 0, 0); c.rotation.z = Math.PI / 2; el.add(c)
        const r = mesh(new T.TorusGeometry(0.14, 0.009, 8, 36), M.steel, s * 0.206, 0, 0, false); r.rotation.y = Math.PI / 2; el.add(r)
      }
      const fa = mesh(new T.CapsuleGeometry(0.105, 0.58, 8, 24), M.shell, 0, 0.4, 0); fa.scale.set(1, 1, 0.85); el.add(fa)
      const wr = new T.Group(); wr.position.set(0, 0.82, 0); el.add(wr)
      const wj = mesh(cyl(0.085, 0.2, 28), M.black, 0, 0, 0); wj.rotation.z = Math.PI / 2; wr.add(wj)
      wr.add(mesh(cyl(0.07, 0.06, 28), M.metal, 0, 0.1, 0))
      wr.add(mesh(cyl(0.06, 0.025, 28), M.steel, 0, 0.145, 0))
      wr.add(mesh(rbox(0.18, 0.05, 0.09, 0.012), M.metal, 0, 0.18, 0))
      for (const s of [-1, 1]) wr.add(mesh(rbox(0.026, 0.13, 0.06, 0.008), M.rubber, s * 0.06, 0.27, 0))
      sh.rotation.x = -0.35; el.rotation.x = 1.5; wr.rotation.x = 0.9
      parts.anim = (p, st, t) => {
        const a = st === 'busy' ? Math.sin(p * Math.PI * 2) : 0
        turret.rotation.y = a * 1.1
        sh.rotation.x = -0.35 + Math.abs(a) * 0.35
        el.rotation.x = 1.5 - Math.abs(a) * 0.4
      }
      return { group: g, w, d, parts }
    },
    oven(M) {
      const g = new T.Group(), w = 3.2, d = 1.3, h = 1.15, parts = { dashes: [], inner: [] }
      plinth(g, M, w, d)
      g.add(mesh(rbox(w - 0.7, h, d, 0.06), M.shell, 0, B0 + h / 2, 0))
      ring(g, M, w - 0.7, d, B0 + 0.16)
      for (let i = 0; i < 3; i++) gapZ(g, M, -0.84 + i * 0.84, B0 + 0.6, d / 2 + 0.003, 0.8, 0.82)
      g.add(mesh(rbox(w - 1.1, 0.06, d - 0.3, 0.02), M.glass, 0, B0 + h + 0.02, 0, false))
      for (const sx of [-1, 1]) {
        g.add(mesh(rbox(0.36, h + 0.18, d + 0.08, 0.04), M.metal, sx * (w / 2 - 0.18), B0 + (h + 0.18) / 2, 0))
        g.add(mesh(box(0.004, h - 0.2, d - 0.3), M.seam, sx * (w / 2 - 0.36), B0 + h / 2 + 0.05, 0, false))
        // exhaust stacks
        g.add(mesh(cyl(0.08, 0.4, 24), M.steel, sx * (w / 2 - 0.18), B0 + h + 0.38, -0.25))
        g.add(mesh(cyl(0.1, 0.03, 24), M.metal, sx * (w / 2 - 0.18), B0 + h + 0.2, -0.25, false))
        ventX(g, M, sx * (w / 2 + 0.003), B0 + 0.65, 0, 0.8, 0.6, 8)
      }
      const inner = mesh(box(w - 1.3, 0.05, 0.01), M.inner.clone(), 0, B0 + 0.35, d / 2 + 0.006, false)
      g.add(inner); parts.inner.push(inner)
      g.add(mesh(box(w - 1.2, 0.12, 0.012), M.glass, 0, B0 + 0.35, d / 2 + 0.002, false))
      visor(g, M, 1.4, B0 + h - 0.2, d / 2 + 0.005, parts)
      return { group: g, w, d, parts }
    },
    tester(M) {
      const g = new T.Group(), w = 1.35, d = 1.25, h = 1.25, parts = { dashes: [], inner: [] }
      plinth(g, M, w, d)
      g.add(mesh(rbox(w, h, d, 0.06), M.shell, 0, B0 + h / 2, 0))
      ring(g, M, w, d, B0 + 0.5)
      g.add(mesh(rbox(0.94, 0.54, 0.02, 0.03), M.seam, 0, B0 + h * 0.66, d / 2 + 0.006, false))
      g.add(mesh(rbox(0.9, 0.5, 0.04, 0.02), M.glass, 0, B0 + h * 0.66, d / 2 + 0.012, false))
      const inner = mesh(box(0.5, 0.03, 0.01), M.inner.clone(), -0.1, B0 + h * 0.66 - 0.1, d / 2 + 0.035, false)
      g.add(inner); parts.inner.push(inner)
      // test hood: steel frame with dark glass panels
      const hy = B0 + h + 0.22
      g.add(mesh(rbox(0.96, 0.42, 0.96, 0.03), M.glass, 0, hy, 0, false))
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(box(0.03, 0.44, 0.03), M.steel, sx * 0.48, hy, sz * 0.48, false))
      g.add(mesh(rbox(1.0, 0.04, 1.0, 0.01), M.metal, 0, hy + 0.23, 0))
      g.add(mesh(cyl(0.05, 0.2, 16), M.steel, 0, hy + 0.05, 0, false))
      gapZ(g, M, 0, B0 + 0.27, d / 2 + 0.003, w - 0.3, 0.3)
      ventX(g, M, w / 2 + 0.003, B0 + 0.75, 0, 0.6, 0.5, 7)
      plateX(g, M, w / 2 + 0.004, B0 + 0.3, 0.3)
      visor(g, M, 0.9, B0 + 0.27, d / 2 + 0.005, parts)
      return { group: g, w, d, parts }
    },
    bench(M) {
      const g = new T.Group(), w = 1.9, d = 1.05, parts = { dashes: [], inner: [] }
      g.add(mesh(rbox(w, 0.05, d, 0.015), M.graphite, 0, 0.9, 0))
      g.add(mesh(box(w - 0.02, 0.012, 0.012), M.steel, 0, 0.875, d / 2 - 0.005, false))
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        g.add(mesh(box(0.05, 0.87, 0.05), M.steel, sx * (w / 2 - 0.08), 0.435, sz * (d / 2 - 0.08)))
        g.add(mesh(cyl(0.03, 0.02, 12), M.rubber, sx * (w / 2 - 0.08), 0.01, sz * (d / 2 - 0.08), false))
      }
      g.add(mesh(box(w - 0.2, 0.04, 0.04), M.steel, 0, 0.22, d / 2 - 0.08))
      // drawer unit with panel gaps
      g.add(mesh(rbox(0.5, 0.6, d - 0.2, 0.02), M.shell, -0.6, 0.55, 0))
      for (let i = 0; i < 3; i++) { gapZ(g, M, -0.6, 0.36 + i * 0.19, (d - 0.2) / 2 + 0.003, 0.44, 0.16); g.add(mesh(box(0.18, 0.012, 0.02), M.steel, -0.6, 0.41 + i * 0.19, (d - 0.2) / 2 + 0.012, false)) }
      // fixture and screen
      g.add(mesh(rbox(0.6, 0.18, 0.42, 0.04), M.shell, 0.1, 1.01, -0.05))
      g.add(mesh(rbox(0.62, 0.012, 0.44, 0.005), M.seam, 0.1, 0.97, -0.05, false))
      g.add(mesh(rbox(0.5, 0.34, 0.03, 0.015), M.glass, 0.6, 1.24, -0.3, false))
      g.add(mesh(box(0.04, 0.3, 0.04), M.metal, 0.6, 1.04, -0.33))
      const inner = mesh(box(0.3, 0.02, 0.01), M.inner.clone(), 0.6, 1.22, -0.28, false)
      g.add(inner); parts.inner.push(inner)
      visor(g, M, 0.5, 1.01, 0.165, parts)
      // overhead tool rail with a balancer
      g.add(mesh(box(w, 0.06, 0.06), M.metal, 0, 2.1, -0.4))
      for (const sx of [-1, 1]) g.add(mesh(box(0.06, 1.2, 0.06), M.metal, sx * (w / 2 - 0.03), 1.5, -0.4))
      g.add(mesh(rbox(0.1, 0.12, 0.1, 0.02), M.black, 0.2, 2.0, -0.4))
      g.add(mesh(cyl(0.008, 0.5, 8), M.rubber, 0.2, 1.7, -0.4, false))
      g.add(mesh(rbox(0.06, 0.14, 0.06, 0.015), M.black, 0.2, 1.4, -0.4))
      return { group: g, w, d, parts }
    },
    packer(M) {
      const g = new T.Group(), w = 2.1, d = 1.5, h = 1.5, parts = { dashes: [], inner: [] }
      plinth(g, M, w, d)
      g.add(mesh(rbox(w, 0.6, d, 0.05), M.shell, 0, B0 + 0.3, 0))
      ring(g, M, w, d, B0 + 0.14)
      gapZ(g, M, -0.5, B0 + 0.3, d / 2 + 0.003, 0.9, 0.42); gapZ(g, M, 0.5, B0 + 0.3, d / 2 + 0.003, 0.9, 0.42)
      for (const sx of [-1, 1]) {
        g.add(mesh(rbox(0.16, h - 0.6, d, 0.04), M.shell, sx * (w / 2 - 0.08), B0 + 0.6 + (h - 0.6) / 2, 0))
        ventX(g, M, sx * (w / 2 + 0.003), B0 + 0.3, 0.35, 0.4, 0.3, 5)
      }
      g.add(mesh(rbox(w, 0.22, d, 0.05), M.shell, 0, B0 + h, 0))
      g.add(mesh(rbox(w - 0.3, 0.02, d - 0.04, 0.01), M.seam, 0, B0 + 0.6 + (h - 0.6) / 2, d / 2 - 0.062, false))
      g.add(mesh(box(w - 0.34, h - 0.7, 0.03), M.glass, 0, B0 + 0.6 + (h - 0.6) / 2, d / 2 - 0.05, false))
      // gantry rail and head
      g.add(mesh(box(w - 0.4, 0.05, 0.08), M.steel, 0, B0 + h - 0.15, 0))
      const head = mesh(rbox(0.4, 0.2, 0.4, 0.03), M.metal, 0, B0 + h - 0.3, 0)
      head.userData.live = true
      g.add(head)
      const inner = mesh(box(1.2, 0.03, 0.01), M.inner.clone(), 0, B0 + 0.62, d / 2 - 0.08, false)
      g.add(inner); parts.inner.push(inner)
      visor(g, M, 1.3, B0 + h, d / 2 + 0.005, parts)
      parts.anim = (p, st) => { head.position.x = st === 'busy' ? Math.sin(p * Math.PI * 2) * 0.5 : 0 }
      return { group: g, w, d, parts }
    },
    tanks(M) {
      const g = new T.Group(), w = 2.0, d = 1.3, parts = { dashes: [], inner: [] }
      plinth(g, M, w, d)
      g.add(mesh(rbox(w, 0.62, d, 0.05), M.shell, 0, B0 + 0.31, 0))
      ring(g, M, w, d, B0 + 0.12)
      gapZ(g, M, 0, B0 + 0.3, d / 2 + 0.003, w - 0.3, 0.44)
      for (const i of [-1, 0, 1]) {
        g.add(mesh(cyl(0.26, 1.5, 48), M.steel, i * 0.6, 0.74 + 0.75, -0.1))
        g.add(mesh(new T.SphereGeometry(0.26, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.steel, i * 0.6, 0.74 + 1.5, -0.1))
        g.add(mesh(cyl(0.28, 0.04, 48), M.metal, i * 0.6, 0.74 + 0.4, -0.1, false))
        g.add(mesh(cyl(0.28, 0.04, 48), M.metal, i * 0.6, 0.78, -0.1, false))
        for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; g.add(mesh(cyl(0.01, 0.05, 6), M.steel, i * 0.6 + Math.cos(a) * 0.27, 0.74 + 0.4, -0.1 + Math.sin(a) * 0.27, false)) }
      }
      const pipe = mesh(cyl(0.035, 1.6, 12), M.steel, 0, 2.12, -0.1, false)
      pipe.rotation.z = Math.PI / 2
      g.add(pipe)
      const inner = mesh(box(1.0, 0.03, 0.01), M.inner.clone(), 0, 0.3, d / 2 + 0.006, false)
      g.add(inner); parts.inner.push(inner)
      visor(g, M, 1.3, B0 + 0.42, d / 2 + 0.005, parts)
      return { group: g, w, d, parts }
    },
  }

  /* ------------------------------------- merge static parts per kind */
  // A detailed machine is ~100 small meshes; merging the parts that never move
  // into one mesh per material keeps the floor at a few hundred draw calls.
  const MERGED = {}
  function freeze(m, kind) {
    const g = m.group, keep = new Set([...m.parts.dashes, ...m.parts.inner])
    const stat = g.children.filter((c) => c.isMesh && !keep.has(c) && !c.userData.live)
    if (!MERGED[kind]) {
      const byMat = new Map()
      for (const c of stat) {
        c.updateMatrix()
        let geo = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone()
        for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k)
        if (!geo.attributes.uv) geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2))
        geo.applyMatrix4(c.matrix)
        const key = c.material.uuid
        if (!byMat.has(key)) byMat.set(key, { mat: c.material, geos: [], cast: false })
        const e = byMat.get(key); e.geos.push(geo); e.cast = e.cast || c.castShadow
      }
      MERGED[kind] = [...byMat.values()].map((e) => ({ mat: e.mat, cast: e.cast, geo: T.BufferGeometryUtils.mergeGeometries(e.geos, false) }))
    }
    for (const c of stat) g.remove(c)
    for (const e of MERGED[kind]) g.add(mesh(e.geo, e.mat, 0, 0, 0, e.cast))
    return m
  }

  /* -------------------------------------------- planar floor mirror */
  class Mirror {
    constructor(renderer, size = 1024) {
      this.rt = new T.WebGLRenderTarget(size, size, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
      this.cam = new T.PerspectiveCamera()
      this.textureMatrix = new T.Matrix4()
      this.renderer = renderer
    }
    setSize(w, h) { this.rt.setSize(Math.max(256, Math.round(w * 0.5)), Math.max(256, Math.round(h * 0.5))) }
    update(scene, camera, hide) {
      const c = this.cam
      c.copy(camera)
      c.position.set(camera.position.x, -camera.position.y, camera.position.z)
      const dir = new T.Vector3(); camera.getWorldDirection(dir)
      const target = camera.position.clone().add(dir.multiplyScalar(10))
      target.y = -target.y
      c.up.set(0, -1, 0)
      c.lookAt(target)
      c.updateMatrixWorld(); c.updateProjectionMatrix()
      this.textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      this.textureMatrix.multiply(c.projectionMatrix).multiply(c.matrixWorldInverse)
      for (const o of hide) o.visible = false
      const r = this.renderer, old = r.getRenderTarget(), oldTM = r.toneMapping
      r.setRenderTarget(this.rt); r.clear(); r.render(scene, c)
      r.setRenderTarget(old)
      for (const o of hide) o.visible = true
    }
  }

  function floorMaterial(mirror) {
    // matte floor: weak, broad specular so no hot spot blooms behind the panels
    const m = new T.MeshPhysicalMaterial({ color: 0x0b0b0e, roughness: 0.92, metalness: 0.0, specularIntensity: 0.12, envMapIntensity: 0.0 })
    m.onBeforeCompile = (sh) => {
      sh.uniforms.tReflect = { value: mirror.rt.texture }
      sh.uniforms.texMat = { value: mirror.textureMatrix }
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 texMat; varying vec4 vRefl; varying vec3 vWp;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 wpR = modelMatrix * vec4(transformed, 1.0); vRefl = texMat * wpR; vWp = wpR.xyz;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tReflect; varying vec4 vRefl; varying vec3 vWp;')
        .replace('#include <dithering_fragment>', `
          vec2 ruv = vRefl.xy / vRefl.w;
          vec3 refl = texture2D(tReflect, ruv, 1.5).rgb * 0.2;
          for (int k = 0; k < 8; k++) { float a = float(k) * 0.7853982; refl += texture2D(tReflect, ruv + vec2(cos(a), sin(a)) * 0.006, 2.0).rgb * 0.1; }
          float fres = 0.12 + 0.3 * pow(1.0 - clamp(dot(normalize(cameraPosition - vWp), vec3(0.0,1.0,0.0)), 0.0, 1.0), 3.0);
          gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(0.05)) + min(refl, vec3(1.2)) * fres * 0.5;
          #include <dithering_fragment>`)
    }
    return m
  }

  /* --------------------------------------------- film grade (grain) */
  const GRADE = {
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, res: { value: new T.Vector2(1, 1) }, vig: { value: 0.42 }, grain: { value: 0.022 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float time, vig, grain; uniform vec2 res; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
        vec2 q = (vUv - 0.5) * vec2(res.x/res.y, 1.0);
        c *= 1.0 - vig * smoothstep(0.4, 1.15, length(q));
        c += (h(vUv * res + fract(time) * 97.3) - 0.5) * grain;
        gl_FragColor = vec4(c, 1.0); }`,
  }

  /* ------------------------------------------------------ the scene */
  class FactoryScene {
    constructor(canvas, opts = {}) {
      const r = (this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve }))
      r.outputColorSpace = T.SRGBColorSpace
      r.toneMapping = T.ACESFilmicToneMapping
      r.toneMappingExposure = 1.05
      r.shadowMap.enabled = true
      r.shadowMap.type = T.PCFShadowMap
      this.dpr = Math.min(root.devicePixelRatio || 1, opts.maxDpr || 2)
      r.setPixelRatio(this.dpr)
      const scene = (this.scene = new T.Scene())
      scene.background = new T.Color(C.obsidian)
      scene.fog = new T.Fog(C.obsidian, 40, 120)
      const pm = new T.PMREMGenerator(r)
      scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture
      scene.environmentIntensity = 0.32
      this.M = makeMaterials()
      this.camera = new T.PerspectiveCamera(28, 1, 0.5, 400)

      // light: one long soft light above, thin strips at the sides
      const key = (this.key = new T.DirectionalLight(0xf2f4ff, 2.3))
      key.castShadow = true
      key.shadow.mapSize.set(2048, 2048)
      key.shadow.bias = -0.0004
      key.shadow.normalBias = 0.03
      key.shadow.radius = 6
      scene.add(key, key.target)
      scene.add((this.hemi = new T.HemisphereLight(0xdfe4ef, 0x0b0b0d, 0.28)))
      this.rimL = new T.DirectionalLight(0xe8ebf5, 0.7); this.rimR = new T.DirectionalLight(0xe8ebf5, 0.5)
      scene.add(this.rimL, this.rimR)

      this.mirror = new Mirror(r)
      const floor = (this.floor = new T.Mesh(new T.PlaneGeometry(600, 600), floorMaterial(this.mirror)))
      floor.rotation.x = -Math.PI / 2
      floor.receiveShadow = true
      scene.add(floor)

      this.world = new T.Group(); scene.add(this.world)
      this.strips = new T.Group(); scene.add(this.strips)

      const rt = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: opts.samples != null ? opts.samples : 4 })
      const comp = (this.composer = new T.EffectComposer(r, rt))
      comp.addPass(new T.RenderPass(scene, this.camera))
      comp.addPass(new T.OutputPass())
      this.grade = new T.ShaderPass(GRADE)
      comp.addPass(this.grade)

      this.tokens = new T.InstancedMesh(rbox(0.38, 0.3, 0.38, 0.06, 2), this.M.token, 900)
      this.tokens.castShadow = true
      this.tokens.count = 0
      this.world.add(this.tokens)
      this.tok = new Map() // job id -> { path, s }
      this.time = 0
      this.labels = []
    }

    setSize(w, h) {
      this.w = w; this.h = h
      this.renderer.setSize(w, h, false)
      this.composer.setPixelRatio(this.dpr)
      this.composer.setSize(w, h)
      this.grade.uniforms.res.value.set(w * this.dpr, h * this.dpr)
      this.mirror.setSize(w * this.dpr, h * this.dpr)
      this.camera.aspect = w / h
      this.camera.updateProjectionMatrix()
    }

    clear() {
      for (const c of [...this.world.children]) if (c !== this.tokens) this.world.remove(c)
      this.strips.clear()
      this.tok.clear()
      this.stations = {}
    }

    /** lay the line out from the plan */
    build(plan) {
      this.clear()
      this.plan = plan
      const M = this.M, MAXV = 6
      const byId = plan.byId
      // tree layout from the sink: leaves get lanes
      const leaves = {}
      const nLeaves = (st) => leaves[st.id] != null ? leaves[st.id] : (leaves[st.id] = st.after.length ? st.after.reduce((a, p) => a + nLeaves(byId[p]), 0) : 1)
      const lane = {}
      const LZ = 7.6
      const place = (st, z0) => {
        lane[st.id] = z0
        const tot = nLeaves(st)
        let acc = -tot / 2
        for (const p of st.after) { const n = nLeaves(byId[p]); place(byId[p], z0 + (acc + n / 2) * LZ); acc += n }
      }
      place(byId[plan.sink], 0)
      // machine footprints
      const cells = {}
      for (const st of plan.stations) {
        const kind = BUILD[st.kind] ? st.kind : 'cell'
        const proto = BUILD[kind](M)
        const n = Math.min(MAXV, st.servers)
        const rows = n > 1 ? 2 : 1, cols = Math.ceil(n / rows)
        cells[st.id] = { kind, w: proto.w, d: proto.d, rows, cols, W: cols * (proto.w + 0.45) - 0.45, D: rows * (proto.d + 0.5) - 0.5 }
      }
      const maxDepth = Math.max(...plan.stations.map((s) => s.depth))
      const colW = []
      for (let k = 0; k <= maxDepth; k++) colW[k] = Math.max(2, ...plan.stations.filter((s) => s.depth === k).map((s) => cells[s.id].W))
      const GAP = 3.8
      const xs = []; let x = 0
      for (let k = 0; k <= maxDepth; k++) { xs[k] = x + colW[k] / 2; x += colW[k] + GAP }
      const totalW = x - GAP
      const zs = Object.values(lane)
      const zMin = Math.min(...zs) - 3.2, zMax = Math.max(...zs) + 3.2
      const ox = -totalW / 2, oz = -(zMin + zMax) / 2
      // plinth slab under the line
      const pw = totalW + 7, pd = zMax - zMin + 1.5
      this.bounds = { x0: -1.2 - pw / 2, x1: -1.2 + pw / 2, z0: -pd / 2, z1: pd / 2 }
      const slab = mesh(rbox(pw, 0.22, pd, 0.04), M.graphite, -1.2, 0.11, 0)
      this.world.add(slab)
      // brushed steel trim on all four top edges, and a dark shadow gap at the foot
      for (const s of [-1, 1]) {
        this.world.add(mesh(box(pw - 0.06, 0.014, 0.02), M.metal, -1.2, 0.222, s * (pd / 2 - 0.012), false))
        this.world.add(mesh(box(0.02, 0.014, pd - 0.06), M.metal, -1.2 + s * (pw / 2 - 0.012), 0.222, 0, false))
      }
      this.world.add(mesh(rbox(pw - 0.1, 0.03, pd - 0.1, 0.01), M.seam, -1.2, 0.015, 0, false))
      // faint walkway lines on the slab
      for (const s of [-1, 1]) this.world.add(mesh(box(pw - 1.2, 0.002, 0.03), M.outline.clone(), -1.2, 0.221, s * (pd / 2 - 0.45), false))
      this.world.children.slice(-2).forEach((m) => { m.material.opacity = 0.12 })
      this.slabTop = 0.22

      for (const st of plan.stations) {
        const c = cells[st.id]
        const cx = ox + xs[st.depth], cz = oz + lane[st.id]
        const g = new T.Group(); g.position.set(cx, this.slabTop, cz)
        this.world.add(g)
        const S = { st, group: g, cell: c, cx, cz, machines: [], rise: 0, order: st.depth * 10 + st.index * 0.1 }
        this.stations[st.id] = S
        for (let i = 0; i < Math.min(MAXV, st.servers); i++) this._addMachine(S, i)
        // bottleneck frame on the floor (hidden until needed)
        const fw = c.W + 0.9, fd = c.D + 0.9, th = 0.05
        const fr = new T.Group()
        for (const [w, d, x2, z2] of [[fw, th, 0, fd / 2], [fw, th, 0, -fd / 2], [th, fd, fw / 2, 0], [th, fd, -fw / 2, 0]]) fr.add(mesh(box(w, 0.01, d), M.outline, x2, 0.006, z2, false))
        fr.visible = false
        g.add(fr); S.frame = fr
      }
      // belts
      this.paths = {}
      const Y = this.slabTop + 0.62
      for (const st of plan.stations) {
        const S = this.stations[st.id]
        const inX = S.cx - S.cell.W / 2 - 0.35
        if (!st.after.length) {
          const p = [[inX - 3.2, S.cz], [inX, S.cz]]
          this._belt(p, Y, st.id + ':src')
          this.paths[st.id + ':$src'] = this._path(p, Y)
        }
        for (const pid of st.after) {
          const P = this.stations[pid]
          const outX = P.cx + P.cell.W / 2 + 0.35
          const xm = inX - 1.1
          const pts = Math.abs(P.cz - S.cz) < 0.01 ? [[outX, P.cz], [inX, S.cz]] : [[outX, P.cz], [xm, P.cz], [xm, S.cz], [inX, S.cz]]
          this._belt(pts, Y, pid)
          this.paths[st.id + ':' + pid] = this._path(pts, Y)
        }
        if (!st.succ) {
          const outX = S.cx + S.cell.W / 2 + 0.35
          const p = [[outX, S.cz], [outX + 2.6, S.cz]]
          this._belt(p, Y, 'out')
          this.paths.out = this._path(p, Y)
        }
      }
      // studio strips: thin lights at the sides
      const L = Math.max(30, pw + 16)
      // (the side strips are lights only; they sit outside the frame)
      this.fitLights()
      return this.bounds
    }

    _addMachine(S, i, fresh) {
      const c = S.cell
      const m = freeze(BUILD[c.kind](this.M), c.kind)
      const col = Math.floor(i / c.rows), row = i % c.rows
      const x = -c.W / 2 + c.w / 2 + col * (c.w + 0.45)
      const z = c.rows > 1 ? (row === 0 ? -1 : 1) * (c.d + 0.5) / 2 : 0
      m.group.position.set(x, 0, z)
      m.home = new T.Vector3(x, 0, z)
      m.rise = fresh ? 0 : 1
      S.group.add(m.group)
      S.machines.push(m)
      return m
    }

    _path(pts, y) {
      const P = pts.map(([x, z]) => new T.Vector3(x, y, z))
      const seg = []; let L = 0
      for (let i = 1; i < P.length; i++) { const l = P[i].distanceTo(P[i - 1]); seg.push(l); L += l }
      return {
        L, P, seg,
        at(s, out) {
          s = Math.max(0, Math.min(L, s))
          for (let i = 0; i < seg.length; i++) {
            if (s <= seg[i] || i === seg.length - 1) return out.lerpVectors(P[i], P[i + 1], seg[i] ? Math.min(1, s / seg[i]) : 0)
            s -= seg[i]
          }
          return out.copy(P[P.length - 1])
        },
      }
    }

    _belt(pts, y, id) {
      const M = this.M, g = new T.Group()
      for (let i = 1; i < pts.length; i++) {
        const [x0, z0] = pts[i - 1], [x1, z1] = pts[i]
        const len = Math.hypot(x1 - x0, z1 - z0) + 0.5
        const horiz = Math.abs(z1 - z0) < 1e-3
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
        const w = 0.62
        const sx = horiz ? len : w, sz = horiz ? w : len
        const bm = (horiz ? M.beltU : M.beltV).clone(); bm.map = bm.map.clone(); bm.map.needsUpdate = true
        if (horiz) bm.map.repeat.set(len / 0.14, 1); else bm.map.repeat.set(1, len / 0.14)
        g.add(mesh(box(sx, 0.06, sz), bm, cx, y - 0.2, cz))
        // side rails
        for (const s of [-1, 1]) g.add(mesh(box(horiz ? len : 0.04, 0.09, horiz ? 0.04 : len), M.metal, cx + (horiz ? 0 : s * (w / 2 + 0.03)), y - 0.16, cz + (horiz ? s * (w / 2 + 0.03) : 0), false))
        // legs every 1.6 m
        const n = Math.max(1, Math.floor(len / 1.6))
        for (let k = 0; k <= n; k++) {
          const f = n ? k / n : 0.5
          const lx = horiz ? x0 + (x1 - x0) * f : cx, lz = horiz ? cz : z0 + (z1 - z0) * f
          for (const s of [-1, 1]) g.add(mesh(box(0.05, y - 0.22 - this.slabTop, 0.05), M.metal, lx + (horiz ? 0 : s * 0.26), (y - 0.22 + this.slabTop) / 2, lz + (horiz ? s * 0.26 : 0), false))
        }
        // rollers seen at the ends
        const rl = mesh(cyl(0.05, w, 16), M.metal, x1, y - 0.2, z1, false)
        rl.rotation.set(horiz ? Math.PI / 2 : 0, 0, horiz ? 0 : Math.PI / 2)
        g.add(rl)
      }
      g.userData.belt = id
      this.world.add(g)
      return g
    }

    fitLights() {
      const b = this.bounds, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2
      const R = Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2 + 4
      const k = this.key
      k.position.set(cx - R * 0.15, R * 1.6, cz + R * 0.35)
      k.target.position.set(cx, 0, cz)
      const c = k.shadow.camera
      c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 1; c.far = R * 4
      c.updateProjectionMatrix()
      this.rimL.position.set(cx - R, 4, cz - R * 0.6)
      this.rimR.position.set(cx + R, 5, cz - R * 0.3)
    }

    /** camera framing: fit the floor into the free part of the screen; f in 0..1 drifts it */
    frame(f = 0, opts = {}) {
      const b = this.bounds
      const portrait = this.w / this.h < 1
      const rect = opts.rect || (portrait ? [0.03, 0.97, 0.15, 0.66] : [0.02, 0.75, 0.17, 0.9])
      this.rect = rect
      const cam = this.camera
      const yaw = (portrait ? -1.42 : -1.2) + f * 0.22 + (opts.yaw || 0)
      const pitch = (portrait ? 0.62 : 0.57) + (opts.pitch || 0)
      const dir = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      const ctr = new T.Vector3((b.x0 + b.x1) / 2, 0.6, (b.z0 + b.z1) / 2)
      const pts = []
      for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) for (const y of [0, 2.6]) pts.push(new T.Vector3(x, y, z))
      const fit = (dist, shift) => {
        cam.position.copy(ctr).addScaledVector(dir, dist).add(shift)
        cam.lookAt(ctr.clone().add(shift))
        cam.updateMatrixWorld()
        let x0 = 1, x1 = -1, y0 = 1, y1 = -1
        const v = new T.Vector3()
        for (const p of pts) { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y) }
        return { x0, x1, y0, y1 }
      }
      const want = { x0: rect[0] * 2 - 1, x1: rect[1] * 2 - 1, y0: 1 - rect[3] * 2, y1: 1 - rect[2] * 2 }
      const shift = new T.Vector3()
      let dist = 30
      for (let it = 0; it < 3; it++) {
        let lo = 3, hi = 400
        for (let k = 0; k < 28; k++) {
          const mid = (lo + hi) / 2, r = fit(mid, shift)
          if (r.x1 - r.x0 <= want.x1 - want.x0 && r.y1 - r.y0 <= want.y1 - want.y0) hi = mid; else lo = mid
        }
        dist = hi
        const r = fit(dist, shift)
        const dx = (want.x0 + want.x1) / 2 - (r.x0 + r.x1) / 2, dy = (want.y0 + want.y1) / 2 - (r.y0 + r.y1) / 2
        const right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
        const hh = Math.tan(cam.fov * Math.PI / 360) * dist
        shift.addScaledVector(right, -dx * hh * cam.aspect).addScaledVector(up, -dy * hh)
      }
      fit(dist * (opts.zoom || 1), shift)
      let fd = dist * (opts.zoom || 1)
      // optional push in towards a station: same angle, closer, centred on it
      if (opts.focus && opts.focusK > 0) {
        const k = opts.focusK, tgt = ctr.clone().add(shift)
        const close = opts.focus.clone().add(new T.Vector3(0, 0.6, 0))
        const cd = fd * (opts.focusDist || 0.4)
        // keep the focus in the free part of the screen (not under the panels)
        const right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), upv = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
        const hh = Math.tan(cam.fov * Math.PI / 360) * cd
        const nx = rect[0] + rect[1] - 1, ny = 1 - (rect[2] + rect[3])
        close.addScaledVector(right, -nx * hh * cam.aspect).addScaledVector(upv, -ny * hh)
        const pClose = close.clone().addScaledVector(dir, cd)
        cam.position.lerp(pClose, k)
        cam.lookAt(tgt.lerp(close, k))
        cam.updateMatrixWorld()
        fd = fd + (cd - fd) * k
      }
      this.scene.fog.near = fd * 0.85; this.scene.fog.far = fd * 2.6
      cam.far = fd * 4; cam.near = Math.max(0.3, fd * 0.02); cam.updateProjectionMatrix()
    }

    /** stations rise in order; p in 0..1 */
    setRise(p) {
      const list = Object.values(this.stations).sort((a, b) => a.order - b.order)
      const n = list.length
      list.forEach((S, i) => {
        const a = Math.max(0, Math.min(1, (p * (n + 2) - i) / 2.2))
        const e = 1 - Math.pow(1 - a, 3)
        S.group.position.y = this.slabTop - (1 - e) * 2.6
        S.group.visible = a > 0
        S.group.scale.setScalar(0.94 + e * 0.06)
      })
      this.world.children.forEach((c) => { if (c.userData.belt) c.visible = p > 0.55 })
      this.tokens.visible = p > 0.95
    }

    /** read the live simulation and move everything */
    sync(sim, bottleneckId, dt, pulse) {
      const M = this.M
      // machines
      for (const s of sim.list) {
        const S = this.stations[s.id]
        if (!S) continue
        while (S.machines.length < Math.min(6, s.servers.length)) {
          const m = this._addMachine(S, S.machines.length, true)
          m.rise = 0
        }
        S.machines.forEach((m, i) => {
          const sv = s.servers[i]
          const state = sv ? sv.state : 'idle'
          const p = sv ? sim.progress(sv) : 0
          if (m.rise < 1) { m.rise = Math.min(1, m.rise + dt / 0.9); const e = 1 - Math.pow(1 - m.rise, 3); m.group.position.y = -(1 - e) * 2.4; m.group.visible = true }
          if (m.parts.anim) m.parts.anim(p, state, this.time)
          const glow = state === 'busy' ? 0.9 : state === 'blocked' ? 0.25 : state === 'down' ? 0.0 : 0.08
          for (const inn of m.parts.inner) inn.material.emissiveIntensity += (glow - inn.material.emissiveIntensity) * Math.min(1, dt * 8)
          const on = s.id === bottleneckId
          for (const d of m.parts.dashes) d.material = on ? M.dashOn : M.dashOff
        })
        S.frame.visible = s.id === bottleneckId
      }
      // tokens: every job that sits on a belt, keyed by its id
      const seen = new Set(), tmp = new T.Vector3(), mat = new T.Matrix4(), q = new T.Quaternion(), sc = new T.Vector3(1, 1, 1)
      let n = 0
      const SP = 0.5
      const put = (id, path, sTarget) => {
        let t = this.tok.get(id)
        if (!t || t.path !== path) { t = { path, s: Math.min(sTarget, 0) }; this.tok.set(id, t) }
        const v = 4.0 * dt
        t.s = t.s < sTarget ? Math.min(sTarget, t.s + v) : sTarget
        seen.add(id)
        if (n >= this.tokens.instanceMatrix.count) return
        path.at(t.s, tmp)
        mat.compose(tmp, q, sc)
        this.tokens.setMatrixAt(n++, mat)
      }
      for (const s of sim.list) {
        for (const k in s.inputs) {
          const path = this.paths[s.id + ':' + k]
          if (!path) continue
          const qd = s.inputs[k]
          const slots = Math.max(1, Math.floor(path.L / SP))
          for (let i = 0; i < qd.length && i < slots; i++) put(qd[i].id, path, path.L - 0.2 - i * SP)
        }
        // finished work waiting to leave (blocked machines) sits at the start of the belt
        if (s.succ) {
          const path = this.paths[s.succ + ':' + s.id]
          if (path) { let i = 0; for (const sv of s.servers) for (const j of sv.out) put(j.id, path, Math.min(path.L - 0.2, 0.15 + (i++) * 0.05)) }
        }
      }
      // raw material on the feed belts: a steady scroll
      this.feed = (this.feed || 0) + dt * 0.8
      for (const s of sim.list) {
        const path = this.paths[s.id + ':$src']
        if (!path || sim.release !== 'capacity') continue
        const busy = s.servers.some((sv) => sv.state === 'busy')
        const k = Math.floor(path.L / 0.9)
        for (let i = 0; i < k; i++) {
          if (n >= this.tokens.instanceMatrix.count) break
          const sPos = ((i * 0.9 + (busy ? this.feed : 0)) % (path.L - 0.3))
          path.at(sPos, tmp); mat.compose(tmp, q, sc); this.tokens.setMatrixAt(n++, mat)
        }
      }
      // shipped goods ride the out belt
      if (this.paths.out) {
        const path = this.paths.out
        this.outScroll = (this.outScroll || 0) + dt * 1.4
        const k = Math.min(4, Math.floor(path.L / 0.7))
        const rate = sim.lastShipRate || 0
        if (rate > 0) for (let i = 0; i < k; i++) { const sPos = (i * 0.7 + this.outScroll) % path.L; path.at(sPos, tmp); mat.compose(tmp, q, sc); this.tokens.setMatrixAt(n++, mat) }
      }
      for (const id of this.tok.keys()) if (!seen.has(id)) this.tok.delete(id)
      this.tokens.count = n
      this.tokens.instanceMatrix.needsUpdate = true
    }

    /** world centre of a station (for camera focus) */
    centre(id) { const S = this.stations[id]; return S ? new T.Vector3(S.cx, this.slabTop, S.cz) : null }

    /** screen position of a station's label anchor */
    project(id, out) {
      const S = this.stations[id]
      if (!S) return null
      const v = new T.Vector3(S.cx, this.slabTop, S.cz + S.cell.D / 2 + 1.15).project(this.camera)
      out.x = (v.x * 0.5 + 0.5) * this.w; out.y = (-v.y * 0.5 + 0.5) * this.h
      const r = this.rect || [0, 1, 0, 1]
      out.inView = v.z < 1 && out.x > Math.max(20, (r[0] - 0.02) * this.w) && out.x < Math.min(this.w - 20, (r[1] + 0.02) * this.w) && out.y > (r[2] - 0.03) * this.h && out.y < Math.min(this.h - 20, (r[3] + 0.06) * this.h)
      return out
    }

    render(dt) {
      this.time += dt || 0
      this.grade.uniforms.time.value = this.time
      this.mirror.update(this.scene, this.camera, [this.floor, this.strips])
      this.composer.render(dt)
    }
  }

  root.NSKOFactoryScene = FactoryScene
})(typeof globalThis !== 'undefined' ? globalThis : window)
