import { expect, it } from 'vitest'
import { unpackHeights, unpackMesh, unpackPlants } from './pack'

// The numbers are what tools/pack.py prints when run by itself.
it('unpacks what the bake packed', () => {
  expect([...unpackHeights(new Uint8Array(JSON.parse('[0, 100, 100, 44, 0, 56, 188, 180, 88, 0, 0, 0, 1, 0, 255, 2, 251, 2]')), 1, 3)]).toEqual([0, 100, 200, 300, 400, 300, 1000, 0, 500].map(h => Math.round(h / 1000 * 65535)))
  const [x, y, z, look] = unpackPlants(new Uint8Array(JSON.parse('[0, 0, 65, 0, 0, 0, 128, 0, 64, 192, 1, 0, 128, 0, 3, 1]')), 2, [1000, -2000, 1000, 500])
  expect(x).toBeCloseTo(1250, 1); expect(y).toBeCloseTo(503.21, 2); expect(z).toBeCloseTo(-1500, 1); expect(look).toBeCloseTo(3.5, 2)
  expect(unpackMesh(JSON.parse('{"points":[150,-200,125,50,-25,375,-100,325,-500,200,200,1000],"index":[0,0,0,1,2,0]}'))).toEqual({ points: [1.5, -2, 0.125, 2, -2.25, 0.5, 1, 1, 0, 3, 3, 1], index: [0, 1, 2, 2, 1, 3] })
})
