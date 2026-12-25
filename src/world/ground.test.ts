import { expect, it } from 'vitest'
import { groundKind } from './ground'

it('finds the kind of ground at the nearest point of the right tile', () => {
  const kind = groundKind({ cells: 2, tiles: [[0, 0, 4, 0, 1], [4, 0, 4, 0, 1]] }, Uint8Array.from({ length: 18 }, (_, i) => i))
  expect(kind(0.4, 0.4)).toBe(0)
  expect(kind(3.4, 1.9)).toBe(5)
  expect(kind(4.4, 3.6)).toBe(15)
})
