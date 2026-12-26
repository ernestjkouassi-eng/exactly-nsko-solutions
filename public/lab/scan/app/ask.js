/*
 * NSKO Scan: turns a plain question into tool calls and a short answer.
 *
 * Follows the offline rule router in VoxelMind (web/src/ask/voxelmind.js, MIT,
 * Copyright (c) 2026 Daniel Caban): match the question, run deterministic tools,
 * write the answer from their results. The upstream can also hand questions to a
 * language model; this demo never does, so it needs no key and no network.
 * Every number in an answer comes from a tool result.
 */
;(function (root) {
  'use strict'
  const { m } = root.NSKOTools
  const num = (s) => parseFloat(String(s).replace(',', '.'))

  function ask(q, tools) {
    const T = tools.T, byId = tools.byId
    const s = String(q || '').toLowerCase().replace(/×/g, 'x')
    const used = []
    const call = (name, args) => { used.push(name); return T[name](args || {}) }

    // "6 x 4", "6m by 4m", optional "5 m tall/high"
    const dims = s.match(/(\d+(?:[.,]\d+)?)\s*m?\s*(?:x|by)\s*(\d+(?:[.,]\d+)?)\s*m?/)
    const tall = s.match(/(\d+(?:[.,]\d+)?)\s*m?\s*(?:tall|high|height)/) || s.match(/(?:tall|high|height)\D{0,12}(\d+(?:[.,]\d+)?)/)
    const width = s.match(/(\d+(?:[.,]\d+)?)\s*m?\s*(?:wide|width|forklift|truck|vehicle)/)

    // 1. What fits where (NSKO): open floor plus headroom.
    if (dims && /(fit|go|put|place|space|room|where|block|stack|area)/.test(s)) {
      const w = num(dims[1]), d = num(dims[2]), h = tall ? num(tall[1]) : 2
      const r = call('fits_where', { width: w, depth: d, height: h })
      used.splice(1, 0, 'find_free_floor', 'lowest_overhead')
      if (!r.best) return { kind: 'none', text: `Nothing ${m(w)} × ${m(d)} with ${m(h)} of headroom is free right now.`, facts: [['Spots too low', String(r.too_low_count)]], tools: used, result: r }
      const b = r.best
      const more = r.fits - 1
      const low = r.too_low.length ? r.too_low[0] : null
      const lowEl = low && low.limited_by ? byId[low.limited_by] : null
      return {
        kind: 'fit',
        text: `It fits ${m(b.nearest_dock.distance_m)} from dock ${b.nearest_dock.id}, with ${m(b.clear_above_m)} to spare above.`,
        facts: [['Floor', `${w} × ${d} m`], ['Headroom', m(b.headroom_m)], ['Spare above', m(b.clear_above_m)], ['Other spots that fit', String(more)]],
        note: low ? `${r.too_low_count} other open ${r.too_low_count === 1 ? 'spot is' : 'spots are'} too low: a ${lowEl ? lowEl.class : 'service'} runs at ${m(low.headroom_m)}.` : '',
        tools: used, result: r, best: b, height: h, others: r.others, rejected: r.too_low.map((a) => ({ area: a, element: a.limited_by ? byId[a.limited_by] : null })),
      }
    }

    // 2. Can a vehicle get through.
    if (/(forklift|truck|vehicle|reach|pallet jack)/.test(s) || (/aisle/.test(s) && width)) {
      const vw = width ? num(width[1]) : 1.2
      const r = call('check_vehicle_routes', { vehicle_width: vw, safety_margin: 0.3 })
      const blocked = r.aisles.filter((a) => !a.passable_now)
      const tight = r.aisles.filter((a) => a.passable_now && a.effective_width < a.width)
      const need = vw + 0.6
      let text = blocked.length ? `${blocked.map((a) => a.id).join(', ')} ${blocked.length > 1 ? 'are' : 'is'} blocked for a ${m(vw)} vehicle.` : `Yes. Every aisle takes a ${m(vw)} vehicle with 0.3 m each side.`
      return {
        kind: 'route', text,
        facts: [['Needs', m(need)], ['Aisles', String(r.aisles.length)], ['Narrowest now', m(Math.min(...r.aisles.map((a) => a.effective_width)))], ['Blocked', String(blocked.length)]],
        note: tight.length ? `${tight[0].id} is down to ${m(tight[0].effective_width)}: pallet ${tight[0].obstructions.join(', ')} is left in it.` : '',
        tools: used, result: r, aisles: r.aisles, obstructions: [].concat(...r.aisles.map((a) => a.obstructions)).map((id) => byId[id]).filter(Boolean),
      }
    }

    // 3. Empty slots.
    if (/(empty|free|open|spare).{0,12}(slot|location|position|bay)/.test(s) || /slots?.{0,10}(empty|free)/.test(s)) {
      const lv = (s.match(/level\s*(\d)/) || [])[1]
      const rk = (s.match(/\br(\d)\b/) || [])[1]
      const r = call('find_empty_slots', { level: lv ? +lv : undefined, rack_id: rk ? 'R' + rk : undefined, limit: 80 })
      const per = {}; r.slots.forEach((x) => { per[x.rack] = (per[x.rack] || 0) + 1 })
      const top = Object.entries(per).sort((a, b) => b[1] - a[1])[0]
      return {
        kind: 'slots',
        text: `${r.count} empty pallet slots${lv ? ' on level ' + lv : ''}${rk ? ' in R' + rk : ''}. Most are in ${top ? top[0] : '-'}.`,
        facts: [['Empty', String(r.count)], ['Most in', top ? `${top[0]} (${top[1]})` : '-'], ['Level', lv || 'All'], ['Racks', String(Object.keys(per).length)]],
        tools: used, result: r, slots: r.slots,
      }
    }

    // 4. How full.
    if (/(full|utili[sz]ation|capacity|occupied|stock level|how much space)/.test(s)) {
      const r = call('rack_utilization', {})
      const occ = r.racks.reduce((a, x) => a + x.occupied, 0), tot = r.racks.reduce((a, x) => a + x.total, 0)
      const sorted = [...r.racks].sort((a, b) => b.utilization - a.utilization)
      return {
        kind: 'util',
        text: `The racks are ${Math.round((100 * occ) / tot)}% full: ${occ} of ${tot} pallet slots. ${sorted[0].id} is the fullest.`,
        facts: [['Full', `${Math.round((100 * occ) / tot)}%`], ['Slots used', `${occ} / ${tot}`], ['Fullest', `${sorted[0].id} ${Math.round(sorted[0].utilization * 100)}%`], ['Emptiest', `${sorted[sorted.length - 1].id} ${Math.round(sorted[sorted.length - 1].utilization * 100)}%`]],
        tools: used, result: r, racks: r.racks,
      }
    }

    // 5. Headroom over an aisle.
    const aisle = (s.match(/\ba(\d)\b|aisle\s*(\d)/) || []).slice(1).find(Boolean)
    if (/(headroom|clearance|overhead|how high|ceiling)/.test(s)) {
      const r = aisle ? call('lowest_overhead', { aisle: 'A' + aisle }) : call('lowest_overhead', { x0: 0, y0: 0, x1: 48, y1: 30 })
      const el = r.element
      return {
        kind: 'head',
        text: r.lowest_overhead_m == null ? 'Nothing hangs over that area.' : `The lowest thing overhead${aisle ? ' in A' + aisle : ''} is a ${el.class} at ${m(r.lowest_overhead_m)}.`,
        facts: [['Lowest', r.lowest_overhead_m == null ? 'None' : m(r.lowest_overhead_m)], ['What', el ? el.class : '-'], ['Clear height', m(10)], ['Area', aisle ? 'A' + aisle : 'Whole hall']],
        tools: used, result: r, element: el ? byId[el.id] : null,
      }
    }

    // 6. Distance between two things.
    const named = s.toUpperCase().match(/\b[RDCPFMA]\d{1,2}\b/g) || []
    const ids = named.filter((id) => tools.find(id))
    const missing = named.filter((id) => !tools.find(id) && !/^A\d/.test(id))
    if (missing.length && (ids.length + missing.length >= 2 || /(how far|distance|apart|gap|between)/.test(s))) {
      return { kind: 'unknown', text: `I can't find ${missing.join(' or ')} in this scan.`, facts: [['Racks', 'R1 to R5'], ['Doors', 'D1 to D5'], ['Columns', 'C1 to C8'], ['Pallets', 'P1 to P9']], note: 'Ask about the ids shown on the scan.', tools: used }
    }
    if (ids.length >= 2) {
      const r = call('distance_between', { a: ids[0], b: ids[1] })
      return { kind: 'dist', text: `${r.a} and ${r.b} are ${m(r.surface_gap_m)} apart, edge to edge.`, facts: [['Edge to edge', m(r.surface_gap_m)], ['Centre to centre', m(r.centroid_distance_m)]], tools: used, result: r, pair: [tools.find(r.a), tools.find(r.b)] }
    }

    // Anything else: describe the space and suggest questions.
    const r = call('get_scene_summary')
    return {
      kind: 'summary',
      text: `A ${r.envelope.footprint[0]} × ${r.envelope.footprint[1]} m hall, ${m(r.envelope.clear_height)} clear, with ${r.counts.rack} racks and ${r.doors} doors.`,
      facts: [['Floor', `${r.envelope.floor_area.toLocaleString('en-GB')} m²`], ['Free floor', `${r.free_floor_m2.toLocaleString('en-GB')} m²`], ['Pallet slots', `${r.occupied_slots} / ${r.total_slots}`], ['Clear height', m(r.envelope.clear_height)]],
      note: 'Try asking what fits where, or if a forklift gets through.',
      tools: used, result: r,
    }
  }

  root.NSKOAsk = { ask }
})(window)
