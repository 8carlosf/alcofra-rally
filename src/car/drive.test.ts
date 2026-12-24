import { expect, it } from 'vitest'
import type { Land } from '../world/land'
import { ALPINE_SPECS } from './alpine'
import { CARS } from './cars'
import { Drive, FOUR, type Controls } from './drive'
import { ELCAMINO_SPECS } from './elcamino'
import { MAZDA_SPECS } from './mazda'
import { STARLET_SPECS } from './starlet'

const DT = 1 / 60
const start = (specs: typeof STARLET_SPECS, kmh: number) => {
  const car = new Drive(specs)
  Object.assign(car, { ahead: kmh / 3.6, rear: kmh / 3.6, gear: kmh > 65 ? 2 : kmh > 35 ? 1 : 0 })
  /** Drives for some seconds and returns the widest angle of slide in degrees. */
  const run = (seconds: number, controls: Partial<Controls>) => {
    let widest = 0
    for (let t = 0; t < seconds; t += DT) {
      car.update(DT, { gas: 0, brake: 0, steer: 0, handbrake: false, ...controls })
      if (car.ahead > 3) widest = Math.max(widest, Math.abs(Math.atan2(car.left, car.ahead)) * 180 / Math.PI)
    }
    return widest
  }
  return { car, run }
}

it.each([['Starlet', STARLET_SPECS, 7.7, 15], ['Mazda', MAZDA_SPECS, 11.1, 15], ['El Camino', ELCAMINO_SPECS, 6, 15], ['Alpine', ALPINE_SPECS, 4.9, 8]] as const)('the %s goes, stops, turns and slides as it should', (_, specs, seconds, slides) => {
  const go = start(specs, 0)
  go.run(seconds, { gas: 1 })
  expect(Math.abs(go.car.ahead * 3.6 - 100)).toBeLessThan(5)
  expect(go.car.x).toBeCloseTo(0)

  const stop = start(specs, 100)
  stop.run(4, { brake: 1, steer: 0 })
  expect(stop.car.z).toBeGreaterThan(33)

  // Half lock holds the road. Full lock and full gas at speed slides, and so does the handbrake, but it never spins round.
  const half = start(specs, 60)
  expect(half.run(3, { steer: 0.3, gas: 0.3 })).toBeLessThan(8)
  expect(half.car.x).toBeGreaterThan(10)
  const fast = start(specs, 100).run(3, { steer: 1, gas: 1 })
  // The Alpine, with its engine in the middle and modern tyres, slides less.
  expect(fast).toBeGreaterThan(slides)
  expect(fast).toBeLessThan(60)
  const slide = start(specs, 80)
  expect(slide.run(0.75, { steer: 1, handbrake: true })).toBeGreaterThan(20)
  slide.run(2, { gas: 0.7 })
  expect(slide.run(0.5, { gas: 0.7 })).toBeLessThan(3)
})

it('spins the wheels of the Starlet through first gear and into second', () => {
  const car = new Drive(STARLET_SPECS), spun = [0, 0, 0]
  for (let t = 0; t < 4; t += DT) if (car.update(DT, { gas: 1, brake: 0, steer: 0, handbrake: false }).skid![1]) spun[car.gear] += DT
  expect(spun[0]).toBeGreaterThan(0.8)
  expect(spun[1]).toBeGreaterThan(0.03)
  expect(spun[1]).toBeLessThan(1)
  expect(spun[2]).toBe(0)
})

it('the Mazda is an automatic with three speeds', () => {
  const { car, run } = start(MAZDA_SPECS, 0)
  run(30, { gas: 1 })
  expect(car.gear).toBe(2)
  car.shift(1)
  expect(car.gear).toBe(2)
  // Its converter doubles the pull at a standstill, and does nothing once the wheels have caught up.
  const pull = (rear: number, gear: number) => { Object.assign(car, { ahead: rear, rear, gear, changing: -1, kept: 1, open: false }); return car['drive'](1, false)[0] }
  expect(pull(0, 0) / pull(10.1, 0)).toBeCloseTo(2, 1)
})

it('stands still with nobody touching it, and backs up on the brake pedal', () => {
  const { car, run } = start(STARLET_SPECS, 0)
  run(2, {})
  expect([car.x, car.z, car.heading]).toEqual([0, 0, 0])
  run(3, { brake: 1 })
  expect(car.ahead).toBeLessThan(-3)
  run(3, { gas: 1 })
  expect(car.ahead).toBeGreaterThan(3)
})

