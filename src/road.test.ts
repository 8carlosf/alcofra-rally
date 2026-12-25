import { describe, expect, it } from 'vitest'
import { index, load, map, road } from './baked'
import { Road } from './road'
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

describe('the first road', () => {
  const ground = groundHeight(map.tiles, map.heights), places = Array.from({ length: Math.floor(road.length / 5) }, (_, i) => i * 5 + 2)

  it('has no jumps or kinks', () => {
    for (let s = 1; s < road.length; s++) {
      const a = road.at(s - 1), b = road.at(s), step = Math.hypot(b.x - a.x, b.z - a.z)
      expect(step).toBeGreaterThan(0.9); expect(step).toBeLessThan(1.1)
      expect(a.dx * b.dx + a.dz * b.dz).toBeGreaterThan(0.99)
      expect(Math.abs(b.grade)).toBeLessThan(0.16)
    }
  })
  it('never floats: the verge reaches into the ground on both sides, except at bridges', () => {
    const bridges = map.squares.flatMap(s => s.bridges), dry = places.filter(s => { const { x, z } = road.at(s); return !bridges.some(b => Math.hypot(b.x - x, b.z - z) < b.span / 2 + 8) })
    for (const s of dry) for (const k of [-1, 1]) if (!map.ways[0].mouths.some(([from, to, side]) => side === k && s > from - 5 && s < to + 5)) { const p = road.beside(s, k * (road.at(s).width / 2 + 1.9)); expect(ground(p.x, p.z), `at ${s} m, ${k}`).toBeGreaterThan(p.y - 0.6) }
  })
})

describe('the whole map', async () => {
  const { map } = await load(), ground = groundHeight(map.tiles, map.heights)

  it('shows every road: the ground is never above one', () => {
    const buried: string[] = []
    for (const { id, road, drawn } of map.ways) for (const [from, to] of drawn) for (let s = from; s < to; s += 5) for (const k of [-1, -0.5, 0, 0.5, 1]) {
      const p = road.beside(s, road.at(s).width / 2 * k)
      if (ground(p.x, p.z) > p.y) buried.push(`${id} at ${s.toFixed(0)} m, ${k}`)
    }
    expect(buried).toEqual([])
  })
  it('has every plant standing in the ground', () => {
    const floating: string[] = []
    for (let i = 0; i < map.plants.length; i += 4) { const [x, y, z] = map.plants.subarray(i, i + 3), over = y - ground(x, z); if (over > 0.17) floating.push(`${x.toFixed(0)}, ${z.toFixed(0)}: ${over.toFixed(2)}`) }
    expect(floating).toEqual([])
  })
  it('has no vines in a river', () => {
    // By cells of 32 m, as comparing all with all takes too long.
    const cell = (v: number) => Math.floor(v / 32), water = new Map<string, number[][]>()
    for (const [x, z, , half] of map.squares.flatMap(s => s.water.flat())) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const key = `${cell(x) + i},${cell(z) + j}`; water.set(key, [...water.get(key) ?? [], [x, z, half]]) }
    expect(map.vines.length).toBeGreaterThan(1000)
    expect(map.vines.filter(v => water.get(`${cell(v.x)},${cell(v.z)}`)?.some(([x, z, half]) => Math.hypot(x - v.x, z - v.z) < half + 3))).toEqual([])
  })
  it('has rivers that only run down, and in a bed wherever a road is near', () => {
    const up: string[] = [], dry: string[] = [], roads = map.ways.flatMap(({ road }) => Array.from({ length: Math.ceil(road.length / 20) }, (_, i) => road.at(i * 20)))
    for (const { water } of map.squares) for (const points of water) points.forEach(([x, z, y], i) => {
      if (i && y > points[i - 1][2] + 0.01) up.push(`${x}, ${z}`)
      if (ground(x, z) > y - 0.1 && !map.where.covered(x, z, 5) && roads.some(p => Math.hypot(p.x - x, p.z - z) < 200)) dry.push(`${x}, ${z}: ${(ground(x, z) - y).toFixed(2)}`)
    })
    expect(up).toEqual([])
    // A few points of small streams in steep gullies stay under the ground.
    expect(dry.length, dry.join('; ')).toBeLessThan(5)
  })
  it('shows the junctions: hardly any of one is under the ground', () => {
    const buried = map.squares.flatMap(s => s.junctions).flatMap(({ points }) => Array.from({ length: points.length / 3 }, (_, i) => points[i * 3 + 2] < ground(points[i * 3], points[i * 3 + 1])))
    expect(buried.filter(Boolean).length / buried.length).toBeLessThan(0.01)
  })
  it('has no trees or bushes on any road', () => {
    const cells = new Map<string, [number, number, number][]>()
    for (const { road } of map.ways) for (let s = 0; s <= road.length; s += 1) { const { x, z, width } = road.at(s), key = `${Math.floor(x / 10)},${Math.floor(z / 10)}`, list = cells.get(key); if (list) list.push([x, z, width / 2]); else cells.set(key, [[x, z, width / 2]]) }
    let on = 0
    for (let i = 0; i < map.plants.length; i += 4) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++)
      for (const [x, z, half] of cells.get(`${Math.floor(map.plants[i] / 10) + a},${Math.floor(map.plants[i + 2] / 10) + b}`) ?? []) if (Math.hypot(x - map.plants[i], z - map.plants[i + 2]) < half) on++
    expect(on).toBe(0)
  })
  it('has a motorway above the ground, with room for trucks where a road crosses it', () => {
    const points = map.squares.flatMap(s => s.motorway).flatMap(m => m.points), tight: string[] = [], roads = map.ways.flatMap(({ road }) => Array.from({ length: Math.ceil(road.length / 4) }, (_, i) => road.at(i * 4)))
    let crossed = 0
    for (const [x, z, y] of points) {
      if (roads.some(p => Math.hypot(p.x - x, p.z - z) < 200) && ground(x, z) > y) tight.push(`ground at ${x}, ${z}`)
      for (const p of roads) if (Math.hypot(p.x - x, p.z - z) < 4) { crossed++; if (Math.abs(p.y - y) < 5) tight.push(`road at ${x}, ${z}: ${(p.y - y).toFixed(1)}`) }
    }
    expect(crossed).toBeGreaterThan(2)
    expect(tight).toEqual([])
  })
  it('has tracks that stay on their roads', () => {
    for (const { parts, squares } of index.tracks) { expect(squares.length).toBeGreaterThan(5); for (const [which, from, to] of parts) expect(to, map.ways[which].id).toBeGreaterThan(from) }
  })
})
