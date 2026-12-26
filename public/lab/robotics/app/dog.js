/*
 * NSKO Robotics: our own robot dog, modelled in code for this demo.
 * White satin body, black glass visor with one dash, black legs, a steel
 * sensor puck on top. Procedural trot with two-link leg IK.
 * Units are metres. +x is forward in the dog's own frame.
 */
;(function (root) {
  'use strict'
  const T = root.THREE
  const PURPLE = 0x7b3ff0

  const rbox = (w, h, d, r) => new T.RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3))
  const cyl = (r, h, s = 32) => new T.CylinderGeometry(r, r, h, s)
  function M(geo, mat, x = 0, y = 0, z = 0) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m }

  const L1 = 0.215, L2 = 0.225 // thigh, shin
  const HIP_Y = 0.36 // standing hip height

  class Dog {
    constructor() {
      const mat = (this.mat = {
        shell: new T.MeshPhysicalMaterial({ color: 0xe9eaec, roughness: 0.34, clearcoat: 0.45, clearcoatRoughness: 0.35, sheen: 0.25, sheenRoughness: 0.5 }),
        glass: new T.MeshPhysicalMaterial({ color: 0x040406, roughness: 0.05, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.02 }),
        black: new T.MeshPhysicalMaterial({ color: 0x0e0f11, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.5 }),
        metal: new T.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.3, metalness: 0.92 }),
        steel: new T.MeshStandardMaterial({ color: 0x8c95a0, roughness: 0.25, metalness: 1 }),
        seam: new T.MeshStandardMaterial({ color: 0x141518, roughness: 0.7 }),
        rubber: new T.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.92 }),
        dash: new T.MeshStandardMaterial({ color: 0x24262b, emissive: PURPLE, emissiveIntensity: 0, roughness: 0.4 }),
      })
      const g = (this.group = new T.Group())
      const body = (this.body = new T.Group()); g.add(body)
      body.position.y = HIP_Y
      // main shell: two halves with a dark seam between
      body.add(M(rbox(0.6, 0.11, 0.25, 0.05), mat.shell, 0, 0.055, 0))
      body.add(M(rbox(0.6, 0.1, 0.24, 0.045), mat.shell, 0, -0.045, 0))
      body.add(M(rbox(0.604, 0.008, 0.246, 0.004), mat.seam, 0, 0.0, 0))
      // belly pan in dark metal
      body.add(M(rbox(0.44, 0.03, 0.18, 0.012), mat.metal, 0, -0.1, 0))
      // head: black glass visor wrapping the front
      const head = (this.head = new T.Group()); head.position.set(0.31, 0.02, 0); body.add(head)
      head.add(M(rbox(0.1, 0.16, 0.24, 0.06), mat.shell, -0.02, 0, 0))
      head.add(M(rbox(0.07, 0.12, 0.215, 0.05), mat.glass, 0.025, 0.005, 0))
      this.dash = M(new T.BoxGeometry(0.006, 0.012, 0.06), mat.dash, 0.061, 0.022, 0)
      head.add(this.dash)
      // side sensors on the visor rim
      for (const s of [-1, 1]) head.add(M(cyl(0.008, 0.006, 16), mat.steel, 0.03, -0.035, s * 0.1))
      // top: sensor puck and handle rails
      const puck = (this.puck = new T.Group()); puck.position.set(0.08, 0.115, 0); body.add(puck)
      puck.add(M(cyl(0.045, 0.012, 40), mat.metal, 0, 0.006, 0))
      puck.add(M(cyl(0.04, 0.03, 40), mat.glass, 0, 0.027, 0))
      puck.add(M(cyl(0.042, 0.008, 40), mat.steel, 0, 0.046, 0))
      for (const s of [-1, 1]) body.add(M(rbox(0.3, 0.014, 0.014, 0.006), mat.metal, -0.1, 0.116, s * 0.07))
      // rear panel with vents and screws
      for (let i = 0; i < 5; i++) body.add(M(new T.BoxGeometry(0.004, 0.008, 0.12), mat.seam, -0.301, -0.04 + i * 0.018, 0))
      for (const [y, z] of [[0.07, 0.09], [0.07, -0.09], [-0.07, 0.09], [-0.07, -0.09]]) { const s = M(cyl(0.006, 0.004, 10), mat.steel, -0.302, y, z); s.rotation.z = Math.PI / 2; body.add(s) }
      // side screws
      for (const s of [-1, 1]) for (const x of [-0.2, 0.2]) { const sc = M(cyl(0.005, 0.004, 10), mat.steel, x, 0.07, s * 0.1255); sc.rotation.x = Math.PI / 2; body.add(sc) }

      // legs: hip actuator, thigh, knee, shin, foot
      this.legs = []
      const hipX = 0.215, hipZ = 0.135
      for (const [name, sx, sz] of [['FL', 1, 1], ['FR', 1, -1], ['RL', -1, 1], ['RR', -1, -1]]) {
        const hip = new T.Group(); hip.position.set(sx * hipX, -0.02, sz * hipZ); body.add(hip)
        const act = M(cyl(0.055, 0.06, 40), mat.black, 0, 0, sz * 0.0); act.rotation.x = Math.PI / 2; hip.add(act)
        const cap = M(cyl(0.035, 0.064, 32), mat.metal, 0, 0, 0); cap.rotation.x = Math.PI / 2; hip.add(cap)
        const thighPivot = new T.Group(); thighPivot.position.z = sz * 0.045; hip.add(thighPivot)
        const thigh = M(rbox(0.06, L1 + 0.04, 0.045, 0.022), mat.black, 0, -L1 / 2, 0); thighPivot.add(thigh)
        const cover = M(rbox(0.045, L1 * 0.62, 0.01, 0.005), mat.shell, 0, -L1 * 0.42, sz * 0.026); thighPivot.add(cover)
        const knee = new T.Group(); knee.position.y = -L1; thighPivot.add(knee)
        const kj = M(cyl(0.03, 0.05, 28), mat.metal); kj.rotation.x = Math.PI / 2; knee.add(kj)
        const shin = M(rbox(0.032, L2, 0.032, 0.014), mat.black, 0, -L2 / 2, 0); knee.add(shin)
        const foot = M(new T.SphereGeometry(0.024, 20, 14), mat.rubber, 0, -L2, 0); knee.add(foot)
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
        if (p < 0.5) { fx = stride * (0.5 - p * 2) ; lift = 0 } else { const q = (p - 0.5) * 2; fx = stride * (-0.5 + q); lift = Math.sin(q * Math.PI) * 0.06 * this.amp }
        // turning in place: feet sweep sideways, approximated with a forward/back pattern by side
        const dir = v >= 0 ? 1 : -1
        const tx = fx * dir + (w ? leg.sz * Math.sign(w) * 0 : 0)
        this._ik(leg, tx + 0.01 * leg.sx, HIP_Y - 0.02 - lift - 0.024)
      }
      // body bob and sway
      const bob = Math.sin(this.gait * Math.PI * 4) * 0.008 * this.amp
      this.body.position.y = HIP_Y + bob
      this.body.rotation.z = -Math.min(0.06, v * 0.04) * this.amp // slight nose down when walking
      this.body.rotation.x = -w * 0.03
      this.dash.material.emissiveIntensity = this.wake * 3.2
      this.dash.material.color.setHex(this.wake > 0.02 ? PURPLE : 0x24262b)
      this.puck.rotation.y += dt * (0.6 + this.wake * 2.4)
    }
  }

  root.NSKODog = Dog
})(typeof globalThis !== 'undefined' ? globalThis : window)
