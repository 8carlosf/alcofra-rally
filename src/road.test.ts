import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FIELDS, Road } from './road'
import type { Tiles } from './world/ground'
import type { SideRoads } from './world/tarmac'
import type { Things } from './world/things'

const file = (name: string) => { const b = readFileSync(`public/data/${name}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }

describe('a bend made of a few points', () => {
  const points = Array.from({ length: 21 }, (_, i) => { const a = i / 20 * Math.PI / 2; return [100 * Math.sin(a), i, 100 * Math.cos(a), 0, 6] })
  const road = new Road(new Float32Array(points.flat()), 50 * Math.PI)
  it('stays on the curve between the points', () => {
    for (let s = 10; s < road.length - 10; s += 0.7) { const { x, z } = road.at(s); expect(Math.hypot(x, z)).toBeCloseTo(100, 1) }
  })
  it('puts left on the left of travel', () => {
    // It starts out heading east with north at the back of z, so left is towards smaller z.
    expect(road.beside(1, 3).z).toBeLessThan(road.at(1).z)
  })
  it('stops at both ends', () => {
    expect(road.at(-5).x).toBeCloseTo(0)
    expect(road.at(1e6).z).toBeCloseTo(0)
  })
})

describe('the baked road', () => {
  const world = JSON.parse(readFileSync('public/data/world.json', 'utf8')) as Tiles & Things & SideRoads, data = new Float32Array(file('road.bin')), heights = new Uint16Array(file('ground.bin'))
  const road = new Road(data, world.length), side = world.cells + 3
  /** Height of the ground as it is drawn: two triangles in each cell. */
  const ground = (x: number, z: number) => {
    const t = world.tiles.findIndex(([a, b, size]) => x >= a && x < a + size && z >= b && z < b + size), [a, b, size, low, range] = world.tiles[t], step = size / world.cells
    const i = Math.floor((x - a) / step), j = Math.floor((z - b) / step), f = (x - a) / step - i, g = (z - b) / step - j
    const h = (i: number, j: number) => low + heights[t * side * side + (j + 1) * side + i + 1] / 65535 * range
    return f + g < 1 ? h(i, j) + f * (h(i + 1, j) - h(i, j)) + g * (h(i, j + 1) - h(i, j)) : h(i + 1, j + 1) + (1 - f) * (h(i, j + 1) - h(i + 1, j + 1)) + (1 - g) * (h(i + 1, j) - h(i + 1, j + 1))
  }
  const places = Array.from({ length: Math.floor(road.length / 5) }, (_, i) => i * 5 + 2)

  it('has no jumps or kinks', () => {
    for (let s = 1; s < road.length; s++) {
      const a = road.at(s - 1), b = road.at(s), step = Math.hypot(b.x - a.x, b.z - a.z)
      expect(step).toBeGreaterThan(0.9); expect(step).toBeLessThan(1.1)
      expect(a.dx * b.dx + a.dz * b.dz).toBeGreaterThan(0.99)
      expect(Math.abs(b.grade)).toBeLessThan(0.16)
    }
  })
  it('is never buried under the ground', () => {
    for (const s of places) for (const k of [-1, -0.5, 0, 0.5, 1]) { const p = road.beside(s, road.at(s).width / 2 * k); expect(p.y - ground(p.x, p.z), `at ${s} m, ${k}`).toBeGreaterThan(0) }
  })
  it('never floats: the verge reaches into the ground on both sides', () => {
    for (const s of places) for (const k of [-1, 1]) if (!world.mouths.some(([from, to, side]) => side === k && s > from - 5 && s < to + 5)) { const p = road.beside(s, k * (road.at(s).width / 2 + 1.9)); expect(ground(p.x, p.z), `at ${s} m, ${k}`).toBeGreaterThan(p.y - 0.5) }
  })
  it('shows the junctions: hardly any of a side road is under the ground', () => {
    const buried = world.junctions.flatMap(({ points }) => Array.from({ length: points.length / 3 }, (_, i) => points[i * 3 + 2] < ground(points[i * 3], points[i * 3 + 1])))
    expect(buried.filter(Boolean).length / buried.length).toBeLessThan(0.01)
  })
  it('has no trees or bushes on the tarmac', () => {
    const plants = new Float32Array(file('plants.bin')), cells = new Map<string, number[]>()
    for (let s = 0; s <= road.length; s += 1) { const { x, z } = road.at(s), key = `${Math.floor(x / 10)},${Math.floor(z / 10)}`; cells.set(key, [...(cells.get(key) ?? []), s]) }
    for (let i = 0; i < plants.length; i += 4) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++)
      for (const s of cells.get(`${Math.floor(plants[i] / 10) + a},${Math.floor(plants[i + 2] / 10) + b}`) ?? []) {
        const p = road.at(s)
        if (Math.hypot(p.x - plants[i], p.z - plants[i + 2]) < p.width / 2) throw new Error(`plant ${i / 4} at ${s} m`)
      }
  })
  it('has whole samples', () => expect(data.length % FIELDS).toBe(0))
})
