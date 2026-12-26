/*
 * NSKO Factory: the line planner.
 *
 * Turns one line of text ("a line that makes 3,000 battery packs a day") into
 * a line spec for the simulation engine (vendor/des.js).
 *
 * In the open source original, an AI model writes this spec. This demo runs
 * with no AI key and no network, so the step is done here by matching the
 * line against NSKO route templates. The routes, cycle times and failure
 * rates below are NSKO sample figures written for this demo: Simulated data.
 * The simulation, sizing and bottleneck that follow are computed for real.
 */
;(function (root) {
  'use strict'

  const H = 3600, M = 60

  // kind = the machine we draw: cell, robot, press, oven, tester, bench, packer, tanks
  const ROUTES = [
    {
      key: 'battery', words: ['battery', 'batteries', 'cell pack', 'packs', 'energy storage'],
      title: 'Battery pack line', product: { name: 'pack', unit: 'packs' }, perDay: 3000,
      stations: [
        { id: 'grade', name: 'Cell grading', kind: 'cell', ct: 38, cv: 0.05, buffer: 6, mtbf: 9 * H, mttr: 15 * M, input: 'cells' },
        { id: 'stack', name: 'Module stacking', kind: 'robot', ct: 55, cv: 0.06, buffer: 6, mtbf: 6 * H, mttr: 12 * M },
        { id: 'weld', name: 'Laser welding', kind: 'cell', ct: 74, cv: 0.05, buffer: 6, mtbf: 5 * H, mttr: 22 * M },
        { id: 'encl', name: 'Enclosure press', kind: 'press', ct: 30, cv: 0.04, buffer: 6, mtbf: 8 * H, mttr: 25 * M, input: 'sheet' },
        { id: 'leak', name: 'Leak test', kind: 'tester', ct: 44, cv: 0.06, buffer: 6, mtbf: 12 * H, mttr: 10 * M },
        { id: 'assy', name: 'Pack assembly', kind: 'bench', ct: 112, cv: 0.12, buffer: 6, after: ['weld', 'leak'] },
        { id: 'eol', name: 'End of line test', kind: 'tester', ct: 58, cv: 0.05, buffer: 8, mtbf: 10 * H, mttr: 15 * M, yield: 0.99 },
        { id: 'pack', name: 'Pack and palletise', kind: 'packer', ct: 15, cv: 0.08, buffer: 10 },
      ],
    },
    {
      key: 'ebike', words: ['bike', 'bikes', 'e-bike', 'ebike', 'bicycle', 'scooter', 'motor'],
      title: 'E-bike motor line', product: { name: 'motor', unit: 'motors' }, perDay: 2000,
      stations: [
        { id: 'stamp', name: 'Lamination press', kind: 'press', ct: 22, cv: 0.04, buffer: 8, mtbf: 6 * H, mttr: 25 * M, input: 'steel' },
        { id: 'wind', name: 'Coil winding', kind: 'cell', ct: 150, cv: 0.08, buffer: 6, mtbf: 3 * H, mttr: 15 * M },
        { id: 'cure', name: 'Varnish oven', kind: 'oven', ct: 2400, cv: 0.02, batch: 40, buffer: 50, mtbf: 30 * H, mttr: 40 * M },
        { id: 'magnet', name: 'Magnet robot', kind: 'robot', ct: 70, cv: 0.06, buffer: 6, mtbf: 5 * H, mttr: 12 * M, input: 'ring' },
        { id: 'shell', name: 'Shell turning', kind: 'cell', ct: 180, cv: 0.05, buffer: 6, mtbf: 8 * H, mttr: 30 * M, input: 'billet' },
        { id: 'assy', name: 'Motor assembly', kind: 'bench', ct: 95, cv: 0.15, buffer: 6, after: ['cure', 'magnet', 'shell'] },
        { id: 'eol', name: 'End of line test', kind: 'tester', ct: 62, cv: 0.06, buffer: 8, mtbf: 10 * H, mttr: 15 * M, yield: 0.985 },
        { id: 'pack', name: 'Box and palletise', kind: 'packer', ct: 18, cv: 0.08, buffer: 10 },
      ],
    },
    {
      key: 'bakery', words: ['bread', 'bakery', 'loaf', 'loaves', 'croissant', 'croissants', 'pastry', 'pastries', 'biscuit', 'cake'],
      title: 'Bakery line', product: { name: 'rack', unit: 'loaves', perToken: 20 }, perDay: 20000,
      calendar: { shifts: 2, hoursPerShift: 8, startHour: 4 },
      stations: [
        { id: 'mix', name: 'Dough mixer', kind: 'tanks', ct: 600, cv: 0.05, batch: 20, buffer: 40, mtbf: 20 * H, mttr: 20 * M, input: 'flour' },
        { id: 'divide', name: 'Divider and moulder', kind: 'press', ct: 32, cv: 0.05, buffer: 8, mtbf: 10 * H, mttr: 15 * M },
        { id: 'proof', name: 'Prover', kind: 'oven', ct: 3000, cv: 0.02, batch: 30, buffer: 36, mtbf: 40 * H, mttr: 30 * M },
        { id: 'bake', name: 'Tunnel oven', kind: 'oven', ct: 1800, cv: 0.02, batch: 20, buffer: 26, mtbf: 40 * H, mttr: 45 * M },
        { id: 'cool', name: 'Spiral cooler', kind: 'tanks', ct: 3600, cv: 0.02, batch: 45, buffer: 50 },
        { id: 'slice', name: 'Slice and bag', kind: 'packer', ct: 38, cv: 0.06, buffer: 8, mtbf: 6 * H, mttr: 10 * M },
        { id: 'check', name: 'Checkweigher', kind: 'tester', ct: 22, cv: 0.04, buffer: 8, yield: 0.995 },
      ],
    },
    {
      key: 'drinks', words: ['can', 'cans', 'bottle', 'bottles', 'drink', 'drinks', 'juice', 'water', 'beer', 'brewery', 'soda'],
      title: 'Canning line', product: { name: 'tray', unit: 'cans', perToken: 24 }, perDay: 90000,
      stations: [
        { id: 'depal', name: 'Can depalletiser', kind: 'robot', ct: 11, cv: 0.05, buffer: 10, mtbf: 8 * H, mttr: 10 * M, input: 'cans' },
        { id: 'rinse', name: 'Rinser', kind: 'cell', ct: 10, cv: 0.04, buffer: 10 },
        { id: 'fill', name: 'Filler and seamer', kind: 'tanks', ct: 13, cv: 0.04, buffer: 10, mtbf: 4 * H, mttr: 12 * M },
        { id: 'past', name: 'Tunnel pasteuriser', kind: 'oven', ct: 1200, cv: 0.02, batch: 100, buffer: 120, mtbf: 30 * H, mttr: 30 * M },
        { id: 'insp', name: 'Fill level check', kind: 'tester', ct: 9, cv: 0.04, buffer: 10, yield: 0.997 },
        { id: 'case', name: 'Case packer', kind: 'packer', ct: 12, cv: 0.06, buffer: 10, mtbf: 6 * H, mttr: 15 * M },
        { id: 'pal', name: 'Palletiser', kind: 'robot', ct: 40, cv: 0.06, batch: 4, buffer: 16 },
      ],
    },
    {
      key: 'furniture', words: ['chair', 'chairs', 'table', 'tables', 'furniture', 'desk', 'desks', 'sofa', 'cabinet', 'kitchen'],
      title: 'Furniture line', product: { name: 'chair', unit: 'chairs' }, perDay: 1500,
      stations: [
        { id: 'saw', name: 'Panel saw', kind: 'press', ct: 40, cv: 0.06, buffer: 8, mtbf: 10 * H, mttr: 20 * M, input: 'boards' },
        { id: 'cnc', name: 'CNC router', kind: 'cell', ct: 120, cv: 0.08, buffer: 6, mtbf: 6 * H, mttr: 25 * M },
        { id: 'sand', name: 'Sanding robot', kind: 'robot', ct: 70, cv: 0.08, buffer: 6, mtbf: 8 * H, mttr: 15 * M },
        { id: 'frame', name: 'Frame welding', kind: 'robot', ct: 85, cv: 0.06, buffer: 6, mtbf: 7 * H, mttr: 20 * M, input: 'tube' },
        { id: 'coat', name: 'Powder coat oven', kind: 'oven', ct: 1800, cv: 0.02, batch: 30, buffer: 40, mtbf: 30 * H, mttr: 40 * M },
        { id: 'assy', name: 'Assembly', kind: 'bench', ct: 160, cv: 0.15, buffer: 6, after: ['sand', 'coat'] },
        { id: 'qc', name: 'Final check', kind: 'tester', ct: 45, cv: 0.08, buffer: 8, yield: 0.99 },
        { id: 'pack', name: 'Flat pack', kind: 'packer', ct: 30, cv: 0.08, buffer: 10 },
      ],
    },
    {
      key: 'electronics', words: ['phone', 'phones', 'laptop', 'electronics', 'circuit', 'board', 'boards', 'sensor', 'sensors', 'drone', 'drones', 'robot', 'robots', 'camera'],
      title: 'Electronics assembly line', product: { name: 'unit', unit: 'units' }, perDay: 1200,
      stations: [
        { id: 'smt', name: 'Board placement', kind: 'cell', ct: 45, cv: 0.05, buffer: 8, mtbf: 8 * H, mttr: 20 * M, input: 'boards' },
        { id: 'reflow', name: 'Reflow oven', kind: 'oven', ct: 420, cv: 0.02, batch: 12, buffer: 20, mtbf: 30 * H, mttr: 30 * M },
        { id: 'aoi', name: 'Optical inspection', kind: 'tester', ct: 38, cv: 0.05, buffer: 8, yield: 0.985 },
        { id: 'case', name: 'Housing moulding', kind: 'press', ct: 60, cv: 0.05, buffer: 8, mtbf: 10 * H, mttr: 25 * M, input: 'resin' },
        { id: 'assy', name: 'Final assembly', kind: 'bench', ct: 240, cv: 0.14, buffer: 6, after: ['aoi', 'case'] },
        { id: 'cal', name: 'Calibration', kind: 'robot', ct: 150, cv: 0.06, buffer: 6, mtbf: 12 * H, mttr: 15 * M },
        { id: 'test', name: 'Function test', kind: 'tester', ct: 90, cv: 0.06, buffer: 8, yield: 0.99 },
        { id: 'pack', name: 'Box and label', kind: 'packer', ct: 25, cv: 0.08, buffer: 10 },
      ],
    },
  ]

  // a general route for anything the templates do not know
  const GENERAL = {
    key: 'general', words: [], title: 'Assembly line', product: { name: 'part', unit: 'parts' }, perDay: 1000,
    stations: [
      { id: 'cut', name: 'Cutting', kind: 'press', ct: 30, cv: 0.05, buffer: 8, mtbf: 8 * H, mttr: 20 * M, input: 'stock' },
      { id: 'mach', name: 'Machining', kind: 'cell', ct: 140, cv: 0.07, buffer: 6, mtbf: 6 * H, mttr: 25 * M },
      { id: 'weld', name: 'Robot welding', kind: 'robot', ct: 80, cv: 0.06, buffer: 6, mtbf: 7 * H, mttr: 15 * M },
      { id: 'paint', name: 'Paint oven', kind: 'oven', ct: 1500, cv: 0.02, batch: 24, buffer: 30, mtbf: 30 * H, mttr: 30 * M },
      { id: 'assy', name: 'Assembly', kind: 'bench', ct: 110, cv: 0.14, buffer: 6 },
      { id: 'test', name: 'Final test', kind: 'tester', ct: 50, cv: 0.06, buffer: 8, yield: 0.99 },
      { id: 'pack', name: 'Pack', kind: 'packer', ct: 20, cv: 0.08, buffer: 10 },
    ],
  }

  function parseQty(text) {
    const t = text.toLowerCase().replace(/(\d),(\d{3})/g, '$1$2')
    const m = t.match(/(\d+(?:\.\d+)?)\s*(k|thousand|m|million)?\b/)
    if (!m) return null
    let n = parseFloat(m[1])
    if (m[2] === 'k' || m[2] === 'thousand') n *= 1000
    if (m[2] === 'm' || m[2] === 'million') n *= 1e6
    let per = 'day'
    if (/\b(an|per|each|every|a)\s+hour\b|\/\s*h(ou)?r?\b|hourly/.test(t)) per = 'hour'
    else if (/\b(a|per|each|every)\s+week\b|weekly/.test(t)) per = 'week'
    else if (/\b(a|per|each|every)\s+(month)\b|monthly/.test(t)) per = 'month'
    else if (/\b(a|per|each|every)\s+(year)\b|yearly|annually/.test(t)) per = 'year'
    return { n, per }
  }

  function parseShifts(text) {
    const t = text.toLowerCase()
    if (/24\s*\/\s*7|round the clock|three shifts|3 shifts/.test(t)) return 3
    if (/one shift|1 shift|single shift/.test(t)) return 1
    if (/two shifts|2 shifts/.test(t)) return 2
    return null
  }

  function pickRoute(text) {
    const t = ' ' + text.toLowerCase().replace(/[^a-z0-9\- ]/g, ' ') + ' '
    let best = null, score = 0
    for (const r of ROUTES) {
      let s = 0
      for (const w of r.words) if (t.includes(' ' + w + ' ') || t.includes(' ' + w + 's ')) s += w.length
      if (s > score) { score = s; best = r }
    }
    return best || GENERAL
  }

  /** text -> { spec, notes[] } */
  function planLine(text) {
    text = String(text || '').trim().slice(0, 160)
    const r = pickRoute(text)
    const notes = []
    const cal = Object.assign({ shifts: 2, hoursPerShift: 8, startHour: 6 }, r.calendar || {})
    const sh = parseShifts(text)
    if (sh) cal.shifts = sh
    const q = parseQty(text)
    let perDay = r.perDay
    if (q && q.n > 0) {
      const workDays = { day: 1, week: 5, month: 21, year: 250 }
      perDay = q.per === 'hour' ? q.n * cal.shifts * cal.hoursPerShift : q.n / (workDays[q.per] || 1)
    } else notes.push(`No volume given: assumed ${r.perDay.toLocaleString('en-GB')} ${r.product.unit} a day`)
    // keep the floor drawable: a sensible range for one line
    const lo = r.perDay / 20, hi = r.perDay * 4
    if (perDay > hi) { notes.push(`Volume capped at one line's worth (${Math.round(hi).toLocaleString('en-GB')} a day)`); perDay = hi }
    if (perDay < lo) { notes.push(`Volume raised to a minimum line (${Math.round(lo).toLocaleString('en-GB')} a day)`); perDay = lo }
    if (r === GENERAL) notes.push('Product not recognised: general assembly route used')
    const spec = {
      id: 'nsko-' + r.key,
      prompt: text,
      title: r.title,
      product: r.product,
      demand: { perDay: Math.round(perDay) },
      calendar: cal,
      sizing: { targetUtil: 0.85 },
      release: 'capacity',
      seed: 7,
      stations: r.stations.map((s) => Object.assign({}, s)),
    }
    return { spec, notes, route: r.key }
  }

  root.NSKOPlanner = { planLine, ROUTES, GENERAL }
})(typeof globalThis !== 'undefined' ? globalThis : window)
