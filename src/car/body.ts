import * as THREE from 'three'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Role } from '../render/looks'
import { Kit, vec } from '../world/kit'
import { rail } from '../world/things'
import { Marks } from './marks'
import { Car, type Lamp } from './car'

// Metres. A car points along +z, its left is +x, and z = 0 is halfway between the axles.
export type Points = [at: number, value: number][]
export interface Size { length: number; width: number; height: number; wheelbase: number; front: number; rear: number; wheel: number; tyre: number; /** How much its body leans and dives against that of a soft old car. */ lean?: number }
export interface Shape {
  size: Size
  paint: [role: Role, tint: number]
  nose: number; tail: number
  /** Where the door and the roof begin and end, back to front. */
  door: [number, number]; roof: [number, number]
  /** Wheel arches: radius and height of the middle. */
  arch: [radius: number, y: number]
  /** Half width along the car, and what to add to it at each height. */
  plan: Points; tuck: Points
  /** The line where the side meets bonnet, windscreen, roof and tail, back to front. */
  top: Points
  /** How far the middle of the car stands above that line, and ahead of it. */
  crown: Points; bulge: Points
  /** The bottom edge, and how far the foot of the nose and tail stand out from their top. */
  sill: Points; lean: [nose: number, tail: number]
  /** Side windows: their ends, and the lines under and over the glass. */
  windows: [from: number, to: number][]; belt: Points; sash: Points; frame: Role
  /** For a car with an open bed behind the cab: how high the rear window, the bed and the inside of the tailgate are between the two rails, back to front. */
  bed?: Points
}

/** A line through points, read at any place along it. */
export const line = (points: Points) => (at: number) => {
  let i = 1
  while (i < points.length - 1 && points[i][0] < at) i++
  const [a, p] = points[i - 1], [b, q] = points[i]
  return p + (q - p) * Math.min(Math.max((at - a) / (b - a), 0), 1)
}
export const steps = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n)

/** A curved panel: a grid of points, smooth except where it bends sharply. */
export function sheet(us: number[], vs: number[], at: (u: number, v: number) => THREE.Vector3) {
  const n = vs.length, index: number[] = [], points = us.flatMap(u => vs.map(v => at(u, v)))
  const same = (a: number, b: number) => points[a].distanceTo(points[b]) < 1e-6
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < n - 1; j++) {
    const a = i * n + j
    for (const [p, q, r] of [[a, a + n, a + 1], [a + 1, a + n, a + n + 1]]) if (!same(p, q) && !same(q, r) && !same(r, p)) index.push(p, q, r)
  }
  const g = new THREE.BufferGeometry().setFromPoints(points)
  g.setIndex(index)
  return toCreasedNormals(g, 0.5)
}

type Face = (x: number, y: number, out: number) => number

