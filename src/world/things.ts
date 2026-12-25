import * as THREE from 'three'
import type { Role } from '../render/looks'
import { Kit, mix, Random, vec } from './kit'
import type { Loaded } from './map'
import { drawMark, type MarkName } from './marks'
import type { Along } from './roadside'

export type House = [x: number, z: number, high: number, low: number, length: number, depth: number, angle: number, /** 0 a metal hall, 1 tiles, 2 dark slates, or the name of a landmark. */ kind: 0 | 1 | 2 | MarkName,
  /** Known for the houses seen from the road, see tools/seen_houses.py and tools/survey.txt. */ storeys?: number, wall?: Role | 'mixed']

const PIECE = 200
/** How much longer and deeper the roof of a house is than its walls. */
export const EAVES = 0.7
/** Where the ground is this far below the floor, a house shows a lower storey, see tools/bake.py. */
const CELLAR = 2.1
/** Arms of a pylon: how far out they reach, and how high. */
const ARMS = [[4.5, 23], [5.5, 27], [4, 31]] as const
/** How far from the edge of the tarmac each stands, and half its thickness. The car runs into them there, see land.ts. */
export const BARRIER = { out: 0.75, half: 0.035 }, WALL = { out: 1.55, half: 0.2 }

/** A bar with a square section that follows a list of points. */
export function rail(points: THREE.Vector3[], width: number, height: number) {
  const position: number[] = [], index: number[] = [], side = vec(0, 0, 0)
  points.forEach((p, i) => {
    side.subVectors(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]).setY(0).normalize()
    const x = -side.z * width / 2, z = side.x * width / 2
    position.push(p.x + x, p.y, p.z + z, p.x + x, p.y + height, p.z + z, p.x - x, p.y + height, p.z - z, p.x - x, p.y, p.z - z)
    if (i) for (let k = 0; k < 4; k++) {
      const a = (i - 1) * 4 + k, b = (i - 1) * 4 + (k + 1) % 4
      index.push(a, b, a + 4, b, b + 4, a + 4)
    }
  })
  const last = position.length / 3 - 4
  index.push(0, 2, 1, 0, 3, 2, last, last + 1, last + 2, last, last + 2, last + 3)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  const flat = g.toNonIndexed()
  flat.computeVertexNormals()
  return flat
}

