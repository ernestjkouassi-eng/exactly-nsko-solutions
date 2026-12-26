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

  /* ------------------------------------------------------- materials */
  function makeMaterials(env) {
    const M = {}
    M.shell = new T.MeshPhysicalMaterial({ color: C.shell, roughness: 0.36, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.42, sheen: 0.2, sheenRoughness: 0.6 })
    M.glass = new T.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.06, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03, reflectivity: 0.6 })
    M.metal = new T.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.34, metalness: 0.92 })
    M.steel = new T.MeshStandardMaterial({ color: C.steel, roughness: 0.28, metalness: 1 })
    M.rubber = new T.MeshStandardMaterial({ color: 0x0f1012, roughness: 0.86, metalness: 0 })
    M.graphite = new T.MeshStandardMaterial({ color: C.graphite, roughness: 0.62, metalness: 0.1 })
    M.seam = new T.MeshStandardMaterial({ color: 0x15161a, roughness: 0.7 })
    M.dashOff = new T.MeshStandardMaterial({ color: 0x24262b, roughness: 0.4, metalness: 0.2, emissive: 0x000000 })
    M.dashOn = new T.MeshStandardMaterial({ color: C.purple, emissive: C.purple, emissiveIntensity: 2.6, roughness: 0.4 })
    M.inner = new T.MeshStandardMaterial({ color: 0x000000, emissive: 0xe6e8f0, emissiveIntensity: 0.0, roughness: 1 })
    M.token = new T.MeshPhysicalMaterial({ color: 0xdfe1e5, roughness: 0.42, clearcoat: 0.2 })
    M.purpleLine = new T.MeshBasicMaterial({ color: C.purple, transparent: true, opacity: 0.9, toneMapped: false })
    M.strip = new T.MeshBasicMaterial({ color: 0xf4f5fa, toneMapped: false })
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

  /* ---------------------------------------------- the visor and dash */
  // Every NSKO product carries the same face: black glass band, one dash.
  function visor(g, M, w, y, z, parts) {
    const band = mesh(rbox(w, 0.2, 0.05, 0.03), M.glass, 0, y, z, false)
    g.add(band)
    const dash = mesh(box(Math.min(0.3, w * 0.28), 0.035, 0.012), M.dashOff, 0, y, z + 0.03, false)
    g.add(dash)
    parts.dashes.push(dash)
  }
  function screws(g, M, pts, z) {
    const geo = cyl(0.018, 0.012, 10)
    for (const [x, y] of pts) { const s = mesh(geo, M.steel, x, y, z, false); s.rotation.x = Math.PI / 2; g.add(s) }
  }
  function vents(g, M, x, y, z, n, w, side = false) {
    for (let i = 0; i < n; i++) {
      const v = mesh(box(side ? 0.012 : w, 0.022, side ? w : 0.012), M.seam, x, y + i * 0.06, z, false)
      g.add(v)
    }
  }
  function plinth(g, M, w, d) {
    g.add(mesh(rbox(w - 0.08, 0.12, d - 0.08, 0.03), M.metal, 0, 0.06, 0))
  }

  /* ------------------------------------------------------- machines */
  // Each returns { group, w, d, parts: { dashes, inner, anim(p, state, t) } }
  const BUILD = {
    cell(M) {
      const g = new T.Group(), w = 1.9, d = 1.5, h = 1.75, parts = { dashes: [], inner: [] }
      plinth(g, M, w, d)
      g.add(mesh(rbox(w, h, d, 0.09, 4), M.shell, 0, 0.12 + h / 2, 0))
      // panel gap: a thin dark seam around the door
      g.add(mesh(rbox(1.22, 0.98, 0.02, 0.02), M.seam, -0.18, 0.12 + 0.84, d / 2 + 0.002, false))
      const win = mesh(rbox(1.16, 0.92, 0.03, 0.02), M.glass, -0.18, 0.12 + 0.84, d / 2 + 0.01, false)
      g.add(win)
      const inner = mesh(box(1.0, 0.06, 0.01), M.inner.clone(), -0.18, 0.12 + 1.24, d / 2 - 0.02, false)
      g.add(inner); parts.inner.push(inner)
      g.add(mesh(cyl(0.018, 0.5, 12), M.steel, 0.55, 0.12 + 0.84, d / 2 + 0.05, false))
      visor(g, M, 1.5, 0.12 + h - 0.2, d / 2 + 0.005, parts)
      vents(g, M, w / 2 + 0.002, 0.45, 0, 8, 0.7, true)
      screws(g, M, [[-0.86, 0.3], [0.86, 0.3], [-0.86, 1.7], [0.86, 1.7]], d / 2 + 0.004)
      return { group: g, w, d, parts }
    },
    press(M) {
      const g = new T.Group(), w = 1.5, d = 1.35, h = 2.35, parts = { dashes: [], inner: [] }
      plinth(g, M, w, d)
      g.add(mesh(rbox(w, 0.7, d, 0.08), M.shell, 0, 0.12 + 0.35, 0))
      g.add(mesh(rbox(w, 0.6, d, 0.08), M.shell, 0, 0.12 + h - 0.3, 0))
      for (const sx of [-1, 1]) g.add(mesh(rbox(0.22, h - 1.2, d * 0.8, 0.05), M.shell, sx * (w / 2 - 0.11), 0.12 + 0.7 + (h - 1.3) / 2, 0))
      g.add(mesh(box(w - 0.48, h - 1.3, 0.03), M.glass, 0, 0.12 + 0.7 + (h - 1.3) / 2, d * 0.4, false))
      const ram = mesh(rbox(0.6, 0.35, 0.6, 0.04), M.metal, 0, 0.12 + h - 0.8, 0)
      g.add(ram)
      g.add(mesh(cyl(0.07, 0.5), M.steel, 0, 0.12 + h - 0.55, 0))
      const inner = mesh(box(0.9, 0.04, 0.01), M.inner.clone(), 0, 0.12 + 0.75, d * 0.4 - 0.02, false)
      g.add(inner); parts.inner.push(inner)
      visor(g, M, 1.1, 0.12 + h - 0.3, d / 2 + 0.005, parts)
      parts.anim = (p, st) => { ram.position.y = 0.12 + h - 0.8 - (st === 'busy' ? Math.max(0, Math.sin(p * Math.PI * 6)) * 0.42 : 0) }
      return { group: g, w, d, parts }
    },
    robot(M) {
      const g = new T.Group(), w = 1.6, d = 1.6, parts = { dashes: [], inner: [] }
      g.add(mesh(rbox(1.5, 0.12, 1.5, 0.03), M.metal, 0, 0.06, 0))
      g.add(mesh(cyl(0.42, 0.5, 40), M.shell, 0, 0.37, 0))
      g.add(mesh(cyl(0.44, 0.04, 40), M.seam, 0, 0.64, 0, false))
      const collar = mesh(cyl(0.425, 0.16, 40), M.glass, 0, 0.5, 0, false)
      g.add(collar)
      const dash = mesh(box(0.22, 0.03, 0.02), M.dashOff, 0, 0.5, 0.43, false)
      g.add(dash); parts.dashes.push(dash)
      const turret = new T.Group(); turret.position.y = 0.66; g.add(turret)
      turret.add(mesh(cyl(0.34, 0.28, 32), M.shell, 0, 0.14, 0))
      const sh = new T.Group(); sh.position.set(0, 0.36, 0); turret.add(sh)
      const j1 = mesh(cyl(0.2, 0.5, 28), M.metal); j1.rotation.z = Math.PI / 2; sh.add(j1)
      sh.add(mesh(rbox(0.3, 1.0, 0.3, 0.12), M.shell, 0, 0.5, 0))
      const el = new T.Group(); el.position.set(0, 1.0, 0); sh.add(el)
      const j2 = mesh(cyl(0.16, 0.42, 28), M.metal); j2.rotation.z = Math.PI / 2; el.add(j2)
      el.add(mesh(rbox(0.24, 0.85, 0.24, 0.1), M.shell, 0, 0.42, 0))
      const wr = new T.Group(); wr.position.set(0, 0.85, 0); el.add(wr)
      wr.add(mesh(cyl(0.1, 0.18, 20), M.metal, 0, 0.05, 0))
      wr.add(mesh(cyl(0.05, 0.22, 16), M.steel, 0, 0.22, 0))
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
      g.add(mesh(rbox(w, h, d, 0.08), M.shell, 0, 0.12 + h / 2, 0))
      g.add(mesh(rbox(w - 0.5, 0.06, d - 0.3, 0.02), M.glass, 0, 0.12 + h + 0.02, 0, false))
      for (const sx of [-1, 1]) g.add(mesh(rbox(0.36, h + 0.18, d + 0.08, 0.06), M.metal, sx * (w / 2 - 0.18), 0.12 + (h + 0.18) / 2, 0))
      const inner = mesh(box(w - 1.2, 0.05, 0.01), M.inner.clone(), 0, 0.12 + 0.35, d / 2 + 0.006, false)
      g.add(inner); parts.inner.push(inner)
      g.add(mesh(box(w - 1.1, 0.12, 0.012), M.glass, 0, 0.12 + 0.35, d / 2 + 0.002, false))
      visor(g, M, 1.4, 0.12 + h - 0.22, d / 2 + 0.005, parts)
      vents(g, M, 0, 0.12 + 0.05, d / 2 + 0.003, 2, w - 1.0)
      return { group: g, w, d, parts }
    },
    tester(M) {
      const g = new T.Group(), w = 1.35, d = 1.25, h = 1.25, parts = { dashes: [], inner: [] }
      plinth(g, M, w, d)
      g.add(mesh(rbox(w, h, d, 0.08), M.shell, 0, 0.12 + h / 2, 0))
      const scr = mesh(rbox(0.9, 0.5, 0.04, 0.02), M.glass, 0, 0.12 + h * 0.62, d / 2 + 0.01, false)
      g.add(scr)
      const inner = mesh(box(0.5, 0.03, 0.01), M.inner.clone(), -0.1, 0.12 + h * 0.62 - 0.1, d / 2 + 0.035, false)
      g.add(inner); parts.inner.push(inner)
      g.add(mesh(rbox(0.9, 0.5, 0.9, 0.2), M.glass, 0, 0.12 + h + 0.15, 0, false))
      visor(g, M, 1.0, 0.12 + 0.25, d / 2 + 0.005, parts)
      return { group: g, w, d, parts }
    },
    bench(M) {
      const g = new T.Group(), w = 1.9, d = 1.05, parts = { dashes: [], inner: [] }
      g.add(mesh(rbox(w, 0.06, d, 0.02), M.graphite, 0, 0.9, 0))
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(box(0.05, 0.87, 0.05), M.steel, sx * (w / 2 - 0.08), 0.435, sz * (d / 2 - 0.08)))
      g.add(mesh(box(w - 0.2, 0.04, 0.04), M.steel, 0, 0.22, d / 2 - 0.08))
      g.add(mesh(rbox(0.7, 0.32, 0.5, 0.05), M.shell, -0.4, 1.09, -0.1))
      g.add(mesh(rbox(0.5, 0.36, 0.04, 0.02), M.glass, 0.5, 1.2, -0.3, false))
      g.add(mesh(box(0.04, 0.26, 0.04), M.metal, 0.5, 1.0, -0.33))
      const inner = mesh(box(0.3, 0.02, 0.01), M.inner.clone(), 0.5, 1.18, -0.275, false)
      g.add(inner); parts.inner.push(inner)
      visor(g, M, 0.6, 1.17, 0.155, parts)
      // overhead tool rail
      g.add(mesh(box(w, 0.06, 0.06), M.metal, 0, 2.1, -0.4))
      for (const sx of [-1, 1]) g.add(mesh(box(0.06, 1.2, 0.06), M.metal, sx * (w / 2 - 0.03), 1.5, -0.4))
      g.add(mesh(cyl(0.012, 0.6, 8), M.rubber, 0.2, 1.78, -0.4, false))
      return { group: g, w, d, parts }
    },
    packer(M) {
      const g = new T.Group(), w = 2.1, d = 1.5, h = 1.5, parts = { dashes: [], inner: [] }
      plinth(g, M, w, d)
      g.add(mesh(rbox(w, 0.6, d, 0.07), M.shell, 0, 0.12 + 0.3, 0))
      for (const sx of [-1, 1]) g.add(mesh(rbox(0.16, h - 0.6, d, 0.05), M.shell, sx * (w / 2 - 0.08), 0.12 + 0.6 + (h - 0.6) / 2, 0))
      g.add(mesh(rbox(w, 0.22, d, 0.07), M.shell, 0, 0.12 + h, 0))
      g.add(mesh(box(w - 0.34, h - 0.7, 0.03), M.glass, 0, 0.12 + 0.6 + (h - 0.6) / 2, d / 2 - 0.05, false))
      const head = mesh(rbox(0.5, 0.2, 0.5, 0.04), M.metal, 0, 0.12 + h - 0.25, 0)
      g.add(head)
      const inner = mesh(box(1.2, 0.03, 0.01), M.inner.clone(), 0, 0.12 + 0.62, d / 2 - 0.08, false)
      g.add(inner); parts.inner.push(inner)
      visor(g, M, 1.3, 0.12 + 0.42, d / 2 + 0.005, parts)
      parts.anim = (p, st) => { head.position.x = st === 'busy' ? Math.sin(p * Math.PI * 2) * 0.5 : 0 }
      return { group: g, w, d, parts }
    },
    tanks(M) {
      const g = new T.Group(), w = 2.0, d = 1.3, parts = { dashes: [], inner: [] }
      plinth(g, M, w, d)
      g.add(mesh(rbox(w, 0.62, d, 0.07), M.graphite, 0, 0.12 + 0.31, 0))
      for (const i of [-1, 0, 1]) {
        g.add(mesh(cyl(0.26, 1.5, 40), M.steel, i * 0.6, 0.74 + 0.75, -0.1))
        g.add(mesh(cyl(0.27, 0.05, 40), M.metal, i * 0.6, 0.74 + 1.5, -0.1, false))
        g.add(mesh(cyl(0.27, 0.05, 40), M.metal, i * 0.6, 0.78, -0.1, false))
      }
      const pipe = mesh(cyl(0.035, 1.6, 10), M.steel, 0, 2.05, -0.1, false)
      pipe.rotation.z = Math.PI / 2
      g.add(pipe)
      const inner = mesh(box(1.0, 0.03, 0.01), M.inner.clone(), 0, 0.3, d / 2 + 0.006, false)
      g.add(inner); parts.inner.push(inner)
      visor(g, M, 1.3, 0.12 + 0.42, d / 2 + 0.005, parts)
      return { group: g, w, d, parts }
    },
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
    const m = new T.MeshStandardMaterial({ color: 0x0c0c0f, roughness: 0.42, metalness: 0.0, envMapIntensity: 0.04 })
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
          vec3 refl = texture2D(tReflect, ruv, 1.6).rgb;
          float fres = 0.18 + 0.5 * pow(1.0 - clamp(dot(normalize(cameraPosition - vWp), vec3(0.0,1.0,0.0)), 0.0, 1.0), 3.0);
          gl_FragColor.rgb += refl * fres * 0.55;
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
      this.bloom = new T.UnrealBloomPass(new T.Vector2(1, 1), 0.45, 0.3, 1.25)
      comp.addPass(this.bloom)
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
      this.bloom.resolution.set(w * this.dpr, h * this.dpr)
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
      this.bounds = { x0: -totalW / 2 - 4, x1: totalW / 2 + 1.5, z0: zMin + oz, z1: zMax + oz }

      // plinth slab under the line
      const pw = totalW + 7, pd = zMax - zMin + 1.5
      const slab = mesh(rbox(pw, 0.22, pd, 0.06), M.graphite, -1.2, 0.11, 0)
      this.world.add(slab)
      const edge = mesh(box(pw - 0.1, 0.012, 0.012), M.steel, -1.2, 0.222, pd / 2 - 0.02, false)
      this.world.add(edge)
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
        const fw = c.W + 0.9, fd = c.D + 0.9, th = 0.09
        const fr = new T.Group()
        for (const [w, d, x2, z2] of [[fw, th, 0, fd / 2], [fw, th, 0, -fd / 2], [th, fd, fw / 2, 0], [th, fd, -fw / 2, 0]]) fr.add(mesh(box(w, 0.01, d), M.purpleLine, x2, 0.006, z2, false))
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
      const m = BUILD[c.kind](this.M)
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
        g.add(mesh(box(sx, 0.06, sz), M.rubber, cx, y - 0.2, cz))
        // side rails
        for (const s of [-1, 1]) g.add(mesh(box(horiz ? len : 0.04, 0.09, horiz ? 0.04 : len), M.steel, cx + (horiz ? 0 : s * (w / 2 + 0.03)), y - 0.16, cz + (horiz ? s * (w / 2 + 0.03) : 0), false))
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
      const fd = dist * (opts.zoom || 1)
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
        if (S.frame.visible) M.purpleLine.opacity = 0.55 + 0.4 * (0.5 + 0.5 * Math.sin(pulse * Math.PI * 2))
      }
      M.dashOn.emissiveIntensity = 2.2 + 0.8 * (0.5 + 0.5 * Math.sin(pulse * Math.PI * 2))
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

    /** screen position of a station's label anchor */
    project(id, out) {
      const S = this.stations[id]
      if (!S) return null
      const v = new T.Vector3(S.cx, this.slabTop, S.cz + S.cell.D / 2 + 0.7).project(this.camera)
      out.x = (v.x * 0.5 + 0.5) * this.w; out.y = (-v.y * 0.5 + 0.5) * this.h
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
