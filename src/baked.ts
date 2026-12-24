// The baked data read from disk, for the tests.
import { readFileSync } from 'node:fs'
import { type Index, readMap, readRoads } from './world/map'
import { Land } from './world/land'

const file = (name: string) => { const b = readFileSync(`public/data/${name}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
export const index = JSON.parse(readFileSync('public/data/world.json', 'utf8')) as Index
export const roads = readRoads(index, file('roads.bin'))
/** What a track needs, or everything. */
export async function load(choice?: Index['tracks'][number]) {
  const map = await readMap(index, roads, choice?.squares ?? index.squares.map((_, i) => i), async name => file(name)), route = choice && roads[choice.road]
  return { map, route, land: () => new Land(map, route) }
}
const first = await load(index.tracks[0])
/** The first track, which is the whole of the first road. */
export const { map } = first, road = first.route!, newLand = first.land
