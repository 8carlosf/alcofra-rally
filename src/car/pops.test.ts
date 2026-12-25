import { expect, it } from 'vitest'
import { CARS } from './cars'
import { bang, RATE } from './note'
import { Pops } from './pops'

const DT = 1 / 60, F40 = CARS.find(car => car.name === 'Ferrari F40')!, fuel = F40.voice.fuel!
const luck = () => { let k = 0; return () => (k = (k * 16807 + 11) % 2147483647) / 2147483647 }
/** Three seconds of gas and two without, over and over. Counts the bangs under gas and after each time it is let go. */
function drive(pops: Pops, revs: number, times = 200) {
  const run = (seconds: number, gas: number) => { let n = 0; for (let t = 0; t < seconds; t += DT) if (pops.update(DT, gas, revs, 1)) n++; return n }
  let under = 0
  const lifts = Array.from({ length: times }, () => { under += run(3, 1); return run(2, 0) })
  return { under, lifts, loud: lifts.filter(n => n > 0).length }
}

it('pops most times the gas is let go after hard driving, a few at most, and never at low revs or without fuel', () => {
  const { under, lifts, loud } = drive(new Pops(fuel, 7000, luck()), 6500)
  expect(under).toBe(0)
  expect(Math.max(...lifts)).toBeLessThanOrEqual(4)
  expect(loud / lifts.length).toBeCloseTo(fuel.lift, 1)
  expect(drive(new Pops(fuel, 7000, luck()), 1800).loud).toBe(0)
  expect(drive(new Pops(undefined, 7000, luck()), 6500).loud).toBe(0)
})

it('bangs once when it changes up under gas', () => {
  const pops = new Pops({ ...fuel, shift: 1 }, 7000, luck())
  for (let t = 0; t < 2; t += DT) pops.update(DT, 1, 6500, 1)
  let bangs = 0
  for (let t = 0; t < 1; t += DT) if (pops.update(DT, 1, 5000, 2)) bangs++
  expect(bangs).toBe(1)
})

it('a bang starts at once and dies away', () => {
  const wave = bang(F40.voice, 1), loud = (from: number, to: number) => Math.hypot(...wave.slice(from * RATE, to * RATE))
  expect(wave.every(v => Math.abs(v) <= 1)).toBe(true)
  expect(loud(0, 0.03)).toBeGreaterThan(5 * loud(0.25, 0.28))
})
