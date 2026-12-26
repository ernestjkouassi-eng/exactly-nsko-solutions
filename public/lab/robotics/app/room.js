/*
 * NSKO Robotics: the simulation room. NSKO's own sample floor plan
 * (data/floor.json, Simulated data), modelled in code. Dark reflective floor,
 * graphite walls with a strip light, a lit doorway, simple furniture.
 * three.js r185 (MIT) from vendor/three.bundle.js.
 */
;(function (root) {
  'use strict'
  const T = root.THREE

  const rbox = (w, h, d, r = 0.03) => new T.RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3))
  const box = (w, h, d) => new T.BoxGeometry(w, h, d)
  const cyl = (r, h, s = 32) => new T.CylinderGeometry(r, r, h, s)
  function mesh(geo, mat, x = 0, y = 0, z = 0, cast = true) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; return m }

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
      for (const o of hide) o.visible = false
      const r = this.renderer, old = r.getRenderTarget()
      r.setRenderTarget(this.rt); r.clear(); r.render(scene, c); r.setRenderTarget(old)
      for (const o of hide) o.visible = true
    }
  }
  function floorMaterial(mirror) {
    const m = new T.MeshPhysicalMaterial({ color: 0x0d0d10, roughness: 0.5, metalness: 0, specularIntensity: 0.35, envMapIntensity: 0.05 })
    m.onBeforeCompile = (sh) => {
      sh.uniforms.tReflect = { value: mirror.rt.texture }
      sh.uniforms.texMat = { value: mirror.textureMatrix }
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 texMat; varying vec4 vRefl; varying vec3 vWp;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 wpR = modelMatrix * vec4(transformed, 1.0); vRefl = texMat * wpR; vWp = wpR.xyz;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tReflect; varying vec4 vRefl; varying vec3 vWp;')
        .replace('#include <dithering_fragment>', `
          vec3 refl = texture2D(tReflect, vRefl.xy / vRefl.w, 2.2).rgb;
          float fres = 0.22 + 0.5 * pow(1.0 - clamp(dot(normalize(cameraPosition - vWp), vec3(0.0,1.0,0.0)), 0.0, 1.0), 3.0);
          gl_FragColor.rgb += refl * fres * 0.4;
          #include <dithering_fragment>`)
    }
    return m
  }
  const GRADE = {
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, res: { value: new T.Vector2(1, 1) }, vig: { value: 0.45 }, grain: { value: 0.022 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float time, vig, grain; uniform vec2 res; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; vec2 q = (vUv - 0.5) * vec2(res.x/res.y, 1.0);
        c *= 1.0 - vig * smoothstep(0.4, 1.15, length(q)); c += (h(vUv * res + fract(time) * 97.3) - 0.5) * grain; gl_FragColor = vec4(c, 1.0); }`,
  }

  class Room {
    constructor(canvas, data, opts = {}) {
      this.data = data
      const r = (this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve }))
      r.outputColorSpace = T.SRGBColorSpace
      r.toneMapping = T.ACESFilmicToneMapping
      r.toneMappingExposure = 1.1
      r.shadowMap.enabled = true
      r.localClippingEnabled = true
      r.shadowMap.type = T.PCFShadowMap
      this.dpr = Math.min(root.devicePixelRatio || 1, 2)
      r.setPixelRatio(this.dpr)
      const scene = (this.scene = new T.Scene())
      scene.background = new T.Color(0x0b0b0d)
      scene.fog = new T.Fog(0x0b0b0d, 18, 60)
      const pm = new T.PMREMGenerator(r)
      scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture
      scene.environmentIntensity = 0.3
      this.camera = new T.PerspectiveCamera(32, 1, 0.1, 200)

      const mat = (this.mat = {
        wall: new T.MeshStandardMaterial({ color: 0x16171a, roughness: 0.88 }),
        graphite: new T.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.7 }),
        fabric: new T.MeshStandardMaterial({ color: 0x202226, roughness: 0.95 }),
        shell: new T.MeshPhysicalMaterial({ color: 0xe9eaec, roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.45 }),
        glass: new T.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.05, metalness: 0.1, clearcoat: 1 }),
        pane: new T.MeshPhysicalMaterial({ color: 0x0c0d10, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.32, depthWrite: false }),
        top: new T.MeshStandardMaterial({ color: 0x3a3d43, roughness: 0.55 }),
        metal: new T.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.32, metalness: 0.9 }),
        steel: new T.MeshStandardMaterial({ color: 0x8c95a0, roughness: 0.26, metalness: 1 }),
        strip: new T.MeshBasicMaterial({ color: 0xeef0f8, toneMapped: false }),
        outside: new T.MeshBasicMaterial({ color: 0xe9ecf4, toneMapped: false }),
        line: new T.MeshBasicMaterial({ color: 0xf0f0fa, transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false }),
        scan: new T.MeshBasicMaterial({ color: 0xf0f0fa, transparent: true, opacity: 0.0, toneMapped: false, depthWrite: false, side: T.DoubleSide }),
      })

      // light: one long soft light above, cold spill from the doorway, a strip on the back wall
      const key = (this.key = new T.DirectionalLight(0xf2f4ff, 1.1))
      key.position.set(4.5, 12, 7.5); key.target.position.set(6, 0, 4)
      key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02
      Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 }); key.shadow.camera.updateProjectionMatrix()
      scene.add(key, key.target)
      scene.add(new T.HemisphereLight(0xdfe4ef, 0x0b0b0d, 0.22))
      const D = data.door, dz = (D[0] + D[1]) / 2
      const spill = (this.spill = new T.SpotLight(0xe6ebff, 10, 14, 0.55, 0.75, 2))
      spill.position.set(14.5, 2.2, dz); spill.target.position.set(9.5, 0, dz)
      spill.castShadow = true; spill.shadow.mapSize.set(1024, 1024); spill.shadow.bias = -0.0006
      scene.add(spill, spill.target)
      const fill = new T.PointLight(0xdfe6ff, 5, 9, 2); fill.position.set(6, 2.3, 4); scene.add(fill)

      this.mirror = new Mirror(r)
      const floor = (this.floor = new T.Mesh(new T.PlaneGeometry(200, 200), floorMaterial(this.mirror)))
      floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true
      scene.add(floor)
      this.buildRoom()
      this.buildMapOverlay()

      const rt = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 })
      const comp = (this.composer = new T.EffectComposer(r, rt))
      comp.addPass(new T.RenderPass(scene, this.camera))
      this.bloom = new T.UnrealBloomPass(new T.Vector2(1, 1), 0.4, 0.35, 1.2); comp.addPass(this.bloom)
      comp.addPass(new T.OutputPass())
      this.grade = new T.ShaderPass(GRADE); comp.addPass(this.grade)
      this.time = 0
    }

    buildRoom() {
      const { mat, data } = this
      const [W, Dd] = data.size_m, wt = data.wall, H = 2.4, KERB = 0.42
      const g = (this.roomGroup = new T.Group()); this.scene.add(g)
      // far wall (z = 0, with the window) and right wall (with the door) full height;
      // near and left walls are low kerbs so the camera can see in (a cutaway)
      const [d0, d1] = data.door, [w0, w1] = data.window
      const SILL = 0.5, HEAD = 1.95
      g.add(mesh(box(w0, H, wt), mat.wall, w0 / 2, H / 2, wt / 2))
      g.add(mesh(box(W - w1, H, wt), mat.wall, (w1 + W) / 2, H / 2, wt / 2))
      g.add(mesh(box(w1 - w0, SILL, wt), mat.wall, (w0 + w1) / 2, SILL / 2, wt / 2))
      g.add(mesh(box(w1 - w0, H - HEAD, wt), mat.wall, (w0 + w1) / 2, (H + HEAD) / 2, wt / 2))
      g.add(mesh(box(w1 - w0, HEAD - SILL, 0.02), mat.pane, (w0 + w1) / 2, (SILL + HEAD) / 2, wt / 2, false))
      g.add(mesh(box(w1 - w0 + 0.04, 0.03, wt + 0.04), mat.steel, (w0 + w1) / 2, SILL, wt / 2, false))
      for (const x of [w0, (w0 + w1) / 2, w1]) g.add(mesh(box(0.03, HEAD - SILL, wt + 0.02), mat.steel, x, (SILL + HEAD) / 2, wt / 2, false))
      const sky = mesh(new T.PlaneGeometry(w1 - w0, HEAD - SILL), mat.outside, (w0 + w1) / 2, (SILL + HEAD) / 2, -0.06, false)
      g.add(sky)
      const winLight = new T.SpotLight(0xe6ebff, 22, 12, 0.7, 0.9, 2)
      winLight.position.set((w0 + w1) / 2, 2.2, -1.2); winLight.target.position.set((w0 + w1) / 2, 0, 3.5)
      winLight.castShadow = true; winLight.shadow.mapSize.set(1024, 1024); winLight.shadow.bias = -0.0006
      this.scene.add(winLight, winLight.target)
      g.add(mesh(box(wt, H, d0), mat.wall, W - wt / 2, H / 2, d0 / 2))
      g.add(mesh(box(wt, H, Dd - d1), mat.wall, W - wt / 2, H / 2, (d1 + Dd) / 2))
      g.add(mesh(box(wt, H - 2.1, d1 - d0), mat.wall, W - wt / 2, 2.1 + (H - 2.1) / 2, (d0 + d1) / 2))
      g.add(mesh(box(wt, KERB, Dd), mat.wall, wt / 2, KERB / 2, Dd / 2))
      g.add(mesh(box(W, KERB, wt), mat.wall, W / 2, KERB / 2, Dd - wt / 2))
      // steel top edges on the kerbs, skirting seam on the far wall
      g.add(mesh(box(wt + 0.01, 0.012, Dd), mat.steel, wt / 2, KERB + 0.006, Dd / 2, false))
      g.add(mesh(box(W, 0.012, wt + 0.01), mat.steel, W / 2, KERB + 0.006, Dd - wt / 2, false))
      g.add(mesh(box(W, 0.012, 0.01), mat.metal, W / 2, 0.08, wt + 0.006, false))
      // strip light along the top of the far wall
      g.add(mesh(box(w0 - 0.6, 0.025, 0.025), mat.strip, w0 / 2, H - 0.12, wt + 0.02, false))
      g.add(mesh(box(W - w1 - 0.6, 0.025, 0.025), mat.strip, (w1 + W) / 2, H - 0.12, wt + 0.02, false))
      // door: steel frame, white leaf swung open outward, lit outside
      const fx = W - wt / 2
      g.add(mesh(box(wt + 0.04, 0.05, d1 - d0 + 0.1), mat.steel, fx, 2.1, (d0 + d1) / 2, false))
      for (const z of [d0, d1]) g.add(mesh(box(wt + 0.04, 2.1, 0.05), mat.steel, fx, 1.05, z, false))
      const out = mesh(new T.PlaneGeometry(d1 - d0, 2.1), mat.outside, W + 0.06, 1.05, (d0 + d1) / 2, false)
      out.rotation.y = -Math.PI / 2; g.add(out)

      // furniture from the plan
      const F = data.furniture
      const at = (r) => ({ x0: r[0], z0: r[1], x1: r[2], z1: r[3], cx: (r[0] + r[2]) / 2, cz: (r[1] + r[3]) / 2, w: r[2] - r[0], d: r[3] - r[1] })
      let f = at(F.sofa) // seat, back along the wall side
      g.add(mesh(rbox(f.w, 0.24, f.d, 0.06), mat.fabric, f.cx, 0.2, f.cz))
      g.add(mesh(rbox(f.w, 0.5, 0.22, 0.08), mat.fabric, f.cx, 0.55, f.z1 - 0.11))
      for (const s of [-1, 1]) g.add(mesh(rbox(0.2, 0.36, f.d, 0.07), mat.fabric, f.cx + s * (f.w / 2 - 0.1), 0.42, f.cz))
      for (let i = 0; i < 3; i++) g.add(mesh(rbox(f.w / 3 - 0.08, 0.1, f.d - 0.3, 0.05), mat.fabric, f.x0 + (i + 0.5) * f.w / 3, 0.37, f.cz - 0.08))
      g.add(mesh(box(f.w - 0.1, 0.06, f.d - 0.1), mat.metal, f.cx, 0.05, f.cz))
      f = at(F['coffee table'])
      g.add(mesh(rbox(f.w, 0.03, f.d, 0.01), mat.glass, f.cx, 0.38, f.cz))
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(cyl(0.015, 0.37, 12), mat.steel, f.cx + sx * (f.w / 2 - 0.08), 0.185, f.cz + sz * (f.d / 2 - 0.08)))
      f = at(F.shelves)
      g.add(mesh(box(f.w, 0.9, f.d), mat.graphite, f.cx, 0.45, f.cz))
      for (let i = 1; i < 3; i++) g.add(mesh(box(f.w - 0.04, 0.02, f.d + 0.01), mat.metal, f.cx, i * 0.3, f.cz, false))
      for (let i = 0; i < 9; i++) { const bx = f.x0 + 0.25 + (i * 0.37) % (f.w - 0.4), row = i % 2; g.add(mesh(rbox(0.22, 0.26, f.d - 0.08, 0.02), i % 3 ? mat.shell : mat.glass, bx, row * 0.3 + 0.17, f.cz)) }
      f = at(F.table)
      g.add(mesh(rbox(f.w, 0.05, f.d, 0.02), mat.top, f.cx, 0.74, f.cz))
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(box(0.05, 0.72, 0.05), mat.graphite, f.cx + sx * (f.w / 2 - 0.12), 0.36, f.cz + sz * (f.d / 2 - 0.12)))
      for (const sx of [-0.6, 0.6]) for (const sz of [-1, 1]) {
        const ch = new T.Group(); ch.position.set(f.cx + sx, 0, f.cz + sz * (f.d / 2 + 0.05)); g.add(ch)
        ch.add(mesh(rbox(0.42, 0.05, 0.42, 0.02), mat.graphite, 0, 0.45, sz * -0.05))
        ch.add(mesh(rbox(0.42, 0.4, 0.04, 0.015), mat.graphite, 0, 0.68, sz * 0.15))
        for (const a of [-1, 1]) for (const b of [-1, 1]) ch.add(mesh(cyl(0.012, 0.44, 8), mat.steel, a * 0.18, 0.22, b * 0.16 - sz * 0.05))
      }
      f = at(F.cabinet)
      g.add(mesh(rbox(f.w, 0.7, f.d, 0.02), mat.shell, f.cx, 0.35, f.cz))
      g.add(mesh(box(f.w - 0.1, 0.5, 0.01), mat.glass, f.cx, 0.38, f.z1 + 0.003, false))
      f = at(F.plant) // a low planter with a dark shrub, kept low so it never hides the robot
      g.add(mesh(cyl(Math.min(f.w, f.d) / 2 - 0.05, 0.36, 40), mat.graphite, f.cx, 0.18, f.cz))
      g.add(mesh(cyl(Math.min(f.w, f.d) / 2 - 0.02, 0.012, 40), mat.steel, f.cx, 0.366, f.cz, false))
      const shrub = mesh(new T.IcosahedronGeometry(0.24, 1), mat.fabric, f.cx, 0.5, f.cz); shrub.scale.set(1, 0.7, 1); g.add(shrub)
      // the dock
      const dk = data.places.dock
      g.add(mesh(cyl(0.38, 0.03, 48), mat.shell, dk[0], 0.015, dk[1]))
      g.add(mesh(cyl(0.39, 0.012, 48), mat.steel, dk[0], 0.006, dk[1], false))
      g.add(mesh(rbox(0.16, 0.22, 0.34, 0.03), mat.shell, dk[0] - 0.42, 0.11, dk[1]))
      g.add(mesh(box(0.01, 0.03, 0.12), mat.glass, dk[0] - 0.335, 0.15, dk[1], false))

      // scan wedge (look around)
      this.scan = new T.Mesh(new T.CircleGeometry(1.7, 48, -0.5, 1.0), mat.scan)
      this.scan.rotation.x = -Math.PI / 2; this.scan.position.y = 0.012; this.scan.renderOrder = 3
      this.scene.add(this.scan)
      // keep the scan inside the room's walls
      const [RW, RD] = data.size_m, ww = data.wall
      const clip = [new T.Plane(new T.Vector3(-1, 0, 0), RW - ww), new T.Plane(new T.Vector3(1, 0, 0), -ww), new T.Plane(new T.Vector3(0, 0, -1), RD - ww), new T.Plane(new T.Vector3(0, 0, 1), -ww)]
      mat.scan.clippingPlanes = clip
      this.scanEdge = new T.Mesh(new T.RingGeometry(1.675, 1.7, 48, 1, -0.5, 1.0), mat.scan.clone())
      this.scan.add(this.scanEdge)
      this.goalRing = new T.Mesh(new T.RingGeometry(0.22, 0.24, 64), mat.line.clone())
      this.goalRing.rotation.x = -Math.PI / 2; this.goalRing.position.y = 0.011; this.goalRing.visible = false
      this.scene.add(this.goalRing)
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
      const tex = new T.CanvasTexture(cv); tex.magFilter = T.NearestFilter; tex.colorSpace = T.SRGBColorSpace
      this.mapCanvas = cv
      const m = (this.mapOverlay = new T.Mesh(new T.PlaneGeometry(w * res, h * res), new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })))
      m.rotation.x = -Math.PI / 2
      // canvas row 0 (z = 0) lands at the plane's top edge, which faces -z once laid flat
      m.position.set(w * res / 2, 0.006, h * res / 2)
      m.renderOrder = 2
      this.scene.add(m)
    }

    /** a flat ribbon along points [[x, z], ...] drawn on the floor */
    setPath(pts) {
      if (this.pathMesh) { this.scene.remove(this.pathMesh); this.pathMesh.geometry.dispose() }
      this.pathMesh = null
      if (!pts || pts.length < 2) return
      const wd = 0.028, pos = [], idx = []
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
        let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l
        pos.push(pts[i][0] - tz * wd, 0.01, pts[i][1] + tx * wd, pts[i][0] + tz * wd, 0.01, pts[i][1] - tx * wd)
        if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k) }
      }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx)
      this.pathMesh = new T.Mesh(geo, this.mat.line); this.pathMesh.renderOrder = 4
      this.pathMesh.userData.n = idx.length
      this.scene.add(this.pathMesh)
      this.setPathReveal(0)
    }
    setPathReveal(f) { if (this.pathMesh) this.pathMesh.geometry.setDrawRange(0, Math.floor(this.pathMesh.userData.n * Math.max(0, Math.min(1, f)) / 6) * 6) }

    setSize(w, h) {
      this.w = w; this.h = h
      this.renderer.setSize(w, h, false)
      this.composer.setPixelRatio(this.dpr); this.composer.setSize(w, h)
      this.bloom.resolution.set(w * this.dpr, h * this.dpr)
      this.grade.uniforms.res.value.set(w * this.dpr, h * this.dpr)
      this.mirror.setSize(w * this.dpr, h * this.dpr)
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix()
    }

    /** frame the room into the free part of the screen, leaning towards a focus point */
    frame(f = 0, opts = {}) {
      const portrait = this.w / this.h < 1
      const rect = opts.rect || (portrait ? [0.03, 0.97, 0.2, 0.66] : [0.02, 0.73, 0.14, 0.92])
      const cam = this.camera
      const yaw = (portrait ? -0.28 : -0.42) + f * 0.12 + (opts.yaw || 0)
      const pitch = (portrait ? 1.0 : 0.78) + (opts.pitch || 0)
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
      this.mirror.update(this.scene, this.camera, [this.floor, this.mapOverlay, this.scan])
      this.composer.render(dt)
    }
  }

  root.NSKORoom = Room
})(typeof globalThis !== 'undefined' ? globalThis : window)
