/*
 * NSKO Circuit: the board in 3D.
 *
 * Written by NSKO. Builds the sample board from data/run.js (our own design):
 * matte black solder mask with raised copper under it, exposed metal pads and vias,
 * white silkscreen, real part bodies (epoxy packages with gull-wing leads, ceramic
 * capacitors with metal end caps, a metal-can crystal, a shielded inductor). The
 * microcontroller is a 48-lead quad flat pack with every gull-wing lead modelled on its
 * pad; reference designators sit beside their parts, never under them.
 * The microcontroller carries the house visor: black glass with one dash that lights
 * when the board wakes. It is the only purple thing. Markers are white.
 * 1 world unit = 10 mm.
 */
;(function (root) {
  'use strict'
  const T = root.THREE
  const { Stage, C, purpleDash } = root.NSKOStage
  const U = 0.1 // mm -> world

  function materials() {
    const M = {}
    M.mask = new T.MeshPhysicalMaterial({ color: 0x08090b, roughness: 0.66, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.4 })
    // copper under the black mask: a touch lighter and glossier than bare mask, as on a real board
    M.copper = new T.MeshPhysicalMaterial({ color: 0x1c1e23, roughness: 0.42, metalness: 0.2, clearcoat: 0.5, clearcoatRoughness: 0.25 })
    M.edge = new T.MeshStandardMaterial({ color: 0x24262a, roughness: 0.8 })
    M.pad = new T.MeshStandardMaterial({ color: 0xb9bdc4, roughness: 0.42, metalness: 1 })
    M.hole = new T.MeshBasicMaterial({ color: 0x030304 })
    M.epoxy = new T.MeshStandardMaterial({ color: 0x111215, roughness: 0.72, metalness: 0 })
    M.lead = new T.MeshStandardMaterial({ color: 0xa9adb4, roughness: 0.44, metalness: 1 })
    M.ceramic = new T.MeshPhysicalMaterial({ color: C.shell, roughness: 0.45, metalness: 0, sheen: 0.2 })
    M.endcap = new T.MeshStandardMaterial({ color: 0xc3c7cd, roughness: 0.26, metalness: 1 })
    M.resBody = new T.MeshStandardMaterial({ color: 0x0f1012, roughness: 0.6 })
    M.can = new T.MeshStandardMaterial({ color: 0xa9aeb6, roughness: 0.22, metalness: 1 })
    M.ind = new T.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.5, metalness: 0.6 })
    M.plastic = new T.MeshStandardMaterial({ color: 0x141518, roughness: 0.55 })
    M.glass = new T.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.05, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03 })
    M.dashOff = new T.MeshStandardMaterial({ color: 0x23252a, roughness: 0.4, metalness: 0.2 })
    M.dashOn = purpleDash()
    M.solder = new T.MeshStandardMaterial({ color: 0xaeb2b8, roughness: 0.35, metalness: 1 })
    M.led = new T.MeshPhysicalMaterial({ color: 0xf4f5f8, roughness: 0.15, transmission: 0.3, thickness: 0.1, emissive: 0xffffff, emissiveIntensity: 0 })
    M.mark = new T.MeshBasicMaterial({ color: 0xf0f0fa, transparent: true, opacity: 0, depthWrite: false })
    M.scan = new T.MeshBasicMaterial({ color: 0xf0f0fa, transparent: true, opacity: 0, depthWrite: false })
    return M
  }

  const rbox = (w, h, d, r) => new T.RoundedBoxGeometry(w, h, d, 2, Math.max(1e-4, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)))

  /** footprint box in board mm (pads and body together), rotation applied */
  function partBox(p) {
    const a = ((p.rot || 0) * Math.PI) / 180
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    const grow = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
    const bw = (p.body ? p.body[0] : p.w) / 2, bh = (p.body ? p.body[1] : p.h) / 2
    for (const [sx, sy] of [[-1, -1], [1, 1]]) {
      const lx = sx * (p.kind === 'qfp' ? p.w / 2 : bw), ly = sy * (p.kind === 'qfp' ? p.h / 2 : bh)
      grow(p.x + lx * Math.cos(a) + ly * Math.sin(a), p.y - lx * Math.sin(a) + ly * Math.cos(a))
      grow(p.x - lx * Math.cos(a) + ly * Math.sin(a), p.y + lx * Math.sin(a) + ly * Math.cos(a))
    }
    for (const pd of p.pads) {
      const rx = pd.x * Math.cos(a) + pd.y * Math.sin(a), ry = -pd.x * Math.sin(a) + pd.y * Math.cos(a)
      const rot = Math.abs(Math.sin(a)) > 0.5
      const hw = (rot ? pd.h : pd.w) / 2, hh = (rot ? pd.w : pd.h) / 2
      grow(p.x + rx - hw, p.y + ry - hh); grow(p.x + rx + hw, p.y + ry + hh)
    }
    return { x0, y0, x1, y1 }
  }

  /**
   * Silkscreen texture: outlines, pin-1 and polarity marks, references, title. Our own text
   * only. Each reference is placed beside its part where it touches no part, pad or other
   * reference (tried above, below, right, left), as a layout engineer would.
   */
  function silkTexture(B, px) {
    const W = Math.round(B.board.w * px), H = Math.round(B.board.h * px)
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H
    const g = cv.getContext('2d')
    g.clearRect(0, 0, W, H)
    g.strokeStyle = g.fillStyle = 'rgba(236,238,242,0.92)'
    g.lineWidth = 0.15 * px
    g.textAlign = 'center'; g.textBaseline = 'middle'
    const boxes = B.parts.map(partBox)
    const taken = boxes.map((b) => ({ x0: b.x0 - 0.15, y0: b.y0 - 0.15, x1: b.x1 + 0.15, y1: b.y1 + 0.15 }))
    // copper that silk must not print on: via rings
    for (const v of B.vias) taken.push({ x0: v.x - 0.4, y0: v.y - 0.4, x1: v.x + 0.4, y1: v.y + 0.4 })
    // fixed texts are reserved first: connector pin names and the board title
    const FIXED = [['+12V', 3.4, 11.2, 0.62], ['GND', 3.4, 18.8, 0.62]]
    for (const [, fx, fy] of FIXED) taken.push({ x0: fx - 1.4, y0: fy - 0.5, x1: fx + 1.4, y1: fy + 0.5 })
    taken.push({ x0: 4.0, y0: 25.2, x1: 25.5, y1: 27.6 })
    const hit = (r) => r.x0 < 0.6 || r.y0 < 0.6 || r.x1 > B.board.w - 0.6 || r.y1 > B.board.h - 0.6 ||
      taken.some((t) => r.x0 < t.x1 && r.x1 > t.x0 && r.y0 < t.y1 && r.y1 > t.y0)
    B.parts.forEach((p, i) => {
      const b = boxes[i]
      const x = b.x0 - 0.25, y = b.y0 - 0.25, w = b.x1 - b.x0 + 0.5, h = b.y1 - b.y0 + 0.5
      // corner brackets, like real silkscreen
      const c = Math.min(w, h) * (p.kind === 'qfp' ? 0.12 : 0.28)
      g.beginPath()
      for (const [sx, sy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const cx = (x + sx * w) * px, cy = (y + sy * h) * px
        g.moveTo(cx + (sx ? -c : c) * px, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + (sy ? -c : c) * px)
      }
      g.stroke()
      if (p.kind === 'ic' || p.kind === 'qfp') { g.beginPath(); g.arc((x - 0.35) * px, (y + 0.1) * px, 0.2 * px, 0, Math.PI * 2); g.fill() }
      if (p.kind === 'led') { g.fillRect((x - 0.35) * px, y * px, 0.2 * px, h * px) } // cathode bar
      const fs = p.kind === 'qfp' || p.w > 2.4 || p.h > 2.4 ? 0.95 : 0.72
      g.font = `500 ${fs * px}px Inter, sans-serif`
      const tw = g.measureText(p.ref).width / px, th = fs * 0.8
      const cands = [
        [(b.x0 + b.x1) / 2, b.y1 + 0.45 + th / 2], [b.x1 + 0.45 + tw / 2, (b.y0 + b.y1) / 2],
        [b.x0 - 0.45 - tw / 2, (b.y0 + b.y1) / 2], [(b.x0 + b.x1) / 2, b.y0 - 0.45 - th / 2],
        [b.x1 + 0.4 + tw / 2, b.y0 - 0.4 - th / 2], [b.x0 - 0.4 - tw / 2, b.y1 + 0.4 + th / 2],
      ]
      let pick = null
      for (let grow = 0; grow < 3 && !pick; grow++) for (const [cx, cy] of cands) {
        const d = grow * 0.6
        const r = { x0: cx - tw / 2 - (cx > b.x1 ? -d : cx < b.x0 ? d : 0), y0: cy - th / 2 + (cy > b.y1 ? d : cy < b.y0 ? -d : 0) }
        r.x1 = r.x0 + tw; r.y1 = r.y0 + th
        if (!hit(r)) { pick = r; break }
      }
      if (!pick) { console.warn('no free spot for', p.ref); return }
      taken.push({ x0: pick.x0 - 0.15, y0: pick.y0 - 0.1, x1: pick.x1 + 0.15, y1: pick.y1 + 0.1 })
      g.fillText(p.ref, ((pick.x0 + pick.x1) / 2) * px, ((pick.y0 + pick.y1) / 2) * px)
    })
    g.font = `600 ${0.9 * px}px D-DIN, Inter, sans-serif`
    g.textAlign = 'left'
    g.fillText('N S K O   S A M P L E   S E N S O R', 4.2 * px, 27.0 * px)
    g.font = `400 ${0.62 * px}px Inter, sans-serif`
    g.fillText('Simulated design  rev B', 4.2 * px, 25.7 * px)
    g.textAlign = 'center'
    for (const [txt, fx, fy, fs] of FIXED) { g.font = `500 ${fs * px}px Inter, sans-serif`; g.fillText(txt, fx * px, fy * px) } // pin 1 (+12V) is the upper pin
    const tex = new T.CanvasTexture(cv)
    tex.colorSpace = T.SRGBColorSpace
    tex.anisotropy = 8
    return tex
  }

  /** one gull-wing lead, in mm: shoulder out of the body, bend down, flat foot on the pad */
  function gullWing(len, shoulder, width, t = 0.15) {
    const k = len / 1.0
    const top = [[-0.1, shoulder + t / 2], [0.22 * k, shoulder + t / 2], [0.5 * k, t], [len, t]]
    const bot = [[len, 0], [0.44 * k, 0], [0.16 * k, shoulder - t / 2], [-0.1, shoulder - t / 2]]
    const sh = new T.Shape()
    sh.moveTo(top[0][0], top[0][1])
    for (const [x, y] of top.slice(1).concat(bot)) sh.lineTo(x, y)
    sh.closePath()
    const g = new T.ExtrudeGeometry(sh, { depth: width, bevelEnabled: false })
    g.translate(0, 0, -width / 2)
    g.scale(U, U, U)
    return g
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
      const silk = new T.Mesh(new T.PlaneGeometry(W * U, H * U), new T.MeshStandardMaterial({ map: silkTexture(B, 96), transparent: true, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))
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
      // vias: tented under the mask, so a low copper boss with a small dimple, not bare metal
      const bossG = [], dimG = []
      for (const v of B.vias) {
        const b = new T.CylinderGeometry(0.03, 0.031, 0.0016, 24); b.translate(this.wx(v.x), top + 0.0008, this.wz(v.y)); bossG.push(b)
        const d = new T.CircleGeometry(0.013, 20); d.rotateX(-Math.PI / 2); d.translate(this.wx(v.x), top + 0.00165, this.wz(v.y)); dimG.push(d)
      }
      if (bossG.length) {
        this.root.add(new T.Mesh(T.BufferGeometryUtils.mergeGeometries(bossG), M.copper))
        this.root.add(new T.Mesh(T.BufferGeometryUtils.mergeGeometries(dimG), M.hole))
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
      if (p.kind === 'qfp') {
        // moulded body on a 0.1 mm standoff, 48 gull-wing leads, each landing on its pad
        const bw = p.body[0] * U, bd = p.body[1] * U, bh = 1.4 * U
        add(rbox(bw, bh, bd, 0.006), M.epoxy, 0, 0.01 + bh / 2, 0)
        add(new T.CircleGeometry(0.03, 24), M.dashOff, -bw / 2 + 0.07, 0.01 + bh + 0.0005, -bd / 2 + 0.07).rotation.x = -Math.PI / 2
        const lead = gullWing(1.0, 0.7, 0.22)
        const geos = []
        for (const pd of p.pads) {
          const lg = lead.clone()
          const ang = pd.x < -3 ? Math.PI : pd.x > 3 ? 0 : pd.y > 3 ? -Math.PI / 2 : Math.PI / 2
          lg.translate(p.body[0] / 2 * U, 0, 0)
          lg.rotateY(ang)
          const along = Math.abs(pd.x) > 3 ? pd.y : pd.x
          if (Math.abs(pd.x) > 3) lg.translate(0, 0, along * U); else lg.translate(along * U, 0, 0)
          geos.push(lg)
        }
        const leads = add(T.BufferGeometryUtils.mergeGeometries(geos), M.lead)
        leads.castShadow = false
        // the house visor: black glass with one dash
        add(rbox(bw * 0.62, 0.006, bd * 0.2, 0.006), M.glass, 0, 0.01 + bh + 0.003, 0)
        this.dash = add(rbox(bw * 0.36, 0.004, bd * 0.045, 0.002), M.dashOn, 0, 0.01 + bh + 0.0065, 0)
        this.dashBase = add(rbox(bw * 0.36, 0.003, bd * 0.045, 0.002), M.dashOff, 0, 0.01 + bh + 0.005, 0)
      } else if (p.kind === 'ic') {
        add(rbox(w, h, d, 0.004), M.epoxy, 0, h / 2 + 0.002, 0)
        // leads: gull-wing on the leaded package (SOT-23-6), flush lands on the leadless one (LGA)
        const leaded = p.ref === 'U1'
        const lead = leaded ? gullWing(0.42, 0.45, 0.4, 0.12) : null
        for (const pd of p.pads) {
          const side = Math.sign(pd.x)
          if (leaded) {
            const lg = lead.clone(); lg.translate(w / 2, 0, 0); if (side < 0) lg.rotateY(Math.PI); lg.translate(0, 0, pd.y * U)
            add(lg, M.lead).castShadow = false
          } else {
            add(new T.BoxGeometry(0.02, 0.006, Math.min(pd.h, 0.4) * U), M.lead, side * (w / 2 - 0.002), 0.003, pd.y * U).castShadow = false
          }
        }
        add(new T.CircleGeometry(0.012, 20), M.dashOff, -w / 2 + 0.03, h + 0.0021, -d / 2 + 0.03).rotation.x = -Math.PI / 2
      } else if (p.kind === 'cap' || p.kind === 'res') {
        const cap = w * 0.22
        add(rbox(w - 2 * cap + 0.002, h, d * 0.96, 0.002), p.kind === 'cap' ? M.ceramic : M.resBody, 0, h / 2, 0)
        for (const s of [-1, 1]) {
          add(rbox(cap, h * 1.02, d, 0.003), M.endcap, s * (w / 2 - cap / 2), h / 2, 0)
          // solder fillet: a low wedge of solder where the end cap meets the pad
          const f = add(new T.CylinderGeometry(0.001, h * 0.55, d * 0.9, 3, 1).rotateX(Math.PI / 2), M.solder, s * (w / 2 + 0.002), h * 0.18, 0)
          f.rotation.z = s > 0 ? Math.PI / 2 : -Math.PI / 2; f.scale.set(1, 0.35, 1); f.castShadow = false
        }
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
          add(new T.BoxGeometry(0.064, 0.62, 0.064), M.endcap, 0, 0.31, pd.y * U) // square post above the plastic
          add(rbox(0.066, 0.02, 0.066, 0.005), M.endcap, 0, 0.62, pd.y * U)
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
      this.M.dashOn.userData.wake(w) // matt purple #7B3FF0 once awake, never glowing
      if (this.dash) this.dash.visible = w > 0.02
    }

    project(v) {
      this.camera.updateMatrixWorld()
      const p = v.clone().project(this.camera)
      return { x: (p.x * 0.5 + 0.5) * this.stage.w, y: (-p.y * 0.5 + 0.5) * this.stage.h, behind: p.z > 1 }
    }

    setSize(w, h) { this.stage.setSize(w, h) }
    render(t) { this.stage.render(t) }
  }

  root.NSKOCircuitScene = CircuitScene
})(window)
