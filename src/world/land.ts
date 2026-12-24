import type { Road } from '../road'
import { groundHeight, type Tiles } from './ground'
import { plantOf, TRUNKS } from './plants'
import { BARRIERS, WALLS, type Along } from './roadside'
import type { SideRoads } from './tarmac'
import { BARRIER, EAVES, open, WALL, type Things } from './things'

/** Something that stops the car, seen from above: a line with round ends, `r` thick from its middle. A tree is a line without length. */
export interface Solid { ax: number; az: number; bx: number; bz: number; r: number; /** Too high to look over. */ high?: boolean }

/** The car may go this far off the tarmac, but not up or down banks steeper than this, nor further into a side road than its mouth. */
const FIELD = 8, STEEP = 0.7, MOUTH = 1.5
/** How far the limit may move sideways for each metre along the road, so that it turns the car back gently. */
const TAPER = 0.4
/** Height of the bumps off the tarmac. */
const BUMP = 0.02
/** Size of the squares that solid things are kept in, and how far from its middle the car reaches. */
const CELL = 8, REACH = 2.5
const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b)
const cell = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`

/** The land as the car feels it: the height and grip under each wheel, and what stands in the way. */
export class Land {
  /** Where the car last was along the road. */
  s = 0
  /** How far off the tarmac the car may go, for each metre along the road. */
  readonly limits: Record<Along['side'], number[]>
  private ground: (x: number, z: number) => number
  private cells = new Map<string, Solid[]>()

  constructor(readonly road: Road, private world: Tiles & Things & SideRoads, heights: Uint16Array, plants: Float32Array) {
    this.ground = groundHeight(world, heights)
    this.limits = this.findLimits()
    // Only the squares near the road are kept.
    for (let s = 0; s <= road.length; s += CELL / 2) for (let u = -16; u <= 16; u += CELL / 2) { const p = road.beside(s, u); this.cells.set(cell(p.x, p.z), []) }

    const run = (from: number, to: number, side: Along['side'], out: (s: number) => number, r: number, step: number, high = false) => {
      const count = Math.ceil((to - from) / step), points = Array.from({ length: count + 1 }, (_, i) => this.beside(Math.min(from + i * step, to), side, out(from + i * step)))
      for (let i = 0; i < count; i++) this.put(points[i], points[i + 1], r, high)
    }
    for (const side of ['left', 'right'] as const) run(0, road.length, side, s => this.limits[side][Math.min(Math.round(s), this.limits[side].length - 1)], 0, 1)
    for (const s of [0, road.length]) this.put(this.beside(s, 'left', FIELD), this.beside(s, 'right', FIELD), 0)
    for (const [list, { out, half }] of [[BARRIERS, BARRIER], [WALLS, WALL]] as const)
      for (const stretch of list) for (const { from, to, side } of open(stretch, world.mouths)) run(from, Math.min(to, road.length), side, () => out, half, 2, 'height' in stretch && Number(stretch.height) > 1.4)
    for (const [x, z, , , length, depth, angle] of world.houses) {
      const w = (length - EAVES) / 2, d = (depth - EAVES) / 2, c = Math.cos(angle), n = Math.sin(angle)
      const corners = [[w, d], [w, -d], [-w, -d], [-w, d]].map(([a, b]) => ({ x: x + a * c + b * n, z: z - a * n + b * c }))
      corners.forEach((corner, i) => this.put(corner, corners[(i + 1) % 4], 0, true))
    }
    for (let i = 0; i < plants.length; i += 4) {
      const { kind, size } = plantOf(plants[i + 3]), at = { x: plants[i], z: plants[i + 2] }
      if (kind < TRUNKS.length) this.put(at, at, TRUNKS[kind] * size)
    }
  }

  private beside(s: number, side: Along['side'], out: number) { return this.road.beside(s, (this.road.at(s).width / 2 + out) * (side === 'left' ? 1 : -1)) }

  private put(a: { x: number; z: number }, b: { x: number; z: number }, r: number, high = false) {
    const solid = { ax: a.x, az: a.z, bx: b.x, bz: b.z, r, high }, far = REACH + r, first = (p: number, q: number) => Math.floor((Math.min(p, q) - far) / CELL), last = (p: number, q: number) => Math.floor((Math.max(p, q) + far) / CELL)
    for (let i = first(a.x, b.x); i <= last(a.x, b.x); i++) for (let j = first(a.z, b.z); j <= last(a.z, b.z); j++) this.cells.get(`${i},${j}`)?.push(solid)
  }

  private findLimits() {
    const { road, world } = this, count = Math.ceil(road.length) + 1
    const [left, right] = (['left', 'right'] as const).map(side => Array.from({ length: count }, (_, s) => {
      this.s = s
      let out = 1, a = this.beside(s, side, out)
      for (; out < FIELD; out += 0.5) {
        const b = this.beside(s, side, out + 0.5), on = this.beside(s + 1, side, out + 0.5), { dx, dz } = road.at(s)
        // The second part is the inside of a tight bend, where the lines across the road meet.
        if (Math.abs(this.height(b.x, b.z) - this.height(a.x, a.z)) > STEEP * 0.5 || (s + 1 < road.length && (on.x - b.x) * dx + (on.z - b.z) * dz < 0.3)) break
        a = b
      }
      return out
    }))
    const limits = { left, right }
    for (const [from, to, side] of world.mouths) for (let s = Math.floor(from); s <= to + 1; s++) { const list = limits[side === 1 ? 'left' : 'right']; list[s] = Math.min(list[s], MOUTH) }
    // A side road may run along beside the route for a while.
    const marks = Array.from({ length: Math.ceil(road.length / 20) }, (_, i) => road.at(i * 20))
    const keepOff = (x: number, z: number) => {
      const far = marks.map(p => (p.x - x) ** 2 + (p.z - z) ** 2), least = Math.min(...far)
      if (least > 900) return
      const { s, u, at } = road.near(x, z, far.indexOf(least) * 20), out = Math.abs(u) - at.width / 2, list = limits[u > 0 ? 'left' : 'right']
      if (out > 0) for (let i = Math.max(Math.floor(s) - 1, 0); i <= Math.min(s + 2, count - 1); i++) list[i] = Math.min(list[i], Math.max(out - 0.3, MOUTH))
    }
    for (const { points } of world.junctions) for (let i = 0; i < points.length; i += 3) keepOff(points[i], points[i + 1])
    for (const { points, width } of world.ways) points.forEach(([x, z], i) => {
      const a = points[Math.max(i - 1, 0)], b = points[Math.min(i + 1, points.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      for (const k of [-0.5, 0, 0.5]) keepOff(x + (b[1] - a[1]) / l * width * k, z - (b[0] - a[0]) / l * width * k)
    })
    for (const list of [left, right]) {
      for (let i = 1; i < count; i++) list[i] = Math.min(list[i], list[i - 1] + TAPER)
      for (let i = count - 2; i >= 0; i--) list[i] = Math.min(list[i], list[i + 1] + TAPER)
    }
    this.s = 0
    return limits
  }

  private look(x: number, z: number) {
    const { s, u, at } = this.road.near(x, z, this.s), out = Math.abs(u) - at.width / 2, mouth = this.world.mouths.find(m => m[2] === Math.sign(u) && s >= m[0] && s <= m[1])
    // The verge beside the tarmac tucks under the ground, see buildTarmac. In a mouth the side road carries on level.
    const drop = out <= 0 ? 0 : mouth ? (out < 3 ? 0.02 : 1e9) : out < 1.2 ? 0.02 + 0.025 * out : out < 1.9 ? 0.05 + (out - 1.2) * 0.45 / 0.7 : 1e9
    const road = at.y + at.bank * u - drop
    return { s, y: out <= 0 ? road : Math.max(road, this.ground(x, z)), loose: mouth?.[3] ? 0 : clamp(out / 0.3, 0, 1) }
  }

  /** Height of what can be seen here, near the car. */
  height(x: number, z: number) { return this.look(x, z).y }

  /** What a wheel stands on: height, and how loose it is from 0 (tarmac) to 1. */
  under(x: number, z: number) {
    const { s, y, loose } = this.look(x, z)
    this.s = s
    return { y: y + loose * BUMP * (Math.sin(x * 2.3 + z * 1.1) + Math.sin(z * 2.9 - x * 0.7)) / 2, loose }
  }

  /** How much of the way from one point to another is free of houses and high walls, from 0 to 1. */
  sight(ax: number, az: number, bx: number, bz: number) {
    const dx = bx - ax, dz = bz - az, steps = Math.ceil(Math.hypot(dx, dz) / 2)
    let free = 1
    for (let i = 0; i <= steps; i++) for (const o of this.solids(ax + dx * i / steps, az + dz * i / steps)) {
      if (!o.high) continue
      const lx = o.bx - o.ax, lz = o.bz - o.az, cross = dx * lz - dz * lx, t = ((o.ax - ax) * lz - (o.az - az) * lx) / cross, along = ((o.ax - ax) * dz - (o.az - az) * dx) / cross
      if (t > 0 && along >= 0 && along <= 1) free = Math.min(free, t)
    }
    return free
  }

  /** What the car could touch from here. */
  solids(x: number, z: number): readonly Solid[] { return this.cells.get(cell(x, z)) ?? [] }
}
