import * as THREE from 'three'
import { type Pass, PASSES } from '../render/view'
import type { Horizon } from './horizon'

export interface Tiles { cells: number; tiles: [x: number, z: number, size: number, low: number, range: number][] }

/** Finds the tile at a place. */
function finder({ tiles }: Tiles) {
  // Tiles sit on a grid of their own size.
  const key = (x: number, z: number, size: number) => `${size},${Math.floor(x / size)},${Math.floor(z / size)}`, at = new Map(tiles.map(([x, z, size], i) => [key(x, z, size), i])), sizes = [...new Set(tiles.map(tile => tile[2]))].sort((a, b) => a - b)
  let t = 0
  return (x: number, z: number) => {
    const [p, q, wide] = tiles[t]
    if (!(x >= p && x < p + wide && z >= q && z < q + wide)) t = sizes.map(size => at.get(key(x, z, size))).find(i => i !== undefined) ?? 0
    return t
  }
}

/** Height of the ground as it is drawn: two triangles in each cell. */
export function groundHeight(data: Tiles, heights: Uint16Array) {
  const { cells, tiles } = data, side = cells + 3, find = finder(data)
  return (x: number, z: number) => {
    const t = find(x, z), [a, b, size, low, range] = tiles[t], step = size / cells, i = Math.floor((x - a) / step), j = Math.floor((z - b) / step), f = (x - a) / step - i, g = (z - b) / step - j
    const h = (i: number, j: number) => low + heights[t * side * side + (j + 1) * side + i + 1] / 65535 * range
    return f + g < 1 ? h(i, j) + f * (h(i + 1, j) - h(i, j)) + g * (h(i, j + 1) - h(i, j)) : h(i + 1, j + 1) + (1 - f) * (h(i, j + 1) - h(i + 1, j + 1)) + (1 - g) * (h(i + 1, j) - h(i + 1, j + 1))
  }
}

/** The kind of ground at a place, as a place in TONES. */
export function groundKind(data: Tiles, kinds: Uint8Array) {
  const { cells, tiles } = data, points = cells + 1, find = finder(data)
  return (x: number, z: number) => { const t = find(x, z), [a, b, size] = tiles[t]; return kinds[t * points * points + Math.round((z - b) / size * cells) * points + Math.round((x - a) / size * cells)] }
}

/** Each level of detail skips points: it uses one in 1, 2, 4 and so on. */
const SKIPS = [1, 2, 4, 8, 16]
/** How far off the ground may be drawn, and how big its triangles may be, for each metre away from the camera. The first is about a pixel. */
const OFF = 0.0005, BIG = 0.006
/** Tiles for each row of the texture. */
const ROW = 44

/** How far, at most, a tile drawn with one point in `skip` is from the full one. */
export function errorOf({ cells }: Tiles, heights: Uint16Array, tile: number, skip: number) {
  const side = cells + 3, from = tile * side * side
  let most = 0
  for (let j = 0; j <= cells; j++) for (let i = 0; i <= cells; i++) {
    const a = Math.min(i - i % skip, cells - skip), b = Math.min(j - j % skip, cells - skip), f = (i - a) / skip, g = (j - b) / skip
    const h = (i: number, j: number) => heights[from + (j + 1) * side + i + 1], [p, q, r, s] = [h(a, b), h(a + skip, b), h(a, b + skip), h(a + skip, b + skip)]
    most = Math.max(most, Math.abs(h(i, j) - (f + g < 1 ? p + f * (q - p) + g * (r - p) : s + (1 - f) * (r - s) + (1 - g) * (q - s))))
  }
  return most
}

/** The ground: tiles with one metre between points at the road, over a hundred on the horizon. Every tile is the same grid of points, and the shader reads their heights from a texture. */
export class Ground {
  /** For each point its height, the kind of ground, and which way it faces. */
  readonly texture: THREE.DataTexture
  readonly scenes: Record<Pass, THREE.Scene>
  private tiles: { sphere: THREE.Sphere; /** From how far each level of detail will do. */ from: number[] }[]
  private lists: Record<Pass, { mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; tile: THREE.InstancedBufferAttribute; rise: THREE.InstancedBufferAttribute; count: number }[]>
  private frustum = new THREE.Frustum()
  private matrix = new THREE.Matrix4()

