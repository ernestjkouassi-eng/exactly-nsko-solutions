/*
 * Orbit app: mission control for a team of rovers on an icy moon.
 * One thing to try: press "Send the team". The planner shares the targets across the rovers;
 * at tick 9 Rover B slips on soft ice, the mark goes on the shared hazard map, and the whole
 * team re-plans live in the browser. Tap the ice to add your own target at any time.
 *
 * ?record=1 plays the 7 second film take on the page clock via window.__recordFrame(t).
 */
(function () {
  'use strict'
  const C = window.NSKO_CONFIG, M = window.ORBIT_MISSION, P = window.OrbitPlanner, S = window.OrbitScene
  const params = new URLSearchParams(location.search)
  const RECORD = params.get('record') === '1'
  if (RECORD) document.body.classList.add('record')
  document.querySelectorAll('[data-name]').forEach((e) => (e.textContent = C.NAME))
  document.querySelectorAll('[data-line]').forEach((e) => (e.textContent = C.LINE))
  document.title = C.NAME

  const $ = (id) => document.getElementById(id)
  const EVENT_TICK = M.event.tick, CAPACITY = 1500 // battery units per full charge (simulated)
  const TICK_RATE = 2.4                            // ticks per second when running live
  const short = { 'obj-plume': 'Plume vent', 'obj-crater': 'Crater floor', 'obj-shore': 'Ice-water edge', 'obj-ridge': 'Fracture ridge', 'obj-frost': 'Frost field', 'obj-boulder': 'Boulder field' }
  const nameOf = (id) => M.rovers.find((r) => r.id === id).name

  /* ------------------------------------------------------------ the run */
  function newRun () {
    const W = P.makeWorld(M)
    const objectives = M.objectives.map((o) => ({ ...o, short: short[o.id] || o.label }))
    const versions = {}
    for (const r of M.rovers) versions[r.id] = [{ from: 0, path: [r.start], assigned: [] }]
    return { W, objectives, versions, events: [], hazardCell: null, slipDone: false, userN: 0 }
  }

  function pathAt (run, id, tick) {
    const vs = run.versions[id]; let v = vs[0]
    for (const x of vs) if (x.from <= tick) v = x
    return v
  }
  function cellAt (path, k) { return path[Math.max(0, Math.min(path.length - 1, k))] }
  function doneTick (run, o) {
    // First tick any rover stands on the target, along the path that is valid at that tick.
    let best = Infinity
    for (const r of M.rovers) {
      for (const v of run.versions[r.id]) {
        const next = run.versions[r.id].find((x) => x.from > v.from)
        const end = next ? next.from : v.path.length - 1
        for (let k = v.from; k <= Math.min(end, v.path.length - 1); k++) if (v.path[k][0] === o.x && v.path[k][1] === o.y) { best = Math.min(best, k); break }
      }
    }
    return best
  }

  // Re-plan the whole team at an integer tick, from where every rover stands.
  function replan (run, tick) {
    const positions = {}
    for (const r of M.rovers) positions[r.id] = cellAt(pathAt(run, r.id, tick).path, tick)
    const objs = run.objectives.map((o) => ({ ...o, completed: doneTick(run, o) <= tick }))
    const before = {}
    for (const r of M.rovers) before[r.id] = pathAt(run, r.id, tick).assigned
    const plans = P.planTeam(run.W, M.rovers, positions, objs)
    const changes = []
    for (const r of M.rovers) {
      const old = pathAt(run, r.id, tick).path
      const hist = old.slice(0, Math.min(tick, old.length - 1) + 1)
      while (hist.length < tick + 1) hist.push(hist[hist.length - 1]) // rover was parked
      const path = hist.concat(plans[r.id].waypoints)
      run.versions[r.id] = run.versions[r.id].filter((v) => v.from < tick)
      run.versions[r.id].push({ from: tick, path, assigned: plans[r.id].assigned })
      for (const a of plans[r.id].assigned) if (tick > 0 && !before[r.id].includes(a)) changes.push([r.id, a])
    }
    return changes
  }

  function slip (run) {
    const b = pathAt(run, 'rover-b', EVENT_TICK)
    const cell = cellAt(b.path, EVENT_TICK)
    P.markHazard(run.W, cell[0], cell[1], M.event.penalty)
    run.hazardCell = cell
    run.slipDone = true
    return replan(run, EVENT_TICK)
  }

  function batteryAt (run, id, t) {
    const path = pathAt(run, id, Math.floor(t)).path
    let used = 0
    const n = Math.min(path.length - 1, Math.floor(t))
    for (let i = 1; i <= n; i++) if (path[i][0] !== path[i - 1][0] || path[i][1] !== path[i - 1][1]) used += P.driveUnits(run.W, path[i - 1], path[i], i >= 2 ? path[i - 2] : null) * 10
    if (n < path.length - 1 && t > n) { const i = n + 1; used += (t - n) * P.driveUnits(run.W, path[i - 1], path[i], i >= 2 ? path[i - 2] : null) * 10 }
    return Math.max(0, 100 - (used / CAPACITY) * 100)
  }

  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
  const angLerp = (a, b, f) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * f }
  const dirOf = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0])

  function pose (run, id, t) {
    const path = pathAt(run, id, Math.floor(t)).path
    const last = path.length - 1
    const i = Math.min(last, Math.floor(t)), f = t - Math.floor(t)
    const a = path[i], b = path[Math.min(last, i + 1)]
    const moving = i < last && (a[0] !== b[0] || a[1] !== b[1])
    let h = 0
    // Heading: direction of the current step, blending in the next one near the end of the step.
    let k = Math.min(i, last - 1); while (k > 0 && path[k][0] === path[k + 1][0] && path[k][1] === path[k + 1][1]) k--
    if (last >= 1) h = dirOf(path[k], path[k + 1] || path[k])
    if (last < 1 || (path[k][0] === path[k + 1][0] && path[k][1] === path[k + 1][1])) h = 0
    if (moving && i + 2 <= last) { const n = dirOf(b, path[i + 2]); if (n !== h && (path[i + 2][0] !== b[0] || path[i + 2][1] !== b[1])) h = angLerp(h, n, ease((f - 0.6) / 0.4) * 0.5) }
    if (moving && i >= 1) { const p = dirOf(path[i - 1], a); if (p !== h && (path[i - 1][0] !== a[0] || path[i - 1][1] !== a[1])) h = angLerp(p, h, 0.5 + 0.5 * ease(f / 0.4)) }
    const gx = moving ? a[0] + (b[0] - a[0]) * f : a[0], gy = moving ? a[1] + (b[1] - a[1]) * f : a[1]
    return { gx, gy, h, moving, ended: i >= last }
  }

  /* ------------------------------------------------------------ UI */
  const cards = $('cards')
  const cardEls = {}
  for (const r of M.rovers) {
    const el = document.createElement('div')
    el.className = 'card-r'
    el.innerHTML = '<div class="nm"><i></i><span></span></div><div class="stt"></div><div class="tg"></div><div class="bar"><span><b></b></span><em></em></div>'
    el.querySelector('.nm span').textContent = r.name
    el.addEventListener('click', () => select(r.id))
    cards.appendChild(el)
    cardEls[r.id] = el
  }
  let selected = 'rover-b'
  function select (id) { selected = id; S.setSelected(id); for (const k in cardEls) cardEls[k].classList.toggle('sel', k === id) }

  const labels = $('labels'), lblEls = new Map()
  function lbl (key, cls, text) {
    let e = lblEls.get(key)
    if (!e) { e = document.createElement('div'); e.className = 'lbl ' + cls; labels.appendChild(e); lblEls.set(key, e) }
    if (e.textContent !== text) e.textContent = text
    return e
  }

  const logEl = $('log')
  function setLog (lines) {
    const key = lines.map((l) => l[0] + l[1]).join('|')
    if (logEl.dataset.key === key) return
    logEl.dataset.key = key
    logEl.innerHTML = ''
    for (const [tick, text] of lines.slice(-4)) {
      const d = document.createElement('div'); d.className = 'ln on'
      const b = document.createElement('b'); b.textContent = clock(tick)
      const s = document.createElement('span'); s.textContent = text
      d.append(b, s); logEl.appendChild(d)
    }
  }
  const clock = (tick) => { const m = Math.round(tick * 4); return 'T+' + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') }

  const toastEl = $('toast')
  // On a tall screen the toast takes the log's place (one message at a time, never the same words twice).
  function toast (text) { toastEl.textContent = text || ''; toastEl.classList.toggle('on', !!text); document.body.classList.toggle('toasting', !!text) }

  // Draw everything for run `run` at fractional tick `t`.
  let shownVersion = {}
  function draw (run, t, opts = {}) {
    const T = Math.floor(t)
    for (const r of M.rovers) {
      const v = pathAt(run, r.id, T)
      const vid = r.id + ':' + v.from + ':' + v.path.length
      if (shownVersion[r.id] !== vid) { S.setRoute(r.id, v.path.length > 1 ? v.path : null, 0); shownVersion[r.id] = vid }
      const reveal = opts.reveal ? opts.reveal(r.id, v) : 1
      S.setRouteProgress(r.id, Math.min(t, v.path.length - 1), reveal)
      const p = pose(run, r.id, t)
      S.setRoverPose(r.id, p.gx, p.gy, p.h, p.moving ? 0.004 * Math.sin(t * 37 + r.id.length) : 0)
      // Card
      const el = cardEls[r.id]
      const slipping = run.slipDone && r.id === 'rover-b' && T >= EVENT_TICK && t < EVENT_TICK + 0.001 + (opts.slipHold || 0)
      const nextObj = v.assigned.map((id) => run.objectives.find((o) => o.id === id)).find((o) => doneTick(run, o) > t)
      let st = 'At base', tg = v.assigned.length ? 'Targets: ' + v.assigned.map((id) => (run.objectives.find((o) => o.id === id) || {}).short).join(', ') : 'No targets yet'
      if (opts.started && t <= 0) st = v.assigned.length ? 'Route planned' : 'Standing by'
      else if (opts.started) st = p.ended ? (v.assigned.length ? 'Targets done' : 'Standing by') : (nextObj ? 'Driving to ' + nextObj.short.toLowerCase() : 'Driving')
      if (slipping) st = 'Wheel slip'
      const stt = el.querySelector('.stt'); if (stt.textContent !== st) stt.textContent = st
      stt.classList.toggle('warn', slipping)
      const tgEl = el.querySelector('.tg'); if (tgEl.textContent !== tg) tgEl.textContent = tg
      const bat = batteryAt(run, r.id, t)
      el.querySelector('.bar b').style.width = bat.toFixed(1) + '%'
      el.querySelector('.bar em').textContent = Math.round(bat) + '%'
      const lp = S.project(S.worldOf(p.gx, p.gy, 0.75))
      const le = lbl('r:' + r.id, 'rover', r.name.replace('Rover ', ''))
      le.style.transform = `translate(${lp.x.toFixed(1)}px, ${lp.y.toFixed(1)}px) translate(-50%, -100%)`
    }
    let done = 0
    for (const o of run.objectives) {
      const d = doneTick(run, o) <= t
      if (d) done++
      S.setObjectiveDone(o.id, d)
      const pp = S.project(S.worldOf(o.x, o.y, 0.82))
      const e = lbl('o:' + o.id, 'obj' + (d ? ' done' : ''), o.short)
      e.className = 'lbl obj' + (d ? ' done' : '')
      e.style.transform = `translate(${pp.x.toFixed(1)}px, ${pp.y.toFixed(1)}px) translate(-50%, -100%)`
    }
    S.setObjectives(run.objectives)
    $('targets').textContent = done + ' / ' + run.objectives.length
    $('clock').textContent = clock(t)
    $('uplink').textContent = 'Open, ' + Math.max(0, Math.round(150 - t * 4)) + ' min'
    const hs = opts.hazardStrength != null ? opts.hazardStrength : run.hazardCell && t >= EVENT_TICK ? 1 : 0
    S.setHazard(run.hazardCell, hs)
    const hz = lblEls.get('haz')
    if (run.hazardCell && hs > 0.05) {
      const hp = S.project(S.worldOf(run.hazardCell[0], run.hazardCell[1] + 1.25, 0.1))
      const e = lbl('haz', 'haz', 'Soft ice, shared')
      e.style.opacity = Math.min(1, hs)
      e.style.transform = `translate(${hp.x.toFixed(1)}px, ${hp.y.toFixed(1)}px) translate(-50%, 0)`
    } else if (hz) hz.style.opacity = 0
    S.setVents(t)
  }

  /* ------------------------------------------------------------ live mode */
  let run = newRun(), phase = 'idle', tick = 0, lastNow = 0, hold = 0, log = [], pendingSlip = false
  const goBtn = $('go'), hint = $('hint')

  function reset () {
    run = newRun(); shownVersion = {}; tick = 0; phase = 'idle'; log = []; hold = 0; pendingSlip = false
    for (const [k, e] of lblEls) if (k.startsWith('o:user')) { e.remove(); lblEls.delete(k) }
    goBtn.textContent = 'Send the team'; goBtn.disabled = false
    toast('')
  }

  function start () {
    if (phase === 'running') return
    if (phase === 'done') { reset(); return }
    replan(run, 0)
    const counts = M.rovers.map((r) => pathAt(run, r.id, 0).assigned.length)
    log.push([0, run.objectives.length + ' targets shared across ' + M.rovers.length + ' rovers'])
    phase = 'running'; goBtn.textContent = 'Team on its way'; goBtn.disabled = true
    hint.textContent = 'Tap the ice to add a target'
    void counts
  }
  goBtn.addEventListener('click', start)

  function describe (changes) {
    if (!changes.length) return 'Team re-planned around it'
    const [rid, oid] = changes[0]
    return 'Re-planned. ' + nameOf(rid) + ' takes the ' + (run.objectives.find((o) => o.id === oid).short).toLowerCase()
  }

  document.getElementById('gl').addEventListener('click', (ev) => {
    if (RECORD) return
    const cell = S.pick(ev.clientX, ev.clientY)
    if (!cell) return
    const [x, y] = cell
    if (M.grid.terrain[y][x] === 'v') { toast('No way across a crevasse. Try the ice.'); later(2.2, () => toast('')); return }
    if (run.userN >= 4) { toast('Four of your targets at a time'); later(2.2, () => toast('')); return }
    if (run.objectives.some((o) => o.x === x && o.y === y)) return
    run.userN++
    const o = { id: 'user-' + run.userN, label: 'Your target', short: 'Your target ' + run.userN, x, y, priority: 2, sample: false }
    run.objectives.push(o)
    S.setObjectives(run.objectives)
    if (phase === 'running') {
      const at = Math.ceil(tick + 0.001)
      const ch = replan(run, at)
      log.push([at, 'New target. ' + (ch.length ? nameOf(ch.find((c) => c[1] === o.id)?.[0] || ch[0][0]) + ' is on it' : 'Team re-planned')])
      const who = ch.find((c) => c[1] === o.id); if (who) select(who[0])
    } else if (phase === 'done') {
      phase = 'running'; goBtn.textContent = 'Team on its way'; goBtn.disabled = true
      const at = Math.ceil(tick)
      const ch = replan(run, at)
      const who = ch.find((c) => c[1] === o.id); if (who) select(who[0])
      log.push([at, 'New target. Team re-planned'])
    } else log.push([0, 'Target added'])
  })

  // Page-clock scheduler (never setTimeout: recordings run on a virtual clock).
  const pending = []
  function later (secs, fn) { pending.push({ at: performance.now() / 1000 + secs, fn }) }

  function frame (nowMs) {
    const now = nowMs / 1000, dt = Math.min(0.1, lastNow ? now - lastNow : 0); lastNow = now
    for (let i = pending.length - 1; i >= 0; i--) if (now >= pending[i].at) pending.splice(i, 1)[0].fn()
    if (phase === 'running') {
      if (hold > 0) hold -= dt
      else {
        const next = tick + dt * TICK_RATE
        if (!run.slipDone && tick < EVENT_TICK && next >= EVENT_TICK && pathAt(run, 'rover-b', EVENT_TICK).path.length > EVENT_TICK + 1) {
          tick = EVENT_TICK; hold = 1.4; pendingSlip = true
          log.push([EVENT_TICK, 'Rover B: wheel slip on soft ice'])
          toast('Rover B slipped. Marked for the whole team.')
          select('rover-b')
          run.hazardCell = cellAt(pathAt(run, 'rover-b', EVENT_TICK).path, EVENT_TICK)
        } else tick = next
      }
      if (pendingSlip && hold <= 0.7) {
        pendingSlip = false
        const ch = slip(run)
        log.push([EVENT_TICK, 'Hazard shared. ' + describe(ch)])
        toast(describe(ch)); later(2.4, () => toast(''))
        if (ch.length) select(ch[0][0])
      }
      const maxLen = Math.max(...M.rovers.map((r) => pathAt(run, r.id, Math.floor(tick)).path.length - 1))
      if (tick >= maxLen && run.slipDone) {
        tick = maxLen; phase = 'done'
        log.push([tick, 'All targets reached'])
        goBtn.textContent = 'Run again'; goBtn.disabled = false
      } else if (tick >= maxLen && !run.slipDone && tick > EVENT_TICK) { phase = 'done'; goBtn.textContent = 'Run again'; goBtn.disabled = false }
    }
    draw(run, tick, { started: phase !== 'idle', slipHold: phase === 'running' && hold > 0 ? 1 : 0 })
    setLog(log)
    S.render(now, Math.sin(now * 0.05) * 0.03, 0)
    requestAnimationFrame(frame)
  }

  /* ------------------------------------------------------------ record mode */
  // The film take: the same run, precomputed, played as a pure function of t (0..7 s).
  let rec = null
  function buildRecordRun () {
    const r = newRun()
    replan(r, 0)
    const p1 = {}; for (const ro of M.rovers) p1[ro.id] = pathAt(r, ro.id, 0)
    const hazardCell = cellAt(pathAt(r, 'rover-b', EVENT_TICK).path, EVENT_TICK)
    const ch = slip(r)
    return { r, p1, hazardCell, changes: ch }
  }
  function recTick (t) {
    if (t < 1.4) return 0
    if (t < 3.3) return EVENT_TICK * ease((t - 1.4) / 1.9) * 0.999
    if (t < 4.4) return EVENT_TICK
    if (t < 6.8) { const u = (t - 4.4) / 2.4; return EVENT_TICK + 25 * (u < 0.15 ? (u * u) / 0.3 : u - 0.075) / 0.925 }
    return EVENT_TICK + 25
  }
  function recordFrame (t) {
    if (!rec) rec = buildRecordRun()
    const r = rec.r
    const tk = recTick(t)
    // Before the slip the film shows plan 1: hide plan-2 versions until 3.9 s.
    const view = { ...r, versions: {}, slipDone: t >= 3.35, hazardCell: t >= 3.35 ? rec.hazardCell : null }
    for (const ro of M.rovers) view.versions[ro.id] = r.versions[ro.id].filter((v) => v.from === 0 || t >= 3.9)
    const reveal = (id, v) => {
      const n = v.path.length - 1 || 1
      if (v.from === 0) return ease((t - 0.75) / 0.6)
      const rv = ease((t - 3.9) / 0.55)
      return (v.from + (n - v.from) * rv) / n
    }
    // Press at 0.5-0.75 s; routes draw 0.75-1.35 s while the cards say 'Route planned'; wheels turn at 1.4 s.
    const started = t >= 0.75
    goBtn.classList.toggle('pressed', t >= 0.5 && t < 0.75)
    goBtn.textContent = started ? 'Team on its way' : 'Send the team'
    goBtn.disabled = false
    const sel = t >= 4.2 && rec.changes.length ? rec.changes[0][0] : 'rover-b'
    if (sel !== selected) select(sel)
    draw(view, tk, { started, reveal, slipHold: t >= 3.35 && t < 4.4 ? 1 : 0, hazardStrength: t < 3.35 ? 0 : ease((t - 3.35) / 0.15) })
    const L = []
    if (t >= 0.8) L.push([0, M.objectives.length + ' targets shared across ' + M.rovers.length + ' rovers'])
    if (t >= 3.35) L.push([EVENT_TICK, 'Rover B: wheel slip on soft ice'])
    if (t >= 3.95) L.push([EVENT_TICK, 'Hazard shared. ' + describeRec(rec.changes)])
    setLog(L)
    const msg = t >= 3.35 && t < 4.3 ? 'Rover B slipped. Marked for the whole team.' : t >= 4.3 && t < 6.4 ? describeRec(rec.changes) : ''
    toast(msg)
    // Fades driven by t (record mode has CSS transitions off, so every frame is exact).
    const fadeIn = (a) => ease((t - a) / 0.25)
    const tOp = msg ? Math.min(fadeIn(t < 4.3 ? 3.35 : 4.3), t < 4.3 ? ease((4.3 - t) / 0.2) : ease((6.4 - t) / 0.3)) : 0
    toastEl.style.opacity = tOp
    logEl.querySelectorAll('.ln').forEach((el, i) => { const at = [0.8, 3.35, 3.95][i] || 0; el.style.opacity = fadeIn(at) })
    // Tall film: the toast and the log share one slot, so only one of them shows at any moment.
    // Clean hand-off: the log fades out just before the first toast and back in after the last one.
    const logOp = t < 3.2 ? 1 : t < 3.35 ? ease((3.35 - t) / 0.15) : t < 6.4 ? 0 : ease((t - 6.4) / 0.3)
    logEl.style.opacity = S.isPortrait() ? logOp.toFixed(3) : ''
    S.render(t, -0.06 + 0.1 * (t / 7), 0.05 * (t / 7))
  }
  function describeRec (ch) {
    if (!ch.length) return 'Team re-planned around it'
    return 'Re-planned. ' + nameOf(ch[0][0]) + ' takes the ' + rec.r.objectives.find((o) => o.id === ch[0][1]).short.toLowerCase()
  }

  /* ------------------------------------------------------------ boot */
  $('openCredits').addEventListener('click', () => $('credits').classList.add('on'))
  $('closeCredits').addEventListener('click', () => $('credits').classList.remove('on'))
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('credits').classList.remove('on') })

  S.init($('gl'), M, { record: RECORD })
  select('rover-b')
  const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()
  fontsReady.then(() => {
    $('loading').classList.add('off')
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
})()
