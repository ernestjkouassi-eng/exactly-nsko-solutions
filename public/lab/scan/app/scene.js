/*
 * NSKO Scan: the 3D view. A laser-scan style point cloud of the simulated
 * warehouse, the answer overlays, labels and the camera. Written by NSKO.
 * World axes: x = hall length, y = height, z = hall width (plan y).
 */
;(function (root) {
  'use strict'
  const T = root.THREE
  const PURPLE = 0x7b3ff0, STEEL = 0x8c95a0, SHELL = 0xe9eaec

  const VERT = `
    attribute float intensity; attribute float wall;
    uniform float uSize, uScale, uReveal, uTime; uniform vec4 uCut;
    varying float vI; varying float vEdge; varying float vFade;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      float cut = wall < 0.5 ? 0.0 : wall < 1.5 ? uCut.x : wall < 2.5 ? uCut.y : wall < 3.5 ? uCut.z : uCut.w;
      float hide = (cut > 0.5 && position.y > 1.25) ? 1.0 : 0.0;
      float front = uReveal - position.x;                 // the scan sweeps along the hall
      hide = max(hide, front < 0.0 ? 1.0 : 0.0);
      vEdge = 1.0 - smoothstep(0.0, 1.4, front);
      vI = intensity / 255.0;
      vFade = clamp(1.0 - (-mv.z - 30.0) / 90.0, 0.35, 1.0) * (position.y > 8.0 ? 0.7 : 1.0);
      gl_PointSize = clamp(uSize * uScale / -mv.z, 1.0, 6.0);
      if (hide > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // outside the view: some GPUs draw size-0 points as 1 px
    }`
  const FRAG = `
    varying float vI; varying float vEdge; varying float vFade;
    void main() {
      vec2 d = gl_PointCoord - 0.5; if (dot(d, d) > 0.25) discard;
      vec3 c = mix(vec3(0.20, 0.205, 0.22), vec3(0.94, 0.94, 0.98), vI);
      c = mix(c, vec3(1.0), vEdge * 0.85);
      gl_FragColor = vec4(c * vFade, 1.0);
    }`

  function View(canvas, S, opts) {
    this.S = S
    const r = (this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve }))
    r.setClearColor(0xf0f0fa, 1)
    r.outputColorSpace = T.SRGBColorSpace
    const scene = (this.scene = new T.Scene())
    // Plan coordinates (x east, y north, z up) map to world (x, z up, -y) through a mirrored group,
    // so the hall reads the right way round from the dock side.
    this.world = new T.Group(); this.world.scale.set(1, 1, -1); scene.add(this.world)
    this.camera = new T.PerspectiveCamera(40, 1, 0.1, 400)
    const [L, Wd] = S.envelope.footprint
    this.centre = new T.Vector3(L / 2, 2, -Wd / 2)

    // Point cloud.
    const pc = root.NSKOWarehouse.points(S, opts.density)
    this.count = pc.count
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(pc.positions, 3))
    g.setAttribute('intensity', new T.BufferAttribute(new Float32Array(pc.intensity), 1))
    g.setAttribute('wall', new T.BufferAttribute(new Float32Array(pc.wall), 1))
    this.uni = { uSize: { value: 0.05 }, uScale: { value: 800 }, uReveal: { value: 999 }, uTime: { value: 0 }, uCut: { value: new T.Vector4(1, 0, 0, 1) } }
    this.points = new T.Points(g, new T.ShaderMaterial({ uniforms: this.uni, vertexShader: VERT, fragmentShader: FRAG }))
    this.points.frustumCulled = false
    this.world.add(this.points)

    // Answer overlays live here; rebuilt per answer.
    this.overlay = new T.Group()
    this.world.add(this.overlay)
    this.grow = []

    this.controls = null
    if (!opts.record && T.OrbitControls) {
      const c = (this.controls = new T.OrbitControls(this.camera, canvas))
      c.enableDamping = true; c.dampingFactor = 0.08
      c.maxPolarAngle = Math.PI * 0.47; c.minDistance = 8; c.maxDistance = 120
      c.target.copy(this.centre)
    }
    this.fly = null
  }

  View.prototype.resize = function (w, h, dpr) {
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.portrait = h > w
    this.camera.fov = this.portrait ? 58 : 40
    // On tall screens the answer card sits low, so the picture is lifted a little.
    if (this.portrait) this.camera.setViewOffset(w, h, 0, Math.round(h * 0.07), w, h); else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
    this.uni.uScale.value = h * dpr * 0.9
  }

  // Named camera positions (target, azimuth from +x around, elevation, distance).
  View.prototype.vantage = function (name, area) {
    const [L, Wd] = this.S.envelope.footprint
    const p = this.portrait
    if (name === 'aerial') return { t: new T.Vector3(p ? L / 2 - 4 : L / 2 + 1, 0, -Wd / 2 + 1.5), az: p ? 1.3 : 0.42, el: p ? 0.9 : 0.8, d: p ? 84 : 60 }
    if (name === 'sweep') return { t: new T.Vector3(p ? L / 2 - 4 : L / 2, 0, -Wd / 2), az: p ? 1.15 : 0.3, el: p ? 0.85 : 0.72, d: p ? 80 : 68 }
    if (name === 'area' && area) {
      const t = new T.Vector3((area.x_min + area.x_max) / 2 + 1.5, 1.5, -(area.y_min + area.y_max) / 2)
      return { t, az: p ? 1.1 : 0.55, el: p ? 0.85 : 0.72, d: p ? 52 : 36 }
    }
    return this.vantage('aerial')
  }
  // az: angle from due south (the dock side) towards east; el: elevation; d: distance.
  View.prototype.place = function (v) {
    const c = this.camera
    c.position.set(v.t.x + Math.sin(v.az) * Math.cos(v.el) * v.d, v.t.y + Math.sin(v.el) * v.d, v.t.z + Math.cos(v.az) * Math.cos(v.el) * v.d)
    c.lookAt(v.t)
    if (this.controls) this.controls.target.copy(v.t)
  }
  View.prototype.lerpV = function (a, b, u) {
    return { t: a.t.clone().lerp(b.t, u), az: a.az + (b.az - a.az) * u, el: a.el + (b.el - a.el) * u, d: a.d + (b.d - a.d) * u }
  }
  View.prototype.flyTo = function (v, secs) {
    const c = this.camera, tgt = this.controls ? this.controls.target.clone() : this.centre.clone()
    const save = c.position.clone(); this.place(v); const to = c.position.clone(); c.position.copy(save)
    if (this.controls) this.controls.target.copy(tgt)
    this.fly = { from: save, to, tf: tgt, tt: v.t.clone(), t0: performance.now() / 1000, secs: secs || 1.6 }
  }

  /* ------------------------------------------------------------ overlays */
  View.prototype.clearOverlay = function () {
    for (const o of [...this.overlay.children]) { this.overlay.remove(o); o.traverse((m) => { m.geometry && m.geometry.dispose(); m.material && m.material.dispose() }) }
    this.grow = []
  }
  function boxEdges(x0, z0, x1, z1, h, mat) {
    const g = new T.EdgesGeometry(new T.BoxGeometry(x1 - x0, h, z1 - z0))
    const l = new T.LineSegments(g, mat)
    l.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2)
    return l
  }
  function dashedRect(x0, z0, x1, z1, y, color) {
    const pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]].map(([x, z]) => new T.Vector3(x, y, z))
    const l = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineDashedMaterial({ color, dashSize: 0.5, gapSize: 0.35, transparent: true, opacity: 0.9 }))
    l.computeLineDistances()
    return l
  }
  // The one purple thing: the place it fits, as a translucent floor plate and a box of the asked height.
  View.prototype.showFit = function (a, h) {
    const grp = new T.Group()
    const plate = new T.Mesh(new T.PlaneGeometry(a.x_max - a.x_min, a.y_max - a.y_min), new T.MeshBasicMaterial({ color: PURPLE, transparent: true, opacity: 0.34, depthWrite: false, side: T.DoubleSide }))
    plate.rotation.x = -Math.PI / 2
    plate.position.set((a.x_min + a.x_max) / 2, 0.03, (a.y_min + a.y_max) / 2)
    grp.add(plate)
    const box = boxEdges(a.x_min, a.y_min, a.x_max, a.y_max, h, new T.LineBasicMaterial({ color: PURPLE, transparent: true, opacity: 0.95 }))
    const pivot = new T.Group(); pivot.add(box); box.position.y = h / 2
    pivot.position.set(0, 0, 0)
    grp.add(pivot)
    this.overlay.add(grp)
    this.grow.push(pivot)
    return grp
  }
  // Other spots that also fit: a plain steel outline on the floor (purple stays on the best one only).
  View.prototype.showOther = function (a) {
    const pts = [[a.x_min, a.y_min], [a.x_max, a.y_min], [a.x_max, a.y_max], [a.x_min, a.y_max], [a.x_min, a.y_min]].map(([x, z]) => new T.Vector3(x, 0.04, z))
    const l = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: SHELL, transparent: true, opacity: 0.55 }))
    this.overlay.add(l)
    return l
  }
  View.prototype.showRejected = function (a, element) {
    const grp = new T.Group()
    grp.add(dashedRect(a.x_min, a.y_min, a.x_max, a.y_max, 0.04, STEEL))
    if (element) grp.add(boxEdges(element.bbox_min[0], element.bbox_min[1], element.bbox_max[0], element.bbox_max[1], 0.01, new T.LineBasicMaterial({ color: STEEL })))
    this.overlay.add(grp)
    return grp
  }
  View.prototype.showElement = function (o, color) {
    const e = boxEdges(o.bbox_min[0], o.bbox_min[1], o.bbox_max[0], o.bbox_max[1], o.bbox_max[2] - o.bbox_min[2], new T.LineBasicMaterial({ color: color || SHELL, transparent: true, opacity: 0.9 }))
    e.position.y = (o.bbox_min[2] + o.bbox_max[2]) / 2
    this.overlay.add(e)
    return e
  }
  View.prototype.showStrip = function (x0, z0, x1, z1, color, opacity) {
    const m = new T.Mesh(new T.PlaneGeometry(x1 - x0, z1 - z0), new T.MeshBasicMaterial({ color, transparent: true, opacity: opacity || 0.3, depthWrite: false, side: T.DoubleSide }))
    m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.03, (z0 + z1) / 2)
    this.overlay.add(m)
    return m
  }
  View.prototype.setGrow = function (u) { for (const p of this.grow) p.scale.y = Math.max(0.001, u) }

  View.prototype.project = function (x, y, z, w, h) {
    const v = new T.Vector3(x, y, -z).project(this.camera)
    return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, on: v.z < 1 && v.z > -1 }
  }

  View.prototype.render = function () {
    const now = performance.now() / 1000
    if (this.fly) {
      const f = this.fly, u = Math.min(1, (now - f.t0) / f.secs), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2
      this.camera.position.lerpVectors(f.from, f.to, e)
      const t = f.tf.clone().lerp(f.tt, e)
      if (this.controls) this.controls.target.copy(t)
      this.camera.lookAt(t)
      if (u >= 1) this.fly = null
    } else if (this.controls) this.controls.update()
    const [L, Wd] = this.S.envelope.footprint, p = this.camera.position
    const py = -p.z // plan y of the camera
    this.uni.uCut.value.set(py < 0 ? 1 : 0, py > Wd ? 1 : 0, p.x < 0 ? 1 : 0, p.x > L ? 1 : 0)
    this.renderer.render(this.scene, this.camera)
  }

  root.NSKOScanView = View
})(window)
