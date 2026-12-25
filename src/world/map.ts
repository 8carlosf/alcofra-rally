import { FIELDS, Road } from '../road'
import type { Role } from '../render/looks'
import { groundHeight, type Tiles } from './ground'
import { type Along, FIRST, type Sides } from './roadside'
import type { Junction, Mouth, Ribbon } from './tarmac'
import { unpackHeights, unpackMesh, unpackPlants } from './pack'
import { BARRIER, type House, WALL } from './things'
import { Where } from './where'

/** A way through the roads: parts of them from one distance to another, joined into one line. */
export interface Track { id: string; name: string; about: string; from: string; to: string; road: number; length: number; parts: Part[]; squares: number[] }
export type Part = [road: number, from: number, to: number]
/** One of the roads to drive on. The earlier in the list, the more the others give way to it. */
interface Listed { id: string; name: string; count: number; length: number; /** Where it is drawn by itself. Between those a junction takes over. */ drawn: [number, number][]; mouths: Mouth[]; sides: Sides | null }
export interface Way extends Listed { road: Road; sides: Sides }

/** What is always loaded: every road and track, and the hills far off. */
export interface Index {
  cells: number; square: number; far: Tiles['tiles']; squares: string[]; roads: Listed[]; tracks: Track[]
  /** Samples in roads.bin for each road, and then for each track. */
  counts: number[]
  turbines: [x: number, z: number, y: number][]; /** The high voltage lines, from pylon to pylon. */ pylons: [x: number, z: number, y: number][][]; places: [name: string, x: number, z: number][]
}
/** Where a road crosses water: its middle and direction, half the width of the bridge, how wide the water is, and its level. */
export interface Bridge { x: number; z: number; y: number; dx: number; dz: number; half: number; span: number; water: number; /** A parapet of stone or plaster, or a railing in a colour, and its line on each side. */ rail?: Role; rails?: [x: number, z: number, y: number][][]; /** The sides with room for a wall, 1 for the left. */ walls: (1 | -1)[] }
/** What a square of the map holds. */
export interface Square {
  tiles: Tiles['tiles']; plants: number; /** Height of the lowest plant. */ low: number; junctions: Junction[]; ways: Ribbon[]
  houses: House[]; lines: [x: number, z: number, y: number][][]
  /** Rivers and streams, with half their width. */
  water: [x: number, z: number, y: number, half: number][][]
  bridges: Bridge[]
  /** The motorway, which is only there to look at, and the decks of its bridges and of those over it, with half their width. */
  motorway: Omit<Ribbon, 'track'>[]; decks: { half: number; points: [x: number, z: number, y: number][] }[]
}
/** A pole with wires. The lamp hangs over the road. */
export interface Post { x: number; y: number; z: number; lamp?: { x: number; z: number } }
export interface Loaded { ways: Way[]; where: Where; /** Rows of poles. */ posts: Post[][]; vines: { x: number; y: number; z: number }[]; /** Height of the ground. */ ground: (x: number, z: number) => number; tiles: Tiles; heights: Uint16Array; kinds: Uint8Array; plants: Float32Array; squares: Square[]; turbines: Index['turbines']; pylons: Index['pylons']; /** Whether a place is in one of the squares. */ shown: (x: number, z: number) => boolean }

/** The roads and tracks, as lines. */
export function readRoads({ counts, roads, tracks }: Index, file: ArrayBuffer) {
  const data = new Float32Array(file), from = counts.map((_, i) => counts.slice(0, i).reduce((a, b) => a + b, 0) * FIELDS)
  return [...roads, ...tracks].map(({ length }, i) => new Road(data.subarray(from[i], from[i] + counts[i] * FIELDS), length))
}

