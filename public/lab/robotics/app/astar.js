/*
 * Minimum cost A* on a cost grid.
 *
 * A JavaScript port of min_cost_astar_cpp.cpp from packages/dimos-astar of
 * github.com/dimensionalOS/dimos (commit 6529b9e), Copyright 2025
 * Dimensional Inc., licensed under the Apache License, Version 2.0
 * (see vendor/LICENSE-robot-stack.txt). Changes: ported from C++ to
 * JavaScript; flat typed arrays replace hash maps. Moves, costs and the
 * order of the search (cost first, then distance) follow the original.
 * Checked against the original on NSKO's 5 sample routes: same length and
 * same cost on all 5; on 3 of them, where two routes tie exactly, the port
 * picks a different but equal route.
 *
 * grid: Int8Array (h * w), 0 free, 1..99 cost, >= threshold blocked, -1 unknown
 * returns [[x, y], ...] from start to goal, or [] if there is no path.
 */
;(function (root) {
  'use strict'
  const DX = [0, 1, 0, -1, 1, 1, -1, -1]
  const DY = [1, 0, -1, 0, 1, -1, 1, -1]
  const DIAG = 1.42
  const MOVE = [1, 1, 1, 1, DIAG, DIAG, DIAG, DIAG]
  const heur = (x1, y1, x2, y2) => { const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1); return dx + dy + (DIAG - 2) * Math.min(dx, dy) }

  // binary min-heap on (cost, dist)
  class Heap {
    constructor() { this.c = []; this.d = []; this.i = [] }
    get size() { return this.i.length }
    less(a, b) { return this.c[a] !== this.c[b] ? this.c[a] < this.c[b] : this.d[a] < this.d[b] }
    swap(a, b) { for (const k of ['c', 'd', 'i']) { const t = this[k][a]; this[k][a] = this[k][b]; this[k][b] = t } }
    push(c, d, idx) {
      this.c.push(c); this.d.push(d); this.i.push(idx)
      let n = this.i.length - 1
      while (n > 0) { const p = (n - 1) >> 1; if (!this.less(n, p)) break; this.swap(n, p); n = p }
    }
    pop() {
      const top = this.i[0], last = this.i.length - 1
      this.swap(0, last); this.c.pop(); this.d.pop(); this.i.pop()
      let n = 0
      for (;;) {
        const l = 2 * n + 1, r = l + 1
        let m = n
        if (l < this.i.length && this.less(l, m)) m = l
        if (r < this.i.length && this.less(r, m)) m = r
        if (m === n) break
        this.swap(n, m); n = m
      }
      return top
    }
  }

  function minCostAstar(grid, w, h, sx, sy, gx, gy, threshold = 100, unknownPenalty = 0.8) {
    if (gx < 0 || gx >= w || gy < 0 || gy >= h || sx < 0 || sx >= w || sy < 0 || sy >= h) return []
    const N = w * h
    const cost = new Float64Array(N).fill(Infinity), dist = new Float64Array(N).fill(Infinity)
    const parent = new Int32Array(N).fill(-1), closed = new Uint8Array(N)
    const start = sy * w + sx, goal = gy * w + gx
    cost[start] = 0; dist[start] = 0
    const open = new Heap()
    open.push(0, heur(sx, sy, gx, gy), start)
    while (open.size) {
      const cur = open.pop()
      if (closed[cur]) continue
      if (cur === goal) {
        const path = []
        for (let n = cur; n !== -1; n = parent[n]) path.push([n % w, (n / w) | 0])
        return path.reverse()
      }
      closed[cur] = 1
      const cx = cur % w, cy = (cur / w) | 0
      for (let k = 0; k < 8; k++) {
        const nx = cx + DX[k], ny = cy + DY[k]
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue
        const nb = ny * w + nx
        if (closed[nb]) continue
        const v = grid[nb]
        if (v >= threshold) continue
        let cc
        if (v === -1) { cc = threshold * unknownPenalty; if (cc >= threshold) continue }
        else cc = v === 0 ? 0 : v
        const tc = cost[cur] + cc, td = dist[cur] + MOVE[k]
        if (tc < cost[nb] || (tc === cost[nb] && td < dist[nb])) {
          parent[nb] = cur; cost[nb] = tc; dist[nb] = td
          open.push(tc, td + heur(nx, ny, gx, gy), nb)
        }
      }
    }
    return []
  }

  root.NSKOAstar = { minCostAstar }
})(typeof globalThis !== 'undefined' ? globalThis : window)
