/*
 * NSKO Factory: the app. One thing to try: describe a factory, watch it run,
 * see the bottleneck, add a machine and watch the bottleneck move.
 * ?record=1 plays the film take on the page clock via window.__recordFrame(t).
 */
;(function () {
  'use strict'
  const CFG = window.NSKO_CONFIG
  const FS = window.FactorySkill
  const P = window.NSKOPlanner
  const $ = (id) => document.getElementById(id)
  const params = new URLSearchParams(location.search)
  const RECORD = params.get('record') === '1'
  const fmt = (v) => Math.round(v).toLocaleString('en-GB')
  const FO = { yaw: Number(params.get('yaw') || 0), pitch: Number(params.get('pitch') || 0) }

  document.title = CFG.NAME
  document.querySelectorAll('[data-name]').forEach((e) => (e.textContent = CFG.NAME))
  document.querySelectorAll('[data-line]').forEach((e) => (e.textContent = CFG.LINE))
  if (RECORD) document.body.classList.add('record')
  // ?band=1: the tall film take inside the phone's safe band (720x853 at dpr 1.5 = 1080x1280, placed at y 220 of a
  // 1080x1920 frame by the film kit): the honest label set larger so it reads on a phone
  if (RECORD && params.get('band') === '1') document.body.classList.add('band')

  const canvas = $('gl')
  const view = new window.NSKOFactoryScene(canvas, { preserve: RECORD, samples: 4 })
  window.__view = view

  function resize() {
    const w = window.innerWidth, h = window.innerHeight
    view.setSize(w, h)
    if (state.plan) view.frame(state.drift)
  }

  /* ----------------------------------------------------------- state */
  const state = { plan: null, sim: null, speed: 60, bn: null, bnPrev: null, fc: null, rise: 0, runT: 0, drift: 0, built: false, outShown: 0, labels: {} }

  function forecast(plan, over) {
    return FS.forecast(plan, over || {}, { days: 1, seed: plan.seed })
  }

  function build(text, opts = {}) {
    const { spec, notes } = P.planLine(text)
    const plan = FS.plan(spec)
    state.plan = plan
    state.over = {}
    state.fc = opts.fc || forecast(plan, state.over)
    state.bn = state.fc.bottleneck
    state.bnPrev = null
    state.movedAt = -1
    // a warm line: run it for a while so the belts hold work when it appears
    const sim = new FS.Sim(plan, { seed: plan.seed, windowSec: 2 * 3600 })
    sim.runUntil(Math.max(1.5 * 3600, plan.pathCT * 1.5))
    sim.resetWindow()
    state.sim = sim
    state.speed = Math.min(600, Math.max(6, 2.4 * plan.taktToken))
    state.rise = 0; state.runT = 0
    state.outShown = state.fc.perDay
    view.build(plan)
    view.setRise(0)
    view.frame(0)
    $('notes').textContent = notes.join('. ')
    $('title').textContent = spec.title
    $('kTarget').innerHTML = `${fmt(plan.perDay)}`
    $('kTakt').innerHTML = `${FS.fmt(plan.takt)}<small>s</small>`
    buildList()
    buildLabels()
    state.built = true
    updateHud(true)
  }

  function addMachine(id) {
    const sim = state.sim, plan = state.plan
    if (!sim) return
    id = id || state.bn
    const s = sim.st[id]
    const n = s.servers.filter((x) => !x.retire).length + 1
    sim.setServers(id, n)
    state.over[id] = Object.assign({}, state.over[id], { servers: n })
    const fc = state.nextFc || forecast(plan, state.over)
    state.nextFc = null
    state.bnPrev = state.bn
    state.fc = fc
    state.pending = { at: state.runT + 0.6, bn: fc.bottleneck }
    sim.resetWindow()
    popAt(id, '+1 machine')
  }

  function reset() {
    if (!state.plan) return
    build(state.plan.spec.prompt)
  }

  /* ------------------------------------------------------------- HUD */
  function buildList() {
    const L = $('list'); L.innerHTML = ''
    for (const st of state.plan.stations) {
      const d = document.createElement('div')
      d.className = 'it'
      d.innerHTML = `<span class="n"></span><span class="m"></span><span class="bar"><i class="b"></i><i class="d"></i><i class="k"></i></span>`
      d.querySelector('.n').textContent = st.name
      d.dataset.id = st.id
      L.appendChild(d)
    }
  }
  function buildLabels() {
    const L = $('labels'); L.innerHTML = ''
    state.labels = {}
    for (const st of state.plan.stations) {
      const d = document.createElement('div')
      d.className = 'lab'
      d.innerHTML = '<b></b><span></span>'
      d.querySelector('b').textContent = st.name
      L.appendChild(d)
      state.labels[st.id] = d
    }
    const pop = document.createElement('div'); pop.className = 'pop'; pop.id = 'pop'; L.appendChild(pop)
  }
  function popAt(id, text) {
    const pop = $('pop'); if (!pop) return
    pop.textContent = text; pop.dataset.id = id; pop.classList.add('on'); state.popUntil = state.runT + 1.6
  }

  function updateHud(force) {
    const sim = state.sim, plan = state.plan
    if (!sim) return
    const win = sim.window(sim.windowSec)
    const items = $('list').children
    for (const it of items) {
      const id = it.dataset.id, f = win.st[id], s = sim.st[id]
      it.querySelector('.m').textContent = '×' + s.servers.filter((x) => !x.retire).length
      const bars = it.querySelectorAll('.bar i')
      bars[0].style.width = (f.busy * 100).toFixed(1) + '%'
      bars[1].style.width = (f.down * 100).toFixed(1) + '%'
      bars[2].style.width = (f.blocked * 100).toFixed(1) + '%'
    }
    $('kWip').textContent = fmt(sim.wip() * plan.perToken)
    // output eases to the forecast of the current line
    $('kOut').textContent = fmt(state.outShown)
    const bnSt = plan.byId[state.bn]
    $('bnName').textContent = bnSt ? bnSt.name : '-'
    const f = state.fc.st[state.bn]
    $('bnWhy').textContent = f ? `Working or down ${Math.round(f.active * 100)}% of the time` : ''
    $('bnMoved').classList.toggle('on', state.movedAt >= 0 && state.runT - state.movedAt < 4)
    const c = sim.clock()
    $('clock').textContent = `Simulated day ${c.day}, ${String(c.hh).padStart(2, '0')}:${String(c.mm).padStart(2, '0')}`
  }

  const tmp = { x: 0, y: 0 }
  // labels sit on dark plates in front of each station; plates that would
  // overlap are pushed down so every name stays readable
  function placeLabels() {
    const boxes = []
    for (const id in state.labels) {
      const d = state.labels[id]
      const S = view.stations[id]
      if (!S || !view.project(id, tmp)) continue
      d.querySelector('span').textContent = '×' + state.sim.st[id].servers.filter((x) => !x.retire).length
      d.classList.toggle('bn', id === state.bnShown)
      const shown = S.group.visible && S.group.position.y > view.slabTop - 0.3 && tmp.inView
      d.style.opacity = shown ? '' : '0'
      const w = d.offsetWidth, h = d.offsetHeight
      boxes.push({ d, x: tmp.x - w / 2, y: tmp.y, w, h, vis: shown && getComputedStyle(d).opacity !== '0' })
    }
    boxes.sort((a, b) => a.y - b.y)
    const gap = 4
    for (let i = 0; i < boxes.length; i++) {
      const A = boxes[i]
      if (!A.vis) continue
      for (let pass = 0; pass < 3; pass++) for (let j = 0; j < i; j++) {
        const B = boxes[j]
        if (!B.vis) continue
        if (A.x < B.x + B.w + gap && B.x < A.x + A.w + gap && A.y < B.y + B.h + gap && B.y < A.y + A.h + gap) A.y = B.y + B.h + gap
      }
    }
    for (const B of boxes) {
      B.x = Math.max(6, Math.min(view.w - B.w - 6, B.x))
      B.d.style.transform = `translate(${Math.round(B.x)}px, ${Math.round(B.y)}px)`
    }
    const pop = $('pop')
    if (pop && pop.dataset.id && view.project(pop.dataset.id, tmp)) {
      pop.style.left = tmp.x + 'px'; pop.style.top = (tmp.y - view.h * 0.16) + 'px'
      if (state.runT > (state.popUntil || 0)) pop.classList.remove('on')
    }
  }

  /* ------------------------------------------------------------ step */
  // advances the whole demo by dt seconds of page time
  function step(dt, rt) {
    if (!state.built) return
    state.rise = Math.min(1, state.rise + dt / (rt && rt.riseDur || 1.4))
    view.setRise(state.rise)
    if (state.rise >= 0.55) {
      state.runT += dt
      state.sim.step(dt * state.speed)
      state.sim.lastShipRate = 1
    }
    if (state.pending && state.runT >= state.pending.at) {
      state.bn = state.pending.bn
      state.pending = null
      state.movedAt = state.bn !== state.bnPrev ? state.runT : -1
    }
    const showBn = state.rise >= 1 && state.runT > (rt && rt.bnDelay != null ? rt.bnDelay : 0.6)
    state.bnShown = showBn ? state.bn : null
    state.outShown += (state.fc.perDay - state.outShown) * Math.min(1, dt * 2.2)
    view.sync(state.sim, state.bnShown, dt, state.runT * 0.8)
    $('stats').classList.toggle('hide', state.rise < 0.9)
    $('cta').classList.toggle('hide', !showBn)
  }

  /* ------------------------------------------------------- interact */
  function frameLoop() {
    let last = performance.now()
    const tick = (now) => {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = Math.max(last, now)
      step(dt)
      state.drift = Math.sin(now / 1000 / 18) * 0.5 + 0.5
      if (state.plan) view.frame(state.drift * 0.6, FO)
      updateHud()
      placeLabels()
      view.render(dt)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }

  function initInteractive() {
    const examples = [CFG.DEFAULT_PROMPT, 'A bakery that bakes 2,000 loaves an hour', 'A brewery canning 6,000 cans an hour', '600 chairs a week, one shift']
    const chips = $('chips')
    for (const e of examples) {
      const c = document.createElement('span'); c.className = 'chip'; c.textContent = e
      c.onclick = () => { $('q').value = e; build(e) }
      chips.appendChild(c)
    }
    $('form').addEventListener('submit', (ev) => { ev.preventDefault(); const v = $('q').value.trim() || CFG.DEFAULT_PROMPT; $('q').value = v; build(v) })
    $('add').onclick = () => addMachine()
    $('reset').onclick = reset
    $('openCredits').onclick = () => $('credits').classList.add('on')
    $('closeCredits').onclick = () => $('credits').classList.remove('on')
    $('q').value = params.get('q') || CFG.DEFAULT_PROMPT
    build($('q').value)
    if (params.get('t')) { const t = Number(params.get('t')); for (let k = 0; k < t * 60; k++) step(1 / 60) }
    if (params.get('credits') === '1') $('credits').classList.add('on')
    resize()
    window.addEventListener('resize', resize)
    frameLoop()
  }

  /* ---------------------------------------------------------- record */
  // The film take, 7 seconds:
  // 0.1-0.85 the line is typed; 0.95-2.45 the floor builds; 2.7 the bottleneck lights;
  // 5.05 a machine is added to it; 5.6 the bottleneck moves; 7.0 end.
  // (Typing sped up after QA: the floor was empty for 1.7 s of a 20 s film.)
  const R = { typeA: 0.1, typeB: 0.85, build: 0.95, riseDur: 1.5, add: 5.05, moveAfter: 0.55 }
  let rec = null
  function recInit() {
    const text = CFG.DEFAULT_PROMPT
    const { spec } = P.planLine(text)
    const plan = FS.plan(spec)
    const fcA = forecast(plan, {})
    const over = { [fcA.bottleneck]: { servers: plan.byId[fcA.bottleneck].servers + 1 } }
    const fcB = forecast(plan, over)
    rec = { text, fcA, fcB, t: -1 }
    $('q').hidden = true; $('typed').hidden = false
  }
  function recReset() {
    state.built = false
    state.plan = null
    state.labels = {}
    view.clear()
    $('labels').innerHTML = ''
    $('stats').classList.add('hide'); $('cta').classList.add('hide')
    rec.t = 0; rec.built = false; rec.added = false
    $('add').classList.remove('pressed')
  }
  function recAdvance(t) {
    const H = 1 / 120
    while (rec.t < t - 1e-9) {
      const dt = Math.min(H, t - rec.t)
      rec.t += dt
      if (!rec.built && rec.t >= R.build) {
        build(rec.text, { fc: rec.fcA })
        rec.built = true
      }
      if (rec.built) step(dt, { riseDur: R.riseDur, bnDelay: 0.35 })
      if (rec.built && !rec.added && rec.t >= R.add) {
        state.nextFc = rec.fcB
        addMachine(rec.fcA.bottleneck)
        state.pending.at = state.runT + R.moveAfter
        rec.added = true
      }
    }
  }
  function recordFrame(t) {
    if (!rec) recInit()
    if (t < rec.t - 1e-6 || rec.t < 0) recReset()
    recAdvance(t)
    // typing
    const n = Math.round(Math.max(0, Math.min(1, (t - R.typeA) / (R.typeB - R.typeA))) * rec.text.length)
    const caretOn = t < R.build + 0.3 && Math.floor(t * 2.4) % 2 === 0
    $('typed').innerHTML = ''
    $('typed').append(document.createTextNode(rec.text.slice(0, n)))
    if (caretOn) { const c = document.createElement('span'); c.className = 'caret'; $('typed').append(c) }
    $('go').classList.toggle('pressed', t >= R.build - 0.12 && t < R.build + 0.1)
    $('add').classList.toggle('pressed', t >= R.add - 0.14 && t < R.add + 0.08)
    if (state.plan) {
      // wide while the line builds and runs, then a slow push in on the
      // bottleneck so the machines read up close, following it when it moves
      const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
      const k = 0.75 * ease((t - 4.3) / 1.4)
      const a = view.centre(rec.fcA.bottleneck), b = view.centre(rec.fcB.bottleneck)
      const focus = a && b ? a.clone().lerp(b, ease((t - 5.55) / 0.7)) : null
      view.frame(t / 7 * 0.9, { zoom: 1.04 - t / 7 * 0.08, yaw: FO.yaw, pitch: FO.pitch, focus, focusK: k, focusDist: 0.34 })
      updateHud(); placeLabels()
    } else {
      // an empty floor before the line exists
      view.bounds = view.bounds || { x0: -14, x1: 14, z0: -7, z1: 7 }
      view.frame(0, { zoom: 1.04 })
    }
    view.render(1 / 60)
  }

  /* ------------------------------------------------------------ boot */
  function boot() {
    resize()
    if (RECORD) {
      window.__recording = true
      window.__recordFrame = recordFrame
      recInit()
      resize()
      recordFrame(0)
      $('loading').classList.add('off')
      window.__ready = true
    } else {
      initInteractive()
      $('loading').classList.add('off')
      requestAnimationFrame(() => requestAnimationFrame(() => (window.__ready = true)))
    }
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(boot)
  else window.addEventListener('load', boot)
})()