/** Reads some squares of the map, and the far hills round them. */
export async function readMap(index: Index, roads: Road[], need: number[], get: (name: string) => Promise<ArrayBuffer>): Promise<Loaded> {
  const names = need.map(i => index.squares[i]), inside = new Set(names), side = (index.cells + 3) ** 2, points = (index.cells + 1) ** 2
  const name = (x: number, z: number) => `${Math.floor(x / index.square)}_${Math.floor(z / index.square)}`
  const [far, ...files] = await Promise.all(['far.bin', ...names.flatMap(n => [`squares/${n}.json`, `squares/${n}.bin`])].map(get))
  const squares = names.map((_, i) => { const square = JSON.parse(new TextDecoder().decode(files[i * 2])) as Square; return { ...square, junctions: square.junctions.map(unpackMesh) } })
  // A square that is loaded takes the place of its one big tile.
  const kept = index.far.flatMap(([x, z, size], i) => size === index.square && inside.has(name(x, z)) ? [] : [i])
  const tiles = [...kept.map(i => index.far[i]), ...squares.flatMap(s => s.tiles)]
  const heights = new Uint16Array(tiles.length * side), kinds = new Uint8Array(tiles.length * points), plants = new Float32Array(squares.reduce((sum, s) => sum + s.plants, 0) * 4)
  const farHeights = unpackHeights(new Uint8Array(far), index.far.length, index.cells + 3), farKinds = new Uint8Array(far, farHeights.byteLength)
  kept.forEach((i, to) => { heights.set(farHeights.subarray(i * side, (i + 1) * side), to * side); kinds.set(farKinds.subarray(i * points, (i + 1) * points), to * points) })
  let tile = kept.length, plant = 0
  squares.forEach((s, i) => {
    const file = new Uint8Array(files[i * 2 + 1]), [x, z] = names[i].split('_').map(n => +n * index.square), trees = s.plants * 8, high = trees + s.tiles.length * side * 2
    plants.set(unpackPlants(file, s.plants, [x, z, index.square, s.low]), plant); heights.set(unpackHeights(file.subarray(trees), s.tiles.length, index.cells + 3), tile * side); kinds.set(file.subarray(high), tile * points)
    plant += s.plants * 4; tile += s.tiles.length
  })
  const shown = (x: number, z: number) => inside.has(name(x, z)), ways = index.roads.map((road, i): Way => ({ ...road, road: roads[i], sides: road.sides ?? FIRST })), where = new Where(ways, squares, shown)
  // A wall that would stand on a road, as on a bend, is left out.
  for (const { bridges } of squares) for (const b of bridges) b.rails = b.rails?.filter(line => !line.some(([x, z]) => where.covered(x, z, 0.3)))
  for (const { bridges } of squares) for (const b of bridges) b.walls = ([1, -1] as const).filter(side => [-1, -0.5, 0, 0.5, 1].every(k => { const along = k * (b.span / 2 + 2.5); return !where.covered(b.x + b.dz * side * b.half + b.dx * along, b.z - b.dx * side * b.half + b.dz * along, 0.3) }))
  const cleared = ways.map(way => ({ ...way, sides: clear(way, where, shown) })), ground = groundHeight({ cells: index.cells, tiles }, heights)
  return {
    ways: cleared, where, posts: standPosts(ways, squares, where, shown), vines: plantVines(cleared, squares, ground, shown), ground,
    tiles: { cells: index.cells, tiles }, heights, kinds, plants, squares, turbines: index.turbines, pylons: index.pylons, shown,
  }
}

const beside = (way: Way, s: number, side: Along['side'], out: number) => way.road.beside(s, (way.road.at(s).width / 2 + out) * (side === 'left' ? 1 : -1))

