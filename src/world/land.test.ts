import { describe, expect, it } from 'vitest'
import { index, load, map, newLand, road } from '../baked'
import { Drive, type Controls } from '../car/drive'
import { pilot } from '../car/pilot'
import { STARLET_SPECS } from '../car/starlet'
import { Road } from '../road'
import type { Land } from './land'

const DT = 1 / 60, land = newLand(), none: Controls = { gas: 0, brake: 0, steer: 0, handbrake: false }
/** A car on the road at `s`, `u` metres to the left, turned to the left by `turn`, going at some speed. */
const put = (s: number, { u = 0, turn = 0, kmh = 0 } = {}, on = land) => {
  const { x, z } = road.beside(s, u), { dx, dz } = road.at(s), car = new Drive(STARLET_SPECS, on)
  on.s = s
  car.put(x, z, Math.atan2(dx, dz) + turn)
  Object.assign(car, { ahead: kmh / 3.6, rear: kmh / 3.6, gear: kmh > 65 ? 2 : kmh > 35 ? 1 : 0 })
  return car
}
const run = (car: Drive, seconds: number, controls: Partial<Controls> = {}, each = () => {}) => { for (let t = 0; t < seconds; t += DT) { car.update(DT, { ...none, ...controls }); each() } }
/** How far the car is off the tarmac, on the side it is on. */
const off = (car: Drive) => { const { u, at } = road.near(car.x, car.z, land.s); return Math.abs(u) - at.width / 2 }

it('drives the whole road without getting stuck, leaving it or jumping', () => {
  const car = put(3)
  let t = 0, y = car.y, still = 0
  while (land.s < road.length - 8 && t < 1200) {
    car.update(DT, pilot(road, car, land.s))
    t += DT
    expect(Math.abs(car.y - y), `jump at ${land.s}`).toBeLessThan(0.16 * 30 * DT + 0.02)
    y = car.y
    still = car.ahead < 1 ? still + DT : 0
    expect(still, `stuck at ${land.s}`).toBeLessThan(4)
    expect(off(car), `off the road at ${land.s}`).toBeLessThan(0)
    expect(Math.abs(car.y - road.near(car.x, car.z, land.s).at.y)).toBeLessThan(0.1)
    expect(car.hit, `hit something at ${land.s}`).toBe(0)
  }
  expect(land.s).toBeGreaterThan(road.length - 9)
})

