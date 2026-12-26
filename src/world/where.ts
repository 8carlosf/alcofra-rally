import type { Place } from '../road'
import type { Square, Way } from './map'
import { LOWER, type Top } from './tarmac'

/** Where a point is on one of the roads: how far along, how far to the left, and how far off its edge. */
export interface Spot { which: number; s: number; u: number; out: number; at: Place }

/** Sizes of the squares that roads and triangles are kept in. */
const WIDE = 16, FLAT = 4
export const cell = (x: number, z: number, size: number) => Math.floor(x / size) * 1e5 + Math.floor(z / size)
export const push = <T>(map: Map<number, T[]>, key: number, value: T) => { const list = map.get(key); if (list) list.push(value); else map.set(key, [value]) }

/** Finds the road at a place. */
export class Where {
  private spots = new Map<number, [which: number, s: number, x: number, z: number][]>()
  /** Triangles of the junctions and the smaller roads: three corners as x, y, z, and what they are made of. */
  private triangles: [...corners: number[]][] = []
  private flats = new Map<number, number[]>()

  constructor(readonly ways: Way[], squares: Square[], shown: (x: number, z: number) => boolean) {
    ways.forEach(({ road }, which) => { for (let s = 0; s <= road.length; s += 4) { const { x, z } = road.at(s); if (shown(x, z)) push(this.spots, cell(x, z, WIDE), [which, s, x, z]) } })
    for (const { junctions, ways } of squares) {
      for (const { kind, points: p, index } of junctions) for (let i = 0; i < index.length; i += 3) this.add([0, 1, 2].flatMap(k => { const a = index[i + k] * 3; return [p[a], p[a + 2] - LOWER, p[a + 1]] }), kind)
      for (const { width, track, points } of ways) {
        let before: number[][] = []
        points.forEach(([x, z, y, lean], i) => {
          const a = points[Math.max(i - 1, 0)], b = points[Math.min(i + 1, points.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[1] - a[1]) / l * width / 2, v = -(b[0] - a[0]) / l * width / 2
          const now = [[x + u, y + lean - 0.03, z + v], [x - u, y - lean - 0.03, z - v]]
          if (i) { this.add([...before[0], ...before[1], ...now[0]], track ? 2 : 0); this.add([...now[0], ...before[1], ...now[1]], track ? 2 : 0) }
          before = now
        })
      }
    }
  }
  private add(t: number[], top: Top) {
    const id = this.triangles.push([...t, top]) - 1, on = (a: number, b: number, c: number, end: (...v: number[]) => number) => Math.floor(end(a, b, c) / FLAT)
    for (let x = on(t[0], t[3], t[6], Math.min); x <= on(t[0], t[3], t[6], Math.max); x++) for (let z = on(t[2], t[5], t[8], Math.min); z <= on(t[2], t[5], t[8], Math.max); z++) push(this.flats, x * 1e5 + z, id)
  }

  /** Every road to drive on that is near, best first. */
  near(x: number, z: number) {
    const closest = new Map<number, [far: number, s: number]>()
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [which, s, a, b] of this.spots.get(cell(x + i * WIDE, z + j * WIDE, WIDE)) ?? []) {
      const far = (a - x) ** 2 + (b - z) ** 2, best = closest.get(which)
      if (!best || far < best[0]) closest.set(which, [far, s])
    }
    return [...closest].sort((a, b) => a[0] - b[0]).map(([which, [, from]]): Spot => {
      const { s, u, at } = this.ways[which].road.near(x, z, from), past = Math.abs((x - at.x) * at.dx + (z - at.z) * at.dz)
      return { which, s, u, at, out: past > 0.3 ? Math.max(Math.abs(u) - at.width / 2, past) : Math.abs(u) - at.width / 2 }
    })
  }
  /** The road under a point, or else the one with its edge the closest. */
  nearest(x: number, z: number) {
    let best: Spot | undefined
    for (const spot of this.near(x, z)) {
      if (spot.out <= 0) return spot
      if (!best || spot.out < best.out) best = spot
    }
    return best
  }
  /** The junction or smaller road at a point, if there is one: its height and what it is made of. */
  flat(x: number, z: number) {
    let best: { y: number; top: Top } | undefined
    for (const id of this.flats.get(cell(x, z, FLAT)) ?? []) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz, top] = this.triangles[id]
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz), p = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, q = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d
      if (!(p >= -0.001 && q >= -0.001 && p + q <= 1.001)) continue
      const y = p * ay + q * by + (1 - p - q) * cy
      if (!best || y > best.y) best = { y, top: top as Top }
    }
    return best
  }
  /** Whether any road is here, or within a gap. */
  covered(x: number, z: number, gap: number) {
    if (this.near(x, z).some(spot => spot.out < gap)) return true
    for (let i = gap ? 0 : 8; i < 9; i++) { const a = i * Math.PI / 4, r = i < 8 ? gap : 0; if (this.flat(x + r * Math.cos(a), z + r * Math.sin(a))) return true }
    return false
  }
}
