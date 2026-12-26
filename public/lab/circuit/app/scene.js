/*
 * NSKO Circuit: the board in 3D.
 *
 * Written by NSKO. Builds the sample board from data/run.js (our own design):
 * matte black solder mask with raised copper under it, exposed metal pads and vias,
 * white silkscreen, real part bodies (epoxy packages with gull-wing leads, ceramic
 * capacitors with metal end caps, a metal-can crystal, a shielded inductor).
 * The microcontroller carries the house visor: black glass with one dash that lights
 * when the board wakes. It is the only purple thing. Markers are white.
 * 1 world unit = 10 mm.
 */
;(function (root) {
  'use strict'
  const T = root.THREE
  const { Stage, C } = root.NSKOStage
  const U = 0.1 // mm -> world

  function materials() {
    const M = {}
    M.mask = new T.MeshPhysicalMaterial({ color: 0x08090b, roughness: 0.66, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.4 })
    M.copper = new T.MeshPhysicalMaterial({ color: 0x121317, roughness: 0.5, metalness: 0.15, clearcoat: 0.4, clearcoatRoughness: 0.3 })
    M.edge = new T.MeshStandardMaterial({ color: 0x24262a, roughness: 0.8 })
    M.pad = new T.MeshStandardMaterial({ color: 0xc9ccd2, roughness: 0.28, metalness: 1 })
    M.hole = new T.MeshBasicMaterial({ color: 0x030304 })
    M.epoxy = new T.MeshStandardMaterial({ color: 0x111215, roughness: 0.72, metalness: 0 })
    M.lead = new T.MeshStandardMaterial({ color: 0xb7bbc2, roughness: 0.3, metalness: 1 })
    M.ceramic = new T.MeshPhysicalMaterial({ color: C.shell, roughness: 0.45, metalness: 0, sheen: 0.2 })
    M.endcap = new T.MeshStandardMaterial({ color: 0xc3c7cd, roughness: 0.26, metalness: 1 })
    M.resBody = new T.MeshStandardMaterial({ color: 0x0f1012, roughness: 0.6 })
    M.can = new T.MeshStandardMaterial({ color: 0xa9aeb6, roughness: 0.22, metalness: 1 })
    M.ind = new T.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.5, metalness: 0.6 })
    M.plastic = new T.MeshStandardMaterial({ color: 0x141518, roughness: 0.55 })
    M.glass = new T.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.05, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03 })
    M.dashOff = new T.MeshStandardMaterial({ color: 0x23252a, roughness: 0.4, metalness: 0.2 })
    M.dashOn = new T.MeshStandardMaterial({ color: C.purple, emissive: C.purple, emissiveIntensity: 0, roughness: 0.4 })
    M.led = new T.MeshPhysicalMaterial({ color: 0xf4f5f8, roughness: 0.15, transmission: 0.3, thickness: 0.1, emissive: 0xffffff, emissiveIntensity: 0 })
    M.mark = new T.MeshBasicMaterial({ color: 0xf0f0fa, transparent: true, opacity: 0, toneMapped: false, depthWrite: false })
    M.scan = new T.MeshBasicMaterial({ color: 0xf0f0fa, transparent: true, opacity: 0, toneMapped: false, depthWrite: false, blending: T.AdditiveBlending })
    return M
  }

  const rbox = (w, h, d, r) => new T.RoundedBoxGeometry(w, h, d, 2, Math.max(1e-4, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)))

  /** silkscreen texture: outlines, references, title. Our own text only. */
  function silkTexture(B, px) {
    const W = Math.round(B.board.w * px), H = Math.round(B.board.h * px)
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H
    const g = cv.getContext('2d')
    g.clearRect(0, 0, W, H)
    g.strokeStyle = g.fillStyle = 'rgba(236,238,242,0.92)'
    g.lineWidth = 0.15 * px
    g.textAlign = 'center'; g.textBaseline = 'middle'
    for (const p of B.parts) {
      const rot = (p.rot || 0) % 180 === 90
      const w = (rot ? p.h : p.w) + 0.9, h = (rot ? p.w : p.h) + 0.9
      const x = (p.x - w / 2) * px, y = (p.y - h / 2) * px
      // corner brackets, like real silkscreen
      const c = Math.min(w, h) * 0.28 * px
      g.beginPath()
      for (const [sx, sy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const cx = x + sx * w * px, cy = y + sy * h * px
        g.moveTo(cx + (sx ? -c : c), cy); g.lineTo(cx, cy); g.lineTo(cx, cy + (sy ? -c : c))
      }
      g.stroke()
      if (p.kind === 'ic') { g.beginPath(); g.arc(x - 0.35 * px, y - 0.1 * px, 0.18 * px, 0, Math.PI * 2); g.fill() }
      const fs = (p.w > 2.4 || p.h > 2.4 ? 0.95 : 0.72) * px
      g.font = `500 ${fs}px Inter, sans-serif`
      const ly = p.y - h / 2 - 0.75
      g.fillText(p.ref, p.x * px, (ly < 0.8 ? p.y + h / 2 + 0.75 : ly) * px)
    }
    g.font = `600 ${0.9 * px}px D-DIN, Inter, sans-serif`
    g.textAlign = 'left'
    g.fillText('N S K O   S A M P L E   S E N S O R', 4.2 * px, 28.2 * px)
    g.font = `400 ${0.62 * px}px Inter, sans-serif`
    g.fillText('Simulated design  rev A', 4.2 * px, 26.9 * px)
    g.textAlign = 'right'
    g.fillText('+12V', 6.4 * px, 13.0 * px)
    const tex = new T.CanvasTexture(cv)
    tex.colorSpace = T.SRGBColorSpace
    tex.anisotropy = 8
    return tex
  }

  class CircuitScene {
    constructor(canvas, B, opts = {}) {
      this.B = B
      this.stage = new Stage(canvas, Object.assign({ fov: 26, key: 1.7, rim: 1.0, reflect: 0.45, shadowSize: 5, env: 0.26, bloom: 0.3, exposure: 1.0 }, opts))
      this.scene = this.stage.scene
      this.camera = this.stage.camera
      this.M = materials()
      this.root = new T.Group()
      this.scene.add(this.root)
      this.W = B.board.w; this.H = B.board.h
      this.top = B.board.thick * U
      this.parts = {}
      this.build()
      this.markers = []
      this.wake = 0
    }

    wx(mx) { return (mx - this.W / 2) * U }
    wz(my) { return (my - this.H / 2) * U }

    build() {
      const B = this.B, M = this.M, top = this.top, W = this.W, H = this.H
      // board
      // box faces: +x, -x, +y (top), -y, +z, -z
      const board = new T.Mesh(new T.BoxGeometry(W * U, top, H * U), [M.edge, M.edge, M.mask, M.mask, M.edge, M.edge])
      board.position.y = top / 2
      board.castShadow = true; board.receiveShadow = true
      this.root.add(board)
      // raised copper under the mask: tracks as thin boxes
      const cu = 0.0035
      const segGeo = []
      for (const t of B.tracks) {
        for (let i = 0; i < t.pts.length - 1; i++) {
          const [x1, y1] = t.pts[i], [x2, y2] = t.pts[i + 1]
          const len = Math.hypot(x2 - x1, y2 - y1)
          if (len < 1e-6) continue
          const g = new T.BoxGeometry(len * U + t.w * U, cu, t.w * U)
          g.rotateY(-Math.atan2(y2 - y1, x2 - x1))
          g.translate(this.wx((x1 + x2) / 2), top + cu / 2, this.wz((y1 + y2) / 2))
          segGeo.push(g)
        }
      }
      const tracks = new T.Mesh(T.BufferGeometryUtils.mergeGeometries(segGeo), M.copper)
      tracks.receiveShadow = true
      this.root.add(tracks)
      // silkscreen
      const silk = new T.Mesh(new T.PlaneGeometry(W * U, H * U), new T.MeshStandardMaterial({ map: silkTexture(B, 80), transparent: true, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))
      silk.rotation.x = -Math.PI / 2
      silk.position.y = top + cu + 0.0005
      silk.receiveShadow = true
      this.root.add(silk)
      // pads
      const padGeo = []
      for (const p of B.parts) {
        const a = ((p.rot || 0) * Math.PI) / 180
        for (const pd of p.pads) {
          const rx = pd.x * Math.cos(a) + pd.y * Math.sin(a)
          const ry = -pd.x * Math.sin(a) + pd.y * Math.cos(a)
          let g
          if (p.kind === 'header') g = new T.CylinderGeometry(pd.w * U / 2, pd.w * U / 2, 0.004, 24)
          else { g = rbox(pd.w * U, 0.004, pd.h * U, 0.0015); g.rotateY(a) }
          g.translate(this.wx(p.x + rx), top + 0.002, this.wz(p.y + ry))
          padGeo.push(g.index ? g.toNonIndexed() : g)
        }
      }
      this.root.add(new T.Mesh(T.BufferGeometryUtils.mergeGeometries(padGeo), M.pad))
      // vias: plated ring and a dark hole
      for (const v of B.vias) {
        const ring = new T.Mesh(new T.RingGeometry(0.015, 0.03, 24), M.pad)
        ring.rotation.x = -Math.PI / 2
        ring.position.set(this.wx(v.x), top + cu + 0.0008, this.wz(v.y))
        const hole = new T.Mesh(new T.CircleGeometry(0.015, 20), M.hole)
        hole.rotation.x = -Math.PI / 2
        hole.position.copy(ring.position); hole.position.y += 0.0002
        this.root.add(ring, hole)
      }
      for (const p of B.parts) this.addPart(p)
      // the scan line
      this.scan = new T.Mesh(new T.PlaneGeometry(0.02, H * U * 1.06), M.scan)
      this.scan.rotation.x = -Math.PI / 2
      this.scan.position.y = top + 0.03
      this.root.add(this.scan)
    }

    addPart(p) {
      const M = this.M, top = this.top
      const g = new T.Group()
      const w = p.w * U, d = p.h * U, h = p.z * U
      const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m }
      if (p.kind === 'ic') {
        add(rbox(w, h, d, 0.004), M.epoxy, 0, h / 2 + 0.002, 0)
        // leads: gull-wing on the leaded packages, flush lands on the leadless ones
        const leaded = p.ref === 'U1'
        for (const pd of p.pads) {
          const side = Math.sign(pd.x)
          const L = leaded ? 0.05 : 0.02
          const lead = add(new T.BoxGeometry(L, leaded ? 0.012 : 0.006, Math.min(pd.h, 0.4) * U), M.lead,
            side * (w / 2 + L / 2 - (leaded ? 0.0 : 0.012)), leaded ? 0.008 : 0.003, pd.y * U)
          lead.castShadow = false
        }
        if (p.ref === 'U2') {
          // the house visor: black glass with one dash
          add(rbox(w * 0.62, 0.006, d * 0.2, 0.006), M.glass, 0, h + 0.004, 0)
          this.dash = add(rbox(w * 0.36, 0.004, d * 0.045, 0.002), M.dashOn, 0, h + 0.0075, 0)
          this.dashBase = add(rbox(w * 0.36, 0.003, d * 0.045, 0.002), M.dashOff, 0, h + 0.006, 0)
        } else {
          add(new T.CircleGeometry(0.012, 20), M.dashOff, -w / 2 + 0.03, h + 0.0021, -d / 2 + 0.03).rotation.x = -Math.PI / 2
        }
      } else if (p.kind === 'cap' || p.kind === 'res') {
        const cap = w * 0.22
        add(rbox(w - 2 * cap + 0.002, h, d * 0.96, 0.002), p.kind === 'cap' ? M.ceramic : M.resBody, 0, h / 2, 0)
        for (const s of [-1, 1]) add(rbox(cap, h * 1.02, d, 0.003), M.endcap, s * (w / 2 - cap / 2), h / 2, 0)
      } else if (p.kind === 'led') {
        add(rbox(w * 0.98, h * 0.5, d, 0.002), M.ceramic, 0, h * 0.25, 0)
        this.led = add(rbox(w * 0.7, h * 0.5, d * 0.8, 0.004), M.led, 0, h * 0.72, 0)
        for (const s of [-1, 1]) add(new T.BoxGeometry(w * 0.16, h * 0.3, d * 1.01), M.endcap, s * (w / 2 - w * 0.08), h * 0.15, 0)
      } else if (p.kind === 'crystal') {
        add(rbox(w, h * 0.35, d, 0.004), M.epoxy, 0, h * 0.175, 0)
        add(rbox(w * 0.9, h * 0.66, d * 0.88, 0.01), M.can, 0, h * 0.35 + h * 0.33, 0)
      } else if (p.kind === 'inductor') {
        add(rbox(w, h * 0.92, d, 0.02), M.ind, 0, h * 0.46, 0)
        add(new T.CylinderGeometry(w * 0.36, w * 0.36, 0.002, 40), M.epoxy, 0, h * 0.92 + 0.001, 0)
        for (const s of [-1, 1]) add(new T.BoxGeometry(0.03, h * 0.5, d * 0.7), M.endcap, s * (w / 2 + 0.004), h * 0.25, 0)
      } else if (p.kind === 'header') {
        add(rbox(w, 0.25, d, 0.01), M.plastic, 0, 0.125, 0)
        for (const pd of p.pads) {
          add(new T.BoxGeometry(0.064, 0.85, 0.064), M.lead, 0, 0.42, pd.y * U)
        }
      }
      g.position.set(this.wx(p.x), top, this.wz(p.y))
      g.rotation.y = ((p.rot || 0) * Math.PI) / 180
      this.root.add(g)
      this.parts[p.ref] = { group: g, p }
    }

    /** box (world) around a list of refs; '@corner' means the board's top-left corner */
    boundsOf(refs) {
      const b = new T.Box3()
      for (const r of refs) {
        if (r === '@corner') { b.expandByPoint(new T.Vector3(this.wx(1), this.top, this.wz(1))); b.expandByPoint(new T.Vector3(this.wx(5), this.top, this.wz(5))); continue }
        const it = this.parts[r]; if (!it) continue
        const p = it.p, rot = (p.rot || 0) % 180 === 90
        const w = (rot ? p.h : p.w) / 2 + 0.4, h = (rot ? p.w : p.h) / 2 + 0.4
        b.expandByPoint(new T.Vector3(this.wx(p.x - w), this.top, this.wz(p.y - h)))
        b.expandByPoint(new T.Vector3(this.wx(p.x + w), this.top + p.z * U, this.wz(p.y + h)))
      }
      return b
    }

    setMarkers(points) {
      for (const m of this.markers) this.root.remove(m.group)
      this.markers = points.map((pt) => {
        const b = this.boundsOf(pt.at)
        const c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3())
        const r = Math.max(s.x, s.z) / 2 + 0.05
        const group = new T.Group()
        const mat = this.M.mark.clone()
        const ring = new T.Mesh(new T.RingGeometry(r, r + 0.006, 64), mat)
        ring.rotation.x = -Math.PI / 2
        ring.position.set(c.x, this.top + 0.012, c.z)
        const stem = new T.Mesh(new T.BoxGeometry(0.004, 0.32, 0.004), mat)
        stem.position.set(c.x, this.top + 0.16 + s.y, c.z)
        const head = new T.Mesh(new T.SphereGeometry(0.014, 16, 12), mat)
        head.position.set(c.x, this.top + 0.32 + s.y, c.z)
        group.add(ring, stem, head)
        this.root.add(group)
        return { group, mat, ring, anchor: head.position.clone(), center: c, radius: r, k: 0, active: 0 }
      })
    }

    /** marker i shows by k in 0..1; active in 0..1 makes it the one in focus */
    markerState(i, k, active) {
      const m = this.markers[i]; if (!m) return
      m.k = k; m.active = active
      const e = k < 1 ? 1 - Math.pow(1 - k, 3) : 1
      m.mat.opacity = Math.min(1, e) * (0.55 + 0.45 * active)
      m.ring.scale.setScalar(0.6 + 0.4 * e)
      m.group.visible = k > 0
    }

    setScan(f) {
      // f in 0..1 sweeps left to right; outside, hidden
      const on = f > 0 && f < 1
      this.M.scan.opacity = on ? 0.9 * Math.sin(Math.PI * f) : 0
      this.scan.position.x = this.wx(-1 + f * (this.W + 2))
    }

    setWake(w) {
      this.wake = w
      this.M.dashOn.emissiveIntensity = 2.4 * w
      this.M.dashOn.color.setHex(w > 0.02 ? C.purple : 0x23252a)
      if (this.dash) this.dash.visible = w > 0.02
    }

    project(v) {
      const p = v.clone().project(this.camera)
      return { x: (p.x * 0.5 + 0.5) * this.stage.w, y: (-p.y * 0.5 + 0.5) * this.stage.h, behind: p.z > 1 }
    }

    setSize(w, h) { this.stage.setSize(w, h) }
    render(t) { this.stage.render(t) }
  }

  root.NSKOCircuitScene = CircuitScene
})(window)