/** The painted shell of a car, with its glass and arches, and the tools to put details on it. */
export class Body extends Kit {
  readonly lit: Record<Lamp, Kit> = { head: new Kit(), tail: new Kit(), brake: new Kit(), reverse: new Kit() }
  readonly pipes: THREE.Vector3[] = []
  readonly half: (z: number, y: number) => number
  readonly top: (z: number) => number
  /** The bottom edge of the side, with the wheel arches cut out. */
  readonly low: (z: number) => number
  private crown; private bulge
  constructor(readonly shape: Shape) {
    super()
    const { nose, tail, door, roof, arch: [radius, middle], size } = shape, axle = size.wheelbase / 2
    const plan = line(shape.plan), tuck = line(shape.tuck), sill = line(shape.sill)
    this.half = (z, y) => plan(z) + tuck(y)
    this.top = line(shape.top); this.crown = line(shape.crown); this.bulge = line(shape.bulge)
    const low = this.low = (z: number) => {
      const d = Math.abs(Math.abs(z) - axle)
      return d < radius + 1e-6 ? middle + Math.sqrt(Math.max(radius ** 2 - d ** 2, 0)) : sill(z)
    }
    const floor = sill(0) + 0.065, belt = line(shape.belt), sash = line(shape.sash)
    for (const s of [1, -1]) {
      this.paint(this.side(s, tail, door[0], low, this.top))
      this.paint(this.side(s, door[1], nose, low, this.top))
      this.paint(this.side(s, ...door, () => floor, this.top))
      this.paint(this.side(s, ...door, low, () => floor))
      for (const [a, b] of shape.windows) {
        this.add(shape.frame, this.side(s, a - 0.02, b + 0.02, z => belt(z) - 0.017, z => Math.min(sash(z) + 0.02, this.top(z) - 0.012), 0.003))
        this.add('glass', this.side(s, a, b, belt, sash, 0.006), { tint: 0.55, id: 0.2 })
        // Slanting reflections.
        for (const [at, wide] of [[0.1, 0.1], [0.24, 0.03]]) this.add('glass', sheet([0, wide], [0, 0.5, 1], (u, v) => {
          const foot = a + at + u, y = belt(foot) + 0.004 + v * 0.27, z = foot + v * 0.2, h = Math.min(y, sash(z) - 0.006)
          return vec(s * (this.half(z, h) + 0.008), h, z)
        }), { tint: 0.8, id: 0.2 })
      }
      for (const z of [axle, -axle]) {
        // The lip round the arch, and the dark hollow behind it.
        this.paint(sheet(steps(-0.05, Math.PI + 0.05, 20), [0, 1], (a, v) => { const r = radius - 0.005 + v * 0.045, y = middle + r * Math.sin(a), at = z + r * Math.cos(a); return vec(s * (this.half(at, y) + 0.012 - v * 0.01), y, at) }))
        this.add('dark', sheet(steps(-0.3, Math.PI + 0.3, 14), [0, 1, 2], (a, i) => vec(s * (i < 2 ? 0.42 : this.half(z, middle) - 0.02), middle + (i ? radius : 0) * Math.sin(a), z + (i ? radius : 0) * Math.cos(a))), { tint: 0.5 })
      }
    }
    // Bonnet and tail have a gap each side, the roof and windscreen go right across.
    for (const ts of [steps(-0.86, 0.86, 12), steps(-1, -0.86, 2), steps(0.86, 1, 2)]) {
      this.paint(this.spread(door[1], nose, 0, ts))
      if (!shape.bed || ts.length === 3) this.paint(this.spread(tail, roof[0], 0, ts))
    }
    if (shape.bed) {
      const zs = [...new Set([tail, ...[...shape.bed, ...shape.top].map(p => p[0]).filter(z => z > tail && z < roof[0]), roof[0]])].sort((a, b) => a - b)
      this.add('dark', sheet(steps(-0.86, 0.86, 12), zs, (t, z) => this.inside(t, z)), { tint: 1.3 })
      for (const t of [0.86, -0.86]) this.add('dark', sheet(zs, [0, 1], (z, v) => this.over(t, z).lerp(this.inside(t, z), v)), { tint: 1.7 })
    }
    this.paint(this.spread(...roof))
    this.paint(this.spread(roof[1], door[1]))
    for (const [role, inset, out, tint] of [['dark', 0, 0.004, 1], ['glass', 0.02, 0.008, 0.55]] as const)
      this.add(role, this.spread(roof[1] + 0.02 + inset, door[1] - 0.012 - inset, out, steps(-0.93 + inset, 0.93 - inset, 16)), { tint })
    for (const [face, z] of [[this.nose, nose], [this.tail, tail]] as const)
      this.paint(sheet(steps(-1, 1, 20), [...steps(sill(z), this.top(z) - 0.02, 8), 2], (t, y) => {
        const h = Math.min(y, this.over(t, z).y), x = t * this.half(z, Math.min(h, this.top(z)))
        return vec(x, h, Math.abs(t) === 1 ? z : face(x, h, 0))
      }))
    this.box('dark', [1.2, 0.04, size.wheelbase + 0.7], [0, sill(0) + 0.09, 0], { tint: 0.5 })
  }

  paint(g: THREE.BufferGeometry) { const [role, tint] = this.shape.paint; return this.add(role, g, { tint }) }

