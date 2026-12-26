/*
 * NSKO Pulse app. Written by NSKO.
 *
 * One clear thing to try: press "Play 90 days" (or drag the day slider) and watch a
 * bearing fault grow in a simulated pump. The early-warning rule fires weeks before the
 * plain vibration-level alarm. Every signal and number on screen comes from
 * data/run.js, made in a sealed container by the open-source PumpGuard AI generator.
 * Simulated data, research demo: it does not protect any real machine.
 *
 * ?record=1 plays the 7-second film take on the page clock via window.__recordFrame(t).
 */
;(function () {
  'use strict'
  Promise.all(['500 20px Inter', '700 20px D-DIN', '400 20px Inter'].map((f) => document.fonts.load(f))).then(main, main)

  function main() {
  const T = window.THREE
  const CFG = window.NSKO_CONFIG
  const RUN = window.PULSE_RUN
  const params = new URLSearchParams(location.search)
  const RECORD = params.get('record') === '1'
  const $ = (id) => document.getElementById(id)
  document.title = CFG.NAME
  document.querySelectorAll('[data-name]').forEach((e) => (e.textContent = CFG.NAME))
  document.querySelectorAll('[data-line]').forEach((e) => (e.textContent = CFG.LINE))
  if (RECORD) document.body.classList.add('record')

  const S = RUN.series
  const LAST = RUN.failure_day
  const W = RUN.warn_day
  const A = RUN.rms_alarm_day
  const THR = RUN.rule.threshold
  const RMS_LINE = 1.5 * RUN.rms_baseline
  const BPFO = RUN.freqs.bpfo

  /* ------------------------------------------------------------ data */
  const lerp = (a, b, k) => a + (b - a) * k
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
  const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k))
  function at(day, key) {
    const d = clamp(day, 0, LAST), i = Math.floor(d), k = d - i
    return i >= LAST ? S[LAST][key] : lerp(S[i][key], S[i + 1][key], k)
  }
  // 3-day average of the envelope feature for the 3D rings (calmer than the raw daily value)
  function envSmooth(day) {
    let s = 0
    for (let j = -1; j <= 1; j++) s += at(day + j, 'env_bpfo')
    return s / 3
  }
  function snapFor(day) {
    let best = RUN.snaps[0]
    for (const s of RUN.snaps) if (s.day <= day + 1e-6) best = s
    return best
  }
  const waveMax = Math.max(...RUN.snaps.map((s) => Math.max(...s.wave.map(Math.abs))))
  const envMax = Math.max(...RUN.snaps.map((s) => Math.max(...s.env)))

  /* ----------------------------------------------------------- scene */
  const view = new window.NSKOPulseScene($('gl'), { preserve: RECORD })
  const cam = view.camera
  const portrait = () => innerHeight > innerWidth

  function home(a = 0) {
    if (portrait()) return { pos: new T.Vector3(1.0 + 2.2 * Math.sin(a), 4.4, 11.4), tgt: new T.Vector3(0.35, -1.75, 0) }
    return { pos: new T.Vector3(3.4 + 9 * Math.sin(a), 4.6, 13.2), tgt: new T.Vector3(1.95, 1.35, 0) }
  }
  function near(a = 0) {
    if (portrait()) return { pos: new T.Vector3(2.0 + Math.sin(a), 2.9, 5.4), tgt: new T.Vector3(1.05, -0.35, 0) }
    return { pos: new T.Vector3(2.6 + 1.5 * Math.sin(a), 2.7, 5.2), tgt: new T.Vector3(1.75, 1.6, 0) }
  }
  const lerpV = (a, b, k) => a.clone().lerp(b, k)
  function placeCam(v) { cam.position.copy(v.pos); cam.lookAt(v.tgt); view.camTarget = v.tgt }

  const controls = new T.OrbitControls(cam, $('gl'))
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.minDistance = 3
  controls.maxDistance = 22
  controls.maxPolarAngle = Math.PI * 0.47
  controls.enabled = false

  /* ---------------------------------------------------------- charts */
  const COL = { line: '#E9EAEC', dim: 'rgba(233,234,236,0.22)', steel: '#8C95A0', grid: 'rgba(240,240,250,0.08)', text: '#8C95A0', hi: '#F0F0FA' }
  function prep(id) {
    const c = $(id), dpr = Math.min(2, devicePixelRatio || 1)
    const w = c.clientWidth, h = c.clientHeight
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr) }
    const g = c.getContext('2d')
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    return { g, w, h }
  }
  function drawWave(day) {
    const { g, w, h } = prep('cWave')
    if (!w) return
    const s = snapFor(day), n = s.wave.length
    g.strokeStyle = COL.grid; g.lineWidth = 1
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke()
    g.strokeStyle = COL.line; g.lineWidth = 1.1; g.beginPath()
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * w, y = h / 2 - (s.wave[i] / waveMax) * (h / 2 - 2)
      i ? g.lineTo(x, y) : g.moveTo(x, y)
    }
    g.stroke()
  }
  function drawEnv(day) {
    const { g, w, h } = prep('cEnv')
    if (!w) return
    const s = snapFor(day), n = s.env.length, maxHz = n * RUN.env_bin_hz
    // outer-race frequency and its harmonics
    g.setLineDash([3, 3]); g.strokeStyle = 'rgba(140,149,160,0.55)'; g.lineWidth = 1
    for (let k = 1; k * BPFO < maxHz; k++) { const x = ((k * BPFO) / maxHz) * w; g.beginPath(); g.moveTo(x, 12); g.lineTo(x, h); g.stroke() }
    g.setLineDash([])
    g.fillStyle = COL.text; g.font = '500 10px Inter'; g.fillText('outer race', (BPFO / maxHz) * w + 4, 10)
    g.fillStyle = COL.line
    const bw = Math.max(1, w / n - 0.6)
    for (let i = 0; i < n; i++) {
      const v = Math.sqrt(s.env[i] / envMax)
      const bh = v * (h - 14)
      g.fillRect((i / n) * w, h - bh, bw, bh)
    }
  }
  function drawTrend(day) {
    const { g, w, h } = prep('cTrend')
    if (!w) return
    const top = 4, bot = h - 14, Y = 3
    const y = (r) => bot - (Math.min(r, Y) / Y) * (bot - top)
    const x = (d) => (d / LAST) * w
    // alarm line: both measures are drawn as a share of their own alarm level
    g.setLineDash([4, 4]); g.strokeStyle = 'rgba(240,240,250,0.35)'; g.lineWidth = 1
    g.beginPath(); g.moveTo(0, y(1)); g.lineTo(w, y(1)); g.stroke(); g.setLineDash([])
    g.fillStyle = COL.text; g.font = '500 10px Inter'; g.fillText('alarm level', 2, y(1) - 4)
    const series = [
      { key: 'rms', div: RMS_LINE, col: COL.steel, wdt: 1.4 },
      { key: 'env_bpfo', div: THR, col: COL.line, wdt: 1.6 },
    ]
    for (const s of series) {
      for (const pass of [1]) {
        g.strokeStyle = s.col; g.lineWidth = s.wdt
        g.beginPath()
        const end = Math.min(LAST, day)
        const start = 0
        let first = true
        for (let d = start; d <= end + 1e-6; d += 0.5) {
          const v = at(d, s.key) / s.div
          first ? g.moveTo(x(d), y(v)) : g.lineTo(x(d), y(v)); first = false
        }
        if (pass && day > 0) { const v = at(day, s.key) / s.div; g.lineTo(x(day), y(v)) }
        g.stroke()
      }
    }
    // day ticks
    g.fillStyle = COL.text; g.font = '400 10px Inter'
    for (const d of [0, 30, 60, 90]) g.fillText(String(d), Math.min(w - 12, x(d) + (d ? -6 : 0)), h - 2)
    // markers
    if (W != null && day >= W) {
      g.strokeStyle = COL.hi; g.lineWidth = 1
      g.beginPath(); g.moveTo(x(W), top); g.lineTo(x(W), bot); g.stroke()
      g.fillStyle = COL.hi; g.beginPath(); g.arc(x(W), y(at(W, 'env_bpfo') / THR), 3, 0, Math.PI * 2); g.fill()
    }
    if (A != null && day >= A) {
      g.strokeStyle = COL.steel; g.lineWidth = 1
      g.beginPath(); g.moveTo(x(A), top); g.lineTo(x(A), bot); g.stroke()
    }
  }

  /* ---------------------------------------------------------- status */
  const lab = $('lab')
  function status(day) {
    const d = Math.floor(day + 1e-6)
    $('day').textContent = String(d)
    const pill = $('pill'), why = $('why')
    pill.className = 'pill'
    if (d >= LAST) { pill.textContent = 'Failure point'; pill.classList.add('alarm'); why.textContent = 'End of the simulated run' }
    else if (A != null && d >= A) { pill.textContent = 'Level alarm'; pill.classList.add('alarm'); why.textContent = 'Overall vibration now high too' }
    else if (W != null && d >= W) { pill.textContent = 'Early warning'; pill.classList.add('warn'); why.textContent = 'Bearing knock pattern found. Vibration level still normal' }
    else if (d >= RUN.fault_start) { pill.textContent = 'Normal'; why.textContent = 'No alarm yet. The fault is still tiny' }
    else { pill.textContent = 'Normal'; why.textContent = 'Healthy pump, no fault pattern' }
    let sum = ''
    if (W != null && d >= W) {
      sum = `Warned on day ${W}, ${LAST - W} days before the simulated failure point.`
      if (A != null && d >= A) sum += ` The vibration-level alarm only came on day ${A}.`
      else sum += ' The vibration level has barely moved.'
    }
    $('sum').textContent = sum
  }

  /* ------------------------------------------------------------ apply */
  // one function sets everything for a given day, so the film and the app match exactly
  function apply(day, t, wake) {
    const r = envSmooth(day) / RUN.rule.baseline_mean
    const sev = clamp((Math.log(r) - Math.log(1.7)) / (Math.log(25) - Math.log(1.7)))
    const warnK = W == null ? 0 : clamp((day - W) / 1.5)
    const vis = sev > 0 ? Math.min(1, 0.25 + sev * 1.5) : 0
    view.update(t * 2 * Math.PI * 1.15, vis, warnK, wake, t)
    status(day)
    drawWave(day); drawEnv(day); drawTrend(day)
    $('scrub').value = String(Math.round(day))
    return warnK
  }
  function placeLabel(warnK) {
    const p = view.project(view.markerAnchor)
    lab.style.opacity = warnK > 0 && !p.behind ? warnK : 0
    lab.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-0.35rem, -50%)`
  }

  /* --------------------------------------------------------- the film */
  // day keyframes: steady run, slow down as the warning fires, then on to the end
  const KF = [[0, 0], [0.6, 0], [3.2, W != null ? W : 45], [3.9, (W != null ? W : 45) + 3], [5.7, LAST], [7, LAST]]
  function filmDay(t) {
    for (let i = 1; i < KF.length; i++) if (t <= KF[i][0]) { const [t0, d0] = KF[i - 1], [t1, d1] = KF[i]; return lerp(d0, d1, (t - t0) / (t1 - t0)) }
    return LAST
  }
  function filmCamera(t) {
    const drift = t * 0.03
    const h0 = home(drift)
    const far = { pos: lerpV(h0.tgt, h0.pos, 1.1), tgt: h0.tgt }
    let v = { pos: lerpV(far.pos, h0.pos, ease(t / 3)), tgt: h0.tgt }
    const n = near(drift)
    const kIn = ease((t - 2.9) / 1.0), kOut = ease((t - 4.9) / 1.3)
    const k = kIn * (1 - kOut)
    v = { pos: lerpV(v.pos, n.pos, k), tgt: lerpV(v.tgt, n.tgt, k) }
    placeCam(v)
  }
  function frameAt(t) {
    const wake = ease((t - 0.1) / 0.6)
    filmCamera(t)
    const wk = apply(filmDay(t), t, wake)
    placeLabel(wk)
    view.render(t)
  }

  /* ------------------------------------------------------ interactive */
  const now = () => performance.now() / 1000
  const state = { day: 0, playing: false, last: 0, started: false }
  const PLAY_SECONDS = 14
  $('go').addEventListener('click', () => {
    if (state.day >= LAST) state.day = 0
    state.playing = true; state.started = true; state.last = now()
    $('go').textContent = 'Playing'
    $('go').disabled = true
  })
  $('scrub').addEventListener('input', (e) => {
    state.day = +e.target.value; state.playing = false; state.started = true
    $('go').disabled = false; $('go').textContent = state.day >= LAST ? 'Play again' : 'Play from here'
  })
  $('openCredits').onclick = () => $('credits').classList.add('open')
  document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => b.closest('.sheet').classList.remove('open')))
  addEventListener('keydown', (e) => { if (e.key === 'Escape') $('credits').classList.remove('on') })

  function resize() { view.setSize(innerWidth, innerHeight) }
  addEventListener('resize', resize)
  resize()
  placeCam(home(0))
  controls.target.copy(view.camTarget)
  controls.enabled = true

  function frame() {
    const tn = now()
    if (state.playing) {
      state.day = Math.min(LAST, state.day + ((tn - state.last) * LAST) / PLAY_SECONDS)
      if (state.day >= LAST) { state.playing = false; $('go').disabled = false; $('go').textContent = 'Play again' }
    }
    state.last = tn
    if (!state.started) {
      // idle: slow drift round the pump until the visitor moves it
      if (!controls._touched) { placeCam(home(Math.sin(tn * 0.12) * 0.18)); controls.target.copy(view.camTarget) }
    }
    controls.update()
    const wk = apply(state.day, tn, 1)
    placeLabel(wk)
    view.render(tn)
    requestAnimationFrame(frame)
  }
  controls.addEventListener('start', () => (controls._touched = true))

  /* ---------------------------------------------------------- record */
  document.fonts.ready.then(() => {
    $('loading').classList.add('gone')
    if (RECORD) {
      controls.enabled = false
      $('go').textContent = 'Play 90 days'
      window.__recording = true
      window.__recordFrame = frameAt
      frameAt(0)
      window.__ready = true
    } else {
      requestAnimationFrame(frame)
      requestAnimationFrame(() => requestAnimationFrame(() => (window.__ready = true)))
    }
  })
  }
})()
