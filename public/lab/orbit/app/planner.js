/*
 * Orbit planner: a JavaScript port of the upstream open-source planner.
 *
 * Ported from ajmcastro/space-mission-control-center (MIT, Copyright (c) 2026 Antonio de Castro),
 * commit b7376d1e50059f7931fb5a5fc8c676eb2b89a9b8:
 *   backend/services/planning_service/astar.py              A* on (cell, heading)
 *   backend/services/planning_service/service.py            AStarPlanner.plan (objective chaining)
 *   backend/services/planning_service/multi_agent_planner.py MultiAgentCoordinator (greedy_distance)
 *   backend/core/models/physics.py                          slope, turns, vent pressure forecast
 *   backend/core/models/environment.py                      terrain costs, 4-neighbour grid
 *   backend/core/models/hazard.py                           shared hazard map penalties
 * Full licence text: vendor/LICENSE-orbit-upstream.txt. Ported by NSKO; behaviour is checked
 * against the upstream Python run by tools/check.mjs (same waypoints, same assignments).
 *
 * Pure and deterministic. Runs in the browser (window.OrbitPlanner) and in Node (module.exports).
 */
(function (root) {
  'use strict'

  const COST = { f: 1.0, r: 2.5, i: 1.5, c: 3.0, g: 4.0 } // flat rocky ice crater geyser; 'v' = crevasse (impassable)
  const FORECAST_HORIZON = 2000

  // Python's round(x, 6) for the values the vent cycle produces (positive, small).
  const r6 = (x) => Math.round(x * 1e6) / 1e6

  class MinHeap {
    constructor () { this.a = [] }
    get size () { return this.a.length }
    less (x, y) { return x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]) } // (f, tie) like heapq tuples
    push (v) {
      const a = this.a; a.push(v); let i = a.length - 1
      while (i > 0) { const p = (i - 1) >> 1; if (!this.less(a[i], a[p])) break; [a[i], a[p]] = [a[p], a[i]]; i = p }
    }
    pop () {
      const a = this.a; const top = a[0]; const last = a.pop()
      if (a.length) {
        a[0] = last; let i = 0
        for (;;) {
          const l = 2 * i + 1, r = l + 1; let m = i
          if (l < a.length && this.less(a[l], a[m])) m = l
          if (r < a.length && this.less(a[r], a[m])) m = r
          if (m === i) break
          [a[i], a[m]] = [a[m], a[i]]; i = m
        }
      }
      return top
    }
  }

  function makeWorld (mission) {
    const g = mission.grid, s = mission.settings
    const vents = new Map()
    for (const v of mission.vents) vents.set(v.x + ',' + v.y, v)
    return {
      w: g.w, h: g.h, terrain: g.terrain, elev: g.elev, science: g.science,
      vents, hazards: new Map(), // "x,y" -> penalty
      s: { uphill: s.uphill, relief: s.downhill_relief, floor: s.downhill_floor, turn: s.turn, fallout: s.fallout,
           erupt: s.eruption_ticks, margin: s.forecast_margin, move: s.move_cost },
    }
  }

  const T = (W, x, y) => W.terrain[y][x]
  const inside = (W, x, y) => x >= 0 && y >= 0 && x < W.w && y < W.h
  const passable = (W, x, y) => inside(W, x, y) && T(W, x, y) !== 'v'

  function neighbors (W, x, y) {
    const out = []
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (passable(W, nx, ny)) out.push([nx, ny])
    return out
  }

  function slopeFactor (W, rise) {
    if (rise >= 0) return 1.0 + rise * W.s.uphill
    return Math.max(W.s.floor, 1.0 + rise * W.s.relief)
  }
  const minStepCost = (W) => Math.min(1.0, W.s.floor)

  function turnUnits (W, prev, frm, to) {
    if (!prev || (prev[0] === frm[0] && prev[1] === frm[1])) return 0
    const a0 = frm[0] - prev[0], a1 = frm[1] - prev[1], b0 = to[0] - frm[0], b1 = to[1] - frm[1]
    if (a0 === b0 && a1 === b1) return 0
    if (a0 === -b0 && a1 === -b1) return 2 * W.s.turn
    return W.s.turn
  }

  // Vent pressure cycle (physics._step / erupting_near), from the vent's initial state.
  function ventStep (W, active, p, rate) {
    if (active) { p = r6(p - 1.0 / Math.max(1, W.s.erupt)); return p <= 1e-9 ? [false, 0.0] : [true, p] }
    p = r6(p + rate); return p >= 1.0 - 1e-9 ? [true, 1.0] : [false, p]
  }
  function ventAt (W, v, ticks) {
    let a = v.active, p = v.pressure
    for (let t = 0; t < ticks; t++) [a, p] = ventStep(W, a, p, v.rate)
    return { active: a, pressure: p }
  }
  function eruptingNear (W, v, ticksAhead) {
    const m = W.s.margin, first = Math.max(0, ticksAhead - m), last = Math.min(ticksAhead + m, FORECAST_HORIZON)
    let a = v.active, p = v.pressure
    for (let t = 0; t <= last; t++) {
      if (t >= first && a) return true
      ;[a, p] = ventStep(W, a, p, v.rate)
    }
    return false
  }

  function terrainCost (W, x, y) { return COST[T(W, x, y)] } // geysers count as erupting (upstream default geyser_active=True)

  function planningCost (W, frm, to, prev, ticksAhead) {
    const t = T(W, to[0], to[1])
    let base = COST[t]
    if (t === 'g' && ticksAhead != null) base = eruptingNear(W, W.vents.get(to[0] + ',' + to[1]), ticksAhead) ? COST.g : COST.i
    const rise = W.elev[to[1]][to[0]] - W.elev[frm[1]][frm[0]]
    return base * slopeFactor(W, rise) + turnUnits(W, prev, frm, to) + 0 * W.s.fallout // fallout is 0 in this scenario
  }

  function driveUnits (W, frm, to, prev) {
    const rise = W.elev[to[1]][to[0]] - W.elev[frm[1]][frm[0]]
    return terrainCost(W, to[0], to[1]) * slopeFactor(W, rise) + turnUnits(W, prev, frm, to)
  }

  const hazardAt = (W, x, y) => W.hazards.get(x + ',' + y) || 0

  function astar (W, start, goal, opts = {}) {
    const useHazards = opts.useHazards !== false
    const cameFromCell = opts.cameFrom || null
    const ticksElapsed = opts.ticks || 0
    const [sx, sy] = start, [gx, gy] = goal
    if (sx === gx && sy === gy) return { path: [start], cost: 0 }
    if (!inside(W, sx, sy) || !passable(W, gx, gy)) return { path: null, cost: 0 }
    const h = (x, y) => (Math.abs(x - gx) + Math.abs(y - gy)) * minStepCost(W)
    const key = (x, y, hd) => x + ',' + y + ',' + (hd ? hd[0] + ':' + hd[1] : 'n')
    const startHd = cameFromCell && !(cameFromCell[0] === sx && cameFromCell[1] === sy) ? [sx - cameFromCell[0], sy - cameFromCell[1]] : null
    const first = [sx, sy, startHd]
    let tie = 0
    const open = new MinHeap()
    open.push([h(sx, sy), tie++, 0, first])
    const gScore = new Map([[key(...first), 0]])
    const depth = new Map([[key(...first), 0]])
    const came = new Map()
    while (open.size) {
      const [, , g, st] = open.pop()
      const [cx, cy, hd] = st
      const k = key(cx, cy, hd)
      if (cx === gx && cy === gy) {
        const path = [[cx, cy]]; let kk = k
        while (came.has(kk)) { const p = came.get(kk); path.push([p[0], p[1]]); kk = key(...p) }
        return { path: path.reverse(), cost: g }
      }
      if (g > (gScore.has(k) ? gScore.get(k) : Infinity)) continue
      const prev = hd ? [cx - hd[0], cy - hd[1]] : null
      const steps = depth.get(k) + 1
      for (const [nx, ny] of neighbors(W, cx, cy)) {
        let c = planningCost(W, [cx, cy], [nx, ny], prev, ticksElapsed + steps)
        if (useHazards) c += hazardAt(W, nx, ny)
        const tg = g + c
        const nxt = [nx, ny, [nx - cx, ny - cy]]
        const nk = key(...nxt)
        if (tg < (gScore.has(nk) ? gScore.get(nk) : Infinity)) {
          gScore.set(nk, tg); depth.set(nk, steps); came.set(nk, st)
          open.push([tg + h(nx, ny), tie++, tg, nxt])
        }
      }
    }
    return { path: null, cost: 0 }
  }

  // AStarPlanner.plan: chain the rover's objectives in priority order.
  function planRover (W, start, objectives, cameFrom = null) {
    let cur = start, cf = cameFrom, ticks = 0
    const waypoints = [], legs = []
    let battery = 0
    for (const o of [...objectives].sort((a, b) => a.priority - b.priority)) {
      if (o.completed) continue
      const { path } = astar(W, cur, [o.x, o.y], { cameFrom: cf, ticks })
      if (!path) continue
      for (let i = 1; i < path.length; i++) {
        const prev = i >= 2 ? path[i - 2] : cf
        battery += W.s.move * driveUnits(W, path[i - 1], path[i], prev)
      }
      legs.push({ objective: o.id, from: waypoints.length, to: waypoints.length + path.length - 1 })
      waypoints.push(...path.slice(1))
      ticks += path.length - 1
      cf = path.length >= 2 ? path[path.length - 2] : cf
      if (o.sample) ticks += 2 // sampling takes two step durations
      cur = [o.x, o.y]
    }
    return { start, waypoints, legs, battery }
  }

  // MultiAgentCoordinator.plan_all with greedy_distance assignment.
  function planTeam (W, rovers, positions, objectives) {
    const pending = objectives.filter((o) => !o.completed)
    const cost = new Map()
    for (const r of rovers) for (const o of pending) cost.set(r.id + '|' + o.id, astar(W, positions[r.id], [o.x, o.y]).cost * W.s.move)
    const assign = {}, cum = {}
    for (const r of rovers) { assign[r.id] = []; cum[r.id] = 0 }
    for (const o of [...pending].sort((a, b) => a.priority - b.priority)) {
      let best = null, bestV = Infinity
      for (const r of rovers) {
        const c = cost.has(r.id + '|' + o.id) ? cost.get(r.id + '|' + o.id) : 1e9
        const v = cum[r.id] + c
        if (v < bestV) { bestV = v; best = r.id } // first minimum wins, like Python min()
      }
      assign[best].push(o); cum[best] += cost.get(best + '|' + o.id) || 0
    }
    const plans = {}
    for (const r of rovers) plans[r.id] = Object.assign(planRover(W, positions[r.id], assign[r.id]), { assigned: assign[r.id].map((o) => o.id) })
    return plans
  }

  // hazard.compute_penalties for one or more marks.
  function markHazard (W, x, y, penalty, spread = 0.25, cap = 20.0) {
    const add = (cx, cy, v) => {
      if (!inside(W, cx, cy)) return
      const k = cx + ',' + cy
      W.hazards.set(k, Math.min(cap, Math.round(((W.hazards.get(k) || 0) + v) * 100) / 100))
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) add(x + dx, y + dy, dx || dy ? penalty * spread : penalty)
  }

  const api = { makeWorld, astar, planRover, planTeam, markHazard, ventAt, eruptingNear, driveUnits, COST }
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.OrbitPlanner = api
})(typeof globalThis !== 'undefined' ? globalThis : this)