/** What stands along a road, without the parts that would stand on another one. */
function clear(way: Way, where: Where, shown: Loaded['shown']): Sides {
  const cut = <T extends Along>(list: T[], gap: number, outs: (stretch: T) => number[]) => list.flatMap(stretch => {
    const pieces: T[] = [], last = Math.min(stretch.to, way.length)
    let from = -1
    for (let s = stretch.from; s <= last + 1; s++) {
      const free = s <= last && !way.mouths.some(m => (m[2] === 1) === (stretch.side === 'left') && s > m[0] - 1 && s < m[1] + 1) && outs(stretch).every(out => { const p = beside(way, s, stretch.side, out); return !shown(p.x, p.z) || !where.covered(p.x, p.z, gap) })
      if (free && from < 0) from = s
      if (!free && from >= 0) { if (s - 1 - from >= 2) pieces.push({ ...stretch, from, to: s - 1 }); from = -1 }
    }
    return pieces
  })
  const { sides } = way, still = (at: number, side: Along['side'], out: number, gap: number) => { const p = beside(way, at, side, out); return shown(p.x, p.z) && !where.covered(p.x, p.z, gap) }
  return {
    ...sides, walls: cut(sides.walls, 0.3, w => [w.out ?? WALL.out]), barriers: cut(sides.barriers, 0.3, () => [BARRIER.out]), hedges: cut(sides.hedges, 1, () => [2.4]),
    vines: cut(sides.vines, 1, v => [4, 4 + (v.rows - 1) * 2.4]), gutters: cut(sides.gutters, 0, () => [0.35]), barns: sides.barns.filter(b => still(b.at, b.side, 5, 2.5)),
  }
}

/** Rows of vines on the ground beside the roads, but not on a steep bank or in a river. */
function plantVines(ways: Way[], squares: Square[], ground: (x: number, z: number) => number, shown: Loaded['shown']) {
  const water = squares.flatMap(s => s.water.flat()), vines: { x: number; y: number; z: number }[] = []
  for (const way of ways) for (const { from, to, side, rows } of way.sides.vines) {
    const middle = beside(way, (from + to) / 2, side, 8), close = water.filter(([x, z]) => Math.hypot(x - middle.x, z - middle.z) < (to - from) / 2 + 40)
    for (let row = 0; row < rows; row++) for (let s = from; s < to; s += 1.1) {
      const { x, z } = beside(way, s, side, 4 + row * 2.4), y = ground(x, z)
      if (shown(x, z) && Math.hypot(ground(x + 1, z) - y, ground(x, z + 1) - y) < 0.7 && !close.some(([a, b, , half]) => Math.hypot(a - x, b - z) < half + 5)) vines.push({ x, y, z })
    }
  }
  return vines
}

/** Metres between poles, how far off the edge they stand, and how much room they need. */
const SPAN = 42, POST = 2.1, ROOM = 0.5
/** Places the poles seen along the roads, and those on the map. One that would stand on a road moves to beside it. */
function standPosts(ways: Way[], squares: Square[], where: Where, shown: Loaded['shown']) {
  const rows: Post[][] = []
  for (const way of ways) for (const { from, to, side, lamps } of way.sides.poles) {
    const row: Post[] = [], last = Math.min(to, way.length), count = Math.max(1, Math.round((last - from) / SPAN))
    for (let i = 0; i < count; i++) {
      const s = [0, 3, -3, 6, -6, 9, -9, 12, -12].map(by => from + (last - from) * i / count + by).find(s => { const p = beside(way, s, side, POST); return s >= 0 && s <= way.length && shown(p.x, p.z) && !where.covered(p.x, p.z, ROOM) })
      if (s !== undefined) row.push({ ...beside(way, s, side, POST), lamp: lamps && i % 2 === 0 ? way.road.at(s) : undefined })
    }
    rows.push(row)
  }
  for (const { lines } of squares) for (const line of lines) rows.push(line.flatMap(([x, z, y]) => {
    if (!where.covered(x, z, ROOM)) return [{ x, y, z }]
    const spot = where.nearest(x, z), p = spot && beside(where.ways[spot.which], spot.s, spot.u > 0 ? 'left' : 'right', POST)
    return p && !where.covered(p.x, p.z, ROOM) ? [p] : []
  }))
  return rows
}