  /** Part of the side between two places, from one line up to another, standing `out` from the body. */
  side(s: number, from: number, to: number, bottom: (z: number) => number, high: (z: number) => number, out = 0) {
    const { arch: [radius], size, nose, tail, top, sash, belt, plan, tuck } = this.shape, axle = size.wheelbase / 2
    const columns = [...steps(tail, nose, 24), ...[top, sash, belt, plan].flat().map(p => p[0]),
      ...[-axle, axle].flatMap(c => [c - radius - 0.001, c + radius + 0.001, ...steps(0, Math.PI, 16).map(a => c + radius * Math.cos(a))])]
    const inside = columns.filter(z => z > from + 1e-4 && z < to - 1e-4).sort((a, b) => a - b)
    return sheet([from, ...inside, to], [0, ...tuck.map(p => p[0]), 2], (z, y) => {
      const h = Math.min(Math.max(y, bottom(z)), Math.max(high(z), bottom(z)))
      return vec(s * (this.half(z, h) + out), h, z)
    })
  }

  /** A point on the bonnet, windscreen, roof or tail: t runs from -1 to 1 across the car. */
  over(t: number, z: number, out = 0) {
    return vec(t * this.half(z, this.top(z)), this.top(z) + this.crown(z) * (1 - Math.abs(t) ** 3) + out, z + this.bulge(z) * (1 - t * t))
  }
  /** A point between the rails of an open bed. */
  inside(t: number, z: number, out = 0) {
    const p = this.over(t, z)
    return p.setY(Math.min(p.y, line(this.shape.bed!)(z)) + out)
  }
  spread(a: number, b: number, out = 0, ts = steps(-1, 1, 16)) {
    const between = [...this.shape.top, ...this.shape.crown, ...this.shape.bulge].map(p => p[0]).filter(z => z > a + 1e-4 && z < b - 1e-4)
    return sheet(ts, [a, ...between.sort((p, q) => p - q), b], (t, z) => this.over(t, z, out))
  }

  /** How far along the car the upright faces at both ends are. */
  private face(end: number, lean: number): Face {
    return (x, y, out) => {
      const t = Math.min(Math.abs(x) / this.half(end, y), 1), high = this.top(end), foot = Math.min(Math.max((high - y) / 0.25, 0), 1)
      return end + this.bulge(end) * (1 - t * t) + Math.sign(end) * (lean * foot * (1 - t ** 4) + out)
    }
  }
  nose: Face = (x, y, out) => this.face(this.shape.nose, this.shape.lean[0])(x, y, out)
  tail: Face = (x, y, out) => this.face(this.shape.tail, this.shape.lean[1])(x, y, out)

  private slab(face: Face, [w, h]: number[], r: number, [x, y]: number[], deep: number) {
    const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r, turn = Math.PI / 2
    s.absarc(a, b, r, 0, turn).absarc(-a, b, r, turn, turn * 2).absarc(-a, -b, r, turn * 2, turn * 3).absarc(a, -b, r, turn * 3, turn * 4)
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 5 }).translate(x, y, 0), p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setZ(i, face(p.getX(i), p.getY(i), p.getZ(i) ? deep : -0.03))
    g.computeVertexNormals()
    return g
  }
  /** A plate with round corners lying on the nose or tail, `deep` metres proud of it. */
  plate(face: Face, role: Role, size: number[], r: number, at: number[], deep: number, tint = 1) {
    return this.add(role, this.slab(face, size, r, at, deep), { tint })
  }
  /** A lamp that works: a dull lens, and a bright one just in front of it that shows when it is lit. */
  lamp(kinds: Lamp[], face: Face, size: number[], r: number, at: number[], deep: number) {
    const red = !kinds.includes('head') && !kinds.includes('reverse')
    this.plate(face, red ? 'accent' : 'metal', size, r, at, deep, red ? 0.6 : 0.75)
    // Lit lamps ignore the light round them, so a tail lamp must be dim for the brake lamp to stand out.
    kinds.forEach((kind, i) => this.lit[kind].add(red ? 'glow' : 'lamp', this.slab(face, size, r, at, deep + 0.002 * (i + 1)), { tint: kind === 'tail' ? 0.4 : 4 }))
  }
  /** An exhaust pipe, which comes out at the back. */
  exhaust(x: number, y: number, z: number, r = 0.022) {
    const end = vec(x, y, z)
    this.pipes.push(end)
    this.pole('metal', vec(x, y + 0.02, z + 0.7), end, r, r, { tint: 0.6 })
  }
  /** A band across the nose or tail, wide enough to need to follow its curve. */
  band(face: Face, role: Role, half: number, low: (x: number) => number, high: (x: number) => number, out: number, tint = 1) {
    return this.add(role, sheet(steps(-half, half, 16), [0, 1], (x, v) => { const y = low(x) + (high(x) - low(x)) * v; return vec(x, y, face(x, y, out)) }), { tint })
  }

  /** A bumper that wraps round to the sides, with its outer face at z. */
  bumper(role: Role, z: number, end: number, y: number, high: number, w: number) {
    const d = Math.sign(z), k = w - 0.03
    const path = [[k, end], [k, z - d * 0.2], [k - 0.03, z - d * 0.11], [k - 0.12, z - d * 0.05], [0, z - d * 0.03]]
    return this.add(role, rail([...path.map(([x, at]) => vec(-x, y, at)), ...path.slice(0, -1).reverse().map(([x, at]) => vec(x, y, at))], 0.06, high))
  }

  wipers() {
    const z = this.shape.door[1]
    for (const x of [0.3, -0.34]) {
      const [a, b] = [[x + 0.1, z + 0.02], [x - 0.28, z - 0.04]].map(([at, to]) => this.over(at / this.half(to, this.top(to)), to, 0.03))
      this.pole('dark', a, b, 0.008, 0.006)
    }
  }
}

