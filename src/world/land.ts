import { footprint, type Part } from './marks'
import type { Road } from '../road'
import { groundHeight } from './ground'
import type { Loaded, Way } from './map'
import { plantOf, TRUNKS } from './plants'
import type { Along } from './roadside'
import { BARRIER, EAVES, WALL } from './things'
import { cell, push, type Spot, type Where } from './where'

/** Something that stops the car, seen from above: a line with round ends, `r` thick from its middle. A tree is a line without length. */
export interface Solid { ax: number; az: number; bx: number; bz: number; r: number; /** Too high to look over. */ high?: boolean }

/** Height of the bumps off the tarmac, and how loose a dirt road is. */
const BUMP = 0.02, DIRT = 0.5
/** Ground steeper than this stops the car, like a wall. */
const CLIFF = 1.05
/** Size of the squares that solid things are kept in, and of those for trees, and how far from its middle the car reaches. */
const CELL = 8, WOOD = 32, REACH = 2.6
/** How far from the track the car may be before its place along it is looked for anew. */
const LOST = 25
const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b)

/** The land as the car feels it: the height and grip under each wheel, and what stands in the way. It can go anywhere those let it. */
export class Land {
  /** Where the car last was: along the track, and on which road. */
  s = 0
  on: Pick<Spot, 'which' | 's'> = { which: 0, s: 0 }
  private ways: Way[]
  private where: Where
  private ground: (x: number, z: number) => number
  private cells = new Map<number, Solid[]>()
  /** Trees and cliffs are only added to a square once the car comes near. */
  private ready = new Set<number>()
  private woods = new Map<number, number[]>()
  private marks: [x: number, z: number, s: number][]

  constructor({ ways, where, tiles, heights, plants, squares, posts }: Loaded, readonly route?: Road) {
    this.ways = ways
    this.where = where
    this.ground = groundHeight(tiles, heights)
    this.marks = route ? Array.from({ length: Math.ceil(route.length / 20) }, (_, i) => { const { x, z } = route.at(i * 20); return [x, z, i * 20] }) : []
    ways.forEach(({ road, sides, length }) => {
      const off = (s: number, side: Along['side'], out: number) => road.beside(s, (road.at(s).width / 2 + out) * (side === 'left' ? 1 : -1))
      for (const [list, { out, half }] of [[sides.barriers, BARRIER], [sides.walls, WALL]] as const) for (const { from, to, side, ...wall } of list as (Along & { out?: number; height?: number })[])
        for (let s = from, last = Math.min(to, length); s < last; s += 2) this.put(off(s, side, wall.out ?? out), off(Math.min(s + 2, last), side, wall.out ?? out), half, (wall.height ?? 0) > 1.4)
    })
    for (const { houses, bridges, decks } of squares) {
      for (const [x, z, , , length, depth, angle, kind] of houses) {
        const c = Math.cos(angle), n = Math.sin(angle), parts: Part[] = typeof kind === 'string' ? footprint(kind, length, depth) : [[0, 0, length - EAVES, depth - EAVES]]
        for (const [u, v, w, d] of parts) {
          const corners = [[w, d], [w, -d], [-w, -d], [-w, d]].map(([a, b]) => ({ x: x + (u + a / 2) * c + (v + b / 2) * n, z: z - (u + a / 2) * n + (v + b / 2) * c }))
          corners.forEach((corner, i) => this.put(corner, corners[(i + 1) % 4], 0, true))
        }
      }
      // The rails of a deck, but not where it passes over a road.
      for (const { half, points } of decks) for (const side of [half, -half]) points.slice(1).forEach(([x, z], i) => {
        const [a, b] = points[i], l = Math.hypot(x - a, z - b) || 1, u = (z - b) / l * side, v = -(x - a) / l * side
        if (!where.covered(a + u, b + v, 0.3) && !where.covered(x + u, z + v, 0.3)) this.put({ x: a + u, z: b + v }, { x: x + u, z: z + v }, 0.15)
      })
      for (const { rails = [] } of bridges) for (const line of rails) line.slice(1).forEach(([x, z], i) => this.put({ x: line[i][0], z: line[i][1] }, { x, z }, 0.25))
    }
    for (const row of posts) for (const p of row) this.put(p, p, 0.15)
    for (let i = 0; i < plants.length; i += 4) if (plantOf(plants[i + 3]).kind < TRUNKS.length) push(this.woods, cell(plants[i], plants[i + 2], WOOD), i)
    this.plants = plants
  }
  private plants: Float32Array

