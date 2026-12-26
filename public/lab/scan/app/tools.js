/*
 * NSKO Scan: spatial tools.
 *
 * Ported from VoxelMind (D-Caban/open-reality-twin, web/src/ask/tools.js, MIT licence,
 * Copyright (c) 2026 Daniel Caban), pinned at commit 834c420. The original answers in
 * feet from a base64 floor grid; this port reads the same scene-graph shape in metres
 * from typed arrays. Logic is kept: deterministic geometry queries over the scene graph.
 * The language model never measures; these tools do.
 *
 * NSKO additions are marked "NSKO": keep-clear floor markings and fits_where, which
 * combines the open-floor search with the headroom check to answer "what fits where".
 */
;(function (root) {
  'use strict'

  function makeTools(S) {
    const G = S.floor_grid, nx = G.nx, ny = G.ny, cell = G.cell
    const ox = S.meta.grid_origin[0], oy = S.meta.grid_origin[1]
    const occ = (i, j) => G.occupied[j * nx + i]
    const byId = Object.fromEntries(S.objects.map((o) => [o.id, o]))
    // NSKO: doors are not objects in the scene graph, but people ask about them ("How far is R1 from D1?").
    // A door is measured as its opening in the outer wall: door width along the wall, floor to door head.
    const doorById = Object.fromEntries(S.doors.map((d) => [d.id, { id: d.id, class: d.kind === 'dock' ? 'dock door' : 'door',
      bbox_min: [d.center[0] - d.width / 2, d.center[1], 0], bbox_max: [d.center[0] + d.width / 2, d.center[1], d.height],
      centroid: [d.center[0], d.center[1], d.height / 2] }]))
    const find = (id) => byId[String(id).toUpperCase()] || doorById[String(id).toUpperCase()] || null
    const r1 = (x) => Math.round(x * 10) / 10
    const r2 = (x) => Math.round(x * 100) / 100
    const slim = (o) => ({ id: o.id, class: o.class, confidence: o.confidence, centroid_m: o.centroid, dims_m: o.dims,
      ...(o.rack ? { utilization: o.rack.utilization, slots_occupied: o.rack.slots_occupied, slots_total: o.rack.slots_total } : {}),
      ...(o.mep ? { system: o.mep.system, size: o.mep.size, length_m: o.mep.length_m, bottom_elev_m: o.mep.bottom_elev_m } : {}) })
    const gap = (a, b) => { let s = 0; for (let k = 0; k < 3; k++) { const d = Math.max(0, a.bbox_min[k] - b.bbox_max[k], b.bbox_min[k] - a.bbox_max[k]); s += d * d } return Math.sqrt(s) }

    // Summed-area table over a mask, for fast "is this rectangle empty" tests.
    function sat(mask) {
      const t = new Int32Array((nx + 1) * (ny + 1))
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
        t[(j + 1) * (nx + 1) + i + 1] = mask(i, j) + t[j * (nx + 1) + i + 1] + t[(j + 1) * (nx + 1) + i] - t[j * (nx + 1) + i]
      return (i, j, w, h) => t[(j + h) * (nx + 1) + i + w] - t[j * (nx + 1) + i + w] - t[(j + h) * (nx + 1) + i] + t[j * (nx + 1) + i]
    }

    const T = {
      get_scene_summary: () => ({ name: S.meta.name, units: 'metres, square metres; z = height above floor', envelope: S.envelope, counts: S.counts,
        racks: S.objects.filter((o) => o.rack).map(slim), aisles: S.aisles.length, doors: S.doors.length,
        free_floor_m2: G.free_area_m2,
        mep_systems: (S.systems || []).map((s) => ({ id: s.id, type: s.type, elements: s.elements.length })),
        total_slots: S.objects.reduce((a, o) => a + (o.rack ? o.rack.slots_total : 0), 0),
        occupied_slots: S.objects.reduce((a, o) => a + (o.rack ? o.rack.slots_occupied : 0), 0) }),
      list_objects: ({ class: c } = {}) => ({ objects: S.objects.filter((o) => !c || o.class === c).map(slim) }),
      get_object: ({ id }) => { const o = byId[String(id).toUpperCase()]; if (!o) return { error: 'unknown id ' + id }
        const { rack, ...rest } = o; return rack ? { ...rest, rack: { ...rack, slots: undefined } } : rest },
      rack_utilization: ({ id, level } = {}) => ({ racks: S.objects.filter((o) => o.rack && (!id || o.id === String(id).toUpperCase())).map((o) => {
        const sl = o.rack.slots.filter((s) => !level || s.level === +level)
        const lv = {}; o.rack.slots.forEach((s) => { lv[s.level] = lv[s.level] || [0, 0]; lv[s.level][1]++; if (s.occupied) lv[s.level][0]++ })
        return { id: o.id, bays: o.rack.bays, levels: o.rack.levels, sides: o.rack.sides, bay_width_m: o.rack.bay_width,
          beam_heights_m: o.rack.beam_heights, occupied: sl.filter((s) => s.occupied).length, total: sl.length,
          utilization: Math.round((100 * sl.filter((s) => s.occupied).length) / Math.max(sl.length, 1)) / 100,
          by_level: Object.fromEntries(Object.entries(lv).map(([k, v]) => [k, `${v[0]}/${v[1]}`])) } }) }),
      find_empty_slots: ({ rack_id, level, limit = 20 } = {}) => {
        const out = []; S.objects.filter((o) => o.rack && (!rack_id || o.id === String(rack_id).toUpperCase())).forEach((o) =>
          o.rack.slots.forEach((s) => { if (!s.occupied && (!level || s.level === +level)) out.push({ rack: o.id, bay: s.bay, level: s.level, side: s.side, pos: s.pos, center: s.center }) }))
        return { count: out.length, slots: out.slice(0, limit), truncated: out.length > limit }
      },
      get_aisles: () => ({ aisles: S.aisles }),
      get_doors: () => ({ doors: S.doors }),
      distance_between: ({ a, b }) => { const A = find(a), B = find(b); if (!A || !B) return { error: 'unknown id', unknown: [a, b].filter((x) => !find(x)) }
        const c = Math.hypot(...A.centroid.map((v, k) => v - B.centroid[k]))
        return { a: A.id, b: B.id, surface_gap_m: r2(gap(A, B)), centroid_distance_m: r2(c) } },
      objects_near: ({ x, y, radius = 3 }) => ({ objects: S.objects.map((o) => {
        const dx = Math.max(0, o.bbox_min[0] - x, x - o.bbox_max[0]), dy = Math.max(0, o.bbox_min[1] - y, y - o.bbox_max[1])
        return { ...slim(o), distance_m: r2(Math.hypot(dx, dy)) } }).filter((o) => o.distance_m <= radius).sort((p, q) => p.distance_m - q.distance_m) }),
      clearance_at: ({ x, y }) => { const i = Math.floor((x - ox) / cell), j = Math.floor((y - oy) / cell)
        if (i < 0 || j < 0 || i >= nx || j >= ny) return { error: 'outside scan' }
        const h = G.top_dm[j * nx + i] / 10, cm = G.overhead_cm[j * nx + i], ov = cm < 65535 ? cm / 100 : null
        const out = { x, y, top_of_objects_m: r2(h), floor_occupied: !!occ(i, j) }
        if (ov !== null && ov < S.envelope.clear_height) Object.assign(out, { lowest_overhead_m: r2(ov), free_height_m: r2(ov - h), free_height_to_roof_m: r2(S.envelope.clear_height - h) })
        else out.free_height_m = r2(S.envelope.clear_height - h)
        return out },
      lowest_overhead: ({ x0, y0, x1, y1, aisle } = {}) => {
        if (aisle) { const a = S.aisles.find((a) => a.id === String(aisle).toUpperCase()); if (!a) return { error: 'unknown aisle ' + aisle };
          [x0, x1] = a.x_range; [y0, y1] = a.y_range }
        if ([x0, y0, x1, y1].some((v) => v === undefined)) return { error: 'give x0, y0, x1, y1 or an aisle id' }
        let best = null
        for (const o of S.objects) { if (!o.mep || o.class === 'hanger' || o.bbox_min[2] < 2.2) continue
          if (o.bbox_max[0] < x0 || o.bbox_min[0] > x1 || o.bbox_max[1] < y0 || o.bbox_min[1] > y1) continue
          const z = o.mep.bottom_elev_m ?? o.bbox_min[2]; if (!best || z < best[0]) best = [z, o] }
        return best ? { area_m: [x0, y0, x1, y1], aisle, lowest_overhead_m: r2(best[0]), element: slim(best[1]) }
          : { area_m: [x0, y0, x1, y1], aisle, lowest_overhead_m: null, note: 'no services over this area' } },
      // Upstream find_free_floor, with an NSKO option to respect keep-clear markings and to search the whole floor.
      find_free_floor: ({ width, depth, limit = 5, respect_markings = false, step_m = null }) => {
        const blocked = respect_markings ? (i, j) => (G.occupied[j * nx + i] || G.keep[j * nx + i] ? 1 : 0) : (i, j) => G.occupied[j * nx + i]
        const sum = sat(blocked)
        const taken = new Uint8Array(nx * ny), res = [], step = Math.max(1, Math.round((step_m || 0.5) / cell))
        for (const [W, D] of width === depth ? [[width, depth]] : [[width, depth], [depth, width]]) {
          const w = Math.ceil(W / cell) + 2, h = Math.ceil(D / cell) + 2
          for (let j = 0; j + h <= ny && res.length < limit; j += step) for (let i = 0; i + w <= nx && res.length < limit; i += step) {
            if (sum(i, j, w, h)) continue; let clash = false
            for (let jj = j; jj < j + h && !clash; jj++) for (let ii = i; ii < i + w; ii++) if (taken[jj * nx + ii]) { clash = true; break }
            if (clash) continue; for (let jj = j; jj < j + h; jj++) for (let ii = i; ii < i + w; ii++) taken[jj * nx + ii] = 1
            res.push({ x_min: r2(ox + (i + 1) * cell), y_min: r2(oy + (j + 1) * cell), x_max: r2(ox + (i + 1) * cell + W), y_max: r2(oy + (j + 1) * cell + D) })
          }
        }
        return { requested_m: { width, depth }, found: res.length, areas: res }
      },
      check_vehicle_routes: ({ vehicle_width, safety_margin = 0.3 }) => {
        const need = +vehicle_width + 2 * +safety_margin
        return { vehicle_width_m: vehicle_width, safety_margin_m: safety_margin,
          aisles: S.aisles.map((a) => ({ id: a.id, between: a.between, width: a.width, effective_width: a.effective_width, obstructions: a.obstructions,
            passable_nominal: a.width >= need, passable_now: a.effective_width >= need })),
          doors: S.doors.map((d) => ({ id: d.id, width: d.width, height: d.height, passable: d.width >= need })) }
      },
      // NSKO: what fits where. Open floor (keeping marked lanes clear), then headroom over each area.
      fits_where: ({ width, depth, height }) => {
        const found = T.find_free_floor({ width, depth, limit: 400, respect_markings: true, step_m: 1 }).areas
        const fits = [], too_low = []
        for (const a of found) {
          const lo = T.lowest_overhead({ x0: a.x_min, y0: a.y_min, x1: a.x_max, y1: a.y_max })
          const head = lo.lowest_overhead_m == null ? S.envelope.clear_height : lo.lowest_overhead_m
          const cx = (a.x_min + a.x_max) / 2, cy = (a.y_min + a.y_max) / 2
          let near = null
          for (const d of S.doors) { if (d.kind !== 'dock') continue; const dist = Math.hypot(cx - d.center[0], cy - d.center[1]); if (!near || dist < near.distance_m) near = { id: d.id, distance_m: r1(dist) } }
          const item = { ...a, headroom_m: r2(head), clear_above_m: r2(head - height), nearest_dock: near, limited_by: lo.element ? lo.element.id : null }
          ;(head >= height ? fits : too_low).push(item)
        }
        fits.sort((p, q) => p.nearest_dock.distance_m - q.nearest_dock.distance_m)
        too_low.sort((p, q) => p.headroom_m - q.headroom_m)
        return { requested_m: { width, depth, height }, fits: fits.length, best: fits[0] || null, others: fits.slice(1), too_low, too_low_count: too_low.length }
      },
    }
    return { T, byId, find }
  }

  // Metric formatting: 4.4 -> "4.4 m"
  const m = (x) => `${(Math.round(x * 10) / 10).toLocaleString('en-GB')} m`
  root.NSKOTools = { makeTools, m }
})(window)