it('the V8 gives its real torque and never turns faster than it may', () => {
  const car = new Drive(ELCAMINO_SPECS)
  // 549 Nm in third gear, less what is lost on the way to the wheels, at 3,500 turns a minute.
  Object.assign(car, { ahead: 32, rear: 32, gear: 2 })
  car.update(DT, { gas: 1, brake: 0, steer: 0, handbrake: false })
  expect(car['drive'](1, false)[0]).toBeCloseTo(549 * 0.85 * 3.73 / 0.326, -2)
  let most = 0
  for (let t = 0; t < 40; t += DT) { car.update(DT, { gas: 1, brake: 0, steer: 0, handbrake: false }); most = Math.max(most, car.engine * 30 / Math.PI) }
  expect(most).toBeLessThan(5800)
})

it('the turbo pulls evenly from low down, as the real one does', () => {
  const car = new Drive(ALPINE_SPECS)
  // 320 Nm from 2,000 to 5,000 turns a minute, in fifth gear, less what is lost on the way to the wheels.
  for (const rpm of [2100, 3500, 5000]) {
    const speed = rpm * Math.PI / 30 / 3.92 * 0.323
    Object.assign(car, { ahead: speed, rear: speed, gear: 4, changing: -1, kept: 1 })
    const torque = car['drive'](1, false)[0] * 0.323 / 3.92 / 0.85
    expect(torque, `${rpm}`).toBeGreaterThan(300)
    expect(torque, `${rpm}`).toBeLessThan(330)
  }
})

it.each([['Starlet', STARLET_SPECS], ['Mazda', MAZDA_SPECS], ['El Camino', ELCAMINO_SPECS], ['Alpine', ALPINE_SPECS]] as const)('the %s spins its wheels in place on the handbrake, and leaves with them spinning', (_, specs) => {
  const { car, run } = start(specs, 0)
  run(2, { gas: 1, handbrake: true })
  expect([car.x, car.z, car.heading, car.gear]).toEqual([0, 0, 0, 0])
  expect(car['rear']).toBeGreaterThan(8)
  expect(car['skid'][1]).toBe(1)
  run(0.2, { gas: 1 })
  expect(car.ahead).toBeGreaterThan(0.5)
  expect(car['skid'][1]).toBeGreaterThan(0.5)
  run(4, { gas: 1 })
  expect(car.ahead).toBeGreaterThan(12)
})

it('has too little power to spin its wheels in place in a high gear', () => {
  const { car, run } = start(MAZDA_SPECS, 0)
  for (let i = 0; i < 3; i++) car.shift(1)
  run(2, { gas: 1, handbrake: true })
  expect(car['skid'][1]).toBe(0)
  expect(car['rear']).toBeLessThan(1)
})

it('a forced change overrides the car once, and it goes on changing gear by itself', () => {
  const { car, run } = start(STARLET_SPECS, 30)
  car.gear = 0
  car.shift(1)
  run(1, { gas: 0.1 })
  expect(car.gear).toBe(1)
  run(4, { gas: 0.1 })
  expect(car.gear).toBe(0)
  const down = start(STARLET_SPECS, 40)
  down.car.shift(-1)
  expect(down.car.gear).toBe(0)
  down.run(4, { gas: 1 })
  expect(down.car.gear).toBeGreaterThan(0)
  // Too fast for first gear.
  const fast = start(STARLET_SPECS, 60)
  fast.car.shift(-1)
  expect(fast.car.gear).toBe(1)
})

it('revs with the clutch pressed without moving, and pulls away harder when it is let go', () => {
  const plain = start(MAZDA_SPECS, 0), { car, run } = start(MAZDA_SPECS, 0)
  run(1, { gas: 0.5, clutch: true })
  expect(car.engine).toBeCloseTo((FOUR.idle + FOUR.up) / 2)
  run(1, { gas: 1, clutch: true })
  expect([car.engine, car.z, car.gear]).toEqual([FOUR.up, 0, 0])
  plain.run(0.3, { gas: 1 })
  run(0.3, { gas: 1 })
  expect(plain.car['skid'][1]).toBeLessThan(0.3)
  expect(car['skid'][1]).toBeGreaterThan(0.5)
  run(2, {})
  expect(car['open']).toBe(false)
})

it('pulls away on loose ground without spinning its wheels at once, and climbs a bank', () => {
  const dirt = (slope: number) => ({ under: (_x: number, z: number) => ({ y: z * slope, loose: 1 }), solids: () => [] }) as unknown as Land
  for (const { specs } of CARS) for (const slope of [0, 0.25]) {
    const car = new Drive(specs, dirt(slope))
    car.put(0, 0, 0)
    for (let t = 0; t < 0.5; t += 1 / 60) { const { speed, rear } = car.update(1 / 60, { gas: 1, brake: 0, steer: 0, handbrake: false }); expect(rear! - speed).toBeLessThan(2) }
    for (let t = 0; t < 2.5; t += 1 / 60) car.update(1 / 60, { gas: 1, brake: 0, steer: 0, handbrake: false })
    expect(car.z).toBeGreaterThan(2)
  }
})
