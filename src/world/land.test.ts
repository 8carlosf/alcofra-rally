import { describe, expect, it } from 'vitest'
import { heights, plants, road, world } from '../baked'
import { Drive, type Controls } from '../car/drive'
import { pilot } from '../car/pilot'
import { STARLET_SPECS } from '../car/starlet'
import { Land } from './land'

const DT = 1 / 60, land = new Land(road, world, heights, plants), none: Controls = { gas: 0, brake: 0, steer: 0, handbrake: false }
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
    const flat = Array.from({ length: 900 }, (_, i) => i * 10 + 100).find(s => land.limits.left.slice(s, s + 60).every(l => l > 5))!
    const bare = Object.assign(Object.create(land), { solids: () => [] }) as Land // no trees in the way
    const stop = (u: number) => { const car = put(flat, { u, kmh: 60 }, bare), from = bare.s; for (let t = 0; t < 6 && car.ahead > 0.5; t += DT) car.update(DT, { ...none, brake: 1 }); return bare.s - from }
    const roll = (u: number) => { const car = put(flat, { u, kmh: 40 }, bare); run(car, 1); return car.ahead }
    const verge = road.at(flat).width / 2 + 2.5
    expect(stop(verge)).toBeGreaterThan(stop(0) * 1.2)
    expect(roll(verge)).toBeLessThan(roll(0) - 0.5)
    const p = road.beside(flat, verge)
    land.s = flat
    expect(land.under(p.x, p.z).loose).toBe(1)
    expect(land.under(p.x, p.z).y).not.toBe(land.height(p.x, p.z))
  })
})

describe('things in the way', () => {
  const angles = [15, 45, 90].flatMap(turn => [30, 80, 130].map(kmh => [turn, kmh] as const))
  it.each(angles)('a wall stops the car at %i degrees and %i km/h', (turn, kmh) => {
    // A wall on the left from 2085 to 2165 m, and a barrier on the right at 1000 m.
    for (const [s, side, out] of [[2110, 1, 1.35], [1000, -1, 0.72]] as const) {
      const car = put(s, { turn: side * turn * Math.PI / 180, kmh })
      let most = 0, fast = 0
      run(car, 3, { gas: 1 }, () => { most = Math.max(most, Math.sign(road.near(car.x, car.z, land.s).u) === side ? off(car) : 0); fast = Math.max(fast, Math.hypot(car.ahead, car.left)) })
      expect(most).toBeGreaterThan(-3)
      expect(most).toBeLessThan(out - 0.7)
      expect(fast).toBeLessThan(kmh / 3.6 + 14)
      // It can always back out or drive on.
      const from = { x: car.x, z: car.z }
      run(car, 3, { brake: 1 })
      expect(Math.hypot(car.x - from.x, car.z - from.z)).toBeGreaterThan(1)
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
  it('no side road can be driven into', () => {
    for (const [from, to, side] of world.mouths) for (const turn of [40, 90]) {
      const car = put((from + to) / 2 - (turn < 90 ? 4 : 0), { turn: side * turn * Math.PI / 180, kmh: 60 })
      let most = 0
      run(car, 4, { gas: 1 }, () => { most = Math.max(most, off(car)) })
      expect(most, `mouth at ${from}`).toBeLessThan(8 - 0.7)
      const { u } = road.near(car.x, car.z, land.s)
      if (Math.sign(u) === side && land.s > from && land.s < to) expect(off(car), `mouth at ${from}`).toBeLessThan(1)
    }
  })
})
