/*
 * NSKO Scan: the simulated warehouse.
 *
 * Written by NSKO for this demo. Everything here is made up: a 48 x 30 m
 * distribution hall with five rack rows, dock doors, columns, floor pallets,
 * two forklifts and overhead services. It builds the scene graph the spatial
 * tools read (same shape as the open-source VoxelMind scene graph, in metres)
 * and a laser-scan style point cloud of the same space. Seeded, so every load
 * is identical. Simulated data: no real site, product or company.
 */
;(function (root) {
  'use strict'

  function rng(seed) {
    let s = seed >>> 0
    return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  }
  const r2 = (x) => Math.round(x * 100) / 100

  const L = 48, Wd = 30, H = 10 // hall length (x), width (y), clear height (z), metres
  const CELL = 0.25

  function obj(id, cls, min, max, extra) {
    return Object.assign({ id, class: cls, confidence: 0.95, bbox_min: min.map(r2), bbox_max: max.map(r2),
      dims: { length: r2(max[0] - min[0]), depth: r2(max[1] - min[1]), height: r2(max[2] - min[2]) },
      centroid: [r2((min[0] + max[0]) / 2), r2((min[1] + max[1]) / 2), r2((min[2] + max[2]) / 2)] }, extra || {})
  }

  function build() {
    const rand = rng(20261226)
    const objects = []

    // Columns: three in the dock zone, three inside rack rows, two on the east side.
    const cols = [[12, 6.5], [24, 6.5], [36, 6.5], [9.15, 20], [21.15, 20], [33.15, 20], [42, 13], [42, 24]]
    cols.forEach(([x, y], i) => objects.push(obj('C' + (i + 1), 'column', [x - 0.25, y - 0.25, 0], [x + 0.25, y + 0.25, H])))

    // Rack rows: back-to-back, 5 bays of 2.7 m, 4 levels, 2 pallet positions per bay per side.
    const rackX = [8.0, 14.0, 20.0, 26.0, 32.0]
    const RY0 = 13.0, BAY = 2.7, BAYS = 5, DEPTH = 2.3, RH = 7.4
    const beams = [0.15, 1.95, 3.75, 5.55]
    rackX.forEach((x0, ri) => {
      const slots = []
      for (let b = 1; b <= BAYS; b++) for (let lv = 1; lv <= 4; lv++) for (const side of ['A', 'B']) for (let pos = 1; pos <= 2; pos++) {
        const occupied = rand() < (lv === 1 ? 0.85 : lv === 4 ? 0.55 : 0.72)
        const cx = side === 'A' ? x0 + DEPTH * 0.25 : x0 + DEPTH * 0.75
        const cy = RY0 + (b - 1) * BAY + (pos === 1 ? BAY * 0.27 : BAY * 0.73)
        slots.push({ bay: b, level: lv, side, pos, occupied, center: [r2(cx), r2(cy), r2(beams[lv - 1] + 0.7)], load_h: r2(0.9 + rand() * 0.55) })
      }
      const occ = slots.filter((s) => s.occupied).length
      objects.push(obj('R' + (ri + 1), 'rack', [x0, RY0, 0], [x0 + DEPTH, RY0 + BAYS * BAY, RH], {
        rack: { bays: BAYS, levels: 4, sides: 2, bay_width: BAY, beam_heights: beams, slots, slots_total: slots.length, slots_occupied: occ, utilization: Math.round((100 * occ) / slots.length) / 100 },
      }))
    })

    // Floor pallets (one left in aisle A2) and two forklifts.
    const pallets = [[7.2, 3.4, 1.4], [8.6, 3.4, 1.2], [13.4, 4.1, 1.5], [14.8, 4.1, 1.3], [19.4, 3.0, 1.1], [26.4, 5.2, 1.6], [44.4, 7.8, 1.3], [44.4, 9.2, 1.4], [17.0, 23.5, 1.2]]
    pallets.forEach(([x, y, h], i) => objects.push(obj('P' + (i + 1), 'pallet', [x - 0.6, y - 0.5, 0], [x + 0.6, y + 0.5, h])))
    objects.push(obj('F1', 'forklift', [16.6, 8.3, 0], [17.8, 10.7, 2.2], { heading_deg: 90 }))
    objects.push(obj('F2', 'forklift', [29.3, 3.4, 0], [31.7, 4.6, 2.2], { heading_deg: 0 }))

    // Overhead services (MEP). Elevations are the underside, metres above the floor.
    const mep = (id, cls, min, max, system, size) => objects.push(obj(id, cls, min, max, { mep: { system, size, bottom_elev_m: min[2], top_elev_m: max[2], length_m: r2(Math.max(max[0] - min[0], max[1] - min[1])) } }))
    mep('M1', 'duct', [2, 10.2, 6.2], [46, 10.8, 7.0], 'HS1', '600 x 800 mm')
    mep('M2', 'duct', [40.2, 2, 4.4], [40.8, 28, 5.0], 'HS1', '600 x 600 mm')
    ;[12.15, 18.15, 24.15, 30.15, 44.0].forEach((x, i) => mep('M' + (3 + i), 'pipe', [x - 0.08, 1.5, 9.0], [x + 0.08, 28.5, 9.16], 'FP1', 'DN100'))
    mep('M8', 'pipe', [1.5, 3.92, 9.2], [46.5, 4.08, 9.36], 'FP1', 'DN150')
    mep('M9', 'cable_tray', [2, 28.3, 7.6], [46, 28.8, 7.7], 'EL1', '500 x 100 mm')
    let li = 10
    for (const x of [12.15, 18.15, 24.15, 30.15]) for (let k = 0; k < 4; k++) { const y = 14 + k * 3.6; mep('M' + li++, 'light', [x - 0.12, y, 8.6], [x + 0.12, y + 1.5, 8.7], 'LT1', '1.5 m linear') }
    for (const [x, y] of [[8, 6], [20, 6], [32, 6], [44, 4], [44, 16], [44, 24]]) mep('M' + li++, 'light', [x - 0.12, y, 8.6], [x + 0.12, y + 1.5, 8.7], 'LT1', '1.5 m linear')

    const systems = [
      { id: 'HS1', type: 'hvac_supply', label: 'Supply air', elements: ['M1', 'M2'] },
      { id: 'FP1', type: 'fire_protection', label: 'Sprinkler mains', elements: ['M3', 'M4', 'M5', 'M6', 'M7', 'M8'] },
      { id: 'EL1', type: 'electrical', label: 'Cable tray', elements: ['M9'] },
      { id: 'LT1', type: 'lighting', label: 'Lighting', elements: objects.filter((o) => o.class === 'light').map((o) => o.id) },
    ]

    const doors = [
      { id: 'D1', kind: 'dock', center: [7.5, 0], width: 3.0, height: 3.6 },
      { id: 'D2', kind: 'dock', center: [13.5, 0], width: 3.0, height: 3.6 },
      { id: 'D3', kind: 'dock', center: [19.5, 0], width: 3.0, height: 3.6 },
      { id: 'D4', kind: 'dock', center: [25.5, 0], width: 3.0, height: 3.6 },
      { id: 'D5', kind: 'personnel', center: [44.5, 0], width: 1.0, height: 2.1 },
    ]
    const aisles = []
    for (let i = 0; i < 4; i++) {
      const xa = rackX[i] + DEPTH, xb = rackX[i + 1]
      const obstructions = objects.filter((o) => o.class === 'pallet' && o.bbox_min[0] < xb && o.bbox_max[0] > xa && o.bbox_min[1] < RY0 + BAYS * BAY && o.bbox_max[1] > RY0)
      let eff = xb - xa
      for (const o of obstructions) eff = Math.min(eff, Math.max(o.bbox_min[0] - xa, xb - o.bbox_max[0]))
      aisles.push({ id: 'A' + (i + 1), between: ['R' + (i + 1), 'R' + (i + 2)], x_range: [r2(xa), r2(xb)], y_range: [RY0, RY0 + BAYS * BAY], width: r2(xb - xa), length: BAYS * BAY, obstructions: obstructions.map((o) => o.id), effective_width: r2(eff) })
    }

    // Keep-clear floor markings (read from the scan): dock lanes and the cross aisle.
    // Each dock lane runs from its door all the way to the cross aisle, so nothing is ever placed across a dock's route in.
    const CROSS_Y = 10.6
    const keepClear = doors.filter((d) => d.kind === 'dock').map((d) => ({ id: 'K' + d.id, label: 'Lane at ' + d.id, x: [d.center[0] - d.width / 2, d.center[0] + d.width / 2], y: [0, CROSS_Y] }))
    keepClear.push({ id: 'KX', label: 'Cross aisle', x: [1, 47], y: [CROSS_Y, CROSS_Y + 2] })

    // Floor grid: occupancy, top of objects (dm) and lowest overhead underside (cm).
    const nx = Math.round(L / CELL), ny = Math.round(Wd / CELL)
    const occupied = new Uint8Array(nx * ny), keep = new Uint8Array(nx * ny)
    const topDm = new Uint16Array(nx * ny), ovCm = new Uint16Array(nx * ny).fill(65535)
    const each = (x0, y0, x1, y1, fn) => {
      for (let j = Math.max(0, Math.floor(y0 / CELL)); j < Math.min(ny, Math.ceil(y1 / CELL)); j++)
        for (let i = Math.max(0, Math.floor(x0 / CELL)); i < Math.min(nx, Math.ceil(x1 / CELL)); i++) fn(j * nx + i)
    }
    for (let i = 0; i < nx; i++) { occupied[i] = 1; occupied[(ny - 1) * nx + i] = 1 }
    for (let j = 0; j < ny; j++) { occupied[j * nx] = 1; occupied[j * nx + nx - 1] = 1 }
    for (const o of objects) {
      if (o.mep) { if (o.class !== 'hanger') each(o.bbox_min[0], o.bbox_min[1], o.bbox_max[0], o.bbox_max[1], (k) => { ovCm[k] = Math.min(ovCm[k], Math.round(o.mep.bottom_elev_m * 100)) }); continue }
      each(o.bbox_min[0], o.bbox_min[1], o.bbox_max[0], o.bbox_max[1], (k) => { occupied[k] = 1; topDm[k] = Math.max(topDm[k], Math.round(o.bbox_max[2] * 10)) })
    }
    for (const z of keepClear) each(z.x[0], z.y[0], z.x[1], z.y[1], (k) => { keep[k] = 1 })
    let free = 0
    for (let k = 0; k < nx * ny; k++) if (!occupied[k]) free++

    const counts = {}
    objects.forEach((o) => { counts[o.class] = (counts[o.class] || 0) + 1 })
    return {
      meta: { name: 'Sample warehouse', units: 'metres', grid_origin: [0, 0], simulated: true },
      envelope: { floor_z: 0, clear_height: H, footprint: [L, Wd], walls: 4, floor_area: L * Wd },
      counts, objects, systems, doors, aisles, keep_clear: keepClear,
      floor_grid: { nx, ny, cell: CELL, occupied, keep, top_dm: topDm, overhead_cm: ovCm, free_area_m2: Math.round(free * CELL * CELL) },
    }
  }

  /* ----------------------------------------------------- the point cloud */
  // Intensity-only, like a terrestrial laser scan: neutral greys, no colour.
  function points(S, density) {
    const K = density || 0.3 // share of full scan density kept (phones get less)
    const rand = rng(77)
    const P = [], I = [], Wl = []
    let wall = 0 // which outer wall a point belongs to: 1 south, 2 north, 3 west, 4 east (the viewer cuts away walls facing the camera)
    const push = (x, y, z, i) => { P.push(x + (rand() - 0.5) * 0.012, z + (rand() - 0.5) * 0.012, y + (rand() - 0.5) * 0.012); I.push(Math.max(0, Math.min(255, Math.round(i * 255)))); Wl.push(wall) }
    // Sample an axis-aligned rectangle face. axis: the fixed axis ('x','y','z'); density points per m2.
    function face(axis, at, a0, a1, b0, b1, dens, shade) {
      const n = Math.max(1, Math.round((a1 - a0) * (b1 - b0) * dens * K))
      for (let k = 0; k < n; k++) {
        const a = a0 + rand() * (a1 - a0), b = b0 + rand() * (b1 - b0)
        const s = typeof shade === 'function' ? shade(a, b) : shade + (rand() - 0.5) * 0.06
        if (axis === 'z') push(a, b, at, s)
        else if (axis === 'y') push(a, at, b, s)
        else push(at, a, b, s)
      }
    }
    function box(min, max, dens, shade, faces) {
      const f = faces || 'xXyYZ'
      if (f.includes('Z')) face('z', max[2], min[0], max[0], min[1], max[1], dens, shade)
      if (f.includes('z')) face('z', min[2], min[0], max[0], min[1], max[1], dens, shade)
      if (f.includes('y')) face('y', min[1], min[0], max[0], min[2], max[2], dens, shade * 0.88)
      if (f.includes('Y')) face('y', max[1], min[0], max[0], min[2], max[2], dens, shade * 0.92)
      if (f.includes('x')) face('x', min[0], min[1], max[1], min[2], max[2], dens, shade * 0.8)
      if (f.includes('X')) face('x', max[0], min[1], max[1], min[2], max[2], dens, shade * 0.95)
    }
    const [L, Wd] = S.envelope.footprint, H = S.envelope.clear_height
    const inKeepEdge = (x, y) => S.keep_clear.some((z) => x > z.x[0] - 0.06 && x < z.x[1] + 0.06 && y > z.y[0] - 0.06 && y < z.y[1] + 0.06 && (Math.abs(x - z.x[0]) < 0.06 || Math.abs(x - z.x[1]) < 0.06 || Math.abs(y - z.y[0]) < 0.06 || Math.abs(y - z.y[1]) < 0.06))
    // Floor: power-floated concrete, slightly mottled, painted keep-clear lines.
    face('z', 0, 0, L, 0, Wd, 62, (x, y) => (inKeepEdge(x, y) ? 0.62 : 0.15 + 0.035 * Math.sin(x * 0.7) * Math.sin(y * 0.9) + (rand() - 0.5) * 0.05))
    for (const z of S.keep_clear) {
      for (const [x0, y0, x1, y1] of [[z.x[0], z.y[0], z.x[1], z.y[0]], [z.x[0], z.y[1], z.x[1], z.y[1]], [z.x[0], z.y[0], z.x[0], z.y[1]], [z.x[1], z.y[0], z.x[1], z.y[1]]]) {
        const len = Math.hypot(x1 - x0, y1 - y0), n = Math.round(len * 90 * Math.max(K * 2, 0.5))
        for (let k = 0; k < n; k++) { const u = k / n; push(x0 + (x1 - x0) * u + (rand() - 0.5) * 0.08, y0 + (y1 - y0) * u + (rand() - 0.5) * 0.08, 0.002, 0.6 + rand() * 0.08) }
      }
    }
    // Walls: profiled cladding, openings left empty where the doors are.
    const rib = (a) => 0.27 + 0.06 * (Math.abs(((a * 3.3) % 1) - 0.5) < 0.12 ? 1 : 0)
    const doorAt = (x, z) => S.doors.some((d) => Math.abs(x - d.center[0]) < d.width / 2 && z < d.height)
    wall = 1
    { const n = Math.round(L * H * 26 * K); for (let k = 0; k < n; k++) { const x = rand() * L, z = rand() * H; if (!doorAt(x, z)) push(x, 0, z, rib(x) + (rand() - 0.5) * 0.04) } }
    wall = 2; face('y', Wd, 0, L, 0, H, 22, (a) => rib(a) * 0.95 + (rand() - 0.5) * 0.04)
    wall = 3; face('x', 0, 0, Wd, 0, H, 22, (a) => rib(a) * 0.85 + (rand() - 0.5) * 0.04)
    wall = 4; face('x', L, 0, Wd, 0, H, 22, (a) => rib(a) * 0.9 + (rand() - 0.5) * 0.04)
    wall = 1
    // Dock door leaves (rolled up) and dock levellers.
    for (const d of S.doors) {
      if (d.kind !== 'dock') continue
      box([d.center[0] - d.width / 2, -0.05, d.height], [d.center[0] + d.width / 2, 0.45, d.height + 0.55], 200, 0.5, 'yYZ')
      box([d.center[0] - d.width / 2 + 0.1, 0, 0], [d.center[0] + d.width / 2 - 0.1, 2.4, 0.02], 120, 0.4, 'Z')
    }
    wall = 0
    for (const o of S.objects) {
      if (o.class === 'column') box(o.bbox_min, o.bbox_max, 120, 0.42, 'xXyY')
      else if (o.class === 'pallet') {
        box(o.bbox_min, [o.bbox_max[0], o.bbox_max[1], 0.15], 260, 0.42, 'xXyYZ')
        box([o.bbox_min[0] + 0.02, o.bbox_min[1] + 0.02, 0.15], [o.bbox_max[0] - 0.02, o.bbox_max[1] - 0.02, o.bbox_max[2]], 200, 0.74 + rand() * 0.14)
      } else if (o.class === 'forklift') {
        const [x0, y0] = o.bbox_min, [x1, y1] = o.bbox_max
        box([x0, y0, 0.15], [x1, y1, 1.15], 260, 0.62)
        box([x0 + 0.1, y0 + 0.1, 1.15], [x1 - 0.1, y1 - 0.1, 2.15], 70, 0.3, 'xXyYZ')
        box(o.heading_deg === 90 ? [x0, y1, 0.1] : [x1, y0, 0.1], o.heading_deg === 90 ? [x1, y1 + 1.1, 0.16] : [x1 + 1.1, y1, 0.16], 320, 0.48, 'Z')
      } else if (o.class === 'rack') {
        const R = o.rack, [x0, y0] = o.bbox_min, [x1, y1] = o.bbox_max
        // Upright frames at each bay line, front and back.
        for (let b = 0; b <= R.bays; b++) {
          const y = y0 + b * R.bay_width
          for (const x of [x0, x0 + 0.08, x1 - 0.08, x1, (x0 + x1) / 2 - 0.06, (x0 + x1) / 2 + 0.06]) box([x - 0.04, y - 0.04, 0], [x + 0.04, y + 0.04, o.bbox_max[2]], 900, 0.56, 'xXyY')
          for (let z = 0.4; z < o.bbox_max[2]; z += 1.1) box([x0, y - 0.02, z], [x1, y + 0.02, z + 0.04], 900, 0.5, 'Zx')
        }
        // Beams on each level, both faces.
        for (const z of R.beam_heights.slice(1)) for (const x of [x0, x1]) box([x - 0.03, y0, z - 0.12], [x + 0.03, y1, z], 900, 0.64, 'xXZ')
        // Loads.
        for (const s of R.slots) {
          if (!s.occupied) continue
          const [cx, cy, cz] = s.center, base = R.beam_heights[s.level - 1]
          box([cx - 0.5, cy - 0.6, base], [cx + 0.5, cy + 0.6, base + 0.14], 220, 0.4, 'xXZ')
          box([cx - 0.48, cy - 0.58, base + 0.14], [cx + 0.48, cy + 0.58, base + 0.14 + s.load_h], 150, 0.7 + rand() * 0.2, 'xXyYZ')
        }
      } else if (o.mep) {
        const sh = o.class === 'duct' ? 0.8 : o.class === 'light' ? 0.97 : o.class === 'cable_tray' ? 0.55 : 0.5
        box(o.bbox_min, o.bbox_max, o.class === 'duct' ? 70 : 500, sh, 'xXyYz')
      }
    }
    return { positions: new Float32Array(P), intensity: new Uint8Array(I), wall: new Uint8Array(Wl), count: I.length }
  }

  root.NSKOWarehouse = { build, points }
})(window)
