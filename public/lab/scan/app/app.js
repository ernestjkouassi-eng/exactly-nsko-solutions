/*
 * NSKO Scan: the page. One thing to try: ask what fits where, and see it
 * measured on the scan. Written by NSKO.
 * ?record=1 plays the film take on the page clock via window.__recordFrame(t).
 */
;(function () {
  'use strict'
  const C = window.NSKO_CONFIG
  const $ = (id) => document.getElementById(id)
  const RECORD = new URLSearchParams(location.search).has('record')
  const T = window.THREE

  document.querySelectorAll('[data-name]').forEach((e) => (e.textContent = C.NAME))
  document.querySelectorAll('[data-line]').forEach((e) => (e.textContent = C.LINE))
  document.title = C.NAME
  if (RECORD) document.body.classList.add('record')

  const S = window.NSKOWarehouse.build()
  const tools = window.NSKOTools.makeTools(S)
  const small = Math.min(innerWidth, innerHeight) < 700
  const view = new window.NSKOScanView($('gl'), S, { record: RECORD, preserve: RECORD, density: RECORD ? 0.42 : small ? 0.2 : 0.3 })
  const [L, Wd] = S.envelope.footprint
  $('scanInfo').textContent = `${view.count.toLocaleString('en-GB')} points · ${L} × ${Wd} m · simulated scan`

  const CHIPS = [C.DEFAULT_QUESTION, 'Can a 1.2 m forklift use every aisle?', 'Empty slots on level 1', 'How full are the racks?']

  /* ------------------------------------------------------------ labels */
  let labels = []
  function setLabels(list) { $('labels').innerHTML = ''; labels = list.map((l) => { const d = document.createElement('div'); d.className = 'lab ' + (l.cls || ''); d.innerHTML = `<b>${l.title}</b>${l.sub ? l.sub : ''}`; $('labels').appendChild(d); return { ...l, el: d } }) }
  function baseLabels() {
    const out = []
    S.objects.filter((o) => o.class === 'rack').forEach((o) => out.push({ cls: 'id', title: o.id, p: [o.centroid[0], o.bbox_max[2] + 0.6, o.bbox_min[1] - 0.2] }))
    S.doors.filter((d) => d.kind === 'dock').forEach((d) => out.push({ cls: 'id', title: d.id, p: [d.center[0], 4.6, d.center[1]] }))
    return out
  }
  function placeLabels() {
    const w = innerWidth, h = innerHeight
    for (const l of labels) { const s = view.project(l.p[0], l.p[1], l.p[2], w, h); l.el.style.left = s.x + 'px'; l.el.style.top = s.y + 'px'
      // Hide a label that would be cut by the screen edge rather than show half of it.
      const inFrame = s.x > 70 && s.x < w - 70 && s.y > 40 && s.y < h - 50
      l.el.style.display = s.on && inFrame && l.p[0] < view.uni.uReveal.value ? '' : 'none' }
  }

  /* ------------------------------------------------------------ answers */
  let current = null
  function show(a, opts) {
    opts = opts || {}
    current = a
    view.clearOverlay()
    const extra = []
    if (a.kind === 'fit') {
      const b = a.best
      view.showFit(b, a.height)
      extra.push({ cls: 'fit', title: 'Fits here', sub: `${b.headroom_m} m headroom`, p: [(b.x_min + b.x_max) / 2, a.height + 0.9, (b.y_min + b.y_max) / 2] })
      a.others.forEach((o, i) => {
        view.showOther(o)
        if (i === 0) extra.push({ title: 'Also fits', sub: `${o.headroom_m} m headroom`, p: [(o.x_min + o.x_max) / 2, 0.6, (o.y_min + o.y_max) / 2] })
      })
      a.rejected.forEach((r, i) => {
        view.showRejected(r.area, r.element)
        if (i === 0) extra.push({ title: 'Too low', sub: `${r.element ? r.element.class : 'service'} at ${r.area.headroom_m} m`, p: [(r.area.x_min + r.area.x_max) / 2, r.area.headroom_m + 0.6, (r.area.y_min + r.area.y_max) / 2] })
      })
    } else if (a.kind === 'route') {
      a.aisles.forEach((x) => view.showStrip(x.x_range[0] + 0.2, x.y_range[0], x.x_range[1] - 0.2, x.y_range[1], 0xe9eaec, x.passable_now ? 0.12 : 0.04))
      a.obstructions.forEach((o) => { view.showElement(o); extra.push({ title: o.id, sub: 'left in the aisle', p: [o.centroid[0], o.bbox_max[2] + 0.6, o.centroid[1]] }) })
    } else if (a.kind === 'slots') {
      a.slots.forEach((s) => { const o = { bbox_min: [s.center[0] - 0.45, s.center[1] - 0.55, s.center[2] - 0.6], bbox_max: [s.center[0] + 0.45, s.center[1] + 0.55, s.center[2] + 0.5] }; view.showElement(o) })
    } else if (a.kind === 'util') {
      const top = [...a.racks].sort((p, q) => q.utilization - p.utilization)[0]
      a.racks.forEach((r) => { const o = tools.byId[r.id]; extra.push({ title: `${Math.round(r.utilization * 100)}%`, sub: r.id, p: [o.centroid[0], o.bbox_max[2] + 1.2, o.centroid[1]] }) })
      view.showElement(tools.byId[top.id])
    } else if (a.kind === 'head' && a.element) {
      view.showElement(a.element)
      extra.push({ title: `${a.result.lowest_overhead_m} m`, sub: a.element.class, p: [a.element.centroid[0], a.element.bbox_min[2] - 0.4, a.element.centroid[1]] })
    } else if (a.kind === 'dist') {
      a.pair.forEach((o) => view.showElement(o))
    }
    setLabels(baseLabels().concat(extra))
    $('answer').textContent = a.text
    $('facts').innerHTML = a.facts.slice(0, 4).map(([k, v]) => `<div class="kpi"><div class="v">${v}</div><div class="k">${k}</div></div>`).join('')
    $('note').textContent = a.note || ''
    $('legend').hidden = a.kind !== 'fit'
    $('toolsUsed').innerHTML = a.tools.map((t) => `<code>${t}</code>`).join('')
    $('stats').classList.remove('hide')
    if (!opts.noFly) view.flyTo(a.kind === 'fit' ? view.vantage('area', a.best) : view.vantage('aerial'), 1.8)
  }
  function run(q) { show(window.NSKOAsk.ask(q, tools)) }

  /* ------------------------------------------------------------ interactive */
  function initInteractive() {
    $('q').value = C.DEFAULT_QUESTION
    $('chips').innerHTML = CHIPS.map((c) => `<button class="chip" type="button">${c}</button>`).join('')
    $('chips').querySelectorAll('.chip').forEach((b, i) => b.addEventListener('click', () => { $('q').value = CHIPS[i]; run(CHIPS[i]) }))
    $('form').addEventListener('submit', (e) => { e.preventDefault(); const q = $('q').value.trim(); if (q) run(q) })
    $('openCredits').addEventListener('click', () => $('credits').classList.add('on'))
    $('closeCredits').addEventListener('click', () => $('credits').classList.remove('on'))
    view.place(view.vantage('aerial'))
    setLabels(baseLabels())
    // Scan sweep on first load.
    const t0 = performance.now() / 1000
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    function frame() {
      const t = performance.now() / 1000 - t0
      view.uni.uReveal.value = reduce ? 999 : t < 2.2 ? (t / 2.2) * (L + 2) - 1 : 999
      view.render(); placeLabels()
      requestAnimationFrame(frame)
    }
    frame()
  }

  /* ------------------------------------------------------------ film take */
  const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2)
  let recAnswer = null, recFrom = null, recTo = null, recSweep = null
  function recInit() {
    recAnswer = window.NSKOAsk.ask(C.DEFAULT_QUESTION, tools)
    recSweep = view.vantage('sweep'); recFrom = view.vantage('aerial'); recTo = view.vantage('area', recAnswer.best)
    $('q').hidden = true; $('typed').hidden = false
    setLabels(baseLabels())
  }
  function recordFrame(t) {
    // 0-2.2 s: the scan sweeps the hall. 2.2-3.4: the question types. 3.5: answer, the fit rises. 4-7: fly in.
    view.uni.uReveal.value = t < 2.2 ? ease(t / 2.2) * (L + 2) - 1 : 999
    const q = C.DEFAULT_QUESTION
    const n = Math.round(Math.max(0, Math.min(1, (t - 2.15) / 1.2)) * q.length)
    $('typed').innerHTML = q.slice(0, n) + (t < 3.6 ? '<span class="caret"></span>' : '')
    $('go').classList.toggle('pressed', t >= 3.35 && t < 3.6)
    if (t >= 3.5 && current !== recAnswer) show(recAnswer, { noFly: true })
    if (t < 3.5 && current) { current = null; view.clearOverlay(); setLabels(baseLabels()); $('stats').classList.add('hide') }
    view.setGrow(ease((t - 3.5) / 0.9))
    labels.forEach((l) => { if (l.cls === 'fit' || l.title === 'Too low' || l.title === 'Also fits') l.el.style.opacity = t < 4.1 ? '0' : '1' })
    let v = view.lerpV(recSweep, recFrom, ease(t / 3.5))
    if (t > 3.9) v = view.lerpV(recFrom, recTo, ease((t - 3.9) / 3.1))
    view.place(v)
    view.render(); placeLabels()
  }

  function resize() {
    const dpr = RECORD ? 1 : Math.min(devicePixelRatio || 1, 2)
    view.resize(innerWidth, innerHeight, dpr)
    if (!RECORD && !current) view.place(view.vantage('aerial'))
  }
  addEventListener('resize', () => { resize(); placeLabels() })

  function boot() {
    resize()
    if (RECORD) {
      window.__recording = true
      window.__recordFrame = recordFrame
      recInit(); recordFrame(0)
      $('loading').classList.add('off')
      window.__ready = true
    } else {
      initInteractive()
      $('loading').classList.add('off')
      requestAnimationFrame(() => requestAnimationFrame(() => (window.__ready = true)))
    }
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(boot)
  else addEventListener('load', boot)
})()
