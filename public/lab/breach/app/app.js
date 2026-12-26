// NSKO Breach demo. One thing to try: run the check, read the report, see the fix.
// Everything moves from one clock (T, seconds), so the live run and the film are the same.
// Record mode: ?record=1, then window.__recordFrame(t) for t = 0..7.
(() => {
  const R = window.BREACH_REPORT, C = window.NSKO_CONFIG
  const $ = (id) => document.getElementById(id)
  const clamp = (x) => Math.max(0, Math.min(1, x))
  const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x) }
  const RECORD = new URLSearchParams(location.search).has('record')
  if (RECORD) document.body.classList.add('record')
  // ?band=1: the tall film take inside the phone's safe band only (1080x1280, placed at y 220 of a 1080x1920 frame
  // by the film kit): a little larger type, the four phase rows left out so the report and the fix stay in view
  if (RECORD && new URLSearchParams(location.search).get('band') === '1') document.body.classList.add('band')

  // Timeline (seconds). The press lands at 0.75; the live run starts there too.
  const TL = {
    press: [0.45, 0.75],
    phases: [[0.8, 1.35], [1.35, 1.95], [1.95, 2.75], [2.75, 3.1]],
    findIn: (i) => 2.0 + i * 0.16,
    select: 3.25,
    lineGap: 0.11,      // one line of the fix every 0.11 s in the film
    end: 3.1,
  }
  const FIRST = R.findings[0].id

  // ---- static text
  document.title = C.NAME
  document.querySelectorAll('[data-name]').forEach((el) => (el.textContent = C.NAME))
  document.querySelectorAll('[data-line]').forEach((el) => (el.textContent = C.LINE))
  $('label').textContent = R.label
  $('tname').textContent = R.target
  $('scope').textContent = R.scope

  $('phases').innerHTML = R.phases.map((p) => `<div class="ph"><span class="n">${p}</span><span class="s">Waiting</span><span class="bar"><b></b></span></div>`).join('')
  const phEls = [...$('phases').children]

  const counts = {}
  R.findings.forEach((f) => (counts[f.sev] = (counts[f.sev] || 0) + 1))
  $('sevs').innerHTML = ['Critical', 'High', 'Medium'].filter((s) => counts[s]).map((s) => `<span class="sev ${s}">${counts[s]} ${s.toLowerCase()}</span>`).join('')
  const sevEls = [...$('sevs').children]

  const findEls = R.findings.map((f) => {
    const li = document.createElement('li')
    li.className = 'fd'
    li.innerHTML = `<span class="sev ${f.sev}">${f.sev}</span><span class="t"></span><span class="m"><em>${f.id}</em><span>${f.cls}</span><span>${f.where}</span></span>`
    li.querySelector('.t').textContent = f.title
    li.addEventListener('click', () => { if (T >= TL.end) { sel = f.id; selAt = T; gap = 0.035 } })
    $('findings').appendChild(li)
    return li
  })

  // ---- detail panel
  let shown = null, afterEls = []
  function fill(f) {
    shown = f.id
    $('dSev').className = 'sev ' + f.sev
    $('dSev').textContent = f.sev
    $('dId').textContent = f.id
    $('dTitle').textContent = f.title
    $('dWhere').textContent = f.where
    $('dFile').textContent = 'app.py, line ' + f.line
    $('dWhat').textContent = f.what
    $('dWhy').textContent = f.why
    $('dFix').textContent = f.fix
    const before = new Set(f.before.map((l) => l.trim())), after = new Set(f.after.map((l) => l.trim()))
    const lines = (arr, other) => arr.map((l) => {
      const s = document.createElement('span')
      s.className = 'l' + (other.has(l.trim()) ? '' : ' x')
      s.textContent = l || ' '
      return s
    })
    $('dBefore').replaceChildren(...lines(f.before, after))
    afterEls = lines(f.after, before)
    afterEls.forEach((s) => s.classList.toggle('chg', s.classList.contains('x')))
    $('dAfter').replaceChildren(...afterEls)
    $('dRecheck').textContent = 'Closed. ' + f.recheck + '.'
  }

  // ---- one render for every frame
  let T = 0, sel = null, selAt = 0, gap = TL.lineGap
  function render() {
    const go = $('go')
    go.classList.toggle('pressed', T >= TL.press[0] && T < TL.press[1])
    go.textContent = T < TL.press[1] ? 'Run the check' : T < TL.end ? 'Checking' : 'Run again'
    go.disabled = T >= TL.press[1] && T < TL.end

    TL.phases.forEach(([a, b], i) => {
      const p = clamp((T - a) / (b - a)), el = phEls[i]
      el.classList.toggle('on', p > 0 && p < 1)
      el.classList.toggle('done', p >= 1)
      el.querySelector('b').style.width = (p * 100).toFixed(2) + '%'
      el.querySelector('.s').textContent = p >= 1 ? 'Done' : p > 0 ? 'Running' : 'Waiting'
    })

    let proven = 0
    findEls.forEach((el, i) => {
      const k = ease((T - TL.findIn(i)) / 0.3)
      el.style.opacity = k
      el.style.transform = `translateY(${((1 - k) * 0.5).toFixed(3)}rem)`
      el.classList.toggle('sel', sel === R.findings[i].id && T >= selAt)
      if (T >= TL.findIn(i) + 0.12) proven++
    })
    $('proven').textContent = proven
    const ek = 1 - ease((T - TL.findIn(0) + 0.1) / 0.2)
    $('empty').style.opacity = ek
    $('empty').style.display = ek <= 0 ? 'none' : ''
    sevEls.forEach((el) => el.classList.toggle('on', T >= TL.end))

    const f = sel && T >= selAt ? R.findings.find((x) => x.id === sel) : null
    const k = f ? ease((T - selAt) / 0.4) : 0
    if (f && shown !== f.id) fill(f)
    const body = document.querySelector('.dbody'), empty = document.querySelector('.dempty')
    body.style.opacity = k
    body.style.transform = `translateX(${((1 - k) * 0.8).toFixed(3)}rem)`
    // The placeholder is gone the moment a finding is picked, so it never ghosts over the code mid-fade.
    empty.style.display = f ? 'none' : ''
    if (f) {
      const start = selAt + 0.45
      afterEls.forEach((el, j) => (el.style.opacity = ease((T - start - j * gap) / 0.12)))
      const st = $('stamp'), sk = ease((T - (start + afterEls.length * gap + 0.3)) / 0.35)
      st.style.opacity = sk
      st.style.transform = `scale(${(0.98 + 0.02 * sk).toFixed(4)})`
    }
  }

  // ---- live mode: the same timeline, started by the button
  let t0 = null
  $('go').addEventListener('click', () => {
    if (RECORD) return
    if (T > 0 && T < TL.end) return
    t0 = performance.now() / 1000 - TL.press[1]
    sel = FIRST; selAt = TL.select; gap = TL.lineGap
    shown = null
  })
  function loop() {
    if (!RECORD) {
      if (t0 !== null) T = performance.now() / 1000 - t0
      render()
      requestAnimationFrame(loop)
    }
  }

  // ---- record mode
  window.__recordFrame = (t) => {
    T = t
    sel = t >= TL.select ? FIRST : null
    selAt = TL.select; gap = TL.lineGap
    render()
  }

  // ---- credits
  $('openCredits').addEventListener('click', () => $('credits').classList.add('on'))
  $('closeCredits').addEventListener('click', () => $('credits').classList.remove('on'))
  addEventListener('keydown', (e) => { if (e.key === 'Escape') $('credits').classList.remove('on') })

  render()
  requestAnimationFrame(loop)
  document.fonts.ready.then(() => {
    $('loading').classList.add('off')
    window.__ready = true
  })
})()
