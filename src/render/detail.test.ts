import { expect, test } from 'vitest'
import { Detail } from './detail'

/** Runs for some seconds on a machine that takes `time(share)` for a frame. */
const run = (detail: Detail, seconds: number, time: (share: number) => number) => { for (let t = 0; t < seconds;) { const dt = time(detail.share); detail.next(dt); t += dt } return detail.share }

test('full resolution from 60 frames a second up', () => {
  for (const rate of [60, 75, 120]) expect(run(new Detail(), 30, () => 1 / rate)).toBe(1)
})

test('drops when slow, and comes back', () => {
  const detail = new Detail()
  expect(run(detail, 6, share => 0.03 * share ** 2)).toBeLessThan(0.9)
  expect(run(detail, 120, () => 1 / 120)).toBe(1)
})

test('keeps full resolution when fewer pixels do not help', () => {
  expect(run(new Detail(), 20, () => 1 / 30)).toBe(1)
})
