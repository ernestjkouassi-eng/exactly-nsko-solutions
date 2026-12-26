/*
 * NSKO Robotics: our own robot dog, designed and modelled in code by NSKO.
 * Rounded white satin body, a separate head carrying the black glass visor
 * with the one purple dash, black hip actuators, white shells on the upper
 * legs, slim black lower legs. Panel splits, screws, vents and a sensor puck
 * up close. Procedural trot with two-link leg IK.
 * Units are metres. +x is forward in the dog's own frame.
 */
;(function (root) {
  'use strict'
  const T = root.THREE
  const PURPLE = new T.Color(0x7b3ff0), DASH_OFF = new T.Color(0x1d1f23)

  const rbox = (w, h, d, r, s = 4) => new T.RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3))
  const cyl = (r, h, s = 32) => new T.CylinderGeometry(r, r, h, s)
  function M(geo, mat, x = 0, y = 0, z = 0, cast = true) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; return m }
  // a disc whose axis is the dog's z axis (sideways)
  function sideDisc(r, h, mat, x, y, z, s = 40) { const m = M(cyl(r, h, s), mat, x, y, z); m.rotation.x = Math.PI / 2; return m }
  function noiseTex() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128
    const x = cv.getContext('2d'), img = x.createImageData(128, 128)
    let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 128 * 128; i++) { const v = 140 + (r() - 0.5) * 30; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255 }
    x.putImageData(img, 0, 0)
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(4, 4); return t
  }

  const L1 = 0.215, L2 = 0.225 // thigh, shin
  const HIP_Y = 0.36 // standing hip height

  class Dog {
    constructor() {
      const nt = noiseTex()
      const mat = (this.mat = {
        shell: new T.MeshPhysicalMaterial({ color: 0xe9eaec, roughness: 0.4, roughnessMap: nt, clearcoat: 0.25, clearcoatRoughness: 0.4, sheen: 0.2, sheenRoughness: 0.6 }),
        glass: new T.MeshPhysicalMaterial({ color: 0x040406, roughness: 0.06, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03 }),
        black: new T.MeshPhysicalMaterial({ color: 0x101113, roughness: 0.45, roughnessMap: nt, clearcoat: 0.3, clearcoatRoughness: 0.5 }),
        metal: new T.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.34, metalness: 0.9 }),
        steel: new T.MeshStandardMaterial({ color: 0x9aa1aa, roughness: 0.28, metalness: 1 }),
        seam: new T.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.8 }),
        rubber: new T.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.92 }),
        ring: new T.MeshStandardMaterial({ color: 0x000000, emissive: 0xe6e8f0, emissiveIntensity: 0.25, roughness: 0.6 }),
        // the one purple: matt brand colour, lit when the robot wakes, no glow
        dash: new T.MeshBasicMaterial({ color: DASH_OFF.clone(), toneMapped: false }),
      })
      const g = (this.group = new T.Group())
      const body = (this.body = new T.Group()); g.add(body)
      body.position.y = HIP_Y

      /* body: a long rounded shell, split into panels */
      const R = 0.105, SY = 0.9, SZ = 1.15, BY = 0.03
      const shell = M(new T.CapsuleGeometry(R, 0.4, 12, 40), mat.shell, 0, BY, 0)
      shell.rotation.z = Math.PI / 2; shell.scale.set(SY, 1, SZ) // capsule axis -> x; scale (local x->world y)
      body.add(shell)
      for (const x of [-0.13, 0.12]) { const s = M(new T.TorusGeometry(R + 0.0015, 0.0028, 6, 64), mat.seam, x, BY, 0, false); s.rotation.y = Math.PI / 2; s.scale.set(SZ, SY, 1); body.add(s) }
      // dark underbody tray and belly pan
      body.add(M(rbox(0.48, 0.06, 0.19, 0.025), mat.black, 0, BY - 0.07, 0))
      body.add(M(rbox(0.36, 0.012, 0.14, 0.005), mat.metal, 0, BY - 0.103, 0))
      // side vents behind the front hips, rear service port
      for (const s of [-1, 1]) {
        for (let i = 0; i < 6; i++) body.add(M(rbox(0.05, 0.006, 0.004, 0.002), mat.seam, -0.03, BY - 0.012 + i * 0.012, s * (R * SZ - 0.004), false))
        for (const x of [-0.17, 0.08]) { const sc = M(cyl(0.0045, 0.004, 10), mat.steel, x, BY + 0.045, s * (R * SZ - 0.012), false); sc.rotation.x = Math.PI / 2; body.add(sc) }
      }
      const port = M(cyl(0.022, 0.01, 24), mat.metal, -0.31, BY, 0, false); port.rotation.z = Math.PI / 2; body.add(port)
      // top: sensor puck with a white light ring, and two carry rails
      const puck = (this.puck = new T.Group()); puck.position.set(0.1, BY + R * SY - 0.004, 0); body.add(puck)
      puck.add(M(cyl(0.05, 0.012, 48), mat.metal, 0, 0.006, 0))
      puck.add(M(cyl(0.043, 0.026, 48), mat.glass, 0, 0.025, 0))
      puck.add(M(cyl(0.0435, 0.006, 48), mat.ring, 0, 0.028, 0, false))
      puck.add(M(cyl(0.045, 0.008, 48), mat.steel, 0, 0.042, 0))
      for (const s of [-1, 1]) {
        body.add(M(rbox(0.2, 0.012, 0.012, 0.005), mat.metal, -0.14, BY + R * SY + 0.012, s * 0.05))
        for (const x of [-0.22, -0.06]) body.add(M(cyl(0.006, 0.02, 10), mat.metal, x, BY + R * SY + 0.002, s * 0.05, false))
      }

      /* head: its own part on a dark neck, carrying the visor */
      const head = (this.head = new T.Group()); head.position.set(0.335, 0.05, 0); body.add(head)
      const neck = M(cyl(0.062, 0.05, 40), mat.metal, -0.03, -0.005, 0); neck.rotation.z = Math.PI / 2; head.add(neck)
      head.add(M(rbox(0.15, 0.135, 0.185, 0.06, 6), mat.shell, 0.03, 0, 0))
      head.add(M(rbox(0.152, 0.004, 0.187, 0.002), mat.seam, 0.03, -0.035, 0, false))
      head.add(M(rbox(0.024, 0.09, 0.168, 0.03, 6), mat.seam, 0.098, 0.008, 0, false)) // visor gasket
      head.add(M(rbox(0.03, 0.084, 0.162, 0.03, 6), mat.glass, 0.103, 0.008, 0))
      this.dash = M(new T.BoxGeometry(0.004, 0.011, 0.05), mat.dash, 0.1195, 0.018, 0.028, false)
      head.add(this.dash)
      for (const s of [-1, 1]) {
        const sc = M(cyl(0.005, 0.004, 10), mat.steel, 0.0, 0.02, s * 0.0935, false); sc.rotation.x = Math.PI / 2; head.add(sc)
        head.add(M(cyl(0.007, 0.006, 16), mat.steel, 0.07, -0.05, s * 0.07, false).rotateZ(Math.PI / 2))
      }

      /* legs: hip actuator, white thigh shell, knee, black shin, foot */
      this.legs = []
      const hipX = 0.215, hipZ = 0.128
      const thighGeo = new T.CapsuleGeometry(0.031, L1 - 0.05, 8, 24), shinGeo = new T.CapsuleGeometry(0.0155, L2 - 0.03, 6, 16)
      for (const [name, sx, sz] of [['FL', 1, 1], ['FR', 1, -1], ['RL', -1, 1], ['RR', -1, -1]]) {
        const hip = new T.Group(); hip.position.set(sx * hipX, -0.015, sz * hipZ); body.add(hip)
        hip.add(sideDisc(0.062, 0.05, mat.black, 0, 0, 0, 48))
        const rim = M(new T.TorusGeometry(0.058, 0.004, 8, 48), mat.steel, 0, 0, sz * 0.026, false); hip.add(rim)
        hip.add(sideDisc(0.026, 0.054, mat.metal, 0, 0, 0, 32))
        for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; hip.add(sideDisc(0.0045, 0.056, mat.steel, Math.cos(a) * 0.042, Math.sin(a) * 0.042, 0, 8)) }
        const thighPivot = new T.Group(); thighPivot.position.z = sz * 0.05; hip.add(thighPivot)
        thighPivot.add(sideDisc(0.04, 0.03, mat.black, 0, 0, 0, 32))
        const thigh = M(thighGeo, mat.shell, 0, -L1 / 2, 0); thigh.scale.set(1.1, 1, 0.85); thighPivot.add(thigh)
        thighPivot.add(M(new T.TorusGeometry(0.0315, 0.0022, 6, 32), mat.seam, 0, -0.06, 0, false).rotateX(Math.PI / 2))
        const knee = new T.Group(); knee.position.y = -L1; thighPivot.add(knee)
        knee.add(sideDisc(0.027, 0.046, mat.black, 0, 0, 0, 28))
        knee.add(sideDisc(0.012, 0.05, mat.steel, 0, 0, 0, 16))
        knee.add(M(shinGeo, mat.black, 0, -L2 / 2, 0))
        knee.add(M(cyl(0.018, 0.012, 20), mat.metal, 0, -L2 + 0.03, 0, false))
        knee.add(M(new T.SphereGeometry(0.022, 20, 14), mat.rubber, 0, -L2, 0))
        this.legs.push({ name, sx, sz, hip, thighPivot, knee, phase: (name === 'FL' || name === 'RR') ? 0 : 0.5 })
      }
      this.speed = 0 // m/s
      this.turn = 0 // rad/s
      this.gait = 0 // phase 0..1
      this.wake = 0
      this.setPose(0)
    }

    /** two-link IK in the leg plane: target foot (x forward, y down from hip) */
    _ik(leg, fx, fy) {
      const d = Math.min(L1 + L2 - 1e-3, Math.hypot(fx, fy))
      const a = Math.atan2(fx, fy) // angle from straight down, forward positive
      const cosK = (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2)
      const knee = Math.PI - Math.acos(Math.max(-1, Math.min(1, cosK)))
      const cosH = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)
      const hipOff = Math.acos(Math.max(-1, Math.min(1, cosH)))
      // knees point backwards: thigh swings forward of the foot line, shin back
      leg.thighPivot.rotation.z = a - hipOff
      leg.knee.rotation.z = knee
    }

    setPose(dt) {
      const v = this.speed, w = this.turn
      const moving = Math.abs(v) > 0.02 || Math.abs(w) > 0.05
      const freq = moving ? 1.6 + Math.abs(v) * 1.2 + Math.abs(w) * 0.3 : 0
      this.gait = (this.gait + freq * dt) % 1
      this.amp = (this.amp || 0) + ((moving ? 1 : 0) - (this.amp || 0)) * Math.min(1, dt * 6)
      const stride = Math.min(0.16, Math.abs(v) * 0.22 + Math.abs(w) * 0.04) * this.amp
      for (const leg of this.legs) {
        const p = (this.gait + leg.phase) % 1
        // stance 0..0.5 foot moves back, swing 0.5..1 foot lifts and returns
        let fx, lift
        if (p < 0.5) { fx = stride * (0.5 - p * 2); lift = 0 } else { const q = (p - 0.5) * 2; fx = stride * (-0.5 + q); lift = Math.sin(q * Math.PI) * 0.06 * this.amp }
        const dir = v >= 0 ? 1 : -1
        this._ik(leg, fx * dir + 0.01 * leg.sx, HIP_Y - 0.02 - lift - 0.022)
      }
      // body bob and sway; the head looks a little into turns
      const bob = Math.sin(this.gait * Math.PI * 4) * 0.008 * this.amp
      this.body.position.y = HIP_Y + bob
      this.body.rotation.z = -Math.min(0.06, v * 0.04) * this.amp
      this.body.rotation.x = -w * 0.03
      this.head.rotation.y = Math.max(-0.35, Math.min(0.35, w * 0.12))
      this.dash.material.color.copy(DASH_OFF).lerp(PURPLE, Math.max(0, Math.min(1, this.wake)))
      this.mat.ring.emissiveIntensity = 0.2 + this.wake * 0.5
      this.puck.rotation.y += dt * (0.6 + this.wake * 2.4)
    }
  }

  root.NSKODog = Dog
})(typeof globalThis !== 'undefined' ? globalThis : window)
