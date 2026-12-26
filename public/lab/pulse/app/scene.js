/*
 * NSKO Pulse: the pump set in 3D.
 *
 * Written by NSKO. A close-coupled end-suction pump set on a base plate: motor with
 * cooling fins and terminal box, flexible coupling, bearing pedestal, volute casing,
 * suction and discharge flanges with bolt rings, anchor bolts. White satin shells,
 * dark machined metal, steel fasteners. The NSKO Pulse sensor sits on the bearing
 * pedestal: a white puck with the house visor and one dash, the only purple thing.
 * Generic design, no maker's shape or name. 1 world unit = 0.25 m.
 */
;(function (root) {
  'use strict'
  const T = root.THREE
  const { Stage, C } = root.NSKOStage
  const AXIS_Y = 1.38

  function materials() {
    const M = {}
    M.shell = new T.MeshPhysicalMaterial({ color: C.shell, roughness: 0.38, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.45, sheen: 0.2, sheenRoughness: 0.6 })
    M.metal = new T.MeshStandardMaterial({ color: 0x2a2d32, roughness: 0.36, metalness: 0.9 })
    M.base = new T.MeshStandardMaterial({ color: 0x16181b, roughness: 0.55, metalness: 0.6 })
    M.steel = new T.MeshStandardMaterial({ color: 0x9aa1aa, roughness: 0.26, metalness: 1 })
    M.shaft = new T.MeshStandardMaterial({ color: 0xc4c8ce, roughness: 0.18, metalness: 1 })
    M.rubber = new T.MeshStandardMaterial({ color: 0x0e0f11, roughness: 0.85 })
    M.glass = new T.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.05, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03 })
    M.dashOff = new T.MeshStandardMaterial({ color: 0x23252a, roughness: 0.4, metalness: 0.2 })
    M.dashOn = new T.MeshStandardMaterial({ color: C.purple, emissive: C.purple, emissiveIntensity: 0, roughness: 0.4 })
    M.ring = new T.MeshBasicMaterial({ color: 0xf0f0fa, transparent: true, opacity: 0, toneMapped: false, depthWrite: false, side: T.DoubleSide })
    M.mark = new T.MeshBasicMaterial({ color: 0xf0f0fa, transparent: true, opacity: 0, toneMapped: false, depthWrite: false })
    return M
  }
  const rbox = (w, h, d, r) => new T.RoundedBoxGeometry(w, h, d, 3, Math.max(1e-4, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)))
  const cylX = (r, len, seg = 48) => new T.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2)

  class PulseScene {
    constructor(canvas, opts = {}) {
      this.stage = new Stage(canvas, Object.assign({ fov: 28, key: 2.0, rim: 1.0, reflect: 0.32, shadowSize: 6, env: 0.3, bloom: 0.32, exposure: 1.0, strips: false }, opts))
      this.scene = this.stage.scene
      this.camera = this.stage.camera
      this.M = materials()
      this.root = new T.Group()
      this.scene.add(this.root)
      this.spin = []
      this.build()
    }

    add(parent, geo, mat, x = 0, y = 0, z = 0, cast = true) {
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m
    }

    bolts(parent, n, rad, x, y, z, axis, size = 0.045) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.PI / n
        const g = new T.CylinderGeometry(size, size, size * 0.9, 6)
        let m
        if (axis === 'x') { g.rotateZ(Math.PI / 2); m = this.add(parent, g, this.M.steel, x, y + Math.cos(a) * rad, z + Math.sin(a) * rad, false) }
        else { m = this.add(parent, g, this.M.steel, x + Math.cos(a) * rad, y, z + Math.sin(a) * rad, false) }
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
      // cooling fins round the frame, every one a separate rib
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2
        if (Math.sin(a) < -0.55) continue // none under the feet
        const f = add(mot, rbox(L * 0.86, 0.035, 0.12, 0.012), M.shell, 0, Math.sin(a) * (rad + 0.05), Math.cos(a) * (rad + 0.05))
        f.rotation.x = -a
      }
      // end shields and fan cover
      add(mot, cylX(rad * 0.98, 0.12), M.metal, L / 2 + 0.06, 0, 0)
      add(mot, cylX(rad * 0.98, 0.12), M.metal, -L / 2 - 0.06, 0, 0)
      const cover = add(mot, cylX(rad * 0.94, 0.42, 64), M.metal, -L / 2 - 0.33, 0, 0)
      for (let i = 0; i < 5; i++) add(mot, new T.TorusGeometry(rad * (0.22 + i * 0.15), 0.012, 6, 64).rotateY(Math.PI / 2), M.rubber, -L / 2 - 0.545, 0, 0, false)
      // feet
      for (const x of [-0.8, 0.8]) for (const z of [-0.5, 0.5]) add(mot, rbox(0.42, 0.5, 0.26, 0.03), M.metal, x, -rad - 0.06 + 0.05, z)
      for (const x of [-0.8, 0.8]) for (const z of [-0.5, 0.5]) add(mot, new T.CylinderGeometry(0.05, 0.05, 0.05, 6), M.steel, x, -rad - 0.3, z * 1.25, false)
      // terminal box with lid screws and a cable gland
      add(mot, rbox(0.62, 0.32, 0.52, 0.04), M.shell, 0.15, rad + 0.17, 0)
      add(mot, rbox(0.64, 0.04, 0.54, 0.015), M.metal, 0.15, rad + 0.35, 0)
      for (const sx of [-0.25, 0.25]) for (const sz of [-0.21, 0.21]) add(mot, new T.CylinderGeometry(0.02, 0.02, 0.02, 12), M.steel, 0.15 + sx, rad + 0.38, sz, false)
      add(mot, new T.CylinderGeometry(0.06, 0.07, 0.12, 16).rotateX(Math.PI / 2), M.metal, 0.15, rad + 0.15, 0.31)
      // lifting eye
      add(mot, new T.TorusGeometry(0.09, 0.025, 10, 24), M.steel, -0.6, rad + 0.14, 0)

      /* shaft line: motor shaft, coupling, pump shaft (these turn) */
      const spinG = (this.rotor = new T.Group()); spinG.position.set(0, AXIS_Y, 0); R.add(spinG)
      add(spinG, cylX(0.085, 1.5), M.shaft, -0.12, 0, 0)
      // coupling: two hubs, a rubber spider between, bolts that show it turning
      add(spinG, cylX(0.3, 0.26), M.metal, -0.22, 0, 0)
      add(spinG, cylX(0.27, 0.08), M.rubber, -0.05, 0, 0)
      add(spinG, cylX(0.3, 0.26), M.metal, 0.12, 0, 0)
      this.bolts(spinG, 6, 0.2, -0.36, 0, 0, 'x', 0.035)
      this.bolts(spinG, 6, 0.2, 0.26, 0, 0, 'x', 0.035)
      // a keyway flat on the shaft, so the turn reads close up
      add(spinG, new T.BoxGeometry(0.3, 0.03, 0.04), M.metal, 0.55, 0.075, 0, false)
      add(spinG, cylX(0.085, 0.9), M.shaft, 0.8, 0, 0)

      /* bearing pedestal: where the sensor sits */
      const ped = (this.pedestal = new T.Group()); ped.position.set(1.05, AXIS_Y, 0); R.add(ped)
      add(ped, cylX(0.42, 0.7, 56), M.metal)
      add(ped, cylX(0.46, 0.08, 56), M.metal, -0.39, 0, 0)
      add(ped, cylX(0.46, 0.08, 56), M.metal, 0.39, 0, 0)
      add(ped, cylX(0.14, 0.04), M.rubber, -0.45, 0, 0) // lip seal
      add(ped, rbox(0.7, AXIS_Y - 0.28, 0.62, 0.03), M.metal, 0, -(AXIS_Y - 0.28) / 2 - 0.2, 0)
      add(ped, rbox(0.9, 0.08, 0.9, 0.02), M.metal, 0, -AXIS_Y + 0.32, 0)
      for (const sx of [-0.33, 0.33]) for (const sz of [-0.33, 0.33]) add(ped, new T.CylinderGeometry(0.04, 0.04, 0.05, 6), M.steel, sx, -AXIS_Y + 0.38, sz, false)
      // grease nipple
      add(ped, new T.CylinderGeometry(0.025, 0.025, 0.12, 12), M.steel, -0.2, 0.47, 0.0, false)
      add(ped, new T.SphereGeometry(0.03, 12, 8), M.steel, -0.2, 0.54, 0.0, false)
      // the NSKO Pulse sensor: white puck on a stud, visor facing the viewer
      const sen = (this.sensor = new T.Group()); sen.position.set(0.12, 0.42, 0.0); ped.add(sen)
      add(sen, new T.CylinderGeometry(0.04, 0.04, 0.06, 16), M.steel, 0, 0.02, 0, false)
      const puckGeo = new T.CylinderGeometry(0.2, 0.21, 0.2, 48)
      add(sen, puckGeo, M.shell, 0, 0.15, 0)
      add(sen, new T.CylinderGeometry(0.205, 0.205, 0.012, 48), M.metal, 0, 0.055, 0) // seam
      // visor: black glass band on the front face, one dash
      const visor = add(sen, new T.CylinderGeometry(0.2135, 0.2135, 0.07, 48, 1, true, -0.55, 1.1), M.glass, 0, 0.16, 0, false)
      visor.rotation.y = Math.PI / 2
      const dash = (this.dash = add(sen, rbox(0.16, 0.018, 0.012, 0.006), M.dashOn, 0, 0.16, 0.214, false))
      add(sen, rbox(0.16, 0.018, 0.008, 0.006), M.dashOff, 0, 0.16, 0.211, false)
      dash.visible = false
      add(sen, new T.CylinderGeometry(0.12, 0.12, 0.012, 32), M.metal, 0, 0.256, 0, false)

      /* pump: volute casing, cover, flanges */
      const pump = new T.Group(); pump.position.set(2.55, AXIS_Y, 0); R.add(pump)
      // volute: a lathe profile turned round the shaft axis, plus the scroll lip
      const prof = [[0.0, -0.36], [0.55, -0.36], [0.9, -0.3], [1.02, -0.18], [1.05, 0], [1.02, 0.18], [0.9, 0.3], [0.55, 0.36], [0.0, 0.36]].map(([r, y]) => new T.Vector2(r, y))
      const vol = add(pump, new T.LatheGeometry(prof, 72).rotateZ(Math.PI / 2), M.shell)
      vol.scale.set(1, 1, 1)
      add(pump, cylX(1.06, 0.06, 72), M.metal, -0.39, 0, 0) // casing joint
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        add(pump, new T.CylinderGeometry(0.035, 0.035, 0.08, 6).rotateZ(Math.PI / 2), M.steel, -0.43, Math.cos(a) * 0.98, Math.sin(a) * 0.98, false)
      }
      add(pump, cylX(0.5, 0.3, 48), M.metal, -0.55, 0, 0) // back cover hub
      // suction: along +x
      add(pump, cylX(0.34, 0.9, 48), M.shell, 0.75, 0, 0)
      add(pump, cylX(0.5, 0.1, 48), M.metal, 1.2, 0, 0)
      this.bolts(pump, 8, 0.42, 1.26, 0, 0, 'x')
      // discharge: straight up from the top of the scroll
      add(pump, new T.CylinderGeometry(0.28, 0.32, 1.4, 48), M.shell, 0.05, 1.45, 0)
      add(pump, new T.CylinderGeometry(0.44, 0.44, 0.1, 48), M.metal, 0.05, 2.18, 0)
      this.bolts(pump, 8, 0.37, 0.05, 2.25, 0, 'y')
      // casing foot
      add(pump, rbox(0.7, AXIS_Y - 0.65, 0.9, 0.03), M.metal, 0, -(AXIS_Y - 0.28) / 2 - 0.35, 0)
      for (const sz of [-0.32, 0.32]) add(pump, new T.CylinderGeometry(0.04, 0.04, 0.05, 6), M.steel, 0.2, -AXIS_Y + 0.38, sz, false)
      // drain plug
      add(pump, new T.CylinderGeometry(0.05, 0.05, 0.06, 6).rotateZ(Math.PI / 2), M.steel, 0.36, -0.92, 0.0, false)

      /* fault rings: thin white rings that leave the bearing as the fault grows */
      this.rings = []
      for (let i = 0; i < 3; i++) {
        const m = new T.Mesh(new T.RingGeometry(0.5, 0.51, 96), M.ring.clone())
        m.rotation.y = Math.PI / 2
        m.position.set(1.05, AXIS_Y, 0)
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
      this.dash.visible = wake > 0.02
      const pulse = warn > 0 ? 0.55 + 0.45 * Math.cos(t * Math.PI * 2 * 0.9) : 1
      this.M.dashOn.emissiveIntensity = 2.5 * wake * (warn > 0 ? 0.5 + 0.7 * pulse * warn + 0.5 * (1 - warn) : 1)
      // rings leave the bearing at a steady beat; brightness follows the fault
      const period = 0.9
      this.rings.forEach((m, i) => {
        const ph = ((t / period + i / 3) % 1 + 1) % 1
        const s = 1 + ph * 1.6
        m.scale.set(s, s, s)
        m.material.opacity = Math.max(0, sev) * 0.55 * (1 - ph) * (ph < 0.08 ? ph / 0.08 : 1)
        m.visible = sev > 0.01
      })
      this.M.mark.opacity = warn
      this.marker.visible = warn > 0.01
      // the tiniest shake of the pedestal once the fault is strong (sub-millimetre at this scale)
      const sh = sev * 0.0035
      this.pedestal.position.y = AXIS_Y + Math.sin(t * 2 * Math.PI * 22) * sh
    }

    project(v) {
      const p = v.clone().project(this.camera)
      return { x: (p.x * 0.5 + 0.5) * this.stage.w, y: (-p.y * 0.5 + 0.5) * this.stage.h, behind: p.z > 1 }
    }
    setSize(w, h) { this.stage.setSize(w, h) }
    render(t) { this.stage.render(t) }
  }

  root.NSKOPulseScene = PulseScene
})(window)
