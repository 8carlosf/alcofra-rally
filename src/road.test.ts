import { describe, expect, it } from 'vitest'
import { heights, plants, road, samples as data, world } from './baked'
import { FIELDS, Road } from './road'
import { groundHeight } from './world/ground'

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
  const ground = groundHeight(world, heights)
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
    const cells = new Map<string, number[]>()
    for (let s = 0; s <= road.length; s += 1) { const { x, z } = road.at(s), key = `${Math.floor(x / 10)},${Math.floor(z / 10)}`; cells.set(key, [...(cells.get(key) ?? []), s]) }
    for (let i = 0; i < plants.length; i += 4) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++)
      for (const s of cells.get(`${Math.floor(plants[i] / 10) + a},${Math.floor(plants[i + 2] / 10) + b}`) ?? []) {
        const p = road.at(s)
        if (Math.hypot(p.x - plants[i], p.z - plants[i + 2]) < p.width / 2) throw new Error(`plant ${i / 4} at ${s} m`)
      }
  })
  it('has whole samples', () => expect(data.length % FIELDS).toBe(0))
})
