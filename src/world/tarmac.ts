import * as THREE from 'three'
import type { Road } from '../road'

/** How a stretch of the road is painted, from 0 (none) to 1 (new). `fresh` is dark new tarmac. */
export interface Paint { from: number; to: number; edge?: number; centre?: number; fresh?: number }

/** A stretch of verge that a side road crosses. */
export type Mouth = [from: number, to: number, side: 1 | -1, paved: 0 | 1]

const PIECE = 100
/** Half width of tarmac with no edge near, so no dust or paint along one. */
const OPEN = 99

/** The road surface and the strip of verge that tucks under the ground beside it. */
export function buildTarmac(road: Road, paint: Paint[], mouths: Mouth[], tarmac: THREE.Material, verge: THREE.Material) {
  const group = new THREE.Group()
  const mouth = (s: number, side: number) => mouths.find(m => m[2] === side && s >= m[0] && s <= m[1])
  const strip = (from: number, to: number, across: (s: number) => [u: number, drop: number][], material: THREE.Material, side = 0) => {
    const position: number[] = [], uv: number[] = [], look: number[] = [], index: number[] = [], rows = Math.max(1, Math.round(to - from))
    for (let i = 0; i <= rows; i++) {
      const s = from + (to - from) * i / rows, row = across(s), { width } = road.at(s)
      const p = paint.find(p => s >= p.from && s < p.to)
      for (const [u, drop] of row) {
        const at = road.beside(s, u)
        position.push(at.x, at.y - drop, at.z); uv.push(s, u)
        look.push(p?.edge ?? 0, p?.centre ?? 0, p?.fresh ?? 0, Math.abs(u) > width * 0.49 && mouth(s, Math.sign(u))?.[3] ? OPEN : width / 2)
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
    g.setAttribute('info', new THREE.Float32BufferAttribute(position.flatMap((_, i) => i % 3 ? [] : [1, 0.5]), 2))
    g.setIndex(index)
    g.computeVertexNormals()
    group.add(new THREE.Mesh(g, material))
  }
  for (let s = 0; s < road.length; s += PIECE) {
    const to = Math.min(s + PIECE, road.length)
    strip(s, to, at => { const w = road.at(at).width / 2; return [[w, 0], [w / 2, 0], [0, 0], [-w / 2, 0], [-w, 0]] }, tarmac)
    for (const side of [1, -1]) strip(s, to, at => {
      const w = road.at(at).width / 2, row: [number, number][] = [[side * (w + 1.9), 0.5], [side * (w + 1.2), 0.05], [side * w, 0.02]]
      return side > 0 ? row : row.reverse()
    }, verge, side)
  }
  return group
}

export interface SideRoads {
  /** Away from the road a side road is a ribbon: points with how much higher the left edge is. */
  ways: { width: number; track: boolean; points: [x: number, z: number, y: number, lean: number][] }[]
  /** Close to it, all of them are one flat shape with rounded corners. */
  junctions: { track: boolean; points: number[]; index: number[] }[]
}

/** The roads that leave the route. They are only there to look at. */
export function buildSideRoads({ ways, junctions }: SideRoads, tarmac: THREE.Material, earth: THREE.Material) {
  const group = new THREE.Group()
  const add = (track: boolean, position: number[], uv: number[], index: number[], half: number) => {
    const g = new THREE.BufferGeometry(), points = position.length / 3
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setAttribute('look', new THREE.Float32BufferAttribute(Array.from({ length: points }, () => [0, 0, 0, half]).flat(), 4))
    g.setAttribute('info', new THREE.Float32BufferAttribute(Array.from({ length: points }, () => [1, 0.5]).flat(), 2))
    g.setIndex(index)
    g.computeVertexNormals()
    group.add(new THREE.Mesh(g, track ? earth : tarmac))
  }
  for (const { track, points, index } of junctions) {
    const position: number[] = [], uv: number[] = []
    // A little lower than the route, which covers the seam.
    for (let i = 0; i < points.length; i += 3) { position.push(points[i], points[i + 2] - 0.02, points[i + 1]); uv.push(points[i], points[i + 1]) }
    add(track, position, uv, index, OPEN)
  }
  for (const { width, track, points } of ways) {
    const position: number[] = [], uv: number[] = [], index: number[] = []
    let s = 0
    points.forEach(([x, z, y, lean], i) => {
      const a = points[Math.max(i - 1, 0)], b = points[Math.min(i + 1, points.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[1] - a[1]) / l * width / 2, v = -(b[0] - a[0]) / l * width / 2
      if (i) s += Math.hypot(x - points[i - 1][0], z - points[i - 1][1])
      position.push(x + u, y + lean - 0.03, z + v, x - u, y - lean - 0.03, z - v); uv.push(s, width / 2, s, -width / 2)
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1)
    })
    add(track, position, uv, index, width / 2)
  }
  return group
}
