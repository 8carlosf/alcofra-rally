import * as THREE from 'three'
import type { Role } from '../render/looks'
import { Kit, vec } from '../world/kit'
import { sheet, steps, STROKES, type Size } from './body'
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
 * middle, where the other half carries on, and the rows follow each other from front to back. With `middle` off the skin
 * ends at its last points, for a shape that stands on one side of the car.
 */
export function loft(net: Spot[][], fine: number, middle = true): Skin {
  const beyond = (a: Spot, b: Spot) => a.map((v, k) => 2 * v - b[k]) as Spot
  const wide = net.map(row => { const [x, y, z] = row[row.length - 2]; return [beyond(row[0], row[1]), ...row, middle ? [-x, y, z] as Spot : beyond(row[row.length - 1], row[row.length - 2])] })
  const ends = (a: Spot[], b: Spot[]) => a.map((p, k) => beyond(p, b[k])), all = [ends(wide[0], wide[1]), ...wide, ends(wide[wide.length - 1], wide[wide.length - 2])]
  const rows = (net.length - 1) * fine, columns = (net[0].length - 1) * fine
  const corners = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: columns + 1 }, (_, c): Corner => {
    const i = Math.min(Math.floor(r / fine), net.length - 2), j = Math.min(Math.floor(c / fine), net[0].length - 2), [u, du] = weigh(r / fine - i), [v, dv] = weigh(c / fine - j)
    const sum = (a: number[], b: number[]) => { const p = vec(0, 0, 0); a.forEach((s, m) => b.forEach((t, n) => { const [x, y, z] = all[i + m][j + n]; p.x += s * t * x; p.y += s * t * y; p.z += s * t * z })); return p }
    const p = sum(u, v), n = sum(du, v).cross(sum(u, dv)).normalize()
    return [middle && c === columns ? 0 : p.x, p.y, p.z, n.x, n.y, n.z]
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
/** Areas on one side of a plane: along the car, up, and out from the middle. */
export const ahead = (from: number): Area => c => c[2] - from, behind = (to: number): Area => c => to - c[2]
export const above = (y: number): Area => c => c[1] - y, under = (y: number): Area => c => y - c[1]
export const beyond = (x: number): Area => c => c[0] - x, within = (x: number): Area => c => x - c[0]
/** The same area with its edge moved in, or out when less than 0. */
export const inside = (area: Area, edge: number): Area => c => area(c) - edge

/** The net of a skin, written shorter. All of it can be made wider or narrower. Each row is where its middle is along the car, how much further back it is at the sides, and across and up for each point from the edge to the middle, whose place across is always 0. */
export const net = (rows: [z: number, back: number, xs: number[], ys: number[]][], wide = 1): Spot[][] =>
  rows.map(([z, back, xs, ys]) => [...xs, 0].map((x, i): Spot => [x * wide, ys[i], z - back * (x / 0.8) ** 2]))
/** Pushes an area of a skin out, or in when less than 0, with an edge this wide. The skin is cut along that edge, so it is clean, and still shaded like the smooth skin it was. */
export function swell(skin: Skin, area: Area, out: number, edge = 0.03): Skin {
  const all = cut(skin, area), full = inside(area, edge)
  return [...cut(skin, not(area)), ...[...cut(all, not(full)), ...cut(all, full)].map((c): Corner => {
    // Points on the cut can lie a little inside a sharp corner. They must not move, or the skin tears there.
    const k = Math.min(Math.max((area(c) - 0.006) / (edge - 0.006), 0), 1) * out
    return [c[0] + c[3] * k, c[1] + c[4] * k, c[2] + c[5] * k, c[3], c[4], c[5]]
  })]
}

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

/** Something round, turned about the line it faces along. Its shape goes from the edge to the middle: how far from that line, and how far forward. */
export const turned = (points: number[][], fine = 32) => new THREE.LatheGeometry(points.map(([r, z]) => new THREE.Vector2(Math.max(r, 0.0001), z)), fine).rotateX(Math.PI / 2)

/** A flat plate with this outline seen from the side (z, y), between two places across the car. */
export const slab = (points: [number, number][], from: number, to: number) =>
  new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y))), { depth: Math.abs(to - from), bevelEnabled: false }).rotateY(-Math.PI / 2).translate(Math.max(from, to), 0, 0)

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
  /** Lamps that fold away: drawn as they lie when the lights are off. They turn round a line across the car at `hinge`, and swing by `turn` when the lights go on. */
  pod?: { kit: Kit; lit: Kit; hinge: THREE.Vector3; turn: number }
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
  /** Where a skin is at a place seen from the front (1) or the back (-1), `out` metres in front of it. */
  private on(skin: Skin, end: number, x: number, y: number, out: number) {
    let far = -Infinity
    for (let i = 0; i < skin.length; i += 3) {
      const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = [skin[i], skin[i + 1], skin[i + 2]], d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
      const p = ((by - cy) * (Math.abs(x) - cx) + (cx - bx) * (y - cy)) / d, q = ((cy - ay) * (Math.abs(x) - cx) + (ax - cx) * (y - cy)) / d
      if (p >= -0.01 && q >= -0.01 && p + q <= 1.01) far = Math.max(far, end * (p * az + q * bz + (1 - p - q) * cz))
    }
    return vec(x, y, end * (far + out))
  }
  /** How high a skin is at a place seen from above. */
  private high(skin: Skin, x: number, z: number) {
    let top = -Infinity
    for (let i = 0; i < skin.length; i += 3) {
      const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = [skin[i], skin[i + 1], skin[i + 2]], d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
      const p = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, q = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d
      if (p >= -0.01 && q >= -0.01 && p + q <= 1.01) top = Math.max(top, p * ay + q * by + (1 - p - q) * cy)
    }
    return top
  }
  /**
   * Headlamps that wink: on each side a lid in the bonnet, hinged at its back edge, whose front swings up by `turn` with the lamp under it.
   * All is drawn shut, so what faces forward when it is up is turned down by as much. The lid is between two places across and two along. The lamp is half as wide and as high as `lamp` says, and round or square.
   */
  wink(role: Role, skin: Skin, [near, far]: [number, number], [front, back]: [number, number], turn: number, lamp: [number, number], round = true) {
    const lid = cut(skin, beyond(near), within(far), ahead(back), behind(front), above(0.4)), long = front - back, middle = (near + far) / 2
    const pod = this.pod = { kit: new Kit(), lit: new Kit(), hinge: vec(0, this.high(lid, middle, back + 0.004), back), turn: -turn }, { y: Y, z: Z } = pod.hinge
    const shut = (g: THREE.BufferGeometry) => g.translate(0, -Y, -Z).rotateX(turn).translate(0, Y, Z)
    this.patch(role, lid, [], 0.002, 0.95)
    pod.kit.add(role, whole(cut(lid, beyond(near + 0.005), within(far - 0.005), ahead(back + 0.005), behind(front - 0.005)), 0.006), { id: 0.6 })
    // The sides and the upright face of the box hang from the edges of the lid. `up` is where the middle of its front edge comes to.
    const top = (x: number, z: number) => vec(x, this.high(lid, x, z) + 0.003, z), up = top(middle, front - 0.007).sub(pod.hinge).applyAxisAngle(vec(1, 0, 0), -turn)
    const foot = (x: number, a: number) => vec(x, -0.12 * a, a * up.z).applyAxisAngle(vec(1, 0, 0), turn).add(pod.hinge)
    const wall = (x: (u: number) => number, a: (u: number) => number) => sheet(steps(0, 1, 8), [0, 1], (u, v) => {
      const at = Math.min(Math.max(x(u), near + 0.007), far - 0.007), edge = back + 0.006 + a(u) * (long - 0.013)
      return v ? top(at, edge) : foot(at, a(u))
    })
    this.both(s => {
      const put = (role: Role, g: THREE.BufferGeometry, tint: number) => pod.kit.add(role, s > 0 ? g : g.scale(-1, 1, 1), { tint })
      for (const x of [near, far]) put(role, wall(() => x, u => u), 0.85)
      put('dark', wall(u => near + u * (far - near), () => 1), 1)
      const face = (g: THREE.BufferGeometry) => shut(g.scale(lamp[0], lamp[1], 1).translate(s * middle, Y + up.y - lamp[1] - 0.014, Z + up.z))
      const disc = (points: number[][]) => round ? turned(points) : turned(points.map(([r, z]) => [r * Math.SQRT2, z]), 4).rotateZ(Math.PI / 4)
      pod.kit.add('metal', face(disc([[1, -0.03], [1, 0.006], [0.9, 0.007], [0.6, 0.015], [0, 0.02]])), { tint: 0.95 })
      pod.lit.add('lamp', face(disc([[0.8, 0.012], [0.6, 0.019], [0, 0.025]])), { tint: 4 })
    })
  }
  /** Raised letters across the front (1) or the back (-1): how high their middle is, from the first to the last one, how high and how thick they are. They can stand off the middle of the car. */
  write(role: Role, text: string, skin: Skin, end: number, up: number, wide: number, high: number, thick: number, out = 0.004, side = 0) {
    ;[...text].forEach((letter, i) => STROKES[letter].forEach(points => {
      const at = (k: number) => this.on(skin, end, side + end * ((i / (text.length - 1) - 0.5) * wide + (points[k] - 0.3) * high * 1.1), up + (points[k + 1] - 0.5) * high, out)
      for (let k = 0; k + 3 < points.length; k += 2) this.pole(role, at(k), at(k + 2), thick, thick, { id: 0.5 })
    }))
  }
  /** A band that runs round an end of the car from one side to the other. The path is seen from above, from the left side to the middle. The shape is a list of places seen from the side: how far out from the path, and how high. From and to are shares of the way round, and the other side gets the same. */
  wrap(role: Role, path: number[][], shape: number[][] | ((u: number) => number[][]), { from = 0, to = 1, tint = 1, id }: { from?: number; to?: number; tint?: number; id?: number } = {}) {
    const s = Math.sign(path[path.length - 1][1]), full = [...path, ...path.slice(0, -1).reverse().map(([x, z]) => [-x, z])]
    const curve = new THREE.CatmullRomCurve3(full.map(([x, z]) => vec(x, 0, z)), false, 'centripetal'), at = typeof shape === 'function' ? shape : () => shape
    for (const [a, b] of from > 0 || to < 1 ? [[from, to], [1 - to, 1 - from]] : [[0, 1]]) this.add(role, sheet(steps(a, b, Math.max(2, Math.ceil((b - a) * 60))), at(0).map((_, k) => k), (u, k) => {
      const p = curve.getPoint(u), t = curve.getTangent(u), [out, y] = at(u)[k]
      return vec(p.x + s * t.z * out, y, p.z - s * t.x * out)
    }), { tint, id })
  }
  /** A window: glass in a black edge. */
  pane(skin: Skin, areas: Area[], area: Area, edge = 0.02) {
    this.patch('dark', skin, [...areas, area])
    this.patch('glass', skin, [...areas, inside(area, edge)], 0.007, 0.55)
  }
  /** What lies outside the wheel arches: round above the middle, and straight down below it. */
  arches(radius: number, middle: number, from = 0.45): Area {
    return ([x, y, z]) => x < from ? 1 : Math.hypot(Math.abs(z) - this.shape.size.wheelbase / 2, Math.max(y - middle, 0)) - radius
  }
  /** The dark hollow round each wheel. */
  hollows(radius: number, middle: number, wide = 0.8) {
    for (const s of [1, -1]) for (const end of [1, -1]) this.add('dark', sheet([-1, ...steps(0, Math.PI, 18), 4], [0, 1, 2], (a, i) => {
      const r = i ? radius + 0.004 : 0, low = a < 0 || a > Math.PI, turn = Math.min(Math.max(a, 0), Math.PI)
      return vec(s * (i < 2 ? 0.45 : wide), low ? 0.2 : middle + r * Math.sin(turn), end * this.shape.size.wheelbase / 2 + r * Math.cos(turn))
    }), { tint: 0.5 })
  }
  /** Raised letters on both sides of the car, on an upright face this far from the middle: where their middle is along the car and up, and how high they are. */
  sign(role: Role, text: string, x: number, [z, y]: [number, number], high: number) {
    this.both(s => [...text].forEach((letter, i) => STROKES[letter].forEach(points => {
      const at = (k: number) => vec(s * x, y + (points[k + 1] - 0.5) * high, z - s * ((i - (text.length - 1) / 2) * high * 0.95 + (points[k] - 0.3) * high))
      for (let k = 0; k + 3 < points.length; k += 2) this.pole(role, at(k), at(k + 2), high * 0.09, high * 0.09, { id: 0.5 })
    })))
  }
  /** Something round on both sides that faces forward (1) or back (-1). */
  round(role: Role, end: number, [x, y, z]: [number, number, number], points: number[][], tint = 1, to: Kit = this) {
    this.both(s => { to.add(role, (end > 0 ? turned(points) : turned(points).rotateY(Math.PI)).translate(s * x, y, z), { tint }) })
  }
  /** A round headlamp in a bright ring. */
  headlamp(x: number, y: number, z: number, r: number) {
    this.round('metal', 1, [x, y, z], [[r, -0.05], [r, 0.006], [r * 0.9, 0.008], [r * 0.5, 0.02], [0, 0.026]])
    this.round('metal', 1, [x, y, z], [[r * 0.45, 0.02], [r * 0.4, 0.026]], 0.7)
    this.round('lamp', 1, [x, y, z], [[r * 0.88, 0.012], [r * 0.5, 0.025], [0, 0.031]], 4, this.lit.head)
  }
  /** A round tail lamp, red or another colour. Red ones light up. */
  taillamp(x: number, y: number, z: number, r: number, role: Role = 'accent') {
    this.round('dark', -1, [x, y, z], [[r, -0.04], [r, 0.008], [r * 0.88, 0.01]])
    this.round(role, -1, [x, y, z], [[r * 0.88, 0.006], [r * 0.5, 0.012], [0, 0.015]], role === 'accent' ? 1.5 : 1.7)
    if (role === 'accent') for (const [kit, out, tint] of [[this.lit.tail, 0.004, 0.4], [this.lit.brake, 0.008, 4]] as const) this.round('glow', -1, [x, y, z], [[r * 0.86, 0.008 + out], [0, 0.017 + out]], tint, kit)
  }
  /** Red glass that lights up with the lights and the brakes. */
  stop(skin: Skin, areas: Area[]) {
    this.patch('accent', skin, areas, 0.01, 1.5)
    this.patch('glow', skin, areas, 0.013, 0.4, this.lit.tail)
    this.patch('glow', skin, areas, 0.016, 4, this.lit.brake)
  }
  /** Ends of the exhaust, this far across the car, where the smoke comes out. */
  tips(xs: number[], y: number, z: number, r: number) {
    for (const x of xs) {
      this.pole('metal', vec(x, y + 0.01, z + 0.35), vec(x, y, z), r, r, { tint: 0.85 }).pole('dark', vec(x, y, z + 0.1), vec(x, y, z - 0.002), r * 0.8, r * 0.8, { tint: 0.4 })
      this.pipes.push(vec(x, y, z - 0.02))
    }
  }
  /** A mirror on each side: where it is, half its size, and how far in its foot stands. */
  mirrors(role: Role, [x, y, z]: [number, number, number], [w, h, d]: [number, number, number], foot = 0.16) {
    this.both(s => {
      this.pole(role, vec(s * (x - foot), y - 0.05, z), vec(s * (x - 0.03), y - 0.01, z), 0.04, 0.032)
      this.add(role, new THREE.SphereGeometry(1, 16, 10).scale(w, h, d).translate(s * x, y, z))
      this.add('glass', new THREE.CircleGeometry(1, 16).scale(w * 0.82, h * 0.78, 1).rotateY(Math.PI).translate(s * x, y, z - d))
    })
  }
  /** Both sides of something small. */
  both(put: (s: number) => void) { put(1); put(-1) }
  /** Something lying on a skin. */
  patch(role: Role, skin: Skin, areas: Area[], out = 0.004, tint = 1, to: Kit = this) { to.add(role, whole(cut(skin, ...areas), out), { tint }) }
}
