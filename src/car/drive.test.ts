import { expect, it } from 'vitest'
import type { Land } from '../world/land'
import { ALPINE_SPECS } from './alpine'
import { AUDI_SPECS } from './audi'
import { BMW_SPECS } from './bmw'
import { CARS } from './cars'
import { Drive, FOUR, STYLES, type Controls, type Specs } from './drive'
import { ELCAMINO_SPECS } from './elcamino'
import { F40_SPECS } from './f40'
import { MAZDA_SPECS } from './mazda'
import { MCLAREN_SPECS } from './mclaren'
import { MIATA_SPECS } from './miata'
import { MIURA_SPECS } from './miura'
import { MUSTANG_SPECS } from './mustang'
import { PORSCHE_SPECS } from './porsche'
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

it.each([['Starlet', STARLET_SPECS, 7.7, 15], ['Mazda', MAZDA_SPECS, 11.1, 15], ['El Camino', ELCAMINO_SPECS, 6, 15], ['Alpine', ALPINE_SPECS, 4.9, 8],
  ['Porsche', PORSCHE_SPECS, 5.5, 8], ['Miura', MIURA_SPECS, 5.9, 8], ['Miata', MIATA_SPECS, 8.6, 8], ['Mustang', MUSTANG_SPECS, 5.5, 15], ['M3', BMW_SPECS, 6.6, 8], ['R8', AUDI_SPECS, 4.5, 5], ['F40', F40_SPECS, 4.1, 8], ['McLaren', MCLAREN_SPECS, 3.2, 5]] as const)('the %s goes, stops, turns and slides as it should', (_, specs, seconds, slides) => {
  const go = start(specs, 0)
  go.run(seconds, { gas: 1 })
  expect(Math.abs(go.car.ahead * 3.6 - 100)).toBeLessThan(5)
  expect(go.car.x).toBeCloseTo(0)

  const stop = start(specs, 100)
  stop.run(4, { brake: 1, steer: 0 })
  expect(stop.car.z).toBeGreaterThan(33 / (specs.grip ?? 1))

  // Half lock holds the road. Full lock and full gas at speed slides, and so does the handbrake, but it never spins round.
  const half = start(specs, 60)
  expect(half.run(3, { steer: 0.3, gas: 0.3 })).toBeLessThan(8)
  expect(half.car.x).toBeGreaterThan(10)
  const fast = start(specs, 100).run(3, { steer: 1, gas: 1 })
  // The Alpine and most of the later sports cars, with better tyres, slide less.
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

it.each([['Starlet', STARLET_SPECS], ['Mazda', MAZDA_SPECS], ['El Camino', ELCAMINO_SPECS], ['Alpine', ALPINE_SPECS],
  ['Porsche', PORSCHE_SPECS], ['Miura', MIURA_SPECS], ['Mustang', MUSTANG_SPECS], ['M3', BMW_SPECS], ['R8', AUDI_SPECS], ['F40', F40_SPECS], ['McLaren', MCLAREN_SPECS]] as const)('the %s spins its wheels in place on the handbrake, and leaves with them spinning', (_, specs) => {
  const { car, run } = start(specs, 0)
  run(2, { gas: 1, handbrake: true })
  expect([car.x, car.z, car.heading, car.gear]).toEqual([0, 0, 0, 0])
  expect(car['rear']).toBeGreaterThan(6)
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

it('the late turbo keeps an engine waiting, and then pushes', () => {
  const car = new Drive(PORSCHE_SPECS), pull = () => { Object.assign(car, { ahead: 25, rear: 25, gear: 2, changing: -1, kept: 1 }); return car['drive'](1, false)[0] }
  const first = pull()
  for (let t = 0; t < 2; t += 1 / 240) pull()
  expect(first / pull()).toBeCloseTo(1 - PORSCHE_SPECS.engine.turbo!.share, 1)
})

it('the McLaren hardly spins its wheels, and takes a bend much faster than the Mustang', () => {
  const go = new Drive(MCLAREN_SPECS)
  let spun = 0
  for (let t = 0; t < 4; t += DT) { const { speed, rear } = go.update(DT, { gas: 1, brake: 0, steer: 0, handbrake: false }); spun = Math.max(spun, rear! - speed) }
  expect(spun).toBeLessThan(5)
  const bend = (specs: typeof STARLET_SPECS) => { const { car, run } = start(specs, 90); run(1.5, { steer: 0.6, gas: 0.3 }); return Math.abs(car['pull'].left) }
  expect(bend(MCLAREN_SPECS)).toBeGreaterThan(1.25 * bend(MUSTANG_SPECS))
})

it('the R8 pulls with all four wheels, which helps on loose ground', () => {
  const dirt = { under: () => ({ y: 0, loose: 1 }), solids: () => [] } as unknown as Land
  const away = (fronts: number) => { const car = new Drive({ ...AUDI_SPECS, fronts }, dirt); for (let t = 0; t < 1.5; t += DT) car.update(DT, { gas: 1, brake: 0, steer: 0, handbrake: false }); return car.ahead }
  expect(away(AUDI_SPECS.fronts!)).toBeGreaterThan(away(0) + 0.5)
})

it('the brakes differ: the Audi stops first, the old cars last, and only cars without ABS drag their front tyres', () => {
  const stop = (specs: Specs, loose = 0) => { const { car } = start(specs, 100); let dragged = 0, chattered = false; if (loose) car['stand'] = () => { car.loose = [loose, loose] }; for (let t = 0; t < 8 && car.ahead > 0.1; t += DT) { const moves = car.update(DT, { gas: 0, brake: 1, steer: 0, handbrake: false }); dragged = Math.max(dragged, moves.skid![0]); chattered ||= !!moves.chatter } return { metres: car.z, dragged, chattered } }
  const [audi, f40, mazda] = [AUDI_SPECS, F40_SPECS, MAZDA_SPECS].map(specs => stop(specs).metres)
  // Measured on real ones: 35.6 m, and about 39 m.
  expect(audi).toBeCloseTo(35.6, -0.5)
  expect(f40).toBeCloseTo(39, -0.5)
  expect(mazda).toBeGreaterThan(f40 + 6)
  expect(stop(STARLET_SPECS, 1)).toMatchObject({ dragged: 0.4, chattered: false })
  expect(stop(AUDI_SPECS, 1)).toMatchObject({ dragged: 0, chattered: true })
})

it('the revs you hear never stand still while a car pulls away', () => {
  for (const { name, specs } of CARS) {
    const car = new Drive(specs), go = (seconds: number) => { for (let t = 0; t < seconds; t += DT) car.update(DT, { gas: 1, brake: 0, steer: 0, handbrake: false }) }
    go(0.3)
    while (car.gear === 0 && car.heard < specs.engine.clutch * 1.1) { const before = car.heard; go(0.25); expect(car.heard - before, name).toBeGreaterThan(2) }
  }
})

it('no car goes back down right after it changed up, on road or dirt, flat or uphill', () => {
  for (const { name, specs } of CARS) for (const loose of [0, 1]) for (const slope of [0, 0.1, 0.2]) {
    const land = { under: (_x: number, z: number) => ({ y: z * slope, loose }), solids: () => [] } as unknown as Land, car = new Drive(specs, land)
    for (let t = 0, up = -9, gear = 0; t < 20; t += DT) {
      car.update(DT, { gas: 1, brake: 0, steer: 0, handbrake: false })
      if (car.gear > gear) up = t
      if (car.gear < gear) expect(t - up, `${name}, loose ${loose}, slope ${slope}`).toBeGreaterThan(1.4)
      gear = car.gear
    }
  }
})

it('every step from Natural to Arcade slides less, stops sooner, pulls harder and goes faster, for every car', () => {
  for (const { name, specs } of CARS) {
    const steps = Object.values(STYLES).map(feel => {
      const from = (kmh: number) => { const { car, run } = start(specs, kmh); car.feel = feel; return { car, run } }
      const slide = from(100).run(3, { steer: 1, gas: 1 }), stop = from(100), pull = from(0)
      // Held any longer, the brake turns into reverse.
      while (stop.car.ahead > 0.3) stop.run(DT, { brake: 1 })
      pull.run(3, { gas: 1 })
      const soon = pull.car.ahead
      pull.run(60, { gas: 1 })
      return { slide, stop: stop.car.z, pull: soon, top: pull.car.ahead }
    })
    steps.slice(1).forEach((step, i) => {
      // Below 5 degrees nobody sees a difference this small.
      expect(step.slide, name).toBeLessThan(steps[i].slide + 0.5)
      expect(step.stop, name).toBeLessThan(steps[i].stop * 0.95)
      expect(step.pull, name).toBeGreaterThan(steps[i].pull * 1.05)
      expect(step.top, name).toBeGreaterThan(steps[i].top * 1.05)
    })
    // The brakes of Arcade are a share better than the car's own, whatever its tyres hold.
    const { stop } = steps.at(-1)!
    expect(stop / steps[0].stop, name).toBeLessThan(0.7)
    expect(steps.at(-1)!.slide, name).toBeLessThan(Math.min(6, steps[0].slide))
  }
})

it('the nitro pushes every car hard, but not past what its highest gear can do, and not while braking', () => {
  for (const { name, specs } of CARS) {
    const plain = start(specs, 60), pushed = start(specs, 60), braked = start(specs, 60), only = start(specs, 60)
    plain.run(2, { gas: 1 }); pushed.run(2, { nitro: true }); braked.run(1, { brake: 1, nitro: true }); only.run(1, { brake: 1 })
    expect(pushed.car.ahead, name).toBeGreaterThan(plain.car.ahead + 5)
    expect(pushed.car.nitro, name).toBeGreaterThan(0.95)
    expect(braked.car.ahead, name).toBeCloseTo(only.car.ahead)
    pushed.run(60, { nitro: true })
    expect(pushed.car.engine, name).toBeLessThan(specs.engine.up + 31)
    // It dies down soon after it is let go.
    pushed.run(1.5, { gas: 1 })
    expect(pushed.car.nitro, name).toBeLessThan(0.02)
  }
})
