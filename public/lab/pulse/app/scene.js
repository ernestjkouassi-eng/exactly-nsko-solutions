/*
 * NSKO Pulse: the pump set in 3D.
 *
 * Written by NSKO. A long-coupled end-suction pump set on a base plate, laid out the way
 * a real one is: motor (cooling fins, terminal box, fan cover) > flexible coupling under
 * an expanded-metal guard > bearing pedestal > bearing adapter with open windows (the
 * shaft and seal gland show through) > pump back cover > spiral volute casing with a
 * tangential discharge at the top and an axial suction nozzle. One continuous shaft line
 * runs from the motor into the pump. White satin shells, dark machined metal, steel
 * fasteners. The NSKO Pulse sensor sits on the bearing pedestal: a white puck with the
 * house visor and one dash, the only purple thing. Generic design, no maker's shape or
 * name. 1 world unit = 0.25 m (x along the shaft, y up, z towards the viewer).
 */
;(function (root) {
  'use strict'
  const T = root.THREE
  const { Stage, C, purpleDash } = root.NSKOStage
  const AXIS_Y = 1.38
  // shaft line stations (world x)
  const X = { motorShield: -0.44, cplA: -0.35, cplB: 0.25, pedIn: 0.62, pedOut: 1.48, hub: 1.9, pump: 2.55 }

  function materials() {
    const M = {}
    M.shell = new T.MeshPhysicalMaterial({ color: C.shell, roughness: 0.4, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.5, sheen: 0.2, sheenRoughness: 0.6 })
    M.metal = new T.MeshStandardMaterial({ color: 0x2a2d32, roughness: 0.42, metalness: 0.85 })
    M.cast = new T.MeshStandardMaterial({ color: 0x232529, roughness: 0.62, metalness: 0.6 })
    M.base = new T.MeshStandardMaterial({ color: 0x16181b, roughness: 0.58, metalness: 0.55 })
    M.steel = new T.MeshStandardMaterial({ color: 0x9aa1aa, roughness: 0.34, metalness: 1 })
    // ground shaft: satin, not mirror (a mirror shaft read as a light in the first cut)
    M.shaft = new T.MeshStandardMaterial({ color: 0x9fa5ad, roughness: 0.46, metalness: 1 })
    M.rubber = new T.MeshStandardMaterial({ color: 0x0e0f11, roughness: 0.85 })
    M.glass = new T.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.06, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 })
    M.dashOff = new T.MeshStandardMaterial({ color: 0x23252a, roughness: 0.4, metalness: 0.2 })
    M.dashOn = purpleDash()
    M.guard = new T.MeshStandardMaterial({ color: 0x1d1f23, roughness: 0.5, metalness: 0.7, side: T.DoubleSide, alphaMap: meshTexture(), alphaTest: 0.5 })
    M.ring = new T.MeshBasicMaterial({ color: 0x1a1c20, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, fog: false })
    M.mark = new T.MeshBasicMaterial({ color: 0x1a1c20, transparent: true, opacity: 0, depthWrite: false })
    return M
  }

  /** expanded-metal pattern for the coupling guard: diamonds of open mesh */
  function meshTexture() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64
    const g = cv.getContext('2d')
    g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64)
    g.fillStyle = '#000'
    const dia = (cx, cy) => { g.beginPath(); g.moveTo(cx, cy - 13); g.lineTo(cx + 24, cy); g.lineTo(cx, cy + 13); g.lineTo(cx - 24, cy); g.closePath(); g.fill() }
    for (const [cx, cy] of [[32, 16], [0, 48], [64, 48], [0, -16], [64, -16], [32, 80]]) dia(cx, cy)
    const t = new T.CanvasTexture(cv)
    t.wrapS = t.wrapT = T.RepeatWrapping
    return t
  }

  const rbox = (w, h, d, r) => new T.RoundedBoxGeometry(w, h, d, 3, Math.max(1e-4, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)))
  const cylX = (r, len, seg = 48) => new T.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2)

  /**
   * Spiral volute scroll round the x axis. The section grows with angle from the tongue
   * (cutwater) to the throat, where it turns into the discharge going straight up at the
   * back (z < 0): a tangential discharge, as on a real end-suction pump.
   */
  function scrollGeometry() {
    const N = 120, Mr = 36, th0 = 0.4, th1 = Math.PI * 2
    const pos = [], idx = []
    // section radius grows from tongue to throat; the bottom stays clear of the base plate
    const a = (u) => 0.08 + 0.16 * u
    const rc = (u) => 0.68 + a(u) * 0.85
    for (let i = 0; i <= N; i++) {
      const u = i / N, th = th0 + (th1 - th0) * u
      const ey = Math.sin(th), ez = -Math.cos(th)
      const A = a(u), R = rc(u)
      for (let j = 0; j <= Mr; j++) {
        const ph = (j / Mr) * Math.PI * 2
        const r = R + A * Math.sin(ph)
        pos.push(A * Math.cos(ph) * 1.25, ey * r, ez * r)
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < Mr; j++) {
      const k = i * (Mr + 1) + j
      idx.push(k, k + Mr + 1, k + 1, k + 1, k + Mr + 1, k + Mr + 2)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    return { geo: g, throatR: a(1), throatZ: -rc(1) }
  }

  class PulseScene {
    constructor(canvas, opts = {}) {
      this.stage = new Stage(canvas, Object.assign({ fov: 28, key: 2.0, rim: 1.0, reflect: 0.32, shadowSize: 6, env: 0.3, bloom: 0, exposure: 1.0, strips: false }, opts))
      this.scene = this.stage.scene
      this.camera = this.stage.camera
      this.M = materials()
      this.root = new T.Group()
      this.scene.add(this.root)
      this.build()
    }

    add(parent, geo, mat, x = 0, y = 0, z = 0, cast = true) {
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m
    }

    bolts(parent, n, rad, x, y, z, axis, size = 0.045, phase) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (phase != null ? phase : Math.PI / n)
        const g = new T.CylinderGeometry(size, size, size * 0.9, 6)
        if (axis === 'x') { g.rotateZ(Math.PI / 2); this.add(parent, g, this.M.steel, x, y + Math.cos(a) * rad, z + Math.sin(a) * rad, false) }
        else this.add(parent, g, this.M.steel, x + Math.cos(a) * rad, y, z + Math.sin(a) * rad, false)
      }
    }

    build() {
      const M = this.M, R = this.root, add = this.add.bind(this)
      // base plate with a raised rim and anchor bolts
      add(R, rbox(7.2, 0.22, 2.4, 0.03), M.base, 0.35, 0.11, 0)
      add(R, rbox(7.0, 0.06, 2.2, 0.02), M.metal, 0.35, 0.25, 0)
      for (const x of [-2.9, -0.4, 1.6, 3.6]) for (const z of [-0.95, 0.95]) {
        add(R, new T.CylinderGeometry(0.07, 0.07, 0.05, 6), M.steel, x, 0.3, z, false)
        add(R, new T.CylinderGeometry(0.035, 0.035, 0.09, 12), M.steel, x, 0.34, z, false)
      }

      /* motor */
      const mot = new T.Group(); mot.position.set(-1.75, AXIS_Y, 0); R.add(mot)
      const L = 2.5, rad = 0.78
      add(mot, cylX(rad, L, 64), M.shell)
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2
        if (Math.sin(a) < -0.55) continue // none under the feet
        const f = add(mot, rbox(L * 0.86, 0.035, 0.12, 0.012), M.shell, 0, Math.sin(a) * (rad + 0.05), Math.cos(a) * (rad + 0.05))
        f.rotation.x = -a
      }
      add(mot, cylX(rad * 0.98, 0.12), M.metal, L / 2 + 0.06, 0, 0)
      add(mot, cylX(rad * 0.98, 0.12), M.metal, -L / 2 - 0.06, 0, 0)
      this.bolts(mot, 4, rad * 0.86, L / 2 + 0.125, 0, 0, 'x', 0.035, Math.PI / 4)
      add(mot, cylX(rad * 0.94, 0.42, 64), M.metal, -L / 2 - 0.33, 0, 0)
      for (let i = 0; i < 5; i++) add(mot, new T.TorusGeometry(rad * (0.22 + i * 0.15), 0.012, 6, 64).rotateY(Math.PI / 2), M.rubber, -L / 2 - 0.545, 0, 0, false)
      for (const x of [-0.8, 0.8]) for (const z of [-0.5, 0.5]) add(mot, rbox(0.42, 0.5, 0.26, 0.03), M.metal, x, -rad - 0.06 + 0.05, z)
      for (const x of [-0.8, 0.8]) for (const z of [-0.5, 0.5]) add(mot, new T.CylinderGeometry(0.05, 0.05, 0.05, 6), M.steel, x, -rad - 0.3, z * 1.25, false)
      add(mot, rbox(0.62, 0.32, 0.52, 0.04), M.shell, 0.15, rad + 0.17, 0)
      add(mot, rbox(0.64, 0.04, 0.54, 0.015), M.metal, 0.15, rad + 0.35, 0)
      for (const sx of [-0.25, 0.25]) for (const sz of [-0.21, 0.21]) add(mot, new T.CylinderGeometry(0.02, 0.02, 0.02, 12), M.steel, 0.15 + sx, rad + 0.38, sz, false)
      add(mot, new T.CylinderGeometry(0.06, 0.07, 0.12, 16).rotateX(Math.PI / 2), M.metal, 0.15, rad + 0.15, 0.31)
      add(mot, new T.TorusGeometry(0.09, 0.025, 10, 24), M.steel, -0.6, rad + 0.14, 0)

      /* shaft line (turns): motor shaft, coupling, pump shaft through the pedestal into the pump */
      const spinG = (this.rotor = new T.Group()); spinG.position.set(0, AXIS_Y, 0); R.add(spinG)
      add(spinG, cylX(0.085, 0.5), M.shaft, X.motorShield + 0.1, 0, 0)
      // coupling: two hubs, rubber spider, bolts that show it turning
      add(spinG, cylX(0.3, 0.26), M.metal, -0.22, 0, 0)
      add(spinG, cylX(0.27, 0.08), M.rubber, -0.05, 0, 0)
      add(spinG, cylX(0.3, 0.26), M.metal, 0.12, 0, 0)
      this.bolts(spinG, 6, 0.2, -0.36, 0, 0, 'x', 0.035)
      this.bolts(spinG, 6, 0.2, 0.26, 0, 0, 'x', 0.035)
      // pump shaft: one piece from the coupling hub, through the pedestal and adapter, into the back cover
      const sx0 = X.cplB, sx1 = X.hub + 0.08
      add(spinG, cylX(0.085, sx1 - sx0), M.shaft, (sx0 + sx1) / 2, 0, 0)
      add(spinG, new T.BoxGeometry(0.24, 0.026, 0.04), M.metal, 0.4, 0.077, 0, false) // key, so the turn reads
      add(spinG, cylX(0.1, 0.05), M.metal, X.hub - 0.24, 0, 0) // shaft collar in the adapter window
      add(spinG, new T.BoxGeometry(0.03, 0.02, 0.2), M.steel, X.hub - 0.24, 0.1, 0, false) // collar set screw

      /* coupling guard: expanded metal over the top, open underneath, fixed to the base */
      const gLen = X.pedIn - X.motorShield - 0.04, gR = 0.44, gx = (X.pedIn + X.motorShield) / 2
      const gTex = M.guard.alphaMap; gTex.repeat.set(16, 11)
      // CylinderGeometry angle: y = r sin(theta), z = r cos(theta) once turned onto x. Arc over the top.
      const th0 = -0.12 * Math.PI, thL = 1.24 * Math.PI
      add(R, new T.CylinderGeometry(gR, gR, gLen, 48, 1, true, th0, thL).rotateZ(Math.PI / 2), M.guard, gx, AXIS_Y, 0, false)
      for (const ex of [-1, 1]) add(R, new T.CylinderGeometry(gR + 0.006, gR + 0.006, 0.035, 48, 1, true, th0, thL).rotateZ(Math.PI / 2), M.cast, gx + ex * (gLen / 2 - 0.0175), AXIS_Y, 0, false)
      add(R, new T.CylinderGeometry(gR + 0.006, gR + 0.006, 0.03, 48, 1, true, th0, thL).rotateZ(Math.PI / 2), M.cast, gx, AXIS_Y, 0, false)
      // two flat legs from the guard's lower edges down to the base rim, a screw at each foot
      const edgeY = AXIS_Y + gR * Math.sin(th0), edgeZ = gR * Math.cos(th0)
      for (const z of [-1, 1]) {
        add(R, rbox(0.3, edgeY - 0.28, 0.03, 0.008), M.cast, gx, (edgeY + 0.28) / 2, z * (edgeZ + 0.015), false)
        add(R, rbox(0.3, 0.03, 0.12, 0.008), M.cast, gx, 0.295, z * (edgeZ + 0.06), false)
        for (const dx of [-0.09, 0.09]) add(R, new T.CylinderGeometry(0.02, 0.02, 0.02, 6), M.steel, gx + dx, 0.32, z * (edgeZ + 0.08), false)
      }

      /* bearing pedestal: where the sensor sits */
      const ped = (this.pedestal = new T.Group()); ped.position.set(1.05, AXIS_Y, 0); R.add(ped)
      add(ped, cylX(0.42, 0.7, 56), M.metal)
      add(ped, cylX(0.46, 0.08, 56), M.metal, -0.39, 0, 0)
      add(ped, cylX(0.46, 0.08, 56), M.metal, 0.39, 0, 0)
      this.bolts(ped, 6, 0.38, -0.44, 0, 0, 'x', 0.028)
      add(ped, cylX(0.14, 0.04), M.rubber, -0.45, 0, 0) // lip seal
      add(ped, rbox(0.7, AXIS_Y - 0.28, 0.62, 0.03), M.cast, 0, -(AXIS_Y - 0.28) / 2 - 0.2, 0)
      add(ped, rbox(0.9, 0.08, 0.9, 0.02), M.cast, 0, -AXIS_Y + 0.32, 0)
      for (const sx of [-0.33, 0.33]) for (const sz of [-0.33, 0.33]) add(ped, new T.CylinderGeometry(0.04, 0.04, 0.05, 6), M.steel, sx, -AXIS_Y + 0.38, sz, false)
      add(ped, new T.CylinderGeometry(0.025, 0.025, 0.12, 12), M.steel, -0.2, 0.47, 0.0, false) // grease nipple
      add(ped, new T.SphereGeometry(0.03, 12, 8), M.steel, -0.2, 0.54, 0.0, false)
      // the NSKO Pulse sensor: white puck on a stud, visor facing the viewer
      const sen = (this.sensor = new T.Group()); sen.position.set(0.12, 0.42, 0.0); ped.add(sen)
      add(sen, new T.CylinderGeometry(0.04, 0.04, 0.06, 16), M.steel, 0, 0.02, 0, false)
      add(sen, new T.CylinderGeometry(0.2, 0.21, 0.2, 48), M.shell, 0, 0.15, 0)
      add(sen, new T.CylinderGeometry(0.205, 0.205, 0.012, 48), M.metal, 0, 0.055, 0) // seam
      const visor = add(sen, new T.CylinderGeometry(0.2135, 0.2135, 0.07, 48, 1, true, -0.55, 1.1), M.glass, 0, 0.16, 0, false)
      visor.rotation.y = Math.PI / 2
      this.dash = add(sen, rbox(0.16, 0.018, 0.012, 0.006), M.dashOn, 0, 0.16, 0.214, false)
      add(sen, rbox(0.16, 0.018, 0.008, 0.006), M.dashOff, 0, 0.16, 0.211, false)
      this.dash.visible = false
      add(sen, new T.CylinderGeometry(0.12, 0.12, 0.012, 32), M.metal, 0, 0.256, 0, false)

      /* bearing adapter: pedestal to pump back cover, four cast ribs with open windows between */
      const adL = X.hub - X.pedOut, adX = (X.hub + X.pedOut) / 2
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2
        const rib = add(R, rbox(adL + 0.02, 0.07, 0.17, 0.02), M.cast, adX, AXIS_Y + Math.sin(a) * 0.39, Math.cos(a) * 0.39)
        rib.rotation.x = -(a - Math.PI / 2)
      }
      add(R, cylX(0.48, 0.05, 56), M.cast, X.pedOut + 0.025, AXIS_Y, 0)
      // seal gland on the back cover, with two studs and nuts (seen through the windows)
      add(R, cylX(0.19, 0.08, 40), M.metal, X.hub - 0.04, AXIS_Y, 0)
      for (const s of [-1, 1]) {
        add(R, cylX(0.018, 0.16, 10), M.steel, X.hub - 0.06, AXIS_Y + s * 0.15, 0, false)
        add(R, new T.CylinderGeometry(0.032, 0.032, 0.03, 6).rotateZ(Math.PI / 2), M.steel, X.hub - 0.13, AXIS_Y + s * 0.15, 0, false)
      }

      /* pump: back cover, spiral volute, suction and discharge */
      const pump = new T.Group(); pump.position.set(X.pump, AXIS_Y, 0); R.add(pump)
      const hx = X.hub - X.pump
      add(pump, cylX(0.5, 0.3, 48), M.cast, hx + 0.15, 0, 0) // back cover hub
      add(pump, cylX(0.84, 0.07, 72), M.metal, -0.34, 0, 0) // back cover flange
      this.bolts(pump, 12, 0.77, -0.39, 0, 0, 'x', 0.032)
      // casing: the impeller chamber (a turned body) plus the scroll round it
      const prof = [[0.0, -0.3], [0.6, -0.3], [0.72, -0.27], [0.78, -0.17], [0.8, 0], [0.78, 0.17], [0.72, 0.27], [0.6, 0.3], [0.0, 0.3]].map(([r, y]) => new T.Vector2(r, y))
      add(pump, new T.LatheGeometry(prof, 72).rotateZ(Math.PI / 2), M.shell)
      const sc = scrollGeometry()
      add(pump, sc.geo, M.shell)
      // discharge: rises tangentially from the throat at the back of the scroll
      const dTop = 1.08
      add(pump, new T.CylinderGeometry(sc.throatR * 0.82, sc.throatR, dTop, 48), M.shell, 0, dTop / 2, sc.throatZ)
      add(pump, new T.CylinderGeometry(0.42, 0.42, 0.09, 48), M.metal, 0, dTop + 0.045, sc.throatZ)
      this.bolts(pump, 8, 0.35, 0, dTop + 0.1, sc.throatZ, 'y', 0.04)
      add(pump, new T.CylinderGeometry(0.05, 0.05, 0.05, 6).rotateX(Math.PI / 2), M.steel, 0, 0.55, sc.throatZ + sc.throatR * 0.9, false) // gauge port plug
      // suction: axial, towards +x
      add(pump, cylX(0.34, 0.9, 48), M.shell, 0.75, 0, 0)
      add(pump, cylX(0.5, 0.1, 48), M.metal, 1.2, 0, 0)
      this.bolts(pump, 8, 0.42, 1.26, 0, 0, 'x')
      // casing foot and drain plug
      add(pump, rbox(0.7, AXIS_Y - 0.65, 0.9, 0.03), M.cast, 0, -(AXIS_Y - 0.28) / 2 - 0.35, 0)
      for (const sz of [-0.32, 0.32]) add(pump, new T.CylinderGeometry(0.04, 0.04, 0.05, 6), M.steel, 0.2, -AXIS_Y + 0.38, sz, false)
      add(pump, new T.CylinderGeometry(0.05, 0.05, 0.06, 6).rotateZ(Math.PI / 2), M.steel, 0.36, -0.92, 0.0, false)

      /* fault rings: thin circles that leave the bearing, always facing the viewer like a ping */
      this.ringCentre = new T.Vector3(1.05, AXIS_Y, 0)
      this.rings = []
      for (let i = 0; i < 3; i++) {
        const m = new T.Mesh(new T.RingGeometry(1, 1.014, 128), M.ring.clone())
        m.renderOrder = 2
        R.add(m)
        this.rings.push(m)
      }
      // marker over the bearing for the warning
      const mk = (this.marker = new T.Group())
      const stem = new T.Mesh(new T.BoxGeometry(0.012, 0.7, 0.012), M.mark); stem.position.y = 0.35
      const head = new T.Mesh(new T.SphereGeometry(0.035, 16, 12), M.mark); head.position.y = 0.72
      mk.add(stem, head)
      mk.position.set(1.05, AXIS_Y + 0.72, 0)
      R.add(mk)
      this.markerAnchor = new T.Vector3(1.05, AXIS_Y + 0.72 + 0.72, 0)
    }

    /** angle: shaft angle (rad). sev: 0..1 how strong the fault shows. warn: 0..1. t: clock (s) */
    update(angle, sev, warn, wake, t) {
      this.rotor.rotation.x = angle
      // the dash: steady matt purple once awake. No blinking, no alarm light.
      this.dash.visible = wake > 0.02
      this.M.dashOn.userData.wake(wake)
      // rings leave the bearing at a steady beat; brightness follows the fault
      const cam = this.camera
      cam.updateMatrixWorld()
      const toCam = cam.position.clone().sub(this.ringCentre).normalize()
      const period = 1.2
      this.rings.forEach((m, i) => {
        const ph = ((t / period + i / 3) % 1 + 1) % 1
        const s = 0.52 + ph * 0.75
        m.scale.setScalar(s)
        m.quaternion.copy(cam.quaternion)
        m.position.copy(this.ringCentre).addScaledVector(toCam, 0.55)
        m.material.opacity = Math.max(0, sev) * 0.6 * (1 - ph) * (ph < 0.1 ? ph / 0.1 : 1)
        m.visible = sev > 0.01
      })
      this.M.mark.opacity = warn
      this.marker.visible = warn > 0.01
      const sh = sev * 0.0035
      this.pedestal.position.y = AXIS_Y + Math.sin(t * 2 * Math.PI * 22) * sh
    }

    project(v) {
      this.camera.updateMatrixWorld()
      const p = v.clone().project(this.camera)
      return { x: (p.x * 0.5 + 0.5) * this.stage.w, y: (-p.y * 0.5 + 0.5) * this.stage.h, behind: p.z > 1 }
    }
    setSize(w, h) { this.stage.setSize(w, h) }
    render(t) { this.stage.render(t) }
  }

  root.NSKOPulseScene = PulseScene
})(window)
