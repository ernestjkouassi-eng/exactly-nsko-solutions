/*
 * NSKO Robotics: the simulation room. NSKO's own sample floor plan
 * (data/floor.json, Simulated data), modelled in code: polished concrete
 * floor, graphite walls with a strip light, a daylit window and doorway,
 * a furnished living space. No bloom and no flares: light comes from lamps
 * in the scene only. three.js r185 (MIT) from vendor/three.bundle.js.
 */
;(function (root) {
  'use strict'
  const T = root.THREE

  const rbox = (w, h, d, r = 0.03, s = 3) => new T.RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3))
  const box = (w, h, d) => new T.BoxGeometry(w, h, d)
  const cyl = (r, h, s = 32) => new T.CylinderGeometry(r, r, h, s)
  function mesh(geo, mat, x = 0, y = 0, z = 0, cast = true) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; return m }

  /* ------------------------------------------------ canvas textures */
  let seed = 5
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  function tex(w, h, draw, rep, srgb) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h
    draw(cv.getContext('2d'), w, h)
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8
    if (rep) t.repeat.set(rep[0], rep[1])
    if (srgb) t.colorSpace = T.SRGBColorSpace
    return t
  }
  function noise(x, w, h, base, amp, blobs) {
    const img = x.createImageData(w, h)
    for (let i = 0; i < w * h; i++) { const v = base + (rnd() - 0.5) * amp; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255 }
    x.putImageData(img, 0, 0)
    for (let i = 0; i < (blobs || 0); i++) {
      const cx = rnd() * w, cy = rnd() * h, r = 10 + rnd() * 60, g = x.createRadialGradient(cx, cy, 0, cx, cy, r)
      const c = Math.round(base + (rnd() - 0.5) * amp * 1.6); g.addColorStop(0, `rgba(${c},${c},${c},0.35)`); g.addColorStop(1, `rgba(${c},${c},${c},0)`)
      x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2)
    }
  }
  const concreteRough = () => tex(512, 512, (x, w, h) => noise(x, w, h, 170, 40, 120), [6, 4])
  const concreteCol = () => tex(512, 512, (x, w, h) => noise(x, w, h, 222, 10, 90), [3, 2], true)
  const weave = (base) => tex(128, 128, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h)
    for (let i = 0; i < w; i += 2) { x.fillStyle = `rgba(255,255,255,${0.02 + rnd() * 0.03})`; x.fillRect(i, 0, 1, h) }
    for (let j = 0; j < h; j += 2) { x.fillStyle = `rgba(0,0,0,${0.06 + rnd() * 0.05})`; x.fillRect(0, j, w, 1) }
  }, [6, 6], true)
  const stone = () => tex(256, 256, (x, w, h) => {
    noise(x, w, h, 58, 10, 40)
    x.strokeStyle = 'rgba(160,165,175,0.08)'; x.lineWidth = 0.6
    for (let i = 0; i < 14; i++) { x.beginPath(); let px = rnd() * w, py = rnd() * h; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (rnd() - 0.3) * 50; py += (rnd() - 0.5) * 30; x.lineTo(px, py) } x.stroke() }
  }, [1, 1], true)
  const sky = () => tex(64, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#c9ccd4'); g.addColorStop(0.55, '#a9adb7'); g.addColorStop(1, '#7d828c')
    x.fillStyle = g; x.fillRect(0, 0, w, h)
  }, null, true)
  const art = () => tex(256, 320, (x, w, h) => {
    x.fillStyle = '#1c1d21'; x.fillRect(0, 0, w, h)
    for (let i = 0; i < 6; i++) { const cx = w * (0.2 + rnd() * 0.6), cy = h * (0.2 + rnd() * 0.6), r = 40 + rnd() * 90, g = x.createRadialGradient(cx, cy, 0, cx, cy, r); const c = 60 + Math.round(rnd() * 90); g.addColorStop(0, `rgba(${c},${c},${c + 6},0.7)`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h) }
    x.fillStyle = 'rgba(233,234,236,0.85)'; x.fillRect(w * 0.18, h * 0.62, w * 0.64, 2)
  }, null, true)

  /* planar mirror for the floor (same approach as the other NSKO demos) */
  class Mirror {
    constructor(renderer) {
      this.rt = new T.WebGLRenderTarget(512, 512, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
      this.cam = new T.PerspectiveCamera(); this.textureMatrix = new T.Matrix4(); this.renderer = renderer
    }
    setSize(w, h) { this.rt.setSize(Math.max(256, Math.round(w * 0.5)), Math.max(256, Math.round(h * 0.5))) }
    update(scene, camera, hide) {
      const c = this.cam
      c.copy(camera)
      c.position.set(camera.position.x, -camera.position.y, camera.position.z)
      const dir = new T.Vector3(); camera.getWorldDirection(dir)
      const target = camera.position.clone().add(dir.multiplyScalar(10)); target.y = -target.y
      c.up.set(0, -1, 0); c.lookAt(target); c.updateMatrixWorld(); c.updateProjectionMatrix()
      this.textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      this.textureMatrix.multiply(c.projectionMatrix).multiply(c.matrixWorldInverse)
      const was = hide.map((o) => o.visible)
      for (const o of hide) o.visible = false
      const r = this.renderer, old = r.getRenderTarget()
      r.setRenderTarget(this.rt); r.clear(); r.render(scene, c); r.setRenderTarget(old)
      hide.forEach((o, i) => (o.visible = was[i]))
    }
  }
  function floorMaterial(mirror) {
    // polished concrete: soft, blurred reflections, no hot specular spots
    const m = new T.MeshPhysicalMaterial({ color: 0xf2f2f5, emissive: 0x9fa0a4, map: concreteCol(), roughness: 0.62, roughnessMap: concreteRough(), metalness: 0, specularIntensity: 0.25, envMapIntensity: 0.05 })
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
          vec3 refl = texture2D(tReflect, ruv, 2.0).rgb * 0.2;
          for (int k = 0; k < 8; k++) { float a = float(k) * 0.7853982 + 0.39; refl += texture2D(tReflect, ruv + vec2(cos(a), sin(a)) * 0.01, 3.0).rgb * 0.1; }
          float fres = 0.1 + 0.32 * pow(1.0 - clamp(dot(normalize(cameraPosition - vWp), vec3(0.0,1.0,0.0)), 0.0, 1.0), 3.0);
          gl_FragColor.rgb = gl_FragColor.rgb + min(refl, vec3(0.6)) * fres * 0.15;
          #include <dithering_fragment>`)
    }
    return m
  }
  /* a flat ribbon with soft, anti-aliased edges (v runs 0..1 across it) */
  function ribbonMaterial(color, opacity) {
    return new T.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { color: { value: new T.Color(color) }, opacity: { value: opacity } },
      vertexShader: 'attribute float across; varying float vA; void main(){ vA = across; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 color; uniform float opacity; varying float vA; void main(){ float d = abs(vA * 2.0 - 1.0); float w = clamp(fwidth(vA) * 3.0, 0.08, 0.6); float a = 1.0 - smoothstep(1.0 - w, 1.0, d); gl_FragColor = vec4(color, a * opacity); }',
    })
  }
  const GRADE = {
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, res: { value: new T.Vector2(1, 1) }, vig: { value: 0.0 }, grain: { value: 0.012 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float time, vig, grain; uniform vec2 res; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; vec2 q = (vUv - 0.5) * vec2(res.x/res.y, 1.0);
        c *= 1.0 - vig * smoothstep(0.45, 1.2, length(q)); c += (h(vUv * res + fract(time) * 97.3) - 0.5) * grain; gl_FragColor = vec4(c, 1.0); }`,
  }

  class Room {
    constructor(canvas, data, opts = {}) {
      this.data = data
      const r = (this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve }))
      r.outputColorSpace = T.SRGBColorSpace
      r.toneMapping = T.ACESFilmicToneMapping
      r.toneMappingExposure = 1.35
      r.shadowMap.enabled = true
      r.localClippingEnabled = true
      r.shadowMap.type = T.PCFShadowMap
      this.dpr = Math.min(root.devicePixelRatio || 1, 2)
      r.setPixelRatio(this.dpr)
      const scene = (this.scene = new T.Scene())
      scene.background = new T.Color(0xf0f0fa)
      scene.fog = new T.Fog(0xf0f0fa, 18, 60)
      const pm = new T.PMREMGenerator(r)
      scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture
      scene.environmentIntensity = 0.28
      this.camera = new T.PerspectiveCamera(32, 1, 0.1, 200)

      const fab = weave('#2a2c31'), fabDark = weave('#1c1d21')
      const mat = (this.mat = {
        wall: new T.MeshStandardMaterial({ color: 0xe9eaec, roughness: 0.92, roughnessMap: concreteRough() }),
        wallTop: new T.MeshStandardMaterial({ color: 0xdcdde0, roughness: 0.8 }),
        graphite: new T.MeshStandardMaterial({ color: 0x26282d, roughness: 0.6 }),
        fabric: new T.MeshStandardMaterial({ color: 0xffffff, map: fab, roughness: 0.96 }),
        fabricDark: new T.MeshStandardMaterial({ color: 0xffffff, map: fabDark, roughness: 0.98 }),
        rug: new T.MeshStandardMaterial({ color: 0xffffff, map: weave('#232428'), roughness: 1 }),
        shell: new T.MeshPhysicalMaterial({ color: 0xe9eaec, roughness: 0.42, clearcoat: 0.2, clearcoatRoughness: 0.45 }),
        glass: new T.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.05, metalness: 0.1, clearcoat: 1 }),
        pane: new T.MeshPhysicalMaterial({ color: 0x0c0d10, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false }),
        stone: new T.MeshPhysicalMaterial({ color: 0xffffff, map: stone(), roughness: 0.35, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
        metal: new T.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.35, metalness: 0.9 }),
        steel: new T.MeshStandardMaterial({ color: 0x8c95a0, roughness: 0.3, metalness: 1 }),
        leaf: new T.MeshStandardMaterial({ color: 0x27302a, roughness: 0.75, side: T.DoubleSide }),
        ceramic: new T.MeshPhysicalMaterial({ color: 0xd9dbdf, roughness: 0.3, clearcoat: 0.6 }),
        lampShade: new T.MeshStandardMaterial({ color: 0xe9eaec, emissive: 0xf0ede6, emissiveIntensity: 0.3, roughness: 0.9, side: T.DoubleSide }),
        lampDisc: new T.MeshStandardMaterial({ color: 0x000000, emissive: 0xf0ede6, emissiveIntensity: 0.4, side: T.FrontSide }),
        strip: new T.MeshStandardMaterial({ color: 0x000000, emissive: 0xe8eaf2, emissiveIntensity: 1.3 }),
        outside: new T.MeshBasicMaterial({ map: sky() }),
        art: new T.MeshStandardMaterial({ map: art(), roughness: 0.9 }),
        seam: new T.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.8 }),
        line: ribbonMaterial(0x1a1c20, 0.95),
        scan: new T.MeshBasicMaterial({ color: 0xf0f0fa, transparent: true, opacity: 0.0, toneMapped: false, depthWrite: false, side: T.DoubleSide }),
      })

      // light: a soft key from above, cool daylight from the window and door,
      // warm-neutral lamp fill. All of it lands on things; nothing flares.
      const key = (this.key = new T.DirectionalLight(0xf2f4ff, 1.5))
      key.position.set(4.5, 12, 7.5); key.target.position.set(6, 0, 4)
      key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4
      Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 }); key.shadow.camera.updateProjectionMatrix()
      scene.add(key, key.target)
      scene.add(new T.HemisphereLight(0xdfe4ef, 0x16171a, 0.55))
      const D = data.door, dz = (D[0] + D[1]) / 2
      const spill = (this.spill = new T.SpotLight(0xe6ebff, 8, 12, 0.6, 0.85, 2))
      spill.position.set(13.5, 2.0, dz); spill.target.position.set(9.5, 0, dz)
      spill.castShadow = true; spill.shadow.mapSize.set(1024, 1024); spill.shadow.bias = -0.0006
      scene.add(spill, spill.target)
      const fill = new T.PointLight(0xeef0f6, 7, 10, 2); fill.position.set(6, 2.3, 4); scene.add(fill)

      this.mirror = new Mirror(r)
      const floor = (this.floor = new T.Mesh(new T.PlaneGeometry(200, 200), floorMaterial(this.mirror)))
      floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true
      // the concrete only inside the room; outside is plain dark ground
      floor.material.map.repeat.set(200 / 4, 200 / 4); floor.material.roughnessMap.repeat.set(200 / 2, 200 / 2)
      scene.add(floor)
      this.noMirror = [floor]
      this.buildRoom()
      this.buildMapOverlay()

      const rt = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 })
      const comp = (this.composer = new T.EffectComposer(r, rt))
      comp.addPass(new T.RenderPass(scene, this.camera))
      comp.addPass(new T.OutputPass())
      this.smaa = new T.SMAAPass(); comp.addPass(this.smaa)
      this.grade = new T.ShaderPass(GRADE); comp.addPass(this.grade)
      this.time = 0
    }

    buildRoom() {
      const { mat, data } = this
      const [W, Dd] = data.size_m, wt = data.wall, H = 2.4, KERB = 0.42
      const g = (this.roomGroup = new T.Group()); this.scene.add(g)
      const nm = this.noMirror
      // far wall (z = 0, with the window) and right wall (with the door) full height;
      // near and left walls are low kerbs so the camera can see in (a cutaway)
      const [d0, d1] = data.door, [w0, w1] = data.window
      const SILL = 0.5, HEAD = 1.95
      g.add(mesh(box(w0, H, wt), mat.wall, w0 / 2, H / 2, wt / 2))
      g.add(mesh(box(W - w1, H, wt), mat.wall, (w1 + W) / 2, H / 2, wt / 2))
      g.add(mesh(box(w1 - w0, SILL, wt), mat.wall, (w0 + w1) / 2, SILL / 2, wt / 2))
      g.add(mesh(box(w1 - w0, H - HEAD, wt), mat.wall, (w0 + w1) / 2, (H + HEAD) / 2, wt / 2))
      g.add(mesh(box(w1 - w0, HEAD - SILL, 0.02), mat.pane, (w0 + w1) / 2, (SILL + HEAD) / 2, wt / 2, false))
      g.add(mesh(box(w1 - w0 + 0.06, 0.035, wt + 0.08), mat.metal, (w0 + w1) / 2, SILL, wt / 2 + 0.02, false))
      for (const x of [w0, (w0 + w1) / 2, w1]) g.add(mesh(box(0.04, HEAD - SILL, wt + 0.02), mat.metal, x, (SILL + HEAD) / 2, wt / 2, false))
      g.add(mesh(box(w1 - w0, 0.04, wt + 0.02), mat.metal, (w0 + w1) / 2, HEAD, wt / 2, false))
      const skyP = mesh(new T.PlaneGeometry(w1 - w0, HEAD - SILL), mat.outside, (w0 + w1) / 2, (SILL + HEAD) / 2, 0.01, false)
      g.add(skyP)
      const winLight = new T.SpotLight(0xe6ebff, 9, 12, 0.75, 0.95, 2)
      winLight.position.set((w0 + w1) / 2, 2.6, -1.6); winLight.target.position.set((w0 + w1) / 2, 0, 3.5)
      winLight.castShadow = true; winLight.shadow.mapSize.set(1024, 1024); winLight.shadow.bias = -0.0006
      this.scene.add(winLight, winLight.target)
      g.add(mesh(box(wt, H, d0), mat.wall, W - wt / 2, H / 2, d0 / 2))
      g.add(mesh(box(wt, H, Dd - d1), mat.wall, W - wt / 2, H / 2, (d1 + Dd) / 2))
      g.add(mesh(box(wt, H - 2.1, d1 - d0), mat.wall, W - wt / 2, 2.1 + (H - 2.1) / 2, (d0 + d1) / 2))
      // near walls: a low cutaway, with their cut edge in a lighter graphite
      this.kerbs = []
      for (const [w, d, x, z] of [[wt, Dd, wt / 2, Dd / 2], [W, wt, W / 2, Dd - wt / 2]]) {
        const k = new T.Group(); k.position.set(x, 0, z); g.add(k)
        k.add(mesh(box(w, 1, d), mat.wall, 0, 0.5, 0))
        k.add(mesh(box(w + 0.004, 0.01, d + 0.004), mat.wallTop, 0, 1.005, 0, false))
        k.scale.y = KERB; this.kerbs.push(k)
      }
      this.KERB = KERB
      g.add(mesh(box(W, 0.01, wt + 0.004), mat.wallTop, W / 2, H + 0.005, wt / 2, false))
      g.add(mesh(box(wt + 0.004, 0.01, Dd), mat.wallTop, W - wt / 2, H + 0.005, Dd / 2, false))
      // skirting on the full-height walls
      g.add(mesh(box(W - 2 * wt, 0.07, 0.012), mat.metal, W / 2, 0.035, wt + 0.006, false))
      g.add(mesh(box(0.012, 0.07, d0 - wt), mat.metal, W - wt - 0.006, 0.035, (d0 + wt) / 2, false))
      g.add(mesh(box(0.012, 0.07, Dd - d1 - wt), mat.metal, W - wt - 0.006, 0.035, (d1 + Dd - wt) / 2, false))
      // recessed strip light along the top of the far wall
      for (const [a, b] of [[0.3, w0 - 0.3], [w1 + 0.3, W - 0.3]]) {
        g.add(mesh(box(b - a + 0.04, 0.05, 0.03), mat.metal, (a + b) / 2, H - 0.12, wt + 0.012, false))
        const s = mesh(box(b - a, 0.018, 0.012), mat.strip, (a + b) / 2, H - 0.12, wt + 0.03, false); g.add(s); nm.push(s)
      }
      // door: steel frame, leaf swung open into the room, daylight beyond
      const fx = W - wt / 2
      g.add(mesh(box(wt + 0.04, 0.05, d1 - d0 + 0.1), mat.metal, fx, 2.1, (d0 + d1) / 2, false))
      for (const z of [d0, d1]) g.add(mesh(box(wt + 0.04, 2.1, 0.05), mat.metal, fx, 1.05, z, false))
      const leaf = new T.Group(); leaf.position.set(W - wt, 0, d1 - 0.02); leaf.rotation.y = -1.25; g.add(leaf)
      leaf.add(mesh(rbox(d1 - d0 - 0.06, 2.04, 0.04, 0.01), mat.wallTop, -(d1 - d0 - 0.06) / 2, 1.03, 0))
      leaf.add(mesh(cyl(0.012, 0.16, 12), mat.steel, -(d1 - d0) + 0.16, 1.0, 0.04, false))
      const out = mesh(new T.PlaneGeometry(d1 - d0, 2.1), mat.outside, W - 0.01, 1.05, (d0 + d1) / 2, false)
      out.rotation.y = -Math.PI / 2; g.add(out)

      // furniture from the plan
      const F = data.furniture
      const at = (r) => ({ x0: r[0], z0: r[1], x1: r[2], z1: r[3], cx: (r[0] + r[2]) / 2, cz: (r[1] + r[3]) / 2, w: r[2] - r[0], d: r[3] - r[1] })
      // rug under the sitting area
      const rug = mesh(rbox(3.3, 0.012, 2.7, 0.005), mat.rug, 4.0, 0.006, 5.6, false); g.add(rug)
      let f = at(F.sofa) // seat, back along the wall side
      g.add(mesh(rbox(f.w, 0.2, f.d, 0.04), mat.fabricDark, f.cx, 0.2, f.cz))
      g.add(mesh(rbox(f.w, 0.46, 0.2, 0.06), mat.fabricDark, f.cx, 0.53, f.z1 - 0.1))
      for (const s of [-1, 1]) g.add(mesh(rbox(0.18, 0.34, f.d, 0.06), mat.fabricDark, f.cx + s * (f.w / 2 - 0.09), 0.42, f.cz))
      for (let i = 0; i < 3; i++) {
        const cw = (f.w - 0.36) / 3
        g.add(mesh(rbox(cw - 0.02, 0.13, f.d - 0.3, 0.05, 4), mat.fabric, f.x0 + 0.18 + (i + 0.5) * cw, 0.365, f.cz - 0.08))
        g.add(mesh(rbox(cw - 0.03, 0.36, 0.14, 0.06, 4), mat.fabric, f.x0 + 0.18 + (i + 0.5) * cw, 0.6, f.z1 - 0.27))
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(cyl(0.02, 0.1, 12), mat.metal, f.cx + sx * (f.w / 2 - 0.12), 0.05, f.cz + sz * (f.d / 2 - 0.1)))
      // floor lamp at the sofa end
      const LX = 0.45, LZ = 0.45
      g.add(mesh(cyl(0.14, 0.02, 32), mat.metal, LX, 0.01, LZ))
      g.add(mesh(cyl(0.01, 1.4, 12), mat.steel, LX, 0.71, LZ))
      g.add(mesh(new T.CylinderGeometry(0.16, 0.2, 0.26, 40, 1, true), mat.lampShade, LX, 1.48, LZ, false))
      const lamp = new T.PointLight(0xf3efe8, 2.0, 4.5, 2); lamp.position.set(LX, 1.4, LZ); this.scene.add(lamp)
      f = at(F['coffee table'])
      g.add(mesh(rbox(f.w, 0.035, f.d, 0.012), mat.stone, f.cx, 0.38, f.cz))
      g.add(mesh(rbox(f.w - 0.2, 0.02, f.d - 0.2, 0.008), mat.metal, f.cx, 0.12, f.cz))
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(cyl(0.014, 0.37, 12), mat.metal, f.cx + sx * (f.w / 2 - 0.08), 0.185, f.cz + sz * (f.d / 2 - 0.08)))
      g.add(mesh(new T.CylinderGeometry(0.09, 0.06, 0.07, 40), mat.ceramic, f.cx + 0.35, 0.435, f.cz - 0.05))
      g.add(mesh(rbox(0.26, 0.04, 0.19, 0.005), mat.graphite, f.cx - 0.3, 0.418, f.cz + 0.05))
      g.add(mesh(rbox(0.22, 0.03, 0.17, 0.005), mat.wallTop, f.cx - 0.3, 0.453, f.cz + 0.05))
      f = at(F.shelves)
      // open shelving: frame, dividers, objects
      const SH = 0.95
      for (const y of [0.02, 0.33, 0.64, SH]) g.add(mesh(box(f.w, 0.025, f.d), mat.graphite, f.cx, y, f.cz))
      for (let i = 0; i <= 4; i++) g.add(mesh(box(0.025, SH, f.d), mat.graphite, f.x0 + i * f.w / 4, SH / 2, f.cz))
      g.add(mesh(box(f.w, SH, 0.012), mat.wall, f.cx, SH / 2, f.z1 - 0.006, false))
      for (let c = 0; c < 4; c++) for (let row = 0; row < 3; row++) {
        const bx = f.x0 + (c + 0.5) * f.w / 4, by = 0.035 + row * 0.31, k = (c * 3 + row) % 5
        if (k === 0) for (let b = 0; b < 7; b++) g.add(mesh(box(0.035, 0.2 + rnd() * 0.06, f.d - 0.12), b % 3 ? mat.graphite : mat.wallTop, bx - 0.24 + b * 0.05, by + 0.11, f.cz))
        else if (k === 1) g.add(mesh(new T.CylinderGeometry(0.06, 0.08, 0.22, 32), mat.ceramic, bx, by + 0.11, f.cz))
        else if (k === 2) g.add(mesh(rbox(0.36, 0.12, f.d - 0.12, 0.01), mat.wallTop, bx, by + 0.06, f.cz))
        else if (k === 3) { g.add(mesh(new T.SphereGeometry(0.07, 24, 16), mat.metal, bx - 0.1, by + 0.07, f.cz)); g.add(mesh(box(0.03, 0.24, 0.18), mat.graphite, bx + 0.12, by + 0.12, f.cz)) }
      }
      f = at(F.table)
      g.add(mesh(rbox(f.w, 0.045, f.d, 0.015), mat.stone, f.cx, 0.745, f.cz))
      for (const sx of [-1, 1]) {
        g.add(mesh(box(0.06, 0.7, 0.06), mat.metal, f.cx + sx * (f.w / 2 - 0.3), 0.37, f.cz))
        g.add(mesh(box(0.06, 0.03, f.d - 0.3), mat.metal, f.cx + sx * (f.w / 2 - 0.3), 0.015, f.cz))
        g.add(mesh(box(0.06, 0.03, f.d - 0.3), mat.metal, f.cx + sx * (f.w / 2 - 0.3), 0.705, f.cz))
      }
      for (const sx of [-0.6, 0.6]) for (const sz of [-1, 1]) {
        const ch = new T.Group(); ch.position.set(f.cx + sx, 0, f.cz + sz * (f.d / 2 + 0.05)); g.add(ch)
        ch.add(mesh(rbox(0.44, 0.06, 0.44, 0.025), mat.fabric, 0, 0.46, sz * -0.05))
        ch.add(mesh(rbox(0.44, 0.36, 0.04, 0.018), mat.fabric, 0, 0.7, sz * 0.16))
        for (const a of [-1, 1]) for (const b of [-1, 1]) ch.add(mesh(cyl(0.011, 0.44, 8), mat.metal, a * 0.18, 0.22, b * 0.16 - sz * 0.05))
      }
      // pendant over the table (cable runs up out of the cutaway)
      g.add(mesh(cyl(0.004, 0.9, 6), mat.metal, f.cx, 1.95, f.cz, false))
      g.add(mesh(new T.CylinderGeometry(0.06, 0.24, 0.16, 40, 1, true), mat.graphite, f.cx, 1.45, f.cz, false))
      g.add(mesh(new T.CircleGeometry(0.235, 40).rotateX(Math.PI / 2), mat.lampDisc, f.cx, 1.375, f.cz, false))
      g.add(mesh(cyl(0.06, 0.01, 24), mat.graphite, f.cx, 1.53, f.cz, false))
      const pend = new T.SpotLight(0xf3efe8, 1.2, 3.5, 1.0, 1.0, 2); pend.position.set(f.cx, 1.38, f.cz); pend.target.position.set(f.cx, 0, f.cz); this.scene.add(pend, pend.target)
      f = at(F.cabinet) // a low graphite sideboard with doors, a lamp and a print above
      g.add(mesh(rbox(f.w, 0.5, f.d, 0.015), mat.graphite, f.cx, 0.35, f.cz))
      for (let i = 0; i < 2; i++) { const dx = f.x0 + (i + 0.5) * f.w / 2; g.add(mesh(box(0.008, 0.46, 0.006), mat.seam, f.x0 + f.w / 2, 0.35, f.z1 + 0.001, false)); g.add(mesh(box(0.012, 0.12, 0.016), mat.steel, dx + (i ? -0.2 : 0.2), 0.38, f.z1 + 0.008, false)) }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(cyl(0.012, 0.1, 10), mat.metal, f.cx + sx * (f.w / 2 - 0.06), 0.05, f.cz + sz * (f.d / 2 - 0.06)))
      g.add(mesh(new T.CylinderGeometry(0.05, 0.07, 0.2, 32), mat.ceramic, f.x0 + 0.2, 0.7, f.cz))
      g.add(mesh(new T.CylinderGeometry(0.09, 0.11, 0.14, 32, 1, true), mat.lampShade, f.x0 + 0.2, 0.86, f.cz, false))
      g.add(mesh(rbox(0.7, 0.88, 0.03, 0.005), mat.metal, f.cx, 1.45, wt + 0.016))
      g.add(mesh(new T.PlaneGeometry(0.64, 0.82), mat.art, f.cx, 1.45, wt + 0.033, false))
      f = at(F.plant) // a graphite planter with a dark, leafy plant
      const pr = Math.min(f.w, f.d) / 2 - 0.05
      g.add(mesh(new T.CylinderGeometry(pr, pr * 0.82, 0.4, 40), mat.graphite, f.cx, 0.2, f.cz))
      g.add(mesh(cyl(pr - 0.02, 0.01, 40), mat.seam, f.cx, 0.395, f.cz, false))
      const leafGeo = new T.SphereGeometry(1, 10, 6); leafGeo.scale(0.05, 0.012, 0.16); leafGeo.translate(0, 0, 0.15)
      for (let i = 0; i < 34; i++) {
        const lf = mesh(leafGeo, mat.leaf, f.cx, 0.42 + rnd() * 0.5, f.cz)
        lf.rotation.set(-0.3 - rnd() * 0.7, rnd() * Math.PI * 2, 0, 'YXZ'); g.add(lf)
      }
      for (let i = 0; i < 5; i++) g.add(mesh(cyl(0.006, 0.6, 6), mat.leaf, f.cx + (rnd() - 0.5) * 0.1, 0.65, f.cz + (rnd() - 0.5) * 0.1))
      // the dock: a low base plate and an NSKO charging post (white shell, black glass band)
      const dk = data.places.dock
      g.add(mesh(rbox(0.78, 0.025, 0.56, 0.012), mat.graphite, dk[0] - 0.02, 0.0125, dk[1]))
      g.add(mesh(box(0.78, 0.004, 0.004), mat.steel, dk[0] - 0.02, 0.026, dk[1] + 0.278, false))
      for (const s of [-1, 1]) g.add(mesh(box(0.22, 0.004, 0.03), mat.steel, dk[0] + 0.05, 0.027, dk[1] + s * 0.1, false))
      g.add(mesh(rbox(0.12, 0.34, 0.4, 0.05, 4), mat.shell, dk[0] - 0.43, 0.195, dk[1]))
      g.add(mesh(rbox(0.012, 0.07, 0.3, 0.008), mat.glass, dk[0] - 0.367, 0.27, dk[1], false))
      g.add(mesh(rbox(0.122, 0.004, 0.402, 0.002), mat.seam, dk[0] - 0.43, 0.12, dk[1], false))

      // scan wedge (look around)
      this.scan = new T.Mesh(new T.CircleGeometry(1.5, 48, -0.5, 1.0), mat.scan)
      this.scan.rotation.x = -Math.PI / 2; this.scan.position.y = 0.014; this.scan.renderOrder = 3
      this.scene.add(this.scan)
      // keep the scan inside the room's walls
      const [RW, RD] = data.size_m, ww = data.wall
      const clip = [new T.Plane(new T.Vector3(-1, 0, 0), RW - ww - 0.02), new T.Plane(new T.Vector3(1, 0, 0), -ww), new T.Plane(new T.Vector3(0, 0, -1), RD - ww), new T.Plane(new T.Vector3(0, 0, 1), -ww)]
      mat.scan.clippingPlanes = clip
      this.scanEdge = new T.Mesh(new T.RingGeometry(1.47, 1.5, 48, 1, -0.5, 1.0), mat.scan.clone())
      this.scanEdge.material.clippingPlanes = clip
      this.scan.add(this.scanEdge)
      this.goalRing = new T.Mesh(new T.RingGeometry(0.2, 0.235, 64), new T.MeshBasicMaterial({ color: 0x1a1c20, transparent: true, toneMapped: false, depthWrite: false }))
      this.goalRing.rotation.x = -Math.PI / 2; this.goalRing.position.y = 0.013; this.goalRing.visible = false
      this.scene.add(this.goalRing)
      nm.push(this.scan, this.goalRing)
    }

    /* the robot's cost map, drawn faintly on the floor while it plans */
    buildMapOverlay() {
      const { w, h, res } = this.data
      const grid = (this.grid = new Int8Array(Uint8Array.from(atob(this.data.grid_b64), (c) => c.charCodeAt(0)).buffer))
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h
      const x = cv.getContext('2d'), img = x.createImageData(w, h)
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const v = grid[j * w + i], k = (j * w + i) * 4
        const a = v >= 100 ? 0.5 : v > 0 ? 0.04 + 0.3 * (v / 99) : ((i + j) % 2 ? 0.0 : 0.02)
        img.data[k] = 240; img.data[k + 1] = 240; img.data[k + 2] = 250; img.data[k + 3] = Math.round(a * 255)
      }
      x.putImageData(img, 0, 0)
      const tex = new T.CanvasTexture(cv); tex.magFilter = T.LinearFilter; tex.colorSpace = T.SRGBColorSpace
      this.mapCanvas = cv
      const m = (this.mapOverlay = new T.Mesh(new T.PlaneGeometry(w * res, h * res), new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })))
      m.rotation.x = -Math.PI / 2
      // canvas row 0 (z = 0) lands at the plane's top edge, which faces -z once laid flat
      m.position.set(w * res / 2, 0.008, h * res / 2)
      m.renderOrder = 2
      this.scene.add(m)
      this.noMirror.push(m)
    }

    /** a flat, soft-edged ribbon along points [[x, z], ...] drawn on the floor */
    setPath(pts) {
      if (this.pathMesh) { this.scene.remove(this.pathMesh); this.pathMesh.geometry.dispose() }
      this.pathMesh = null
      if (!pts || pts.length < 2) return
      const wd = 0.045, pos = [], acr = [], idx = []
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
        let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l
        pos.push(pts[i][0] - tz * wd, 0.012, pts[i][1] + tx * wd, pts[i][0] + tz * wd, 0.012, pts[i][1] - tx * wd)
        acr.push(0, 1)
        if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k) }
      }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('across', new T.Float32BufferAttribute(acr, 1)); geo.setIndex(idx)
      this.pathMesh = new T.Mesh(geo, this.mat.line); this.pathMesh.renderOrder = 4
      this.pathMesh.userData.n = idx.length
      this.scene.add(this.pathMesh)
      this.setPathReveal(0)
    }
    /** lower the cutaway's near walls (f = 0 full kerb, 1 almost flush) */
    setKerb(f) { for (const k of this.kerbs) k.scale.y = this.KERB * (1 - 0.75 * f) }
    setPathReveal(f) { if (this.pathMesh) this.pathMesh.geometry.setDrawRange(0, Math.floor(this.pathMesh.userData.n * Math.max(0, Math.min(1, f)) / 6) * 6) }

    setSize(w, h) {
      this.w = w; this.h = h
      this.renderer.setSize(w, h, false)
      this.composer.setPixelRatio(this.dpr); this.composer.setSize(w, h)
      this.grade.uniforms.res.value.set(w * this.dpr, h * this.dpr)
      this.mirror.setSize(w * this.dpr, h * this.dpr)
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix()
    }

    /** frame the room into the free part of the screen, leaning towards a focus point */
    frame(f = 0, opts = {}) {
      const portrait = this.w / this.h < 1
      const rect = opts.rect || (portrait ? [0.03, 0.97, 0.17, 0.77] : [0.02, 0.73, 0.14, 0.92])
      const cam = this.camera
      // upright screens look down the room's long side so it fills the height
      const yaw = (portrait ? -1.3 : -0.42) + f * 0.12 + (opts.yaw || 0)
      const pitch = (portrait ? 0.92 : 0.78) + (opts.pitch || 0)
      const dir = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      const [W, D] = this.data.size_m
      const b = opts.box || [0, W + 0.6, 0, D]
      const ctr = new T.Vector3((b[0] + b[1]) / 2, 0.4, (b[2] + b[3]) / 2)
      const pts = []
      for (const x of [b[0], b[1]]) for (const z of [b[2], b[3]]) for (const y of [0, b[4] != null ? b[4] : 2.4]) pts.push(new T.Vector3(x, y, z))
      const fit = (dist, shift) => {
        cam.position.copy(ctr).addScaledVector(dir, dist).add(shift); cam.lookAt(ctr.clone().add(shift)); cam.updateMatrixWorld()
        let x0 = 1, x1 = -1, y0 = 1, y1 = -1; const v = new T.Vector3()
        for (const p of pts) { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y) }
        return { x0, x1, y0, y1 }
      }
      const want = { x0: rect[0] * 2 - 1, x1: rect[1] * 2 - 1, y0: 1 - rect[3] * 2, y1: 1 - rect[2] * 2 }
      const shift = new T.Vector3(); let dist = 20
      for (let it = 0; it < 3; it++) {
        let lo = 1, hi = 200
        for (let k = 0; k < 26; k++) { const mid = (lo + hi) / 2, r = fit(mid, shift); if (r.x1 - r.x0 <= want.x1 - want.x0 && r.y1 - r.y0 <= want.y1 - want.y0) hi = mid; else lo = mid }
        dist = hi
        const r = fit(dist, shift)
        const dx = (want.x0 + want.x1) / 2 - (r.x0 + r.x1) / 2, dy = (want.y0 + want.y1) / 2 - (r.y0 + r.y1) / 2
        const right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
        const hh = Math.tan(cam.fov * Math.PI / 360) * dist
        shift.addScaledVector(right, -dx * hh * cam.aspect).addScaledVector(up, -dy * hh)
      }
      fit(dist * (opts.zoom || 1), shift)
      this.scene.fog.near = dist * 1.2; this.scene.fog.far = dist * 3.5
    }

    render(dt) {
      this.time += dt || 0
      this.grade.uniforms.time.value = this.time
      this.mirror.update(this.scene, this.camera, this.noMirror)
      this.composer.render(dt)
    }
  }

  root.NSKORoom = Room
})(typeof globalThis !== 'undefined' ? globalThis : window)
