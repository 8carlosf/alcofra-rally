import { expect, test } from 'vitest'
import { map, road } from '../baked'
import { groundHeight } from './ground'
import { Horizon } from './horizon'

test('hills hide only what cannot be seen', () => {
  const ground = groundHeight(map.tiles, map.heights), horizon = new Horizon()
  let hidden = 0
  for (let s = 100; s < road.length; s += 900) {
    const at = road.at(s), eye = { x: at.x, y: at.y + 3, z: at.z }
    horizon.look(eye.x, eye.y, eye.z, map.tiles.tiles)
    for (const [x, z, size, low, range] of map.tiles.tiles) {
      const a = x + size / 2, b = z + size / 2, top = low + range
      if (!horizon.hides(a, b, size * 0.71, top)) continue
      hidden++
      // Something on the straight line to the top of the tile has to stand in the way.
      let blocked = false
      for (let k = 0.002; k < 1 && !blocked; k += 0.002) blocked = ground(eye.x + (a - eye.x) * k, eye.z + (b - eye.z) * k) > eye.y + (top - eye.y) * k
      expect(blocked).toBe(true)
    }
  }
  expect(hidden).toBeGreaterThan(1000)
})