describe('the ground under the wheels', () => {
  it('has the height, slope and tilt of the road', () => {
    for (const s of [500, 2000, 6500, 9000]) {
      const car = put(s, { u: 0.5 }), p = road.at(s)
      expect(car.y).toBeCloseTo(p.y + p.bank * 0.5, 1)
      expect(car.grade).toBeCloseTo(p.grade, 1)
      expect(car.lean).toBeCloseTo(p.bank, 1)
    }
  })
  it('feels a tilt', () => {
    const tilted = Object.assign(Object.create(land), { under: (x: number) => ({ y: x * 0.1, loose: 0 }), solids: () => [] }) as Land, car = new Drive(STARLET_SPECS, tilted)
    car.put(0, 0, 0)
    expect(car.lean).toBeCloseTo(0.1)
    car.ahead = 15
    run(car, 0.5)
    expect(car.left).toBeLessThan(-0.05)
  })
  it('slows the car uphill and speeds it up downhill', () => {
    const steep = Array.from({ length: 900 }, (_, i) => i * 10 + 100).reduce((a, b) => road.at(b).grade > road.at(a).grade ? b : a)
    const up = put(steep, { kmh: 40 }), down = put(steep, { turn: Math.PI, kmh: 40 })
    run(up, 1); run(down, 1)
    expect(down.ahead - up.ahead).toBeGreaterThan(1.5 * 9.81 * road.at(steep).grade)
    const parked = put(steep)
    run(parked, 3)
    expect(parked.ahead).toBe(0)
  })
  it('has less grip and more drag off the tarmac, and bumps', () => {
    const flat = Array.from({ length: 900 }, (_, i) => i * 10 + 100).find(s => Array.from({ length: 80 }, (_, i) => road.beside(s + i, road.at(s + i).width / 2 + 2.5)).every(p => land.solids(p.x, p.z).every(o => Math.hypot(o.ax - p.x, o.az - p.z) > 2) && Math.abs(land.height(p.x, p.z) - road.near(p.x, p.z, s).at.y) < 0.6))!
    const bare = Object.assign(Object.create(land), { solids: () => [] }) as Land // no trees in the way
    const stop = (u: number) => { const car = put(flat, { u, kmh: 60 }, bare), from = bare.s; for (let t = 0; t < 6 && car.ahead > 0.5; t += DT) car.update(DT, { ...none, brake: 1 }); return bare.s - from }
    // Both ways, so that a slope does not count.
    const roll = (u: number) => [0, Math.PI].reduce((sum, turn) => { const car = put(flat, { u, turn, kmh: 40 }, bare); run(car, 1); return sum + car.ahead / 2 }, 0)
    const verge = road.at(flat).width / 2 + 2.5
    // On tarmac its old brakes give out before its tyres do, so the difference is small.
    expect(stop(verge)).toBeGreaterThan(stop(0) * 1.1)
    expect(roll(verge)).toBeLessThan(roll(0) - 0.4)
    const p = road.beside(flat, verge)
    land.s = flat
    expect(land.under(p.x, p.z).loose).toBe(1)
    expect(land.under(p.x, p.z).y).not.toBe(land.height(p.x, p.z))
  })
})

describe('things in the way', () => {
  const angles = [15, 45, 90].flatMap(turn => [30, 80, 130].map(kmh => [turn, kmh] as const))
  it.each(angles)('a wall stops the car at %i degrees and %i km/h', (turn, kmh) => {
    // A wall on the left from 2185 to 2260 m, and a barrier on the right at 1000 m.
    for (const [s, side, out] of [[2200, 1, 1.35], [1000, -1, 0.72]] as const) {
      const car = put(s, { turn: side * turn * Math.PI / 180, kmh })
      let most = 0, fast = 0
      run(car, 3, { gas: 1 }, () => { most = Math.max(most, Math.sign(road.near(car.x, car.z, land.s).u) === side ? off(car) : 0); fast = Math.max(fast, Math.hypot(car.ahead, car.left)) })
      expect(most).toBeGreaterThan(-3)
      expect(most).toBeLessThan(out - 0.7)
      expect(fast).toBeLessThan(kmh / 3.6 + 14)
      // It can always back out or drive on.
      const from = { x: car.x, z: car.z }
      let moved = 0
      run(car, 3, { brake: 1 }, () => { moved = Math.max(moved, Math.hypot(car.x - from.x, car.z - from.z)) })
      expect(moved).toBeGreaterThan(1)
    }
  })
  it('trees and houses stop the car', () => {
    const tree = { x: road.at(700).x, z: road.at(700).z }, { dx, dz } = road.at(700)
    const wood = Object.assign(Object.create(land), { solids: () => [{ ax: tree.x, az: tree.z, bx: tree.x, bz: tree.z, r: 0.2 }] }) as Land, car = new Drive(STARLET_SPECS, wood)
    wood.s = 690
    car.put(tree.x - dx * 10, tree.z - dz * 10, Math.atan2(dx, dz))
    car.ahead = 15
    run(car, 0.8)
    expect((car.x - tree.x) * dx + (car.z - tree.z) * dz).toBeLessThan(-1.8)
    // Trunks and house walls near the road are among the solid things.
    const near = (test: (r: number, long: number) => boolean) => { let n = 0; for (let s = 0; s < road.length; s += 5) for (const u of [-9, 9]) { const p = road.beside(s, u); if (land.solids(p.x, p.z).some(o => test(o.r, Math.hypot(o.bx - o.ax, o.bz - o.az)))) n++ } return n }
    expect(near((r, long) => r > 0 && long === 0)).toBeGreaterThan(100)
    expect(near((r, long) => r === 0 && long > 4 && long < 30)).toBeGreaterThan(30)
  })
  it('no road has anything standing on it', async () => {
    const { map, land } = await load(), open = land(), found: string[] = []
    for (const { id, road } of map.ways) for (let s = 1; s < road.length; s += 2) for (const k of [-0.9, -0.5, 0, 0.5, 0.9]) {
      const p = road.beside(s, road.at(s).width / 2 * k)
      for (const { ax, az, bx, bz, r } of open.solids(p.x, p.z)) {
        const x = bx - ax, z = bz - az, t = Math.min(Math.max(((p.x - ax) * x + (p.z - az) * z) / (x * x + z * z || 1), 0), 1)
        if (Math.hypot(ax + x * t - p.x, az + z * t - p.z) < r + 0.1) found.push(`${id} at ${s} m, ${k}: ${Math.hypot(x, z).toFixed(1)} long, ${r.toFixed(2)} thick`)
      }
    }
    expect([...new Set(found)]).toEqual([])
  }, 60_000)
  it('side roads can be driven into', () => {
    // The widest mouth on the first road: 25 m in, nothing stops the car.
    const [from, to, side] = map.ways[0].mouths.reduce((a, b) => b[1] - b[0] > a[1] - a[0] ? b : a), car = put((from + to) / 2, { turn: side * Math.PI / 2, kmh: 20 })
    let most = 0
    run(car, 4, { gas: 0.4 }, () => { most = Math.max(most, off(car)) })
    expect(most).toBeGreaterThan(8)
  })
})

