import { expect, it } from 'vitest'
import { readPad } from './pad'

const pad = (axes: number[], held: Record<number, number> = {}) => readPad({ axes, buttons: Array.from({ length: 17 }, (_, i) => ({ value: held[i] ?? 0, pressed: (held[i] ?? 0) > 0.5, touched: false })) })

it('a pad at rest does nothing, even when its sticks and triggers are a little off', () => {
  const { gas, brake, steer, look } = pad([0.1, 0, -0.1, 0.05], { 6: 0.03, 7: 0.04 })
  for (const value of [gas, brake, steer, ...look]) expect(value).toBeCloseTo(0, 10)
  // Reverse needs the gas to be exactly nothing.
  expect(gas === 0).toBe(true)
})

it('steers finely near the middle and fully at the edge, left being positive', () => {
  expect(pad([-1, 0, 0, 0]).steer).toBeCloseTo(1)
  expect(pad([1, 0, 0, 0]).steer).toBeCloseTo(-1)
  expect(pad([-0.5, 0, 0, 0]).steer).toBeLessThan(0.4)
  expect(pad([0, 0, 0, 0], { 7: 1, 6: 0.5 })).toMatchObject({ gas: 1, handbrake: false })
  expect(pad([0, 0, 0, 0], { 0: 1, 2: 1 })).toMatchObject({ handbrake: true, clutch: true })
})
