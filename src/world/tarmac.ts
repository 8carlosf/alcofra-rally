import type { Where } from './where'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { COLOURS, TONES } from '../render/looks'
import { groundKind } from './ground'
import type { Loaded, Square } from './map'

/** How a stretch of the road is painted, from 0 (none) to 1 (new). `fresh` is dark new tarmac, -1 stone setts and -2 dirt. */
export interface Paint { from: number; to: number; edge?: number; centre?: number; fresh?: number }

/** What is on the ground where roads meet: tarmac, stone setts or earth. */
export type Top = 0 | 1 | 2
/** A stretch of verge that another road crosses. */
export type Mouth = [from: number, to: number, side: 1 | -1, top: Top]

const PIECE = 300
/** Half width of tarmac with no edge near, so no dust or paint along one. */
const OPEN = 99
/** How much lower a junction lies than the roads that lead into it. */
export const LOWER = 0.02

/** Keeps the noise and zebra crossings of the first road off the others. */
const ELSEWHERE = 20000

/** The surface of the roads, and the strip of verge that tucks under the ground beside them. */
export function buildTarmac({ ways, shown, tiles, kinds }: Pick<Loaded, 'ways' | 'shown' | 'tiles' | 'kinds'>, tarmac: THREE.Material, verge: THREE.Material) {
  const group = new THREE.Group(), kind = groundKind(tiles, kinds), tones = TONES.map(role => new THREE.Color(COLOURS[role]))
  ways.forEach(({ road, sides: { paint }, mouths, drawn }, which) => {
  const mouth = (s: number, side: number) => mouths.find(m => m[2] === side && s >= m[0] && s <= m[1])
  const strip = (from: number, to: number, across: (s: number) => [u: number, drop: number][], material: THREE.Material, side = 0) => {
    const position: number[] = [], uv: number[] = [], look: number[] = [], index: number[] = [], paints: number[] = [], rows = Math.max(1, Math.round(to - from))
    for (let i = 0; i <= rows; i++) {
      const s = from + (to - from) * i / rows, row = across(s), { width } = road.at(s)
      const p = paint.find(p => s >= p.from && s < p.to), far = road.beside(s, side * (width / 2 + 2.2)), tone = tones[kind(far.x, far.z)]
      for (const [u, drop] of row) {
        const at = road.beside(s, u)
        position.push(at.x, at.y - drop, at.z); uv.push(s + (which && ELSEWHERE + which * 97), side ? Math.abs(u) - width / 2 : u); paints.push(tone.r, tone.g, tone.b)
        look.push(p?.edge ?? 0, p?.centre ?? 0, p?.fresh ?? 0, Math.abs(u) > width * 0.49 && (mouth(s, Math.sign(u))?.[3] ?? 2) < 2 ? OPEN : width / 2)
      }
      if (i && !(mouth(s, side) || mouth(s - 1, side))) for (let j = 0; j < row.length - 1; j++) {
        const b = i * row.length + j, a = b - row.length
        index.push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setAttribute('look', new THREE.Float32BufferAttribute(look, 4))
    g.setAttribute('info', new THREE.Float32BufferAttribute(position.flatMap((_, i) => i % 3 ? [] : [1, side ? 0 : 0.5]), 2))
    if (side) { g.setAttribute('paint', new THREE.Float32BufferAttribute(paints, 3)); g.setAttribute('sort', new THREE.Float32BufferAttribute(new Float32Array(position.length / 3 * 2), 2)) }
    g.setIndex(index)
    g.computeVertexNormals()
    // The verge faces up, so that no line shows where it goes under the ground.
    if (side) g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => i % 3 === 1 ? 1 : 0), 3))
    group.add(new THREE.Mesh(g, material))
  }
  for (const [first, last] of drawn) for (let s = first; s < last; s += PIECE) {
    const to = Math.min(s + PIECE, last), middle = road.at((s + to) / 2)
    if (!shown(middle.x, middle.z)) continue
    strip(s, to, at => { const w = road.at(at).width / 2; return [[w, 0], [w / 2, 0], [0, 0], [-w / 2, 0], [-w, 0]] }, tarmac)
    for (const side of [1, -1]) strip(s, to, at => {
      const w = road.at(at).width / 2, row: [number, number][] = [[side * (w + 1.9), 0.6], [side * (w + 1.2), 0.05], [side * w, 0.02]]
      return side > 0 ? row : row.reverse()
    }, verge, side)
  }
  })
  return group
}

/** Away from the roads to drive on, another road is a ribbon: points with how much higher the left edge is. */
export interface Ribbon { width: number; track: boolean; points: [x: number, z: number, y: number, lean: number][] }
/** Where roads meet they are one flat shape with rounded corners. */
export interface Junction { kind: Top; points: number[]; index: number[] }

/** How far the edge of a road reaches out and down into the ground, so that nobody sees under it. */
const SKIRT = { out: 0.7, down: 0.7 }