  /** Adds something solid to every square from which the car could touch it, or to one. */
  private put(a: { x: number; z: number }, b: { x: number; z: number }, r: number, high = false) {
    const solid = { ax: a.x, az: a.z, bx: b.x, bz: b.z, r, high }, far = REACH + r, first = (p: number, q: number) => Math.floor((Math.min(p, q) - far) / CELL), last = (p: number, q: number) => Math.floor((Math.max(p, q) + far) / CELL)
    for (let i = first(a.x, b.x); i <= last(a.x, b.x); i++) for (let j = first(a.z, b.z); j <= last(a.z, b.z); j++) push(this.cells, i * 1e5 + j, solid)
  }

  /** Adds the trees and cliffs to a square. */
  private fill(key: number, x: number, z: number) {
    this.ready.add(key)
    const { plants, ground } = this, x0 = Math.floor(x / CELL) * CELL, z0 = Math.floor(z / CELL) * CELL, add = (x: number, z: number, r: number) => push(this.cells, key, { ax: x, az: z, bx: x, bz: z, r })
    for (const at of new Set([-4, CELL + 4].flatMap(a => [-4, CELL + 4].map(b => cell(x0 + a, z0 + b, WOOD))))) for (const i of this.woods.get(at) ?? []) {
      const { kind, size } = plantOf(plants[i + 3]), r = TRUNKS[kind] * size, far = REACH + r, a = plants[i], b = plants[i + 2]
      if (a > x0 - far && a < x0 + CELL + far && b > z0 - far && b < z0 + CELL + far) add(a, b, r)
    }
    for (let a = x0 - 2.5; a < x0 + CELL + 3; a++) for (let b = z0 - 2.5; b < z0 + CELL + 3; b++) {
      const y = ground(a, b)
      if (Math.max(Math.abs(ground(a + 0.5, b) - ground(a - 0.5, b)), Math.abs(ground(a, b + 0.5) - ground(a, b - 0.5))) < CLIFF || this.where.covered(a, b, 1.2) || (this.where.flat(a, b)?.y ?? -Infinity) > y) continue
      add(a, b, 0.5)
    }
  }

  private look(x: number, z: number) {
    const spot = this.where.nearest(x, z), dirt = spot && spot.out <= 0 && this.ways[spot.which].sides.paint.some(p => p.fresh === -2 && spot.s >= p.from && spot.s < p.to)
    if (spot && spot.out <= 0) return { spot, y: spot.at.y + spot.at.bank * spot.u, loose: dirt ? DIRT : 0 }
    const flat = this.where.flat(x, z), out = spot?.out ?? 9, ground = this.ground(x, z)
    if (flat && flat.y > ground) return { spot, y: flat.y, loose: flat.top === 2 ? DIRT : 0 }
    // The verge beside the road tucks under the ground, see buildTarmac.
    const verge = spot && out < 1.9 ? spot.at.y + spot.at.bank * spot.u - (out < 1.2 ? 0.02 + 0.025 * out : 0.05 + (out - 1.2) * 0.45 / 0.7) : -Infinity
    return { spot, y: Math.max(verge, ground), loose: clamp(out / 0.3, 0, 1) }
  }

  /** Height of what can be seen here. */
  height(x: number, z: number) { return this.look(x, z).y }

  /** What a wheel stands on: height, and how loose it is from 0 (tarmac) to 1. */
  under(x: number, z: number) {
    const { spot, y, loose } = this.look(x, z)
    if (spot) this.on = spot
    if (this.route) this.follow(this.route, x, z)
    return { y: y + loose * BUMP * (Math.sin(x * 2.3 + z * 1.1) + Math.sin(z * 2.9 - x * 0.7)) / 2, loose }
  }
  /** Keeps up with the place along the track, also when the car comes back to it somewhere else. */
  private follow(route: Road, x: number, z: number) {
    const { s, at } = route.near(x, z, this.s)
    if (Math.hypot(at.x - x, at.z - z) < LOST) { this.s = s; return }
    let far = LOST ** 2
    for (const [a, b, s] of this.marks) { const d = (a - x) ** 2 + (b - z) ** 2; if (d < far) { far = d; this.s = s } }
  }

  /** The place on any road that is closest to a point, however far off. */
  closest(x: number, z: number): Land['on'] {
    let far = Infinity, best = this.on
    this.ways.forEach(({ road }, which) => { for (let s = 0; s <= road.length; s += 10) { const p = road.at(s), d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < far) { far = d; best = { which, s } } } })
    return best
  }

  /** Whether a place is further than this from every part of the track. Never so when driving freely. */
  strayed(x: number, z: number, far: number) { return !!this.route && this.marks.every(([a, b]) => Math.hypot(a - x, b - z) > far) }

  /** The road the car is on, or was last. */
  get way() { return this.ways[this.on.which] }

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
  solids(x: number, z: number): readonly Solid[] {
    const key = cell(x, z, CELL)
    if (!this.ready.has(key)) this.fill(key, x, z)
    return this.cells.get(key) ?? []
  }
}
