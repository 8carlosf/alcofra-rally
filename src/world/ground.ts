import * as THREE from 'three'

export interface Tiles { length: number; origin: [number, number]; cells: number; tiles: [x: number, z: number, size: number, low: number, range: number][] }

/** Height of the ground as it is drawn: two triangles in each cell. */
export function groundHeight({ cells, tiles }: Tiles, heights: Uint16Array) {
  const side = cells + 3
  let t = 0
  return (x: number, z: number) => {
    const inside = ([a, b, size]: Tiles['tiles'][number]) => x >= a && x < a + size && z >= b && z < b + size
    if (!inside(tiles[t])) t = Math.max(tiles.findIndex(inside), 0)
    const [a, b, size, low, range] = tiles[t], step = size / cells, i = Math.floor((x - a) / step), j = Math.floor((z - b) / step), f = (x - a) / step - i, g = (z - b) / step - j
    const h = (i: number, j: number) => low + heights[t * side * side + (j + 1) * side + i + 1] / 65535 * range
    return f + g < 1 ? h(i, j) + f * (h(i + 1, j) - h(i, j)) + g * (h(i, j + 1) - h(i, j)) : h(i + 1, j + 1) + (1 - f) * (h(i, j + 1) - h(i + 1, j + 1)) + (1 - g) * (h(i + 1, j) - h(i + 1, j + 1))
  }
}

/** Tiles of ground: one metre between points at the road, over a hundred on the horizon. The camera never leaves the road, so they never change. */
export function buildGround({ cells, tiles }: Tiles, heights: Uint16Array, kinds: Uint8Array, material: THREE.Material) {
  const group = new THREE.Group(), side = cells + 3, points = cells + 1
  // Each edge has a second row hanging down, which closes the cracks between tiles of different sizes.
  const ring: number[] = []
  for (let i = 0; i < cells; i++) ring.push(i)
  for (let i = 0; i < cells; i++) ring.push(i * points + cells)
  for (let i = cells; i > 0; i--) ring.push(cells * points + i)
  for (let i = cells; i > 0; i--) ring.push(i * points)
  const index: number[] = []
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const a = j * points + i
    index.push(a, a + points, a + 1, a + 1, a + points, a + points + 1)
  }
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], c = points * points + i, d = points * points + (i + 1) % ring.length
    index.push(a, b, c, b, d, c)
  })
  const shared = new THREE.BufferAttribute(new Uint16Array(index), 1), total = points * points + ring.length

  tiles.forEach(([x, z, size, low, range], t) => {
    const step = size / cells, from = t * side * side, h = (i: number, j: number) => low + heights[from + (j + 1) * side + i + 1] / 65535 * range
    const position = new Float32Array(total * 3), normal = new Float32Array(total * 3), kind = new Uint8Array(total), n = new THREE.Vector3()
    for (let j = 0; j < points; j++) for (let i = 0; i < points; i++) {
      const k = j * points + i
      position.set([x + i * step, h(i, j), z + j * step], k * 3)
      n.set(h(i - 1, j) - h(i + 1, j), 2 * step, h(i, j - 1) - h(i, j + 1)).normalize().toArray(normal, k * 3)
      kind[k] = kinds[t * points * points + k]
    }
    ring.forEach((a, i) => {
      const k = points * points + i
      position.set([position[a * 3], position[a * 3 + 1] - step, position[a * 3 + 2]], k * 3)
      normal.set(normal.subarray(a * 3, a * 3 + 3), k * 3)
      kind[k] = kind[a]
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(position, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
    g.setAttribute('kind', new THREE.BufferAttribute(kind, 1))
    g.setIndex(shared)
    group.add(new THREE.Mesh(g, material))
  })
  return group
}