/** Letters drawn with straight strokes, in a box 0.6 wide and 1 high. Only the ones the cars need. */
export const STROKES: Record<string, number[][]> = {
  K: [[0, 0, 0, 1], [0, 0.4, 0.6, 1], [0.2, 0.6, 0.6, 0]], P: [[0, 0, 0, 1, 0.6, 1, 0.6, 0.45, 0, 0.45]],
  O: [[0, 0, 0, 1, 0.6, 1, 0.6, 0, 0, 0]], R: [[0, 0, 0, 1, 0.6, 1, 0.6, 0.45, 0, 0.45], [0.25, 0.45, 0.6, 0]], S: [[0.6, 1, 0, 1, 0, 0.5, 0.6, 0.5, 0.6, 0, 0, 0]], C: [[0.6, 1, 0, 1, 0, 0, 0.6, 0]],
  H: [[0, 0, 0, 1], [0.6, 0, 0.6, 1], [0, 0.5, 0.6, 0.5]], T: [[0, 1, 0.6, 1], [0.3, 1, 0.3, 0]], U: [[0, 1, 0, 0, 0.6, 0, 0.6, 1]], B: [[0, 0, 0, 1, 0.5, 1, 0.5, 0.5, 0.6, 0.5, 0.6, 0, 0, 0], [0, 0.5, 0.5, 0.5]],
  M: [[0, 0, 0, 1, 0.3, 0.45, 0.6, 1, 0.6, 0]], Z: [[0, 1, 0.6, 1, 0, 0, 0.6, 0]], D: [[0, 0, 0, 1, 0.4, 1, 0.6, 0.8, 0.6, 0.2, 0.4, 0, 0, 0]],
  L: [[0, 1, 0, 0, 0.6, 0]], I: [[0.3, 0, 0.3, 1]], N: [[0, 0, 0, 1, 0.6, 0, 0.6, 1]], E: [[0.6, 1, 0, 1, 0, 0, 0.6, 0], [0, 0.5, 0.5, 0.5]],
  0: [[0, 0, 0, 1, 0.6, 1, 0.6, 0, 0, 0]], A: [[0, 0, 0.3, 1, 0.6, 0], [0.12, 0.35, 0.48, 0.35]],
  X: [[0, 0, 0.6, 1], [0, 1, 0.6, 0]], F: [[0, 0, 0, 1, 0.6, 1], [0, 0.5, 0.5, 0.5]], G: [[0.6, 1, 0, 1, 0, 0, 0.6, 0, 0.6, 0.5, 0.35, 0.5]], V: [[0, 1, 0.3, 0, 0.6, 1]], 2: [[0, 1, 0.6, 1, 0.6, 0.55, 0, 0, 0.6, 0]], 7: [[0, 1, 0.6, 1, 0.2, 0]],
  1: [[0.1, 0.8, 0.35, 1, 0.35, 0]], 3: [[0, 1, 0.6, 1, 0.6, 0, 0, 0], [0.1, 0.5, 0.6, 0.5]], 9: [[0.6, 0.5, 0, 0.5, 0, 1, 0.6, 1, 0.6, 0, 0, 0]], 4: [[0.45, 0, 0.45, 1, 0, 0.3, 0.6, 0.3]],
  5: [[0.6, 1, 0, 1, 0, 0.55, 0.6, 0.55, 0.6, 0, 0, 0]], 6: [[0.6, 1, 0, 1, 0, 0, 0.6, 0, 0.6, 0.5, 0, 0.5]], 8: [[0, 0, 0, 1, 0.6, 1, 0.6, 0, 0, 0], [0, 0.5, 0.6, 0.5]], '-': [[0.12, 0.5, 0.48, 0.5]],
}
/** A number plate with its outer face at z. The numbers are made up. */
export function numberPlate(kit: Kit, text: string, [back, front]: [Role, Role], y: number, z: number, w = 0.52) {
  const s = Math.sign(z), high = 0.07, step = (w - 0.1) / text.length, id = 0.7
  const put = (role: Role, width: number, height: number, x: number, up: number, lean: number, out: number) =>
    kit.add(role, new THREE.BoxGeometry(width, height, 0.004).rotateZ(lean).translate(x, up, out - 0.002).rotateY(s > 0 ? 0 : Math.PI).translate(0, y, z), { id })
  put(back, w, 0.11, 0, 0, 0, -0.002)
  ;[...text].forEach((letter, i) => STROKES[letter].forEach(points => {
    for (let k = 0; k + 3 < points.length; k += 2) {
      const [ax, ay, bx, by] = points.slice(k, k + 4).map((v, j) => j % 2 ? (v - 0.5) * high : (v - 0.3) * high * 0.8 + (i - (text.length - 1) / 2) * step)
      put(front, Math.hypot(bx - ax, by - ay) + 0.009, 0.009, (ax + bx) / 2, (ay + by) / 2, Math.atan2(by - ay, bx - ax), 0)
    }
  }))
  return (role: Role, x: number) => put(role, 0.035, 0.11, x, 0, 0, 0)
}