describe('every road', async () => {
  /** Lets the pilot drive a line from start to end. Returns where it went wrong. */
  const drive = (land: Land, line: Road, name: string) => {
    const p = line.at(2), car = new Drive(STARLET_SPECS, land), wrong: string[] = []
    let backed = 0
    if (land.route) land.s = 2
    car.put(p.x, p.z, Math.atan2(p.dx, p.dz))
    let s = 2, y = car.y, still = 0
    for (let t = 0; s < line.length - 6 && t < 1500; t += 1 / 30) {
      car.update(1 / 30, still < 0 ? { ...none, brake: 0.6 } : pilot(line, car, s))
      s = line.near(car.x, car.z, s).s
      still = still < 0 || car.ahead < 0.5 ? still + 1 / 30 : 0
      const at = `${name} at ${s.toFixed(0)} m`
      if (Math.abs(car.y - y) > 0.4) wrong.push(`${at}: jumps ${(car.y - y).toFixed(2)}`)
      if (car.hit > 1 && land.route) wrong.push(`${at}: hits at ${car.hit.toFixed(1)}`)
      // In a tight bend between walls it may have to back up, as in a real lane.
      if (still > 3) { still = -2; if (++backed > 3) { wrong.push(`${at}: stuck`); break } }
      y = car.y
    }
    return wrong
  }
  it.each(index.tracks.slice(1).map(track => [track.name, track] as const))('%s can be driven from start to finish', async (name, track) => {
    const { route, land } = await load(track)
    expect(drive(land(), route!, name)).toEqual([])
  })
  it('of the open world can be driven both ways', async () => {
    const { map, land } = await load(), open = land(), wrong: string[] = []
    for (const { id, road } of map.ways) {
      if (road.length < 40) continue
      const back = new Road(new Float32Array(Array.from({ length: Math.round(road.length / 2) + 1 }, (_, i, n = Math.round(road.length / 2)) => { const p = road.at(road.length * (1 - i / n)); return [p.x, p.y, p.z, -p.bank, p.width] }).flat()), road.length)
      wrong.push(...drive(open, road, id), ...drive(open, back, `${id} back`))
    }
    expect(wrong).toEqual([])
  }, 90_000)
})
