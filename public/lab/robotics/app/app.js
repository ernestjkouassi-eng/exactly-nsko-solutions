/*
 * NSKO Robotics: the app. One thing to try: tell the robot what to do
 * ("walk to the door and look around"); it plans a route on its map and does
 * it, in simulation only. ?record=1 plays the film take via window.__recordFrame(t).
 */
;(function () {
  'use strict'
  const CFG = window.NSKO_CONFIG
  const DATA = window.NSKO_FLOOR
  const CMD = window.NSKOCommand
  const AS = window.NSKOAstar
  const $ = (id) => document.getElementById(id)
  const params = new URLSearchParams(location.search)
  const RECORD = params.get('record') === '1'
  const RES = DATA.res

  document.title = CFG.NAME
  document.querySelectorAll('[data-name]').forEach((e) => (e.textContent = CFG.NAME))
  document.querySelectorAll('[data-line]').forEach((e) => (e.textContent = CFG.LINE))
  if (RECORD) document.body.classList.add('record')
  // ?band=1: the tall film take inside the phone's safe band (720x853 at dpr 1.5 = 1080x1280, placed at y 220 of a
  // 1080x1920 frame by the film kit): the honest labels set larger so they read on a phone
  if (RECORD && params.get('band') === '1') document.body.classList.add('band')

  const room = new window.NSKORoom($('gl'), DATA, { preserve: RECORD })
  const dog = new window.NSKODog()
  room.scene.add(dog.group)
  window.__room = room

  // goal cells: the end cell of each recorded route (dock = the shared start cell)
  const GOAL = {}
  for (const [k, r] of Object.entries(DATA.routes)) GOAL[k] = r.cells[r.cells.length - 1]
  GOAL.dock = DATA.routes.door.cells[0]
  const PLACE_YAW = {}
  for (const [k, p] of Object.entries(DATA.places)) PLACE_YAW[k] = (p[2] * Math.PI) / 180

  /* ----------------------------------------------------------- state */
  const S = {}
  function resetState() {
    const d = DATA.places.dock
    Object.assign(S, { x: d[0], z: d[1], yaw: 0, v: 0, w: 0, wake: 0, awake: false, tasks: [], cur: null, steps: [], path: null, s: 0, mapA: 0, scanA: 0, text: '', finished: false, scale: 1, t: 0 })
    dog.wake = 0
    room.setPath(null)
    room.goalRing.visible = false
    renderSteps()
  }

  const cellOf = (x, z) => [Math.max(0, Math.min(DATA.w - 1, Math.floor(x / RES))), Math.max(0, Math.min(DATA.h - 1, Math.floor(z / RES)))]
  const toM = ([i, j]) => [(i + 0.5) * RES, (j + 0.5) * RES]

  function smooth(cells) {
    let p = cells.map(toM)
    // moving average removes the grid's stair steps; the ends stay put
    for (let pass = 0; pass < 4; pass++) {
      const q = p.map((v) => v.slice())
      for (let i = 1; i < p.length - 1; i++) {
        const k = Math.min(5, i, p.length - 1 - i)
        let x = 0, z = 0
        for (let j = -k; j <= k; j++) { x += p[i + j][0]; z += p[i + j][1] }
        q[i] = [x / (2 * k + 1), z / (2 * k + 1)]
      }
      p = q
    }
    // keep a control point every 30 cm, then a smooth curve through them, sampled every 2 cm
    const ctl = [p[0]]
    for (let i = 1; i < p.length - 1; i++) { const a = ctl[ctl.length - 1]; if (Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) >= 0.3) ctl.push(p[i]) }
    const last = p[p.length - 1], prev = ctl[ctl.length - 1]
    if (ctl.length > 1 && Math.hypot(last[0] - prev[0], last[1] - prev[1]) < 0.15) ctl.pop()
    ctl.push(last)
    let out
    if (ctl.length < 3) out = ctl
    else {
      const curve = new THREE.CatmullRomCurve3(ctl.map((q) => new THREE.Vector3(q[0], 0, q[1])), false, 'centripetal')
      const n = Math.max(8, Math.ceil(curve.getLength() / 0.02))
      out = curve.getSpacedPoints(n).map((v) => [v.x, v.z])
    }
    const L = out.reduce((s, q, i) => s + (i ? Math.hypot(q[0] - out[i - 1][0], q[1] - out[i - 1][1]) : 0), 0)
    return { pts: out, L }
  }
  function along(path, s) {
    const P = path.pts
    let acc = 0
    for (let i = 1; i < P.length; i++) {
      const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])
      if (acc + l >= s) { const f = l ? (s - acc) / l : 0; return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * f, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f] }
      acc += l
    }
    return P[P.length - 1]
  }
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

  function planRoute(place) {
    const from = cellOf(S.x, S.z), to = GOAL[place]
    const rec = DATA.routes[place]
    let cells, ms, source
    if (rec && from[0] === rec.cells[0][0] && from[1] === rec.cells[0][1]) { cells = rec.cells; ms = rec.ms; source = 'recorded' }
    else {
      const t0 = performance.now()
      cells = AS.minCostAstar(room.grid, DATA.w, DATA.h, from[0], from[1], to[0], to[1])
      ms = performance.now() - t0; source = 'live'
    }
    return { cells, ms, source }
  }

  /* --------------------------------------------------------- command */
  function command(text) {
    const p = CMD.plan(text)
    S.text = text
    S.tasks = p.steps.map((s) => Object.assign({ state: 'todo', detail: '' }, s))
    S.steps = [{ label: p.steps.length ? 'Understood' : 'Not understood', detail: p.steps.length ? p.understood : `Try: ${CMD.PLACES.map((k) => CMD.NAMES[k].replace('the ', '')).join(', ')}`, state: p.steps.length ? 'done' : 'fail' }].concat(S.tasks)
    S.cur = null
    S.awake = p.steps.length > 0
    S.finished = false
    renderSteps()
  }

  function startTask(task) {
    S.cur = task; task.state = 'active'; task.t = 0
    if (task.kind === 'go') {
      const r = planRoute(task.place)
      if (!r.cells.length) { task.state = 'fail'; task.detail = 'No route found'; S.cur = null; return }
      const sm = smooth(r.cells)
      sm.pts[0] = [S.x, S.z]
      task.path = sm; task.phase = 'plan'; task.s = 0
      // saved routes carry the time measured when the original planner ran
      // (sealed container); a visitor's own routes are timed here, in the port
      const ms = r.ms < 1 ? r.ms.toFixed(2) : r.ms < 10 ? r.ms.toFixed(1) : Math.round(r.ms)
      task.detail = r.source === 'recorded'
        ? `Route ${sm.L.toFixed(1)} m. Saved run: the original planner took ${ms} ms`
        : `Route ${sm.L.toFixed(1)} m. Planned here in ${ms} ms (NSKO port)`
      room.setPath(sm.pts)
      const end = sm.pts[sm.pts.length - 1]
      room.goalRing.position.set(end[0], 0.011, end[1]); room.goalRing.visible = true
    }
    if (task.kind === 'look') {
      // scan the room, not the wall: centre the sweep on the way back into the room
      task.yaw0 = S.yaw
      const [RW, RD] = DATA.size_m
      const c = Math.atan2(RD / 2 - S.z, RW / 2 - S.x)
      task.centre = S.yaw + wrap(c - S.yaw)
    }
    if (task.kind === 'turn') { task.yaw0 = S.yaw }
    renderSteps()
  }

  // advance the simulation by dt seconds. `scale` speeds up walking only.
  function sim(dt) {
    S.t += dt
    S.wake += ((S.awake ? 1 : 0) - S.wake) * Math.min(1, dt * 5)
    if (!S.cur) { const nx = S.tasks.find((t) => t.state === 'todo'); if (nx) startTask(nx) }
    const task = S.cur
    let v = 0, w = 0
    if (task) {
      task.t += dt
      if (task.kind === 'go') {
        if (task.phase === 'plan') {
          S.mapA = Math.min(1, task.t / 0.25)
          room.setPathReveal(task.t / 0.6)
          if (task.t >= (S.planDur || 0.75)) { task.phase = 'walk'; task.tw = 0 }
        } else {
          const k = S.scale || 1
          const P = task.path, left = P.L - task.s
          const vmax = 0.75
          const target = Math.min(vmax, Math.sqrt(Math.max(0, 2 * 1.0 * left)))
          S.v += Math.max(-1.6 * dt * k, Math.min(1.2 * dt * k, target - S.v))
          // turn first if the route starts behind the robot
          const ahead = along(P, Math.min(P.L, task.s + 0.3))
          const want = Math.atan2(ahead[1] - S.z, ahead[0] - S.x)
          const err = wrap(want - S.yaw)
          const vEff = Math.abs(err) > 1.1 ? 0 : S.v * Math.max(0.25, Math.cos(err))
          task.s = Math.min(P.L, task.s + vEff * dt * k)
          const pos = along(P, task.s)
          S.x = pos[0]; S.z = pos[1]
          const rate = Math.max(-2.4, Math.min(2.4, err * 4))
          S.yaw = wrap(S.yaw + rate * dt * k)
          v = vEff; w = rate
          S.mapA = Math.max(0, S.mapA - dt * 1.8)
          if (left < 0.01) { task.state = 'done'; S.cur = null; S.v = 0; room.goalRing.visible = false }
        }
      } else if (task.kind === 'look') {
        // turn left, then right, then back: a slow scan
        const D = S.lookDur || 4.2, f = Math.min(1, task.t / D)
        // turn to one side of the room, sweep across to the other, settle in the middle
        const A = task.centre - 0.75, B = task.centre + 0.75
        const ny = f < 0.32 ? task.yaw0 + (A - task.yaw0) * ease(f / 0.32) : f < 0.82 ? A + (B - A) * ease((f - 0.32) / 0.5) : B + (task.centre - B) * ease((f - 0.82) / 0.18)
        w = (ny - S.yaw) / Math.max(dt, 1e-6)
        S.yaw = ny
        S.scanA = f < 0.25 ? 0 : Math.sin(Math.PI * Math.min(1, (f - 0.25) / 0.75 * 1.02))
        if (f >= 1) { task.state = 'done'; S.cur = null; S.scanA = 0 }
      } else if (task.kind === 'turn') {
        const f = Math.min(1, task.t / 1.6)
        const ny = task.yaw0 + Math.PI * ease(f); w = (ny - S.yaw) / Math.max(dt, 1e-6); S.yaw = ny
        if (f >= 1) { task.state = 'done'; S.cur = null }
      } else if (task.kind === 'stop') {
        if (task.t > 1) { task.state = 'done'; S.cur = null }
      }
      if (task.state === 'done') renderSteps()
    } else {
      S.mapA = Math.max(0, S.mapA - dt * 1.8)
      if (S.tasks.length && !S.finished && S.tasks.every((t) => t.state !== 'todo' && t.state !== 'active')) { S.finished = true; renderSteps() }
    }
    // pose the robot
    dog.speed = v * (S.scale || 1) / (S.scale || 1)
    dog.turn = Math.max(-3, Math.min(3, w))
    dog.wake = S.wake
    // a sped-up walk keeps a believable leg cadence (the route time is what is sped up)
    dog.setPose(dt * (task && task.kind === 'go' && task.phase === 'walk' ? Math.min(S.scale || 1, 2.2) : 1))
    dog.group.position.set(S.x, 0, S.z)
    dog.group.rotation.y = -S.yaw
    room.mapOverlay.material.opacity = S.mapA * 0.85
    room.scan.material.opacity = S.scanA * 0.06
    room.scanEdge.material.opacity = S.scanA * 0.5
    room.scan.position.set(S.x, 0.012, S.z)
    room.scan.rotation.z = -S.yaw + 0 // circle sector is centred on +x before laying flat
    room.goalRing.material.opacity = 0.6 + 0.35 * Math.sin(S.t * 4)
  }
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

  /* ------------------------------------------------------------- HUD */
  function renderSteps() {
    const L = $('steps'); if (!L) return
    L.innerHTML = ''
    for (const s of S.steps || []) {
      const d = document.createElement('div')
      d.className = 'step ' + (s.state || 'todo')
      const i = document.createElement('i'); d.appendChild(i)
      const b = document.createElement('div')
      const t = document.createElement('b'); t.textContent = s.label; b.appendChild(t)
      if (s.call) { const c = document.createElement('code'); c.textContent = s.call; b.appendChild(c) }
      if (s.detail) { const p = document.createElement('span'); p.textContent = s.detail; b.appendChild(p) }
      d.appendChild(b)
      L.appendChild(d)
    }
    $('plan').classList.toggle('hide', !(S.steps && S.steps.length))
  }

  const mini = $('mini'), mctx = mini.getContext('2d')
  function drawMini() {
    const w = mini.width, h = mini.height
    mctx.clearRect(0, 0, w, h)
    mctx.imageSmoothingEnabled = false
    mctx.globalAlpha = 1
    mctx.drawImage(room.mapCanvas, 0, 0, w, h)
    const sx = w / DATA.w / RES, sz = h / DATA.h / RES
    const task = S.cur && S.cur.kind === 'go' ? S.cur : null
    if (task && task.path) {
      mctx.strokeStyle = '#1A1C20'; mctx.lineWidth = Math.max(1.5, w / 160); mctx.beginPath()
      task.path.pts.forEach((p, i) => (i ? mctx.lineTo(p[0] * sx, p[1] * sz) : mctx.moveTo(p[0] * sx, p[1] * sz)))
      mctx.stroke()
      const e = task.path.pts[task.path.pts.length - 1]
      mctx.beginPath(); mctx.arc(e[0] * sx, e[1] * sz, w / 40, 0, Math.PI * 2); mctx.stroke()
    }
    mctx.fillStyle = '#1A1C20'
    mctx.beginPath(); mctx.arc(S.x * sx, S.z * sz, w / 55, 0, Math.PI * 2); mctx.fill()
    mctx.strokeStyle = '#1A1C20'; mctx.lineWidth = Math.max(1, w / 220)
    mctx.beginPath(); mctx.moveTo(S.x * sx, S.z * sz); mctx.lineTo((S.x + Math.cos(S.yaw) * 0.6) * sx, (S.z + Math.sin(S.yaw) * 0.6) * sz); mctx.stroke()
  }
  function telemetry() {
    const deg = Math.round(((S.yaw * 180) / Math.PI + 360) % 360)
    $('tele').textContent = `Speed ${Math.abs(S.v * (S.cur && S.cur.kind === 'go' && S.cur.phase === 'walk' ? 1 : 0)).toFixed(2)} m/s · Heading ${deg}°`
  }

  /* ---------------------------------------------------------- camera */
  // k = 0 frames the whole room; k = 1 frames a small box around the robot
  const ROOM = [0, DATA.size_m[0] + 0.6, 0, DATA.size_m[1]]
  let camK = 0, camX = null, camZ = null
  function camTarget() {
    if (S.cur && S.cur.kind === 'look') return 0.9
    const tall = window.innerWidth < window.innerHeight
    if (S.cur && S.cur.kind === 'go') return S.cur.phase === 'plan' ? 0.0 : tall ? 0.6 : 0.72
    return S.finished ? (tall ? 0.85 : 0.75) : 0
  }
  function camBox(k, cx, cz) {
    const hw = 1.2 + (1 - k) * 5.1, hd = 0.9 + (1 - k) * 3.2
    const x = Math.max(ROOM[0] + hw, Math.min(ROOM[1] - hw, cx)), z = Math.max(ROOM[2] + hd, Math.min(ROOM[3] - hd, cz))
    const L = (a, b) => a + (b - a) * k
    return [L(ROOM[0], x - hw), L(ROOM[1], x + hw), L(ROOM[2], z - hd), L(ROOM[3], z + hd), L(2.4, 0.6)]
  }
  function camUpdate(dt) {
    const a = 1 - Math.exp(-dt * 2.2)
    camK += (camTarget() - camK) * a
    const lookOn = (S.cur && S.cur.kind === 'look') || S.finished ? 1 : 0
    camL += (lookOn - camL) * (1 - Math.exp(-dt * 2.6))
    room.setKerb(Math.min(1, camK * camL * 1.2))
    if (camX === null) { camX = S.x; camZ = S.z }
    camX += (S.x - camX) * (1 - Math.exp(-dt * 2.5)); camZ += (S.z - camZ) * (1 - Math.exp(-dt * 2.5))
    return camBox(camK, camX, camZ)
  }
  function camReset() { camK = 0; camX = null; camZ = null; camL = 0 }
  // look-around (and after): the camera swings to the room side of the robot,
  // so it faces us with the doorway behind it
  let camL = 0
  // close-ups lower the camera a little and swing it round to the room side
  function camOpts(box) {
    const tall = window.innerWidth < window.innerHeight
    return { box, pitch: -0.12 * camK, yaw: (tall ? -0.05 : -0.12) * camK + (tall ? -0.2 : -1.37) * camL }
  }

  /* ---------------------------------------------------------- render */
  function resize() {
    room.setSize(window.innerWidth, window.innerHeight)
    const r = mini.getBoundingClientRect()
    mini.width = Math.max(120, Math.round(r.width * Math.min(2, devicePixelRatio || 1)))
    mini.height = Math.round(mini.width * DATA.h / DATA.w)
  }
  function frameLoop() {
    let last = performance.now()
    const tick = (now) => {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = Math.max(last, now)
      sim(dt)
      room.frame(Math.sin(now / 1000 / 20) * 0.5 + 0.5, camOpts(camUpdate(dt)))
      drawMini(); telemetry()
      room.render(dt)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }

  function initInteractive() {
    const ex = [CFG.DEFAULT_COMMAND, 'Go to the window', 'Check the shelves, then come back', 'Go to the sofa and look around']
    for (const e of ex) {
      const c = document.createElement('span'); c.className = 'chip'; c.textContent = e
      c.onclick = () => { $('q').value = e; command(e) }
      $('chips').appendChild(c)
    }
    $('form').addEventListener('submit', (ev) => { ev.preventDefault(); const v = $('q').value.trim() || CFG.DEFAULT_COMMAND; $('q').value = v; command(v) })
    $('openCredits').onclick = () => $('credits').classList.add('on')
    $('closeCredits').onclick = () => $('credits').classList.remove('on')
    $('q').value = CFG.DEFAULT_COMMAND
    if (params.get('credits') === '1') $('credits').classList.add('on')
    if (params.get('t')) { command(CFG.DEFAULT_COMMAND); const t = Number(params.get('t')); for (let k = 0; k < t * 60; k++) { sim(1 / 60); camUpdate(1 / 60) } }
    resize(); window.addEventListener('resize', resize)
    frameLoop()
  }

  /* ---------------------------------------------------------- record */
  // 7 seconds: 0.15-1.25 the command is typed; 1.35 sent, the dash wakes;
  // 1.5-2.3 plan and route; 2.3-5.2 walk (shown at x4); 5.25-7.0 look around.
  const R = { typeA: 0.15, typeB: 1.25, send: 1.35, walkEnd: 4.85, lookDur: 2.1 }
  let rec = null
  function recReset() {
    resetState()
    rec = { t: 0, sent: false }
    camReset()
    // time scale so the walk fills its slot
    const sm = smooth(DATA.routes.door.cells)
    rec.scale = (sm.L / 0.75 + 1.6) / (R.walkEnd - R.send - 0.95)
    // say exactly how much the walk is sped up
    $('speedTag').textContent = `Walk shown at ${Math.round(rec.scale)}x speed`
    $('q').hidden = true; $('typed').hidden = false
  }
  function recAdvance(t) {
    const H = 1 / 120
    while (rec.t < t - 1e-9) {
      const dt = Math.min(H, t - rec.t)
      rec.t += dt
      if (!rec.sent && rec.t >= R.send) { command(CFG.DEFAULT_COMMAND); S.planDur = 0.8; S.lookDur = R.lookDur; S.scale = rec.scale; rec.sent = true }
      // the language step reads in over 0.15 s before the first move
      sim(dt)
      rec.box = camUpdate(dt)
      if (S.cur && S.cur.kind === 'look') S.scale = 1
    }
  }
  function recordFrame(t) {
    if (!rec || t < rec.t - 1e-6) recReset()
    recAdvance(t)
    const txt = CFG.DEFAULT_COMMAND
    const n = Math.round(Math.max(0, Math.min(1, (t - R.typeA) / (R.typeB - R.typeA))) * txt.length)
    const ty = $('typed'); ty.textContent = txt.slice(0, n)
    if (t < R.send + 0.2 && Math.floor(t * 2.4) % 2 === 0) { const c = document.createElement('span'); c.className = 'caret'; ty.appendChild(c) }
    $('go').classList.toggle('pressed', t >= R.send - 0.12 && t < R.send + 0.08)
    const walking = S.cur && S.cur.kind === 'go' && S.cur.phase === 'walk'
    $('speedTag').classList.toggle('on', !!walking)
    room.frame(t / 7, camOpts(rec.box || camBox(0, S.x, S.z)))
    drawMini(); telemetry()
    room.render(1 / 60)
  }

  /* ------------------------------------------------------------ boot */
  function boot() {
    resetState()
    resize()
    if (RECORD) {
      window.__recording = true
      window.__recordFrame = recordFrame
      recReset(); recordFrame(0)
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
