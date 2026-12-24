import { expect, it } from 'vitest'
import { near } from './backdrop'
import { index, roads } from './baked'

it('needs only a few squares of the map for the picture behind the menu, with the car in one of them', () => {
  for (const { road, length } of index.tracks) for (let s = 0; s < length; s += 500) {
    const need = near(index, roads[road], s), { x, z } = roads[road].at(s)
    expect(need.length).toBeLessThan(5)
    expect(need.map(i => index.squares[i])).toContain(`${Math.floor(x / index.square)}_${Math.floor(z / index.square)}`)
  }
})
