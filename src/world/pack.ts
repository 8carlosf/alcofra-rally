/**
 * Undoes the packing of tools/pack.py. What is stored is how far each number is from what its neighbours suggest,
 * low bytes first and then the high ones, as that is what the gzip of a web server makes small.
 */
function joined(bytes: Uint8Array, count: number) {
  const all = new Uint16Array(count)
  for (let i = 0; i < count; i++) all[i] = bytes[i] | bytes[count + i] << 8
  return all
}

/** Heights of tiles of `side` by `side` points, each stretched from 0 for its lowest point to 65535 for its highest. */
export function unpackHeights(bytes: Uint8Array, tiles: number, side: number) {
  const size = side * side, all = joined(bytes, tiles * size)
  for (let from = 0; from < all.length; from += size) {
    const tile = all.subarray(from, from + size)
    for (let i = side; i < size; i++) tile[i] += tile[i - side]
    for (let i = 0; i < size; i++) if (i % side) tile[i] += tile[i - 1]
    let most = 1
    for (let i = 0; i < size; i++) most = Math.max(most, tile[i])
    for (let i = 0; i < size; i++) tile[i] = Math.round(tile[i] / most * 65535)
  }
  return all
}

/** Plants of a square of the map, four numbers each: x, height, z, and kind with size. */
export function unpackPlants(bytes: Uint8Array, count: number, [x, z, size, low]: readonly number[]) {
  const all = joined(bytes, count * 4), plants = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) plants.set([x + (all[i] + 0.5) / 65536 * size, low + all[count + i] / 100, z + (all[count * 2 + i] + 0.5) / 65536 * size, all[count * 3 + i] / 256], i * 4)
  return plants
}

/** The triangles of a junction. Points come as steps from the one before, and corners as how long ago a point was new. */
export function unpackMesh<T extends { points: number[]; index: number[] }>(mesh: T): T {
  const at = [0, 0, 0]
  let next = 0
  return { ...mesh, points: mesh.points.map((by, i) => (at[i % 3] += by) / (i % 3 === 2 ? 1000 : 100)), index: mesh.index.map(ago => ago ? next - ago : next++) }
}