export interface Wheel { role: Role; tint: number; spokes: number; /** Spokes in pairs: how far each is turned towards its other. */ pair?: number; /** How far spokes lean over each other, one way and the other, for a wheel laced like a net. */ lace?: number; /** Half width of a spoke at the hub and at the rim. */ wide: [number, number]; /** Width of the polished lip, and how deep the spokes sit. */ lip: number; deep: number }
/** A wheel round its own middle, with its outer face towards `s`. */
function buildWheel(s: number, { wheel: R, tyre }: Size, rim: number, { role, tint, spokes, pair = 0, lace = 0, wide, lip, deep }: Wheel) {
  const kit = new Kit(), W = tyre / 2
  const ring = (as: Role, points: number[][], shade = 1, id?: number) => kit.add(as, toCreasedNormals(new THREE.LatheGeometry(points.map(([r, x]) => new THREE.Vector2(r, x)), 28), 0.6).rotateZ(-s * Math.PI / 2), { tint: shade, id })
  ring('dark', [[rim, -W], [R - 0.03, -W], [R, -W + 0.02], [R, W - 0.02], [R - 0.03, W], [rim, W - 0.005]], 0.8)
  ring('dark', [[0.001, -W + 0.02], [rim, -W]], 0.4)
  const inner = rim - 0.012 - lip, face = W - deep
  ring(lip > 0.02 ? 'metal' : role, [[rim + 0.002, W - 0.004], [rim - 0.008, W + 0.002], [rim - 0.014, W - 0.01], [inner, face]], lip > 0.02 ? 1 : tint)
  ring('dark', [[0.001, face - 0.04], [inner, face - 0.04], [inner, face]], 0.5)
  ring(role, [[0.05, face - 0.02], [0.045, face + 0.006], [0.001, face + 0.006]], tint, 0.5)
  ring('dark', [[0.024, face + 0.006], [0.022, face + 0.014], [0.001, face + 0.014]], 2)
  for (let i = 0; i < spokes; i++) kit.add(role, sheet([-1, -0.75, 0.75, 1], [0.03, inner + 0.002], (u, r) => {
    const a = i * 2 * Math.PI / spokes + (i % 2 ? -1 : 1) * (pair + (r < 0.05 ? -lace : lace)), k = u * (r < 0.05 ? wide[0] : wide[1]), x = face - (Math.abs(u) > 0.9 ? 0.03 : 0)
    return vec(s * x, r * Math.sin(a) + k * Math.cos(a), r * Math.cos(a) - k * Math.sin(a))
  }), { tint, id: 0.5 })
  return kit
}

