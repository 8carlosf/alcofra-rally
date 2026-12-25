import * as THREE from 'three'
import type { Role } from '../render/looks'

/** The landmarks, drawn by hand from photos; tools/marks.py says where each stands. `z` points out of the front, `x` to the right of someone who faces it. */
export type MarkName = 'alcofra-tower' | 'cambra-tower' | 'alcofra-church' | 'cambra-church' | 'carvalhal-church' | 'solar' | 'chapel' | 'stone-chapel' | 'cross' | 'cemetery' | 'car' | 'court' | 'bandstand' | 'shelter' | 'dolmen'
export type Part = [x: number, z: number, width: number, depth: number]

/** The parts of the ground each one covers, as the car runs into them. */
export function footprint(name: MarkName, w: number, d: number): Part[] {
  if (name === 'alcofra-church') return [[2.35, 0, 9.4, d], [-4, d / 2 - 1.7, 3.3, 3.4], [-4.7, -d / 2 + 3.5, 4.7, 7]]
  if (name === 'cambra-church') return [[-6.9, d / 2 - 4, 4.1, 8], [6.9, d / 2 - 4, 4.1, 8], [0, d / 2 - 13, 12, 26], [0.6, -d / 2 + 4.5, 8.7, 9]]
  if (name === 'shelter') return [[0, -d / 2 + 0.1, w, 0.2], [w / 2 - 0.1, 0, 0.2, d], [-w / 2 + 0.1, 0, 0.2, d]]
  if (name === 'cemetery' || name === 'court') return [[0, d / 2, w, 0.4], [0, -d / 2, w, 0.4], [w / 2, 0, 0.4, d], [-w / 2, 0, 0.4, d]]
  return [[0, 0, w, d]]
}

type Add = (role: Role, shape: THREE.BufferGeometry, look?: { tint?: number; id?: number }) => void
type Style = 'round' | 'pointed' | 'square'