export function buildThings({ ways, where, squares, posts, vines, ground, turbines, pylons, shown }: Pick<Loaded, 'ways' | 'where' | 'squares' | 'posts' | 'vines' | 'ground' | 'turbines' | 'pylons' | 'shown'>, material: (role: Role | 'mixed') => THREE.Material) {
  const group = new THREE.Group(), kits = new Map<string, Kit>(), rnd = new Random(31)
  /** The kit for a part of the map, so that parts out of view are not drawn. */
  const kitAt = (x: number, z: number) => {
    const key = `${Math.floor(x / PIECE)},${Math.floor(z / PIECE)}`
    let kit = kits.get(key)
    if (!kit) kits.set(key, kit = new Kit())
    return kit
  }
  const wires = new Kit()
  const wire = (a: THREE.Vector3, b: THREE.Vector3) => {
    const sag = a.distanceTo(b) * 0.022, points = Array.from({ length: 9 }, (_, i) => a.clone().lerp(b, i / 8).add(vec(0, -4 * sag * (i / 8) * (1 - i / 8), 0)))
    wires.add('dark', rail(points, 0.025, 0.025))
  }
  const pole = (kit: Kit, p: THREE.Vector3, lampTo?: THREE.Vector3) => {
    kit.pole('wood', p.clone().add(vec(0, -1.5, 0)), p.clone().add(vec(0, 8, 0)), 0.15, 0.1, { tint: 0.9 })
    if (!lampTo) return
    const head = p.clone().add(vec(0, 7, 0)), out = lampTo.clone().sub(p).setY(0).normalize().multiplyScalar(1.5).add(head)
    kit.pole('metal', head, out, 0.04, 0.04)
    kit.box('metal', [0.5, 0.12, 0.24], [out.x, out.y, out.z], { turn: -Math.atan2(out.z - head.z, out.x - head.x) })
  }
  for (const { road, mouths, sides } of ways) {
  /** A point beside the road: metres out from the edge of the tarmac, and up from the surface. */
  const beside = (s: number, side: Along['side'], out: number, up: number) => {
    const p = road.beside(s, (road.at(s).width / 2 + out) * (side === 'left' ? 1 : -1))
    return vec(p.x, p.y + up, p.z)
  }
  const crossed = (s: number, side: Along['side']) => mouths.find(m => (m[2] === 1) === (side === 'left') && s > m[0] - 1 && s < m[1] + 1)
  /** Calls `draw` for each step of a stretch. */
  const along = (stretch: Along, step: number, draw: (a: number, b: number, side: Along['side'], kit: Kit) => void) => {
    const { from, to, side } = stretch, count = Math.max(1, Math.round((to - from) / step))
    for (let i = 0; i < count; i++) {
      const a = from + (to - from) * i / count, b = from + (to - from) * (i + 1) / count, p = road.at(a)
      if (shown(p.x, p.z)) draw(a, b, side, kitAt(p.x, p.z))
    }
  }
  const run = (a: number, b: number, side: Along['side'], out: number, up: number) => Array.from({ length: Math.ceil((b - a) / 2) + 1 }, (_, i, ) => beside(Math.min(a + i * 2, b), side, out, up))
  for (const barrier of sides.barriers) along(barrier, 20, (a, b, side, kit) => {
    kit.add('metal', rail(run(a, b, side, BARRIER.out, 0.45), 2 * BARRIER.half, 0.3), { id: 0.4 })
    for (let s = a; s < b; s += 4) { const p = beside(s, side, 0.83, 0.25); kit.box('metal', [0.1, 0.95, 0.1], [p.x, p.y, p.z], { tint: 0.85 }) }
  })
  for (const wall of sides.walls) along(wall, 12, (a, b, side, kit) => {
    kit.add(wall.role, rail(run(a, b, side, wall.out ?? WALL.out, -1), 2 * WALL.half, 1 + wall.height), { id: 0.6 })
    if (wall.role === 'plaster') kit.add('granite', rail(run(a, b, side, wall.out ?? WALL.out, wall.height), 0.5, 0.1))
  })
  for (const gutter of sides.gutters) along(gutter, 30, (a, b, side, kit) => kit.add('granite', rail(run(a, b, side, 0.35, -0.08), 0.55, 0.12), { id: 0.7, tint: 1.08 }))
  for (const hedge of sides.hedges) along(hedge, 1.1, (a, _, side, kit) => {
    const p = beside(a, side, 2.4, 0), g = new THREE.IcosahedronGeometry(1, 1).scale(rnd.between(0.8, 1), hedge.height * rnd.between(0.5, 0.58), 0.9)
    kit.add('bush', g.translate(p.x, ground(p.x, p.z) + hedge.height / 2, p.z), { id: 0.8, tint: rnd.between(0.93, 1.05) })
  })
  for (const { at, side } of sides.barns) {
    const p = beside(at, side, 5, 0), { dx, dz } = road.at(at), turn = Math.atan2(dx, dz)
    if (!shown(p.x, p.z)) continue
    p.setY(ground(p.x, p.z))
    const kit = kitAt(p.x, p.z), place = new THREE.Matrix4().makeRotationY(turn).setPosition(p), box = (role: Role, w: number, h: number, d: number, x: number, y: number, z: number) => kit.add(role, new THREE.BoxGeometry(w, h, d).translate(x, y, z).applyMatrix4(place))
    for (const x of [-0.6, 0.6]) for (const z of [-1.7, 0, 1.7]) box('granite', 0.25, 1.6, 0.25, x, 0.4, z)
    box('granite', 1.7, 0.12, 4.4, 0, 1.25, 0); box('wood', 1.4, 1.5, 4, 0, 2.05, 0)
    for (const x of [-1, 1]) kit.add('roof', new THREE.BoxGeometry(1.15, 0.1, 4.5).rotateZ(-x * 0.45).translate(x * 0.48, 3, 0).applyMatrix4(place))
  }
  for (const { at: near, side, kind } of sides.signs ?? []) {
    const at = (crossed(near, side)?.[1] ?? near - 1) + 1, p = beside(at, side, 1.4, 0), { dx, dz } = road.at(at), kit = kitAt(p.x, p.z), face = new THREE.Matrix4().makeRotationY(Math.atan2(-dx, -dz)).setPosition(p)
    // Where its road ends, the edge can be in the middle of the next one.
    if (!shown(p.x, p.z) || where.covered(p.x, p.z, 0.3)) continue
    kit.pole('metal', p.clone().add(vec(0, -0.5, 0)), p.clone().add(vec(0, 2.6, 0)), 0.035, 0.035)
    // Each face is a plate with a smaller one in front of it.
    const plate = (role: Role, sides: number, r: number, z: number, turn = 0) => kit.add(role, new THREE.CylinderGeometry(r, r, 0.03, sides).rotateY(turn).rotateX(Math.PI / 2).translate(0, 2.4, z).applyMatrix4(face))
    const board = (role: Role, w: number, h: number, y: number, z: number) => kit.add(role, new THREE.BoxGeometry(w, h, 0.03).translate(0, y, z).applyMatrix4(face))
    if (kind === 'stop') { plate('plaster', 8, 0.42, 0.03, Math.PI / 8); plate('accent', 8, 0.38, 0.05, Math.PI / 8) }
    else if (kind === 'warn') { plate('accent', 3, 0.48, 0.03, Math.PI); plate('line', 3, 0.33, 0.05, Math.PI) }
    else if (kind === 'round') { plate('accent', 24, 0.34, 0.03); plate('line', 24, 0.26, 0.05) }
    else if (kind === 'bus') { board('blue', 0.45, 0.6, 2.35, 0.03); board('line', 0.3, 0.3, 2.38, 0.05) }
    else { board('line', 1.7, 0.45, 2.45, 0.03); board('line', 1.7, 0.45, 1.95, 0.03) }
  }
  }

  vines.forEach(({ x, y, z }, i) => {
    const kit = kitAt(x, z), high = rnd.between(0.85, 1.35)
    if (i % 2 === 0) kit.box('wood', [0.08, high + 0.8, 0.08], [x, y + (high + 0.8) / 2 - 0.3, z])
    kit.add('vine', new THREE.IcosahedronGeometry(1, 1).scale(rnd.between(0.6, 0.85), rnd.between(0.4, 0.65), rnd.between(0.4, 0.55)).translate(x, y + high, z), { tint: rnd.between(0.85, 1.1) })
  })
  for (const row of posts) row.forEach(({ x, y, z, lamp }, i) => {
    const p = vec(x, y, z), before = row[i - 1]
    pole(kitAt(x, z), p, lamp && vec(lamp.x, 0, lamp.z))
    if (before && Math.hypot(before.x - x, before.z - z) < 80) wire(vec(before.x, before.y + 7.8, before.z), vec(x, y + 7.8, z))
  })
  /** A line beside another one, seen from above, and some metres higher. */
  const shift = (points: readonly (readonly [x: number, z: number, y: number, ...rest: number[]])[], out: number, up: number) => points.map(([x, z, y], i) => {
    const a = points[Math.max(i - 1, 0)], b = points[Math.min(i + 1, points.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return vec(x + (b[1] - a[1]) / l * out, y + up, z - (b[0] - a[0]) / l * out)
  })
  for (const { houses, bridges, motorway, decks } of squares) {
  for (const { width, points } of motorway) for (const side of [1, -1]) {
    const line = shift(points, side * (width / 2 + 0.5), 0.45), kit = kitAt(line[0].x, line[0].z)
    kit.add('metal', rail(line, 0.07, 0.3), { id: 0.4 })
    for (const p of line) kit.box('metal', [0.1, 0.8, 0.1], [p.x, p.y - 0.15, p.z], { tint: 0.85 })
  }
  for (const { half, points } of decks) {
    const kit = kitAt(points[0][0], points[0][1])
    kit.add('plaster', rail(shift(points, 0, -1.4), 2 * half, 1.3), { id: 0.6 })
    for (const side of [1, -1]) { kit.add('plaster', rail(shift(points, side * half, -1.5), 0.3, 2), { id: 0.65 }); kit.add('metal', rail(shift(points, side * half, 1), 0.06, 0.08)) }
    // Pillars under it, where there is room.
    const long = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0), rows = Math.max(1, Math.round(long / 22) - 1)
    for (let row = 1; row <= rows; row++) {
      const [x, z, y] = points[Math.round(row / (rows + 1) * (points.length - 1))], foot = ground(x, z)
      if (y - foot > 4 && !where.covered(x, z, half / 2 + 1)) for (const [p] of [half * 0.6, -half * 0.6].map(out => shift([points[Math.max(Math.round(row / (rows + 1) * (points.length - 1)) - 1, 0)], points[Math.round(row / (rows + 1) * (points.length - 1))]], out, 0).slice(1))) kit.pole('plaster', vec(p.x, ground(p.x, p.z) - 1, p.z), vec(p.x, y - 1.3, p.z), 0.5, 0.5, { id: 0.6 })
    }
  }
  for (const { x, z, y, dx, dz, half, span, water, rail: role, rails = [], walls } of bridges) {
    // Thick stones with an arch on each side of the road, and what stands on top.
    const kit = kitAt(x, z), turn = Math.atan2(dx, dz), high = y - 0.1 - water + 1
    for (const side of walls) {
      const face = new THREE.Matrix4().makeRotationY(turn).setPosition(x + dz * side * half, water - 1, z - dx * side * half)
      kit.add('granite', new THREE.BoxGeometry(1.6, high, span + 10).translate(side * 0.55, high / 2, 0).applyMatrix4(face))
      const r = Math.min(span / 2, high - 1.3), arches = Math.max(1, Math.round(span / (2 * r + 1)))
      if (r > 0.4) for (let i = 0; i < arches; i++) for (const [role, more, out] of [['stone', 0.35, 1.38], ['dark', 0, 1.41]] as const) kit.add(role === 'dark' ? 'dark' : 'granite', new THREE.CylinderGeometry(r + more, r + more, 0.06, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(side * out, 1, (i - (arches - 1) / 2) * (2 * r + 1)).applyMatrix4(face), { tint: role === 'dark' ? 1 : 1.12 })
    }
    if (role) for (const line of rails) {
      const at = (up: number) => line.map(([x, z, y]) => vec(x, y + up, z))
      if (role === 'granite' || role === 'plaster') { kit.add(role, rail(at(-0.15), 0.4, 0.95), { id: 0.3 }); continue }
      kit.add('plaster', rail(at(-0.25), 0.5, 0.4), { id: 0.3 })
      // Blue ones have upright bars close together, the others three long ones.
      for (const up of role === 'blue' ? [0.3, 1.05] : [0.4, 0.7, 1.05]) kit.add(role, rail(at(up), 0.07, 0.07), { id: 0.35 })
      for (const p of line) kit.box(role, [0.08, 1, 0.08], [p[0], p[2] + 0.6, p[1]])
      if (role === 'blue') line.slice(1).forEach(([x, z, y], i) => { for (let k = 1; k < 9; k++) kit.box(role, [0.03, 0.8, 0.03], [line[i][0] + (x - line[i][0]) * k / 9, line[i][2] + (y - line[i][2]) * k / 9 + 0.7, line[i][1] + (z - line[i][1]) * k / 9]) })
    }
  }
  houses.forEach(([x, z, high, low, length, depth, angle, kind, storeys, seen]) => {
    if (typeof kind === 'string') {
      const place = new THREE.Matrix4().makeRotationY(angle).setPosition(x, high, z)
      if (kind === 'car') {  // leans with the ground under its wheels
        const at = (u: number, v: number) => { const p = vec(u, 0, v).applyMatrix4(place); return p.setY(ground(p.x, p.z)) }
        const [a, b, c, d] = [at(0.8, 1.3), at(-0.8, 1.3), at(0.8, -1.3), at(-0.8, -1.3)], ahead = a.clone().add(b).sub(c).sub(d).normalize(), up = ahead.clone().cross(a.clone().add(c).sub(b).sub(d)).normalize()
        place.makeBasis(up.clone().cross(ahead), up, ahead).setPosition(a.add(b).add(c).add(d).multiplyScalar(0.25))
      }
      return drawMark(kind, length, depth, high - low + (kind === 'car' ? 0 : 0.6), rnd.next(), (role, shape, look) => kitAt(x, z).add(role, shape.applyMatrix4(place), look))
    }
    const kit = kitAt(x, z), tall = storeys ? storeys * 2.7 + 0.4 : !kind ? length * depth > 60 ? 5 : 2.6 : length * depth > 85 && rnd.next() < (high - low > CELLAR ? 0.25 : 0.6) ? 5.6 : length * depth < 45 ? 2.4 : 3.1, stone = rnd.next() < (kind === 1 && length * depth < 90 ? 0.35 : 0.1)
    const face = new THREE.Matrix4().makeRotationY(angle).setPosition(x, high, z), id = rnd.next(), shade = rnd.next(), wall: Role = seen === 'mixed' ? 'plaster' : seen ?? (stone ? 'granite' : shade < 0.45 ? 'white' : shade < 0.88 ? 'plaster' : shade < 0.95 ? 'peach' : 'lime'), tint = rnd.between(0.9, 1.03)
    const add = (role: Role, g: THREE.BufferGeometry, look = {}) => kit.add(role, g.applyMatrix4(face), look)
    const base = high - low + 0.6, rise = Math.min(2.4, depth * 0.24), w = length - EAVES, d = depth - EAVES
    add(wall, new THREE.BoxGeometry(w, tall + base, d).translate(0, (tall - base) / 2, 0), { id, tint })
    /** The ground just outside a wall is so low that the storey under the house shows. */
    const opens = (u: number, v: number) => { const p = vec(u, 0, v).applyMatrix4(face); return high - ground(p.x, p.z) > CELLAR }
    const front = [1, -1].map(side => opens(0, side * (d / 2 + 1))), end = [1, -1].map(side => opens(side * (w / 2 + 1), 0))
    if (kind && [...front, ...end].some(Boolean) && wall !== 'granite' && rnd.next() < 0.6) add('granite', new THREE.BoxGeometry(w + 0.1, base, d + 0.1).translate(0, -base / 2, 0), { id: id + 0.3 })
    if (seen === 'mixed') add('granite', new THREE.BoxGeometry(w + 0.12, 2.8 + base, d + 0.12).translate(0, (2.8 - base) / 2, 0), { id: id + 0.3 })
    const cover: Role = kind === 2 ? 'slate' : kind ? 'roof' : 'metal', faded = { tint: rnd.between(0.76, 1.06) }
    if (kind && length < depth * 1.7 && rnd.next() < 0.45) {
      // A roof that slopes to all four sides.
      const a = length / 2, b = depth / 2, ridge = Math.max(a - b, 0.05), y = tall + 0.05, top = tall + rise + 0.1
      const faces = [[-a, y, b, a, y, b, ridge, top, 0, -a, y, b, ridge, top, 0, -ridge, top, 0], [a, y, -b, -a, y, -b, -ridge, top, 0, a, y, -b, -ridge, top, 0, ridge, top, 0], [a, y, b, a, y, -b, ridge, top, 0], [-a, y, -b, -a, y, b, -ridge, top, 0]]
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(), 3))
      g.computeVertexNormals(); add(cover, g, faded); add(cover, new THREE.BoxGeometry(length, 0.14, depth).translate(0, tall, 0), faded)
    } else {
      const gable = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise * (d / depth))])
      add(wall, new THREE.ExtrudeGeometry(gable, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2).translate(0, tall, 0), { id, tint })
      const slope = Math.hypot(depth / 2, rise) + 0.12
      for (const side of [1, -1]) add(cover, new THREE.BoxGeometry(length, 0.16, slope).rotateX(side * Math.atan2(rise, depth / 2)).translate(0, tall + rise / 2 + 0.06, side * depth / 4), faded)
      if (kind === 1 && length > 9 && rnd.next() < 0.12) add('blue', new THREE.BoxGeometry(4, 0.08, 1.7).rotateX(Math.atan2(rise, depth / 2)).translate(-length * 0.15, tall + rise / 2 + 0.2, depth / 4))
    }
    // A balcony upstairs, and on some houses stone steps up to it, where they are clear of the roads.
    if (kind && tall > 5 && w > 7 && rnd.next() < 0.6) {
      const wide = w * rnd.between(0.4, 0.8), at = rnd.between(-1, 1) * (w - wide) / 2, out = d / 2 + 0.55, bars: Role = rnd.next() < 0.5 ? 'white' : 'metal'
      add('plaster', new THREE.BoxGeometry(wide, 0.18, 1.1).translate(at, 2.68, out)); add(bars, new THREE.BoxGeometry(wide, 0.07, 0.07).translate(at, 3.7, out + 0.5))
      for (let x = -wide / 2; x <= wide / 2 + 0.01; x += wide / Math.round(wide / 0.45)) add(bars, new THREE.BoxGeometry(0.05, 0.95, 0.05).translate(at + x, 3.22, out + 0.5))
      for (const end of [1, -1]) add(bars, new THREE.BoxGeometry(0.06, 0.95, 1.1).translate(at + end * wide / 2, 3.22, out))
      add('wood', new THREE.BoxGeometry(1, 2, 0.15).translate(at, 3.75, d / 2))
      const foot = at + wide / 2 + 3.4, clear = [foot, foot - 3].every(u => { const p = vec(u, 0, out + 0.6).applyMatrix4(face); return !where.covered(p.x, p.z, 1) })
      if (rnd.next() < 0.6 && clear) for (let i = 0; i < 12; i++) add('granite', new THREE.BoxGeometry(0.3, 2.7 * (1 - i / 12) + base, 1).translate(at + wide / 2 + (i + 0.5) * 0.29, (2.7 * (1 - i / 12) - base) / 2, out))
    }
    if (w > 4) for (let floor = -1; floor * 2.7 + 2.3 < tall; floor++) for (const [k, side] of [1, -1].entries()) {
      const windows = Math.max(1, Math.floor(w / 2.9))
      if (floor >= 0 || front[k]) for (let i = 0; i < windows; i++) {
        const u = (i + 0.5) / windows * w - w / 2, door = i === Math.floor(windows / 2) && (floor ? floor < 0 : side === 1), hh = door ? 2 : 1.15, y = door ? floor * 2.7 + 1 : floor * 2.7 + 1.55
        add('line', new THREE.BoxGeometry(1.25, hh + 0.25, 0.08).translate(u, y, side * d / 2))
        add(door ? 'wood' : rnd.next() < 0.4 ? 'green' : 'glass', new THREE.BoxGeometry(1, hh, 0.14).translate(u, y, side * d / 2))
      }
      const ends = d > 6 && (floor >= 0 || end[k]) ? Math.floor(d / 4) : 0
      for (let i = 0; i < ends; i++) {
        const u = (i + 0.5) / ends * d - d / 2, y = floor * 2.7 + 1.55
        add('line', new THREE.BoxGeometry(0.08, 1.4, 1.25).translate(side * w / 2, y, u))
        add('glass', new THREE.BoxGeometry(0.14, 1.15, 1).translate(side * w / 2, y, u))
      }
    }
    if (kind && w > 4 && rnd.next() < 0.6) add('plaster', new THREE.BoxGeometry(0.6, 1.5, 0.6).translate(length * 0.25, tall + rise, depth * 0.12))
  })
  }

  for (const row of pylons) row.forEach(([x, z, y], i) => {
    const [a, b] = [row[Math.max(i - 1, 0)], row[Math.min(i + 1, row.length - 1)]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[1] - a[1]) / l, v = -(b[0] - a[0]) / l, kit = kitAt(x, z), high = 34
    const at = (across: number, along: number, up: number) => vec(x + u * across - v * along, y + up, z + v * across + u * along)
    // Four legs that lean together, crossed bars, and three arms.
    for (const s of [1, -1]) for (const t of [1, -1]) {
      kit.pole('metal', at(s * 3, t * 3, -1), at(s * 0.7, t * 0.7, high * 0.65), 0.14, 0.1, { tint: 0.8 }); kit.pole('metal', at(s * 0.7, t * 0.7, high * 0.65), at(0, 0, high), 0.1, 0.05, { tint: 0.8 })
      for (let k = 0; k < 5; k++) { const p = k / 5, q = (k + 1) / 5, r = (k: number) => 3 - 2.3 * k, w = [p, q].map(k => k * high * 0.65); kit.pole('metal', at(s * r(p), t * r(p), w[0]), at(-s * r(q), t * r(q), w[1]), 0.05, 0.05, { tint: 0.8 }); kit.pole('metal', at(s * r(p), t * r(p), w[0]), at(s * r(q), -t * r(q), w[1]), 0.05, 0.05, { tint: 0.8 }) }
    }
    ARMS.forEach(([out, up]) => { kit.pole('metal', at(-out, 0, up), at(out, 0, up), 0.09, 0.09, { tint: 0.8 }) })
    const next = row[i + 1]
    if (next) for (const [out, up] of ARMS) for (const s of [1, -1]) {
      const [c, d] = [b, row[Math.min(i + 2, row.length - 1)]], from = at(s * out, 0, up - 1.5), m = Math.hypot(d[0] - x, d[1] - z) || 1
      wire(from, vec(c[0] + (d[1] - z) / m * s * out, c[2] + up - 1.5, c[1] - (d[0] - x) / m * s * out))
    }
  })
  for (const [x, z, y] of turbines) {
    const kit = kitAt(x, z), hub = vec(x, y + 78, z), turn = rnd.next() * 2
    kit.pole('line', vec(x, y - 5, z), hub, 2, 1.2, { id: 0.9 })
    for (let i = 0; i < 3; i++) {
      const a = turn + i * 2.0944
      kit.pole('line', hub, hub.clone().add(vec(cos30(a), Math.cos(a) * 40, Math.sin(a) * 14)), 1.3, 0.3, { id: 0.9 })
    }
  }

  for (const parts of [...kits.values()].map(kit => kit.merge())) if (parts.length) group.add(new THREE.Mesh(mix(parts), material('mixed')))
  const thin = wires.build(material)
  thin.traverse(o => o.layers.set(1)) // no shadow, see View
  group.add(thin)
  return group
}

/** The blades turn in a plane that faces the prevailing wind. */
const cos30 = (a: number) => Math.sin(a) * 37
