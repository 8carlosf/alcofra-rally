import * as THREE from 'three'
import type { Road } from '../road'

/** How a stretch of the road is painted, from 0 (none) to 1 (new). `fresh` is dark new tarmac. */
export interface Paint { from: number; to: number; edge?: number; centre?: number; fresh?: number }

const PIECE = 100

/** The road surface and the strip of verge that tucks under the ground beside it. */
export function buildTarmac(road: Road, paint: Paint[], tarmac: THREE.Material, verge: THREE.Material) {
  const group = new THREE.Group()
  const strip = (from: number, to: number, across: (s: number) => [u: number, drop: number][], material: THREE.Material) => {
    const position: number[] = [], uv: number[] = [], look: number[] = [], index: number[] = [], rows = Math.max(1, Math.round(to - from))
    for (let i = 0; i <= rows; i++) {
      const s = from + (to - from) * i / rows, row = across(s), { width } = road.at(s)
      const p = paint.find(p => s >= p.from && s < p.to)
      for (const [u, drop] of row) {
        const at = road.beside(s, u)
        position.push(at.x, at.y - drop, at.z); uv.push(s, u); look.push(p?.edge ?? 0, p?.centre ?? 0, p?.fresh ?? 0, width / 2)
      }
      if (i) for (let j = 0; j < row.length - 1; j++) {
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
    }, verge)
  }
  return group
}