/** `ground` is how far below the front door the walls go down, and `tone` from 0 to 1 picks a colour. */
export function drawMark(name: MarkName, w: number, d: number, ground: number, tone: number, put: Add) {
  const parts = footprint(name, w, d)
  /** A box that stands on height `y`. */
  const box = (role: Role, x: number, y: number, z: number, wide: number, high: number, deep: number, look = {}) => put(role, new THREE.BoxGeometry(wide, high, deep).translate(x, y + high / 2, z), look)
  /** Four walls that lean in a little. */
  const leaning = (role: Role, [x, z, wide, deep]: Part, y: number, high: number, top: number) => {
    const g = new THREE.CylinderGeometry(Math.SQRT1_2 * top, Math.SQRT1_2, high, 4, 1).rotateY(Math.PI / 4).toNonIndexed().scale(wide, 1, deep).translate(x, y + high / 2, z)
    g.computeVertexNormals(); put(role, g)
  }
  const outline = (wide: number, high: number, style: Style) => {
    const s = new THREE.Shape(), r = wide / 2, up = style === 'square' ? high : high - r * (style === 'pointed' ? 1.4 : 1)
    s.moveTo(-r, 0).lineTo(r, 0).lineTo(r, up)
    if (style === 'round') s.absarc(0, up, r, 0, Math.PI, false)
    else if (style === 'pointed') s.quadraticCurveTo(r * 0.85, up + r * 0.9, 0, high).quadraticCurveTo(-r * 0.85, up + r * 0.9, -r, up)
    else s.lineTo(-r, up)
    return s.closePath()
  }
  /** A door or window with a stone frame, on the wall that faces `turn`. */
  const opening = (role: Role, x: number, y: number, z: number, wide: number, high: number, { style = 'round' as Style, turn = 0, frame = 0.18 } = {}) => {
    const plate = (r: Role, extra: number, deep: number) => put(r, new THREE.ExtrudeGeometry(outline(wide + extra * 2, high + extra, style), { depth: deep, bevelEnabled: false, curveSegments: 8 }).rotateY(turn).translate(x, y, z))
    if (frame) plate('granite', frame, 0.08)
    plate(role, 0, 0.12)
  }
  const front = (role: Role, points: [number, number][], z: number, deep: number) => put(role, new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth: deep, bevelEnabled: false }).translate(0, 0, z))
  /** Walls under a tiled roof, with the ridge from front to back. */
  const hall = (role: Role, [x, z, wide, deep]: Part, eaves: number, rise: number) => {
    box(role, x, -ground, z, wide, eaves + ground, deep)
    const half = wide / 2
    put(role, new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]), { depth: deep, bevelEnabled: false }).translate(x, eaves, z - deep / 2))
    const slope = Math.hypot(half, rise) + 0.35, lean = Math.atan2(rise, half)
    for (const side of [1, -1]) put('roof', new THREE.BoxGeometry(slope, 0.16, deep + 0.1).translate(slope / 2, 0.08, 0).rotateZ(-lean).rotateY(side === 1 ? 0 : Math.PI).translate(x, eaves + rise, z - 0.1))
  }
  const cross = (x: number, y: number, z: number, size = 1) => { box('granite', x, y, z, 0.35 * size, 0.35 * size, 0.35 * size); box('granite', x, y, z, 0.14 * size, 1.5 * size, 0.14 * size); box('granite', x, y + 0.9 * size, z, 0.8 * size, 0.14 * size, 0.14 * size) }
  const pinnacle = (x: number, y: number, z: number, high = 1.2) => put('granite', new THREE.ConeGeometry(0.24, high, 6).translate(x, y + high / 2, z))
  /** A small stone arch with a bell, on top of the front wall. */
  const belfry = (x: number, y: number, z: number) => {
    for (const side of [1, -1]) box('granite', x + side * 0.55, y, z, 0.35, 1.5, 0.6)
    box('granite', x, y + 1.5, z, 1.7, 0.3, 0.75); front('granite', [[x - 0.8, y + 1.8], [x + 0.8, y + 1.8], [x, y + 2.4]], z - 0.3, 0.6)
    put('gold', new THREE.CylinderGeometry(0.14, 0.32, 0.6, 10).translate(x, y + 1.05, z)); cross(x, y + 2.3, z, 0.7)
  }
  /** A bell tower with stone corners, ledges at `floors` and open arches above the last one. */
  const steeple = ([x, z, wide, deep]: Part, floors: number[], top: number, spire: number) => {
    const bells = floors[floors.length - 1]
    box('white', x, -ground, z, wide - 0.1, top + ground, deep - 0.1)
    for (const a of [1, -1]) for (const b of [1, -1]) box('granite', x + a * (wide / 2 - 0.25), -ground, z + b * (deep / 2 - 0.25), 0.55, top + ground, 0.55)
    for (const y of [...floors, top - 0.35]) box('granite', x, y, z, wide + 0.35, 0.35, deep + 0.35)
    for (const [dx, dz, turn] of [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]] as const) {
      const sx = x + dx * (wide / 2 - 0.06), sz = z + dz * (deep / 2 - 0.06), wide1 = Math.min(1.3, wide * 0.4)
      opening('dark', sx, bells + 0.55, sz, wide1, top - bells - 1.5, { turn })
      put('gold', new THREE.CylinderGeometry(0.16, 0.38, 0.7, 10).translate(x + dx * (wide / 2 + 0.02), bells + 1.35, z + dz * (deep / 2 + 0.02)))
    }
    for (const a of [1, -1]) for (const b of [1, -1]) pinnacle(x + a * (wide / 2 - 0.2), top, z + b * (deep / 2 - 0.2))
    put('granite', new THREE.ConeGeometry(Math.min(wide, deep) * 0.42, spire, 8).translate(x, top + spire / 2, z)); cross(x, top + spire - 0.1, z, 0.6)
  }

  if (name === 'alcofra-tower') {
    const high = 12.8, face = (y: number) => d / 2 * (1 - 0.07 * y / high)
    leaning('granite', [0, 0, w * 1.0, d], -ground, high + ground, 0.93)
    put('slate', new THREE.ConeGeometry(Math.SQRT1_2, 0.7, 4, 1).rotateY(Math.PI / 4).toNonIndexed().scale(w * 0.8, 1, d * 0.8).translate(0, high + 0.2, 0))
    const side = (y: number) => w / 2 * (1 - 0.07 * y / high)
    opening('dark', -0.6, 9.9, face(9.9), 1, 1.6, { frame: 0.1 }); opening('dark', 0.6, 9.9, -face(9.9), 1, 1.6, { turn: Math.PI, frame: 0.1 })
    opening('dark', side(9.9), 9.9, 0.4, 1, 1.6, { turn: Math.PI / 2, frame: 0.1 }); opening('dark', -side(9.9), 9.9, -0.4, 1, 1.6, { turn: -Math.PI / 2, frame: 0.1 })
    for (const [x, turn] of [[side(2.4), Math.PI / 2], [-side(2.4), -Math.PI / 2]]) opening('dark', x, 2.4, 0, 0.14, 1.1, { style: 'square', turn, frame: 0 })
    opening('wood', -1.2, 5, face(5), 1.05, 2.2, { style: 'pointed' })
    // The black iron stairs up to the door.
    const out = d / 2 + 0.75, steps = 22
    box('dark', -1.3, 4.85, out, 2.2, 0.12, 1.4)
    for (let i = 0; i < steps; i++) box('dark', -0.1 + (i + 0.5) * 0.27, 4.85 * (1 - (i + 1) / steps), out + 0.1, 0.3, 0.06, 1.1)
    const bar = (ax: number, ay: number, bx: number, by: number, z: number, thick = 0.05) => put('dark', new THREE.BoxGeometry(Math.hypot(bx - ax, by - ay), thick, thick).rotateZ(Math.atan2(by - ay, bx - ax)).translate((ax + bx) / 2, (ay + by) / 2, z))
    for (const z of [out - 0.45, out + 0.65]) { bar(-0.2, 4.85, 5.85, 0, z, 0.14); bar(-0.2, 5.85, 5.85, 1, z); for (let i = 0; i <= 5; i++) box('dark', -0.2 + i * 1.21, 4.85 - i * 0.97, z, 0.05, 1, 0.05) }
    bar(-2.4, 5.85, -0.2, 5.85, out + 0.65); for (const x of [-2.4, -0.2]) box('dark', x, -ground, out + 0.65, 0.1, 5.85 + ground, 0.1)
  } else if (name === 'cambra-tower') {
    const high = 8, top = 0.9
    leaning('granite', [0, 0, w, d], -ground, high + ground, top)
    // The broken edge of the walls, and the stones that once held a balcony over the door.
    const rough = [1.6, 1.3, 0.9, 0.5, 0.7, 0.3, 0.5, 1]
    for (let i = 0; i < 8; i++) for (const side of [1, -1]) {
      const at = (i - 3.5) / 8 * top
      box('granite', at * w, high, side * d * top * 0.44, w * top / 8 + 0.04, rough[side === 1 ? i : (i + 5) % 8], d * top * 0.12, { id: 0.4 }); box('granite', side * w * top * 0.44, high, at * d, w * top * 0.12, rough[side === 1 ? (i + 2) % 8 : 7 - i], d * top / 8 + 0.04, { id: 0.4 })
    }
    for (const x of [-0.9, -0.3, 0.3, 0.9]) for (const [y, deep] of [[6.6, 0.6], [6.95, 0.95]]) box('granite', x, y, d / 2 * 0.92 + deep / 2 - 0.1, 0.3, 0.32, deep)
    opening('dark', 0, 2, d / 2 * 0.975, 1.1, 2.4, { style: 'pointed', frame: 0.12 })
    opening('dark', w / 2 * 0.95, 4.4, 1, 0.35, 1.7, { style: 'square', turn: Math.PI / 2, frame: 0 }); opening('dark', -w / 2 * 0.95, 4.4, -0.6, 0.35, 1.7, { style: 'square', turn: -Math.PI / 2, frame: 0 })
  } else if (name === 'alcofra-church') {
    const [nave, tower, side] = parts, z = d / 2
    hall('white', nave, 5.6, 2.2); hall('white', side, 3.3, 1.2); steeple(tower, [5.2, 8.1], 11.6, 1.5)
    front('granite', [[-2.35, 5.4], [-2.35, 6], [2.35, 8.3], [7.05, 6], [7.05, 5.4], [2.35, 7.7]], z - 0.3, 0.55)
    for (const x of [-2.1, 6.8]) box('granite', x, -ground, z - 0.15, 0.55, 5.8 + ground, 0.5)
    opening('wood', 2.35, 0, z, 1.7, 2.9, { frame: 0.35 }); opening('glass', 2.35, 4.2, z, 1.1, 1.5); cross(2.35, 8.1, z - 0.1)
    for (const at of [-7, 0, 6]) { opening('glass', 7.05, 2.7, at, 0.9, 1.4, { style: 'square', turn: Math.PI / 2 }); if (at) opening('glass', -2.35, 2.7, at - 1, 0.9, 1.4, { style: 'square', turn: -Math.PI / 2 }) }
  } else if (name === 'cambra-church') {
    const [left, right, nave, back] = parts, z = d / 2
    hall('white', [0, nave[1] - 1, 12, 24], 8.4, 2.8); hall('white', back, 6.8, 2.2)
    for (const tower of [left, right]) {
      steeple([tower[0], z - 2.05, 4.1, 4.1], [8.8], 14.2, 3)
      box('white', tower[0], -ground, z - 6, 3.9, 8.4 + ground, 4)
      for (const y of [1.2, 4.4, 9.7 - 2.3]) opening('glass', tower[0], y, z, 0.9, 1.1, { style: 'square' })
    }
    // The tiled front, with its stepped stone edge.
    const edge: [number, number][] = [[-4.9, 9.2], [-4.6, 10.4], [-3.4, 10.6], [-2.6, 11.6], [-1.7, 11.9], [-1.5, 13], [0, 13.7]], mirrored = [...edge, ...edge.slice(0, -1).reverse().map(([x, y]) => [-x, y] as [number, number])]
    front('tile', [[-4.9, -ground], ...mirrored, [4.9, -ground]], z - 0.7, 0.6)
    front('granite', [...mirrored.map(([x, y]) => [x * 1.02, y + 0.35] as [number, number]), ...mirrored.toReversed().map(([x, y]) => [x * 0.94, y - 0.15] as [number, number])], z - 0.75, 0.85)
    for (const x of [-4.8, 4.8]) box('granite', x, -ground, z - 0.35, 0.5, 9.2 + ground, 0.75)
    opening('wood', 0, 0, z - 0.1, 1.9, 3.3, { style: 'square', frame: 0.45 }); front('granite', [[-1.9, 3.8], [1.9, 3.8], [1.5, 4.4], [0, 5.2], [-1.5, 4.4]], z - 0.1, 0.35)
    opening('glass', 0, 6.2, z - 0.1, 1.1, 2.2, { frame: 0.35 }); for (const x of [-3.3, 3.3]) { opening('glass', x, 3.9, z - 0.1, 0.9, 1.2, { style: 'square' }); opening('dark', x * 0.75, 6.1, z - 0.1, 0.8, 1.9, { frame: 0.3 }) }
    cross(0, 13.9, z - 0.35, 1.5)
    for (const at of [z - 11, z - 16, z - 21]) for (const s of [1, -1]) opening('glass', s * 6, 4.8, at, 1, 1.7, { style: 'square', turn: s * Math.PI / 2 })
  } else if (name === 'carvalhal-church') {
    const z = d / 2, tower: Part = [-w / 2 + 1.7, z - 1.7, 3.4, 3.4]
    hall('white', [0, 0, w, d], 5.8, 2.6); steeple(tower, [5.8, 8], 11.2, 1.8)
    front('granite', [[-w / 2, 5.6], [-w / 2, 6.1], [0, 8.8], [w / 2, 6.1], [w / 2, 5.6], [0, 8.2]], z - 0.3, 0.5)
    opening('wood', 1.2, 0, z, 1.6, 2.9, { frame: 0.35 }); opening('glass', 1.2, 4.2, z, 1, 1.4); cross(0, 8.6, z - 0.1)
    for (const at of [-6, -1, 4]) for (const s of [1, -1]) opening('glass', s * w / 2, 2.9, at, 0.9, 1.4, { style: 'square', turn: s * Math.PI / 2 })
  } else if (name === 'solar') {
    const z = d / 2, h = w / 2
    hall('white', [0, 0, w, d], 5.4, 1.7)
    const edge: [number, number][] = [[-h, 5.4], [-h, 6.2], [-h * 0.72, 6.4], [-h * 0.6, 7.4], [-h * 0.3, 7.7], [-h * 0.24, 8.5], [0, 8.9]], mirrored = [...edge, ...edge.slice(0, -1).reverse().map(([x, y]) => [-x, y] as [number, number])]
    front('white', mirrored, z - 0.35, 0.4); front('granite', [...mirrored.map(([x, y]) => [x * 1.03, y + 0.28] as [number, number]), ...mirrored.toReversed().map(([x, y]) => [x * 0.92, y - 0.12] as [number, number])], z - 0.4, 0.55)
    for (const x of [-h + 0.2, h - 0.2]) { box('granite', x, -ground, z - 0.1, 0.5, 5.6 + ground, 0.5); pinnacle(x, 6.4, z - 0.1) }
    opening('green', 0, 0.2, z, 1.4, 2.8, { style: 'square', frame: 0.35 }); front('granite', [[-1.3, 3.3], [1.3, 3.3], [0, 4]], z, 0.25); opening('glass', 0, 4.5, z, 1, 1.4, { frame: 0.25 }); cross(0, 9, z - 0.1)
  } else if (name === 'cross') {
    for (const [i, size] of [1.8, 1.35, 0.95].entries()) box('granite', 0, i ? i * 0.28 : -ground, 0, size, i ? 0.28 : 0.28 + ground, size)
    box('granite', 0, 0.84, 0, 0.6, 0.7, 0.6); put('granite', new THREE.CylinderGeometry(0.14, 0.19, 3.4, 12).translate(0, 3.2, 0)); box('granite', 0, 4.85, 0, 0.5, 0.25, 0.5); cross(0, 5.1, 0, 0.8)
  } else if (name === 'cemetery') {
    box('sett', 0, -ground, 0, w, ground + 0.06, d)
    for (const [x, z, wide, deep] of parts) { box('white', x, 0, z, wide, 1.7, deep); box('granite', x, 1.7, z, wide + 0.15, 0.12, deep + 0.15) }
    box('dark', 0, 0, d / 2 + 0.03, 2.2, 2, 0.45)
    const rows = Math.round(w / 3.5), graves = Math.round(d / 1.8)
    for (let row = 0; row < rows; row++) for (let i = 0; i < graves; i++) {
      const x = (row - (rows - 1) / 2) * w / (rows + 0.6) + (row % 2 ? 0.4 : -0.4), z = (i - (graves - 1) / 2) * d / (graves + 2), some = (row * 7 + i * 5) % 11
      if (some === 3) continue
      if (some === 6 && !(i % 3)) { box('white', x, 0, z, 1.9, 2.5, 1.5); front('granite', [[x - 1.05, 2.5], [x + 1.05, 2.5], [x, 3.1]], z - 0.85, 1.7); continue }
      box(some % 3 ? 'white' : 'granite', x, 0, z, 2, 0.45, 0.85); box('white', x - 0.9, 0.45, z, 0.1, 0.8, 0.6)
      if (some % 2) { box('white', x - 0.9, 1.2, z, 0.08, 0.5, 0.08); box('white', x - 0.9, 1.45, z, 0.08, 0.08, 0.35) }
    }
  } else if (name === 'court') {
    // Green, with white lines, two goals and a fence of wire all round.
    box('green', 0, -ground, 0, w, ground + 0.08, d, { tint: 1.25 })
    const line = (x: number, z: number, wide: number, deep: number) => box('line', x, 0.08, z, wide, 0.02, deep), a = w / 2 - 1.5, b = d / 2 - 1.5
    for (const s of [1, -1]) {
      line(0, s * b, 2 * a, 0.12); line(s * a, 0, 0.12, 2 * b); line(s * (a - 6), 0, 0.12, 9); for (const t of [1, -1]) line(s * (a - 3), t * 4.5, 6, 0.12)
      for (const z of [-1.5, 1.5]) box('white', s * a, 0.08, z, 0.1, 2.1, 0.1)
      box('white', s * a, 2.1, 0, 0.1, 0.1, 3.1)
    }
    line(0, 0, 0.12, 2 * b); put('line', new THREE.RingGeometry(2.9, 3.02, 32).rotateX(-Math.PI / 2).translate(0, 0.1, 0))
    for (const [x, z, wide, deep] of parts) {
      const long = Math.max(wide, deep), posts = Math.round(long / 4), along = wide > deep
      for (let i = 0; i <= posts; i++) { const at = (i / posts - 0.5) * long; box('green', x + (along ? at : 0), 0, z + (along ? 0 : at), 0.08, 3, 0.08) }
      for (const y of [0.1, 0.8, 1.5, 2.2, 2.95]) box('green', x, y, z, along ? long : 0.04, 0.04, along ? 0.04 : long)
    }
  } else if (name === 'bandstand') {
    const x = w / 2 - 0.9, z = d / 2 - 0.9
    box('granite', 0, -ground, 0, w - 1.2, ground + 1, d - 1.2); box('plaster', 0, 1, 0, w - 1, 0.12, d - 1)
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) box('white', a * x, 1.1, b * z, 0.22, 2.7, 0.22)
    for (const s of [1, -1]) for (const y of [1.45, 1.95]) { box('dark', 0, y, s * z, 2 * x, 0.06, 0.06); box('dark', s * x, y, 0, 0.06, 0.06, 2 * z) }
    box('white', 0, 3.75, 0, w - 0.8, 0.25, d - 0.8); put('roof', new THREE.ConeGeometry(Math.SQRT1_2, 1.6, 4, 1).rotateY(Math.PI / 4).toNonIndexed().scale(w, 1, d).translate(0, 4.8, 0))
  } else if (name === 'shelter') {
    for (const [x, z, wide, deep] of parts) { box('plaster', x, -ground, z, wide, ground + 1.1, deep); box('glass', x, 1.1, z, Math.max(wide - 0.12, 0.08), 1.1, Math.max(deep - 0.12, 0.08)) }
    box('metal', 0, 2.2, 0.15, w + 0.2, 0.12, d + 0.5); box('wood', 0, 0.42, -d / 2 + 0.45, w - 0.5, 0.08, 0.4)
  } else if (name === 'dolmen') {
    // Leaning slabs in a ring, open to the front, under one big stone.
    for (let i = 0; i < 8; i++) {
      const turn = Math.PI * (0.22 + i / 7 * 1.56)
      put('granite', new THREE.CylinderGeometry(0.36, 0.62, 2.1 + ground + i * 5 % 3 * 0.12, 5, 1).toNonIndexed().scale(1, 1, 0.45).rotateX(-0.14).translate(0, (2.1 - ground) / 2, d * 0.36).rotateY(turn))
    }
    put('granite', new THREE.CylinderGeometry(w * 0.44, w * 0.5, 0.55, 7, 1).toNonIndexed().scale(1, 1, d / w).rotateZ(0.06).translate(0, 2.4, 0))
    for (const s of [1, -1]) box('granite', s * 0.75, -ground, d / 2 + 0.7, 0.35, ground + 1.1, 1.3)
  } else if (name === 'car') {
    const paint = (['white', 'metal', 'blue', 'dark', 'accent'] as const)[Math.floor(tone * 5)], side = (points: [number, number][], role: Role, wide: number) => put(role, new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y))), { depth: wide, bevelEnabled: false }).translate(0, 0, -wide / 2).rotateY(-Math.PI / 2))
    side([[-2.05, 0.3], [2.05, 0.3], [2.08, 0.75], [1.95, 0.85], [0.95, 0.98], [-1.9, 1], [-2.08, 0.8]], paint, 1.7); side([[0.98, 0.95], [0.25, 1.45], [-1.2, 1.45], [-1.85, 0.97]], 'glass', 1.46); side([[0.3, 1.42], [0.2, 1.49], [-1.2, 1.49], [-1.3, 1.42]], paint, 1.44)
    for (const x of [-0.78, 0.78]) for (const z of [-1.3, 1.3]) put('dark', new THREE.CylinderGeometry(0.31, 0.31, 0.2, 14).rotateZ(Math.PI / 2).translate(x, 0.31, z))
  } else {
    // The other chapels: one room, a door in the front and a little bell above it.
    const wall: Role = name === 'stone-chapel' ? 'granite' : 'white', z = d / 2, high = Math.min(3.6, 1.6 + w * 0.4), rise = w * 0.22
    hall(wall, [0, 0, w, d], high, rise)
    if (wall === 'white') for (const x of [-w / 2 + 0.15, w / 2 - 0.15]) box('granite', x, -ground, z - 0.12, 0.35, high + ground, 0.32)
    opening('wood', 0, 0, z, Math.min(1.3, w * 0.3), Math.min(2.4, high * 0.75), { frame: 0.22 })
    if (w > 4) { belfry(0, high + rise - 0.1, z - 0.4); for (const s of [1, -1]) opening('glass', s * w / 2, high * 0.5, 0, 0.6, 0.9, { style: 'square', turn: s * Math.PI / 2 }) } else cross(0, high + rise, z - 0.2, 0.7)
  }
}