/** Puts the body on its wheels. */
export function assemble(body: Kit & Pick<Body, 'lit' | 'pipes'> & { shape: { size: Size }; pod?: { kit: Kit; lit: Kit; hinge: THREE.Vector3; turn: number } }, rim: number, style: Wheel, material: (role: Role) => THREE.Material) {
  const { size } = body.shape
  const wheels = [1, -1].flatMap(end => [1, -1].map(s => {
    const wheel = buildWheel(s, size, rim, style).build(material)
    wheel.position.set(s * (end > 0 ? size.front : size.rear) / 2, size.wheel, end * size.wheelbase / 2)
    wheel.rotation.order = 'YXZ'
    return wheel
  }))
  const lamps = Object.fromEntries(Object.entries(body.lit).map(([kind, kit]) => [kind, kit.build(material)])) as Record<Lamp, THREE.Group>
  // A few balls run together. Their normals all point up, so a puff is one flat colour.
  const cloud = new Kit()
  for (const [r, x, y, z] of [[0.7, 0, 0, 0], [0.5, 0.55, 0.15, 0.1], [0.45, -0.5, 0.25, 0.15], [0.45, 0.05, 0.5, -0.3], [0.4, -0.1, -0.35, 0.5]]) {
    const ball = new THREE.IcosahedronGeometry(r, 2).translate(x, y, z), { normal } = ball.attributes
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0)
    cloud.add('metal', ball, { id: 0.5 })
  }
  const puff = cloud.build(material).children[0] as THREE.Mesh
  // One metre long, pointing back, with ragged edges and a white hot middle that shows from behind too.
  const fire = (outside: Role) => {
    const kit = new Kit()
    for (const [role, long, wide] of [[outside, 0.75, 1], ['lamp', 1, 0.45]] as const) {
      const cone = new THREE.LatheGeometry([[0.001, -1], [0.2, -0.55], [0.5, -0.2], [0.25, 0.02], [0.001, 0.04]].map(([r, z]) => new THREE.Vector2(r * wide, z * long)), 14).rotateX(Math.PI / 2), { position: p } = cone.attributes
      for (let i = 0; i < p.count; i++) { const k = 1 + 0.45 * Math.sin(7 * Math.atan2(p.getY(i), p.getX(i))); p.setXY(i, p.getX(i) * k, p.getY(i) * k) }
      kit.add(role, cone, { id: outside === 'jet' ? 0 : 0.5 })
    }
    const flame = kit.build(material)
    flame.traverse(o => o.layers.set(1))
    return flame
  }
  const whole = body.build(material), { pod } = body, folds = pod && { group: new THREE.Group(), lit: pod.lit.build(material), turn: pod.turn }
  if (pod && folds) {
    // Drawn where it lies on the car, but turns round its hinge.
    const inner = pod.kit.build(material).add(folds.lit)
    inner.position.copy(pod.hinge).negate()
    folds.group.add(inner).position.copy(pod.hinge)
    whole.add(folds.group)
  }
  return new Car(whole, wheels, lamps, body.pipes, puff, fire('flame'), fire('jet'), new Marks(material('tarmac')), size, folds)
}