/** Earth sloping down from every edge of a flat shape that no other road covers. Triangles face up. */
function skirt(position: number[], index: number[], where: Where) {
  // Points at the same place, to the centimetre, get the same number.
  const places = new Map<string, number>(), edges = new Map<number, [number, number]>(), count = position.length / 3
  const id = Array.from({ length: count }, (_, i) => { const key = `${position[i * 3].toFixed(2)},${position[i * 3 + 2].toFixed(2)}`, known = places.get(key); if (known === undefined) places.set(key, i); return known ?? i })
  for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = index[i + k], b = index[i + (k + 1) % 3]
    if (!edges.delete(id[b] * count + id[a])) edges.set(id[a] * count + id[b], [a, b])
  }
  const to: number[] = [], faces: number[] = []
  for (const [a, b] of edges.values()) {
    const [ax, ay, az, bx, by, bz] = [...position.slice(a * 3, a * 3 + 3), ...position.slice(b * 3, b * 3 + 3)], l = Math.hypot(bx - ax, bz - az)
    if (l < 1e-3) continue
    // Seen from above the shape lies on the left of its edges, so this points away from it. The ends overlap a little to close corners.
    const x = -(bz - az) / l, z = (bx - ax) / l, n = to.length / 3, { out, down } = SKIRT, e = 0.35
    if (where.covered((ax + bx) / 2 + x * 0.3, (az + bz) / 2 + z * 0.3, 0)) continue
    const p = [ax, bx, bx + x * out + z * e, ax + x * out - z * e], q = [az, bz, bz + z * out - x * e, az + z * out + x * e]
    to.push(p[0], ay - 0.01, q[0], p[1], by - 0.01, q[1], p[2], by - down, q[2], p[3], ay - down, q[3])
    faces.push(n, n + 2, n + 1, n, n + 3, n + 2)
  }
  return { to, faces }
}

/** The junctions, and the roads that only lead away. */
export function buildSideRoads(squares: Pick<Square, 'ways' | 'junctions' | 'water' | 'motorway'>[], where: Where, tarmac: THREE.Material, earth: THREE.Material, water: THREE.Material) {
  const group = new THREE.Group()
  for (const { ways, junctions, water: rivers, motorway } of squares) {
    const shapes: THREE.BufferGeometry[][] = [[], [], []]
    const add = (kind: Top | 3, position: number[], uv: number[], index: number[], half: number, painted = 0) => {
      const g = new THREE.BufferGeometry(), points = position.length / 3
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      const same = (...values: number[]) => new THREE.BufferAttribute(Float32Array.from({ length: points * values.length }, (_, i) => values[i % values.length]), values.length)
      g.setAttribute('look', same(painted, painted, kind === 1 ? -1 : 0, half))
      g.setAttribute('info', same(1, 0.5))
      g.setIndex(index)
      g.computeVertexNormals()
      shapes[kind === 3 ? 2 : kind === 2 ? 1 : 0].push(g)
    }
    const edged = (kind: Top, position: number[], uv: number[], index: number[], half: number, painted = 0) => {
      add(kind, position, uv, index, half, painted)
      const { to, faces } = skirt(position, index, where)
      add(2, to, Array.from({ length: to.length / 3 * 2 }, () => 0), faces, OPEN)
    }
    for (const { kind, points, index } of junctions) {
      const position: number[] = [], uv: number[] = []
      // A little lower than the roads, which cover the seam.
      for (let i = 0; i < points.length; i += 3) { position.push(points[i], points[i + 2] - LOWER, points[i + 1]); uv.push(points[i], points[i + 1]) }
      edged(kind, position, uv, index, OPEN)
    }
    for (const { width, track, points, painted } of [...ways.map(way => ({ ...way, painted: 0 })), ...motorway.map(way => ({ ...way, track: false, painted: 1 }))]) {
      const position: number[] = [], uv: number[] = [], index: number[] = []
      let s = 0
      points.forEach(([x, z, y, lean], i) => {
        const a = points[Math.max(i - 1, 0)], b = points[Math.min(i + 1, points.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[1] - a[1]) / l * width / 2, v = -(b[0] - a[0]) / l * width / 2
        if (i) s += Math.hypot(x - points[i - 1][0], z - points[i - 1][1])
        position.push(x + u, y + lean - 0.03, z + v, x - u, y - lean - 0.03, z - v); uv.push(s, width / 2, s, -width / 2)
        if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1)
      })
      edged(track ? 2 : 0, position, uv, index, width / 2, painted)
    }
    for (const points of rivers) {
      const position: number[] = [], uv: number[] = [], index: number[] = []
      points.forEach(([x, z, y, half], i) => {
        const a = points[Math.max(i - 1, 0)], b = points[Math.min(i + 1, points.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[1] - a[1]) / l * half, v = -(b[0] - a[0]) / l * half
        position.push(x + u, y, z + v, x - u, y, z - v); uv.push(0, 0, 0, 0)
        if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1)
      })
      add(3, position, uv, index, OPEN)
    }
    shapes.forEach((list, i) => { if (list.length) group.add(new THREE.Mesh(mergeGeometries(list), [tarmac, earth, water][i])) })
  }
  return group
}
