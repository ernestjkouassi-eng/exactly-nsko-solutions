/*
 * NSKO Circuit: the app. One thing to try: press "Check this board". The board wakes,
 * a scan line reads it, and each mistake the checker found is pointed out on the board.
 * Every point comes from a real run of the open-source checker on our sample board
 * (data/run.js, made by ../sample/export_run.py). Simulated data.
 *
 * ?record=1 plays the 7-second film take on the page clock via window.__recordFrame(t).
 * Time comes from performance.now() only (frame-capture skill: no setTimeout timing).
 */
;(function () {
  'use strict'
  // the silkscreen is drawn with our fonts, so wait for them before building the board
  Promise.all(['500 20px Inter', '600 20px D-DIN', '400 20px Inter'].map((f) => document.fonts.load(f))).then(main, main)
  function main() {
  const T = window.THREE
  const CFG = window.NSKO_CONFIG
  const RUN = window.CIRCUIT_RUN
  const BOARD = window.CIRCUIT_BOARD
  const $ = (id) => document.getElementById(id)
  const params = new URLSearchParams(location.search)
  const RECORD = params.get('record') === '1'

  document.title = CFG.NAME
  document.querySelectorAll('[data-name]').forEach((e) => (e.textContent = CFG.NAME))
  document.querySelectorAll('[data-line]').forEach((e) => (e.textContent = CFG.LINE))
  if (RECORD) document.body.classList.add('record')

  const view = new window.NSKOCircuitScene($('gl'), BOARD, { preserve: RECORD })
  const cam = view.camera
  const points = RUN.points
  view.setMarkers(points)

  /* ------------------------------------------------------------ list */
  const list = $('list')
  const sevWord = { error: 'Must fix', warning: 'Should fix', info: 'Check' }
  points.forEach((p, i) => {
    const li = document.createElement('li')
    li.innerHTML = `<span class="n">${i + 1}</span><span class="h"></span><span class="s"></span>`
    li.querySelector('.h').textContent = p.title
    const sev = document.createElement('span'); sev.className = 'sev'; sev.textContent = sevWord[p.severity] || ''
    li.querySelector('.h').appendChild(sev)
    li.querySelector('.s').textContent = p.say
    li.addEventListener('click', () => focus(i, true))
    list.appendChild(li)
  })
  const rows = [...list.children]
  const labels = points.map((p, i) => {
    const d = document.createElement('div'); d.className = 'lab'
    d.innerHTML = `<span class="n">${i + 1}</span><span class="h"></span>`
    d.querySelector('.h').textContent = p.title
    $('labels').appendChild(d)
    return d
  })

  $('meta').textContent = `${BOARD.parts.length} parts · 2 layers · ${BOARD.board.w} × ${BOARD.board.h} mm`

  // every note sheet: our plain-English reading first, then the checker's own words
  const PLAIN = {
    'DS-001': 'No datasheets or part numbers, so the review is a consistency check only',
    'SS-001': 'No part numbers yet, so the parts cannot be ordered',
    'FD-001': 'No alignment marks for the placement machine',
    'PR-001': 'A data line has no pull-up resistor',
    'NT-001': 'A connection touches only one pin',
    'PM-002': 'A part sits close to the board edge',
    'PU-001': 'The reset pin has no pull-up resistor',
    'RS-001': 'The 12 V input has no declared source',
    'TE-001': 'No test points for checking the board after it is made',
    'XT-001': 'Crystal load capacitors are out of spec',
    'CC-DET': 'Narrowest track on a power connection',
    'DC-DET': 'Decoupling capacitors found on a supply',
    'DO-DET': 'Circuit block the checker recognised',
    'LA-AUD': 'LED driven straight from a chip pin',
    'LC-007': 'Part lifecycle check was not run',
    'MI-DET': 'Memory chip found and its processor',
    'OR-001': 'Some small parts are turned differently from the rest',
    'PR-DET': 'Power regulator found',
    'TB-001': 'Small part that could stand up on one end when soldered',
    'TS-DET': 'Ground vias counted',
    'VD-DET': 'Voltage divider found',
    'XL-DET': 'Crystal found',
  }
  const sevName = { error: 'Error', warning: 'Warning', info: 'Information' }
  $('allLead').textContent = `${RUN.findings.length} notes from one run of the checker: ${RUN.counts.error} errors, ${RUN.counts.warning} warnings, ${RUN.counts.info} for information. Each row gives our plain reading, then the checker's own words. Simulated data.`
  for (const f of RUN.findings) {
    const r = document.createElement('div'); r.className = 'r'
    const b = document.createElement('b'); b.textContent = `${sevName[f.severity] || f.severity} · ${f.source}`
    const s = document.createElement('span')
    const plain = document.createElement('span'); plain.className = 'plain'; plain.textContent = PLAIN[f.rule_id] || 'Checker note'
    const raw = document.createElement('span'); raw.className = 'raw'; raw.textContent = `Checker's words: ${f.summary}`
    s.append(plain, raw)
    r.append(b, s); $('allRows').appendChild(r)
  }
  const sheet = (id, on) => $(id).classList.toggle('open', on)
  $('openCredits').onclick = () => sheet('credits', true)
  $('openAll').onclick = () => sheet('all', true)
  document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => b.closest('.sheet').classList.remove('open')))

  /* ---------------------------------------------------------- camera */
  const portrait = () => innerWidth / innerHeight < 1
  // The aim point is placed in the free part of the screen (left of the panel, or above
  // the sheet on a phone) by a camera view offset, so targets are the real centres.
  function home(drift = 0) {
    if (portrait()) return { pos: new T.Vector3(0.6 * Math.sin(drift), 7.4, 4.6), tgt: new T.Vector3(0, 0, 0.05) }
    const a = -0.32 + drift * 0.5
    return { pos: new T.Vector3(9.2 * Math.sin(a), 6.2, 9.0 * Math.cos(a)), tgt: new T.Vector3(0, 0.0, 0.1) }
  }
  function near(i, drift = 0) {
    const m = view.markers[i], c = m.center
    const d = Math.max(1.9, m.radius * 7.5) * (portrait() ? 0.72 : 1) // tall screens see wider, so come closer
    const off = portrait() ? new T.Vector3(0.25 * d * Math.sin(drift), 0.95 * d, 0.6 * d) : new T.Vector3(0.45 * d * Math.sin(-0.25 + drift), 0.62 * d, 0.85 * d)
    return { pos: c.clone().add(off), tgt: c.clone() }
  }
  const lerpV = (a, b, k) => a.clone().lerp(b, k)
  const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k))
  // updateMatrixWorld here, so labels projected before the next render use this frame's camera
  function placeCam(v) { cam.position.copy(v.pos); cam.lookAt(v.tgt); cam.updateMatrixWorld(); view.camTarget = v.tgt }

  const controls = new T.OrbitControls(cam, $('gl'))
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.minDistance = 1.4
  controls.maxDistance = 14
  controls.maxPolarAngle = Math.PI * 0.46
  controls.enabled = false

  /* -------------------------------------------------------- timeline */
  // one function sets everything for time t, so the film and the app match exactly
  const TL = { wake: [0.25, 1.0], scan: [1.2, 2.6], first: 2.7, step: 0.42, focus: 5.8 }
  const nP = points.length

  function apply(t, opts = {}) {
    view.setWake(ease((t - TL.wake[0]) / (TL.wake[1] - TL.wake[0])))
    const sf = (t - TL.scan[0]) / (TL.scan[1] - TL.scan[0])
    view.setScan(sf)
    const prog = Math.max(0, Math.min(1, sf))
    $('progress').classList.toggle('on', t > TL.scan[0] - 0.1)
    $('bar').style.width = (prog * 100).toFixed(1) + '%'
    $('ptext').textContent = sf < 0.5 ? 'Reading the schematic and layout' : sf < 1 ? 'Checking parts, nets and placement' : `Done. ${nP} points to fix, ${RUN.findings.length} notes in all`
    let active = -1
    for (let i = 0; i < nP; i++) {
      const k = (t - (TL.first + i * TL.step)) / 0.35
      const shown = Math.max(0, Math.min(1, k))
      rows[i].classList.toggle('on', shown > 0)
      if (shown > 0 && t < TL.focus) active = i
    }
    if (t >= TL.focus) active = opts.focusIdx != null ? opts.focusIdx : 0
    if (opts.forceActive != null) active = opts.forceActive
    $('panel').classList.toggle('started', t > TL.scan[0] - 0.1)
    // compact detail for phones and the upright film: the point in focus, in full
    if (active >= 0) {
      const p = points[active]
      $('dn').textContent = String(active + 1)
      $('dt').textContent = p.title
      $('dsev').textContent = sevWord[p.severity] || ''
      $('ds').textContent = p.say
    }
    $('detail').classList.toggle('on', active >= 0)
    for (let i = 0; i < nP; i++) {
      const k = Math.max(0, Math.min(1, (t - (TL.first + i * TL.step)) / 0.35))
      view.markerState(i, k, i === active ? 1 : 0)
      rows[i].classList.toggle('active', i === active)
      labels[i].classList.toggle('active', i === active)
    }
    $('sum').classList.toggle('on', t > TL.first + nP * TL.step)
    $('sum').textContent = `${RUN.counts.error} errors and ${RUN.counts.warning} warnings found. It missed one we planted: the memory chip U3 has no decoupling capacitor.`
    $('openAll').hidden = !(t > TL.first + nP * TL.step) || RECORD
    $('go').disabled = t > 0 && t < TL.focus
    $('go').textContent = t > 0 && t < TL.scan[1] ? 'Checking' : t > 0 ? 'Check again' : 'Check this board'
    return active
  }

  function filmCamera(t) {
    // slow push in while it wakes and scans, a gentle drift, then fly to the first point
    const drift = Math.min(t, 7) * 0.045
    const h0 = home(drift)
    const far = { pos: h0.pos.clone().multiplyScalar(1.12), tgt: h0.tgt }
    let v = { pos: lerpV(far.pos, h0.pos, ease(t / 2.6)), tgt: h0.tgt }
    if (t > TL.focus - 0.4) {
      const k = ease((t - (TL.focus - 0.4)) / 1.1)
      const n = near(0, drift)
      v = { pos: lerpV(v.pos, n.pos, k), tgt: lerpV(v.tgt, n.tgt, k) }
    }
    placeCam(v)
  }

  /* ---------------------------------------------------------- labels */
  function placeLabels() {
    for (let i = 0; i < nP; i++) {
      const m = view.markers[i]
      const p = view.project(m.anchor)
      const vis = m.k > 0 && !p.behind
      labels[i].style.opacity = vis ? Math.min(1, m.k * 2) : 0
      // keep the bubble on screen: near the right edge it opens to the left of its dot
      const flip = p.x + labels[i].offsetWidth > innerWidth - 12
      labels[i].classList.toggle('flip', flip)
      labels[i].style.transform = flip
        ? `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(calc(-100% + 0.78rem), -50%)`
        : `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-0.78rem, -50%)`
    }
  }

  /* ------------------------------------------------------ interactive */
  const state = { start: -1, fly: null, focusIdx: null }
  const now = () => performance.now() / 1000

  function focus(i, fly) {
    state.focusIdx = i
    if (state.start < 0) return
    const from = { pos: cam.position.clone(), tgt: controls.target.clone() }
    state.fly = { from, to: near(i), t0: now(), dur: 1.1 }
  }

  $('go').addEventListener('click', () => {
    state.start = now(); state.focusIdx = null; state.fly = null
    controls.enabled = false
  })

  function resize() {
    view.setSize(innerWidth, innerHeight)
    if (portrait()) view.stage.setFrame(0.5, 0.33)
    else {
      const r = $('panel').getBoundingClientRect()
      view.stage.setFrame(Math.max(0.3, (r.left / 2) / innerWidth), 0.52)
    }
  }
  addEventListener('resize', resize)
  resize()

  function frame() {
    const tn = now()
    if (state.start < 0) {
      // idle: board asleep, slow drift
      apply(0)
      placeCam(home(Math.sin(tn * 0.15) * 0.15))
      controls.target.copy(view.camTarget)
    } else {
      const t = tn - state.start
      apply(t, { focusIdx: state.focusIdx != null ? state.focusIdx : 0 })
      if (t < TL.focus + 0.8 && !state.fly) {
        filmCamera(t)
        controls.target.copy(view.camTarget)
      } else {
        if (state.fly) {
          const k = ease((tn - state.fly.t0) / state.fly.dur)
          cam.position.copy(lerpV(state.fly.from.pos, state.fly.to.pos, k))
          controls.target.copy(lerpV(state.fly.from.tgt, state.fly.to.tgt, k))
          cam.lookAt(controls.target)
          if (k >= 1) state.fly = null
        }
        controls.enabled = !state.fly
        if (controls.enabled) controls.update()
      }
    }
    placeLabels()
    view.render(tn)
    requestAnimationFrame(frame)
  }

  /* ---------------------------------------------------------- record */
  function recordFrame(t) {
    apply(t)
    filmCamera(t)
    placeLabels()
    view.render(t)
  }

  document.fonts.ready.then(() => {
    $('loading').classList.add('gone')
    if (RECORD) {
      window.__recording = true
      window.__recordFrame = recordFrame
      recordFrame(0)
      window.__ready = true
    } else {
      requestAnimationFrame(frame)
      requestAnimationFrame(() => requestAnimationFrame(() => (window.__ready = true)))
    }
  })
  }
})()
