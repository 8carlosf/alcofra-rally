import { expect, it } from 'vitest'
import { cut, loft, outline } from './shell'

const size = (skin: ReturnType<typeof loft>) => {
  let sum = 0
  for (let i = 0; i < skin.length; i += 3) {
    const [a, b, c] = skin.slice(i, i + 3)
    sum += ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])) / 2
  }
  return sum
}

it('makes a smooth skin that faces out, and cuts shapes from it cleanly', () => {
  // A flat lid, one metre from the middle and two long, from front to back.
  const lid = loft([1, 0.5, 0, -0.5, -1].map(z => [1, 0.5, 0].map(x => [x, 1, z] as [number, number, number])), 8)
  expect(size(lid)).toBeCloseTo(2)
  expect(lid.every(c => c[4] > 0.999)).toBe(true)
  // A circle in the middle of it, and what is left on one side of a line.
  const circle = outline('above', Array.from({ length: 12 }, (_, i) => [0.5 + 0.3 * Math.cos(i * Math.PI / 6), 0.3 * Math.sin(i * Math.PI / 6)]))
  expect(size(cut(lid, circle))).toBeCloseTo(Math.PI * 0.09, 2)
  expect(size(cut(lid, circle, c => c[2]))).toBeCloseTo(Math.PI * 0.045, 2)
})