  constructor(private data: Tiles, heights: Uint16Array, kinds: Uint8Array, private horizon: Horizon, material: THREE.Material, shadow: THREE.Material) {
    const { cells, tiles } = data, side = cells + 3, points = cells + 1, width = ROW * side, dots = new Uint16Array(width * Math.ceil(tiles.length / ROW) * side * 4), n = new THREE.Vector3()
    tiles.forEach(([, , size, , range], t) => {
      const corner = Math.floor(t / ROW) * side * width + t % ROW * side, from = t * side * side, up = range / 65535
      for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
        const at = (corner + j * width + i) * 4, k = from + j * side + i
        if (!i || !j || i > points || j > points) continue
        n.set((heights[k - 1] - heights[k + 1]) * up, 2 * size / cells, (heights[k - side] - heights[k + side]) * up).normalize()
        dots.set([heights[k], kinds[t * points * points + (j - 1) * points + i - 1], (n.x * 0.5 + 0.5) * 65535, (n.z * 0.5 + 0.5) * 65535], at)
      }
    })
    this.texture = new THREE.DataTexture(dots, width, dots.length / width / 4, THREE.RGBAIntegerFormat, THREE.UnsignedShortType)
    this.texture.internalFormat = 'RGBA16UI'
    this.texture.needsUpdate = true
    this.tiles = tiles.map(([x, z, size, low, range], t) => ({
      sphere: new THREE.Box3(new THREE.Vector3(x, low - size / cells, z), new THREE.Vector3(x + size, low + range, z + size)).getBoundingSphere(new THREE.Sphere()),
      from: SKIPS.map(skip => skip === 1 ? 0 : Math.max(errorOf(data, heights, t, skip) / 65535 * range / OFF, size / cells * skip / BIG)),
    }))
    const grids = SKIPS.map(skip => grid(cells, skip)), passes = Object.keys(PASSES) as Pass[], each = <T>(make: (pass: Pass) => T) => Object.fromEntries(passes.map(pass => [pass, make(pass)])) as Record<Pass, T>
    this.scenes = each(() => new THREE.Scene())
    this.lists = each(pass => grids.map(shape => {
      const g = new THREE.InstancedBufferGeometry(), changing = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(tiles.length * size), size).setUsage(THREE.DynamicDrawUsage)
      const tile = changing(4), rise = changing(2), mesh = new THREE.Mesh(g, pass === 'eye' ? material : shadow)
      g.setIndex(shape.index).setAttribute('position', shape.attributes.position).setAttribute('tile', tile).setAttribute('rise', rise)
      mesh.frustumCulled = false
      this.scenes[pass].add(mesh)
      return { mesh, tile, rise, count: 0 }
    }))
  }

  /** Finds the tiles a camera sees, and how much detail each needs from where the player looks. */
  pick(pass: Pass, camera: THREE.Camera, eye: THREE.Vector3) {
    const lists = this.lists[pass], { cells, tiles } = this.data
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const list of lists) list.count = 0
    if (pass === 'eye') this.horizon.look(eye.x, eye.y, eye.z, tiles)
    this.tiles.forEach(({ sphere, from }, t) => {
      if (!this.frustum.intersectsSphere(sphere)) return
      const far = eye.distanceTo(sphere.center) - sphere.radius, [x, z, size, low, range] = tiles[t]
      if (pass === 'eye' && this.horizon.hides(x + size / 2, z + size / 2, size * 0.71, low + range)) return
      let level = 0
      while (level + 1 < SKIPS.length && far > from[level + 1]) level++
      const into = lists[level], i = into.count++
      into.tile.setXYZW(i, x, z, size / cells, t)
      into.rise.setXY(i, low, range)
    })
    for (const { mesh, tile, rise, count } of lists) {
      mesh.visible = count > 0
      mesh.geometry.instanceCount = count
      if (count) for (const list of [tile, rise]) { list.clearUpdateRanges(); list.addUpdateRange(0, count * list.itemSize); list.needsUpdate = true }
    }
  }
}

/** The points of a tile as column, row, and 1 for those that hang down. */
function grid(cells: number, skip: number) {
  const side = cells / skip, points = side + 1, position: number[] = [], index: number[] = [], ring: number[] = []
  for (let j = 0; j < points; j++) for (let i = 0; i < points; i++) position.push(i * skip, j * skip, 0)
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const a = j * points + i
    index.push(a, a + points, a + 1, a + 1, a + points, a + points + 1)
  }
  // Each edge has a second row hanging down, which closes the cracks between tiles of different sizes.
  for (let i = 0; i < side; i++) ring.push(i)
  for (let i = 0; i < side; i++) ring.push(i * points + side)
  for (let i = side; i > 0; i--) ring.push(side * points + i)
  for (let i = side; i > 0; i--) ring.push(i * points)
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], c = points * points + i, d = points * points + (i + 1) % ring.length
    position.push(position[a * 3], position[a * 3 + 1], 1)
    index.push(a, b, c, b, d, c)
  })
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setIndex(index)
}
