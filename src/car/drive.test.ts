import { expect, it } from 'vitest'
import { Drive, type Controls } from './drive'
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

it.each([['Starlet', STARLET_SPECS, 7.7], ['Mazda', MAZDA_SPECS, 10.8], ['El Camino', ELCAMINO_SPECS, 6]] as const)('the %s goes, stops, turns and slides as it should', (_, specs, seconds) => {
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
  expect(fast).toBeGreaterThan(15)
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
