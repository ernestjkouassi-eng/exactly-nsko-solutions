/*
 * NSKO Lab stage: renderer, studio light, dark reflective floor and film grade.
 * Written by NSKO for the Lab demos. three.js (MIT) from vendor/three.bundle.js.
 *
 * Light follows the house look: one long soft light above, thin strip lights at the
 * sides, a dark floor with a real reflection, fine grain. No neon, no flares, no glow:
 * bloom is off unless a scene asks for it (opts.bloom > 0).
 *
 * The purple dash: purpleDash() is an unlit material whose linear colour is chosen so
 * that, after ACES filmic tone mapping at exposure 1.0 and the sRGB output, it lands on
 * matt purple #7B3FF0 exactly (solved numerically against three's ACES curve). It never
 * blooms and never turns pink, whatever the light.
 * Tone mapping, composer MSAA and the post stack follow the threejs-scene skill
 * (ACES filmic, HalfFloat target with samples, RenderPass > Bloom > OutputPass).
 */
;(function (root) {
  'use strict'
  const T = root.THREE

  const C = { obsidian: 0x0b0b0d, graphite: 0x1a1c20, shell: 0xe9eaec, spectral: 0xf0f0fa, steel: 0x8c95a0, purple: 0x7b3ff0 }
  // linear input that ACES (exposure 1.0) + sRGB output turns into #7B3FF0
  const PURPLE_LIN = [0.1152, 0.0519, 1.5034]
  const DASH_OFF_LIN = [0.016, 0.017, 0.02]
  function purpleDash() {
    const m = new T.MeshBasicMaterial({ fog: false })
    m.color.setRGB(PURPLE_LIN[0], PURPLE_LIN[1], PURPLE_LIN[2], T.LinearSRGBColorSpace)
    m.userData.wake = (w) => {
      const k = Math.max(0, Math.min(1, w))
      m.color.setRGB(...[0, 1, 2].map((i) => DASH_OFF_LIN[i] + (PURPLE_LIN[i] - DASH_OFF_LIN[i]) * k), T.LinearSRGBColorSpace)
    }
    return m
  }

  class Mirror {
    constructor(renderer) {
      this.rt = new T.WebGLRenderTarget(512, 512, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
      this.cam = new T.PerspectiveCamera()
      this.textureMatrix = new T.Matrix4()
      this.renderer = renderer
      this.y = 0
    }
    setSize(w, h) { this.rt.setSize(Math.max(256, Math.round(w * 0.5)), Math.max(256, Math.round(h * 0.5))) }
    update(scene, camera, hide) {
      const c = this.cam, y = this.y
      c.copy(camera)
      c.position.set(camera.position.x, 2 * y - camera.position.y, camera.position.z)
      const dir = new T.Vector3(); camera.getWorldDirection(dir)
      const target = camera.position.clone().add(dir.multiplyScalar(10))
      target.y = 2 * y - target.y
      c.up.set(0, -1, 0)
      c.lookAt(target)
      c.updateMatrixWorld(); c.updateProjectionMatrix()
      this.textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      this.textureMatrix.multiply(c.projectionMatrix).multiply(c.matrixWorldInverse)
      const was = hide.map((o) => o.visible)
      for (const o of hide) o.visible = false
      const r = this.renderer, old = r.getRenderTarget()
      r.setRenderTarget(this.rt); r.clear(); r.render(scene, c)
      r.setRenderTarget(old)
      hide.forEach((o, i) => (o.visible = was[i]))
    }
  }

  function floorMaterial(mirror, strength) {
    const m = new T.MeshStandardMaterial({ color: 0xdedfe3, emissive: 0xb4b5b9, roughness: 0.46, metalness: 0.0, envMapIntensity: 0.03 })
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
          vec3 refl = texture2D(tReflect, ruv, 1.8).rgb;
          float fres = 0.16 + 0.5 * pow(1.0 - clamp(dot(normalize(cameraPosition - vWp), vec3(0.0,1.0,0.0)), 0.0, 1.0), 3.0);
          gl_FragColor.rgb += refl * fres * ${(strength * 0.25).toFixed(2)};
          #include <dithering_fragment>`)
    }
    return m
  }

  const GRADE = {
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, res: { value: new T.Vector2(1, 1) }, vig: { value: 0.0 }, grain: { value: 0.012 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float time, vig, grain; uniform vec2 res; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
        vec2 q = (vUv - 0.5) * vec2(res.x/res.y, 1.0);
        c *= 1.0 - vig * smoothstep(0.42, 1.2, length(q));
        c += (h(vUv * res + fract(time) * 97.3) - 0.5) * grain;
        gl_FragColor = vec4(c, 1.0); }`,
  }

  class Stage {
    constructor(canvas, opts = {}) {
      const r = (this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve }))
      r.outputColorSpace = T.SRGBColorSpace
      r.toneMapping = T.ACESFilmicToneMapping
      r.toneMappingExposure = opts.exposure || 1.0
      r.shadowMap.enabled = true
      r.shadowMap.type = T.PCFShadowMap
      this.dpr = Math.min(root.devicePixelRatio || 1, opts.maxDpr || 2)
      r.setPixelRatio(this.dpr)
      const scene = (this.scene = new T.Scene())
      scene.background = new T.Color(0xf0f0fa)
      scene.fog = new T.Fog(0xf0f0fa, opts.fogNear || 30, opts.fogFar || 90)
      const pm = new T.PMREMGenerator(r)
      scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture
      scene.environmentIntensity = opts.env != null ? opts.env : 0.3
      this.camera = new T.PerspectiveCamera(opts.fov || 28, 1, 0.05, 300)

      // one long soft light above
      const key = (this.key = new T.DirectionalLight(0xf2f4ff, opts.key || 2.2))
      key.position.set(-2, 14, 4)
      key.castShadow = true
      key.shadow.mapSize.set(2048, 2048)
      key.shadow.bias = -0.0003
      key.shadow.normalBias = 0.02
      key.shadow.radius = 5
      const s = opts.shadowSize || 8
      Object.assign(key.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 40 })
      scene.add(key, key.target)
      // long overhead softbox: a rect light makes the glossy surfaces read like a studio
      this.hemi = new T.HemisphereLight(0xdfe4ef, 0x0b0b0d, 0.22)
      scene.add(this.hemi)
      // thin strip lights at the sides
      this.rimL = new T.DirectionalLight(0xe8ebf5, opts.rim != null ? opts.rim : 0.8)
      this.rimR = new T.DirectionalLight(0xe8ebf5, (opts.rim != null ? opts.rim : 0.8) * 0.7)
      this.rimL.position.set(-12, 3, -6); this.rimR.position.set(12, 2.5, -5)
      scene.add(this.rimL, this.rimR)

      this.mirror = new Mirror(r)
      this.mirror.y = opts.floorY || 0
      const floor = (this.floor = new T.Mesh(new T.PlaneGeometry(400, 400), floorMaterial(this.mirror, opts.reflect || 0.5)))
      floor.rotation.x = -Math.PI / 2
      floor.position.y = this.mirror.y
      floor.receiveShadow = true
      scene.add(floor)

      // visible strip lights far behind, out of focus: thin, cold, no glow
      this.strips = new T.Group()
      const sm = new T.MeshBasicMaterial({ color: 0xf2f3f8, toneMapped: false, fog: false })
      for (const x of [-1, 1]) {
        const m = new T.Mesh(new T.BoxGeometry(0.06, 6, 0.06), sm)
        m.position.set(x * 14, 3.2 + this.mirror.y, -16)
        this.strips.add(m)
      }
      this.strips.visible = !!opts.strips
      scene.add(this.strips)

      const rt = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: opts.samples != null ? opts.samples : 4 })
      const comp = (this.composer = new T.EffectComposer(r, rt))
      comp.addPass(new T.RenderPass(scene, this.camera))
      const bloom = opts.bloom != null ? opts.bloom : 0
      this.bloom = null
      if (bloom > 0) { this.bloom = new T.UnrealBloomPass(new T.Vector2(1, 1), bloom, 0.25, 1.2); comp.addPass(this.bloom) }
      comp.addPass(new T.OutputPass())
      this.grade = new T.ShaderPass(GRADE)
      comp.addPass(this.grade)
      this.time = 0
    }

    setSize(w, h) {
      this.w = w; this.h = h
      this.renderer.setSize(w, h, false)
      this.composer.setPixelRatio(this.dpr)
      this.composer.setSize(w, h)
      if (this.bloom) this.bloom.resolution.set(w * this.dpr, h * this.dpr)
      this.grade.uniforms.res.value.set(w * this.dpr, h * this.dpr)
      this.mirror.setSize(w * this.dpr, h * this.dpr)
      this.camera.aspect = w / h
      // on tall screens widen the vertical view so the subject still fits
      const base = this.baseFov || this.camera.fov
      this.baseFov = base
      if (w / h < 1) {
        const hf = 2 * Math.atan(Math.tan((base * Math.PI) / 360) * (16 / 9))
        this.camera.fov = Math.min(75, (2 * Math.atan(Math.tan(hf / 2) / (w / h)) * 180) / Math.PI * 0.9)
      } else this.camera.fov = base
      // frame: where on screen the camera's aim point sits (fractions of width and height),
      // so the subject centres in the free part of the screen beside or above the panel
      if (this.frame) this.camera.setViewOffset(w, h, (0.5 - this.frame.cx) * w, (0.5 - this.frame.cy) * h, w, h)
      else this.camera.clearViewOffset()
      this.camera.updateProjectionMatrix()
    }

    setFrame(cx, cy) {
      this.frame = cx == null ? null : { cx, cy }
      if (this.w) this.setSize(this.w, this.h)
    }

    render(t) {
      this.time = t
      this.grade.uniforms.time.value = t
      this.mirror.update(this.scene, this.camera, [this.floor, this.strips])
      this.composer.render()
    }
  }

  root.NSKOStage = { Stage, C, purpleDash }
})(window)
