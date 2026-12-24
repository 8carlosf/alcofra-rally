import * as THREE from 'three'
import type { Role } from '../render/looks'
import { Kit, vec } from '../world/kit'
import type { Size } from './body'
import type { Lamp } from './car'

/** A corner of a triangle: its place and which way the surface faces there. */
type Corner = [x: number, y: number, z: number, nx: number, ny: number, nz: number]
/** Triangles, three corners each. */
export type Skin = Corner[]
/** More than 0 inside an area, less outside, and close to the distance from its edge. */
export type Area = (c: Corner) => number
type Spot = [x: number, y: number, z: number]

/** Smooth weights of four neighbouring points, and how they change. */
const weigh = (t: number) => [[(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6], [-((1 - t) ** 2) / 2, (3 * t ** 2 - 4 * t) / 2, (-3 * t ** 2 + 2 * t + 1) / 2, t ** 2 / 2]]

/**
 * The left half of a smooth skin pulled over a net of points. Each row runs from the outer edge of the car to its
 * middle, where the other half carries on, and the rows follow each other from front to back.
 */
export function loft(net: Spot[][], fine: number): Skin {
  const beyond = (a: Spot, b: Spot) => a.map((v, k) => 2 * v - b[k]) as Spot
  const wide = net.map(row => { const [x, y, z] = row[row.length - 2]; return [beyond(row[0], row[1]), ...row, [-x, y, z] as Spot] })
  const ends = (a: Spot[], b: Spot[]) => a.map((p, k) => beyond(p, b[k])), all = [ends(wide[0], wide[1]), ...wide, ends(wide[wide.length - 1], wide[wide.length - 2])]
  const rows = (net.length - 1) * fine, columns = (net[0].length - 1) * fine
  const corners = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: columns + 1 }, (_, c): Corner => {
    const i = Math.min(Math.floor(r / fine), net.length - 2), j = Math.min(Math.floor(c / fine), net[0].length - 2), [u, du] = weigh(r / fine - i), [v, dv] = weigh(c / fine - j)
    const sum = (a: number[], b: number[]) => { const p = vec(0, 0, 0); a.forEach((s, m) => b.forEach((t, n) => { const [x, y, z] = all[i + m][j + n]; p.x += s * t * x; p.y += s * t * y; p.z += s * t * z })); return p }
    const p = sum(u, v), n = sum(du, v).cross(sum(u, dv)).normalize()
    return [c === columns ? 0 : p.x, p.y, p.z, n.x, n.y, n.z]
  }))
  const skin: Skin = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const [a, b, d, e] = [corners[r][c], corners[r + 1][c], corners[r][c + 1], corners[r + 1][c + 1]]
    skin.push(a, b, d, d, b, e)
  }
  return skin
}

/** The part of a skin that lies in all the areas, cut cleanly along their edges one by one. */
export const cut = (skin: Skin, ...areas: Area[]) => areas.reduce(slice, skin)
function slice(skin: Skin, area: Area): Skin {
  const out: Skin = []
  for (let i = 0; i < skin.length; i += 3) {
    const corners = [skin[i], skin[i + 1], skin[i + 2]], at = [area(corners[0]), area(corners[1]), area(corners[2])]
    if (at[0] >= 0 && at[1] >= 0 && at[2] >= 0) { out.push(corners[0], corners[1], corners[2]); continue }
    if (at[0] < 0 && at[1] < 0 && at[2] < 0) continue
    const kept = corners.flatMap((a, k) => {
      const b = corners[(k + 1) % 3], d = at[k], e = at[(k + 1) % 3], edge = d / (d - e)
      return [...(d >= 0 ? [a] : []), ...(d >= 0 !== e >= 0 ? [a.map((v, n) => v + (b[n] - v) * edge) as Corner] : [])]
    })
    for (let k = 2; k < kept.length; k++) out.push(kept[0], kept[k - 1], kept[k])
  }
  return out
}

const not = (area: Area): Area => c => -area(c)
/** An area with a smooth outline, as seen along one axis: from the side (z, y), from an end (x, y) or from above (x, z). A point given twice is a sharp corner. */
export function outline(seen: 'side' | 'end' | 'above', points: [number, number][]): Area {
  const n = points.length, line: [number, number][] = points.flatMap((_, i) => [0, 0.2, 0.4, 0.6, 0.8].map((t): [number, number] => {
    const [a, b, c, d] = [n - 1, 0, 1, 2].map(k => points[(i + k) % n])
    const at = (k: number) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t ** 2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)
    return b[0] === c[0] && b[1] === c[1] ? b : [at(0), at(1)]
  }))
  const [us, vs] = [0, 1].map(k => line.map(p => p[k])), [left, right, low, high] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)]
  const [first, second] = { side: [2, 1], end: [0, 1], above: [0, 2] }[seen]
  // Triangles share their corners, so each is worked out once.
  const known = new Map<Corner, number>()
  const measure: Area = c => {
    const u = c[first], v = c[second], off = Math.max(left - u, u - right, low - v, v - high)
    if (off > 0.1) return -off
    let far = Infinity, inside = false
    for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
      const [ax, ay] = line[j], [bx, by] = line[i], dx = bx - ax, dy = by - ay
      const t = Math.min(Math.max(((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy || 1), 0), 1)
      far = Math.min(far, Math.hypot(u - ax - dx * t, v - ay - dy * t))
      if (ay > v !== by > v && u < ax + dx * (v - ay) / (by - ay)) inside = !inside
    }
    return inside ? far : -far
  }
  return c => {
    const old = known.get(c), far = old ?? measure(c)
    if (old === undefined) known.set(c, far)
    return far
  }
}

/** Both halves of a skin, standing `out` metres from where it was made. */
function whole(skin: Skin, out: number) {
  const place: number[] = [], normal: number[] = []
  for (const s of [1, -1]) for (let i = 0; i < skin.length; i += 3) for (const k of s > 0 ? [0, 1, 2] : [0, 2, 1]) {
    const [x, y, z, nx, ny, nz] = skin[i + k]
    place.push(s * (x + nx * out), y + ny * out, z + nz * out)
    normal.push(s * nx, ny, nz)
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(place, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
}

/** The body of a car made of smooth skins, for shapes too round for Body. */
export class Shell extends Kit {
  readonly lit: Record<Lamp, Kit> = { head: new Kit(), tail: new Kit(), brake: new Kit(), reverse: new Kit() }
  readonly pipes: THREE.Vector3[] = []
  constructor(readonly shape: { size: Size }) { super() }

  /** Painted panels, with a gap round each. What faces the sky is lighter and the foot of the sides darker, as gloss paint is. */
  paint(role: Role, skin: Skin, panels: Area[][] = []) {
    const tones: [Area, number][] = [[c => c[4] - 0.86, 1.14], [c => Math.min(-0.06 - c[4], 0.36 - c[1]), 0.85]]
    let rest = skin
    for (const panel of [...panels, []]) {
      let part = cut(rest, ...panel)
      const id = (panels.indexOf(panel) + 2) / (panels.length + 3)
      rest = panel.reduce<[Skin, Skin]>(([out, left], area) => [[...out, ...cut(left, not(area))], cut(left, area)], [[], rest])[0]
      for (const [area, tint] of tones) { this.add(role, whole(cut(part, area), 0), { tint, id }); part = cut(part, not(area)) }
      this.add(role, whole(part, 0), { id })
    }
  }
  /** Something lying on a skin. */
  patch(role: Role, skin: Skin, areas: Area[], out = 0.004, tint = 1, to: Kit = this) { to.add(role, whole(cut(skin, ...areas), out), { tint }) }
}
