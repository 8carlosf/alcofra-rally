import * as THREE from 'three'
import type { Role } from '../render/looks'
import type { Road } from '../road'
import { Kit, Random, vec } from './kit'
import { BARRIERS, GUTTERS, HEDGES, POLES, SIGNS, VINES, WALLS, type Along } from './roadside'
import type { Mouth } from './tarmac'

export interface Things {
  mouths: Mouth[]
  houses: [x: number, z: number, high: number, low: number, length: number, depth: number, angle: number, /** 0 a metal hall, 1 tiles, 2 dark slates. */ kind: 0 | 1 | 2,
    /** Known for the houses seen from the road, see tools/seen_houses.py. */ storeys?: number, wall?: Role | 'mixed'][]
  lines: [x: number, z: number, y: number][][]
  turbines: [x: number, z: number, y: number][]
}

const PIECE = 200
/** How much longer and deeper the roof of a house is than its walls. */
export const EAVES = 0.7
/** How far from the edge of the tarmac each stands, and half its thickness. The car runs into them there, see land.ts. */
export const BARRIER = { out: 0.75, half: 0.035 }, WALL = { out: 1.55, half: 0.2 }

/** The parts of a stretch that are left when the mouths of side roads are kept open. */
export function open<T extends Along>(stretch: T, mouths: Mouth[]): T[] {
  const { from, to, side } = stretch, gap = mouths.find(m => (m[2] === 1) === (side === 'left') && m[0] - 1 < to && m[1] + 1 > from)
  if (!gap) return [stretch]
  return [...(gap[0] - 1 > from ? open({ ...stretch, to: gap[0] - 1 }, mouths) : []), ...(gap[1] + 1 < to ? open({ ...stretch, from: gap[1] + 1 }, mouths) : [])]
}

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

export function buildThings(road: Road, { mouths, houses, lines, turbines }: Things, material: (role: Role) => THREE.Material) {
  const group = new THREE.Group(), kits = new Map<string, Kit>(), rnd = new Random(31)
  /** The kit for a part of the map, so that parts out of view are not drawn. */
  const kitAt = (x: number, z: number) => {
    const key = `${Math.floor(x / PIECE)},${Math.floor(z / PIECE)}`
    let kit = kits.get(key)
    if (!kit) kits.set(key, kit = new Kit())
    return kit
  }
  /** A point beside the road: metres out from the edge of the tarmac, and up from the surface. */
  const beside = (s: number, side: Along['side'], out: number, up: number) => {
    const p = road.beside(s, (road.at(s).width / 2 + out) * (side === 'left' ? 1 : -1))
    return vec(p.x, p.y + up, p.z)
  }
  const crossed = (s: number, side: Along['side']) => mouths.find(m => (m[2] === 1) === (side === 'left') && s > m[0] - 1 && s < m[1] + 1)
  /** Calls `draw` for each step of a stretch, leaving the mouths of side roads open. */
  const along = (stretch: Along, step: number, draw: (a: number, b: number, side: Along['side'], kit: Kit) => void) => open(stretch, mouths).forEach(({ from, to, side }) => {
    const count = Math.max(1, Math.round((to - from) / step))
    for (let i = 0; i < count; i++) {
      const a = from + (to - from) * i / count, b = from + (to - from) * (i + 1) / count, p = road.at(a)
      draw(a, b, side, kitAt(p.x, p.z))
    }
  })
  const run = (a: number, b: number, side: Along['side'], out: number, up: number) => Array.from({ length: Math.ceil((b - a) / 2) + 1 }, (_, i, ) => beside(Math.min(a + i * 2, b), side, out, up))
  const wires = new Kit()
  const wire = (a: THREE.Vector3, b: THREE.Vector3) => {
    const sag = a.distanceTo(b) * 0.022, points = Array.from({ length: 9 }, (_, i) => a.clone().lerp(b, i / 8).add(vec(0, -4 * sag * (i / 8) * (1 - i / 8), 0)))
    wires.add('dark', rail(points, 0.025, 0.025))
  }

  for (const barrier of BARRIERS) along(barrier, 20, (a, b, side, kit) => {
    kit.add('metal', rail(run(a, b, side, BARRIER.out, 0.45), 2 * BARRIER.half, 0.3), { id: 0.4 })
    for (let s = a; s < b; s += 4) { const p = beside(s, side, 0.83, 0.25); kit.box('metal', [0.1, 0.95, 0.1], [p.x, p.y, p.z], { tint: 0.85 }) }
  })
  for (const wall of WALLS) along(wall, 12, (a, b, side, kit) => {
    kit.add(wall.role, rail(run(a, b, side, WALL.out, -1), 2 * WALL.half, 1 + wall.height), { id: 0.6 })
    if (wall.role === 'plaster') kit.add('granite', rail(run(a, b, side, WALL.out, wall.height), 0.5, 0.1))
  })
  for (const gutter of GUTTERS) along(gutter, 30, (a, b, side, kit) => kit.add('granite', rail(run(a, b, side, 0.35, -0.08), 0.55, 0.12), { id: 0.7, tint: 1.08 }))
  for (const hedge of HEDGES) along(hedge, 1.1, (a, _, side, kit) => {
    const p = beside(a, side, 2.4, 0), g = new THREE.IcosahedronGeometry(1, 1).scale(rnd.between(0.8, 1), hedge.height * rnd.between(0.5, 0.58), 0.9)
    kit.add('bush', g.translate(p.x, p.y + hedge.height / 2, p.z), { id: 0.8, tint: rnd.between(0.93, 1.05) })
  })
  for (const field of VINES) for (let row = 0; row < field.rows; row++) along(field, 2.2, (a, _, side, kit) => {
    const p = beside(a, side, 4 + row * 2.4, -0.9)
    kit.box('wood', [0.08, 2.6, 0.08], [p.x, p.y + 0.6, p.z])
    for (let i = 0; i < 2; i++) {
      const q = beside(a + i * 1.1, side, 4 + row * 2.4, -0.9), g = new THREE.IcosahedronGeometry(1, 1).scale(0.75, rnd.between(0.5, 0.65), 0.45)
      kit.add('vine', g.translate(q.x, q.y + 1.25, q.z), { tint: rnd.between(0.9, 1.08) })
    }
  })

  const pole = (kit: Kit, p: THREE.Vector3, lampTo?: THREE.Vector3) => {
    kit.pole('wood', p.clone().add(vec(0, -1.5, 0)), p.clone().add(vec(0, 8, 0)), 0.15, 0.1, { tint: 0.9 })
    if (!lampTo) return
    const head = p.clone().add(vec(0, 7, 0)), out = lampTo.clone().sub(p).setY(0).normalize().multiplyScalar(1.5).add(head)
    kit.pole('metal', head, out, 0.04, 0.04)
    kit.box('metal', [0.5, 0.12, 0.24], [out.x, out.y, out.z], { turn: -Math.atan2(out.z - head.z, out.x - head.x) })
  }
  for (const line of POLES) {
    let before: THREE.Vector3 | null = null, i = 0
    along(line, 42, (a, _, side, kit) => {
      const p = beside(a, side, 2.1, 0), top = p.clone().add(vec(0, 7.8, 0)), middle = road.at(a)
      pole(kit, p, line.lamps && i++ % 2 === 0 ? vec(middle.x, 0, middle.z) : undefined)
      if (before) wire(before, top)
      before = top
    })
  }
  for (const line of lines) line.forEach(([x, z, y], i) => {
    const kit = kitAt(x, z), before = line[i - 1], [a] = [vec(x, y, z)]
    pole(kit, a)
    if (before) wire(vec(before[0], before[2] + 7.8, before[1]), vec(x, y + 7.8, z))
  })

  for (const { at: near, side, kind } of SIGNS) {
    const at = (crossed(near, side)?.[1] ?? near - 1) + 1, p = beside(at, side, 1.4, 0), { dx, dz } = road.at(at), kit = kitAt(p.x, p.z), face = new THREE.Matrix4().makeRotationY(Math.atan2(-dx, -dz)).setPosition(p)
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

  houses.forEach(([x, z, high, low, length, depth, angle, kind, storeys, seen]) => {
    const kit = kitAt(x, z), tall = storeys ? storeys * 2.7 + 0.4 : !kind ? 5 : length * depth > 85 && rnd.next() < 0.6 ? 5.6 : length * depth < 45 ? 2.4 : 3.1, stone = rnd.next() < (kind === 1 && length * depth < 90 ? 0.35 : 0.1)
    const face = new THREE.Matrix4().makeRotationY(angle).setPosition(x, high, z), id = rnd.next(), wall: Role = seen === 'mixed' ? 'plaster' : seen ?? (stone ? 'granite' : 'plaster'), tint = rnd.between(0.9, 1.03)
    const add = (role: Role, g: THREE.BufferGeometry, look = {}) => kit.add(role, g.applyMatrix4(face), look)
    const base = high - low + 0.6, rise = Math.min(2.4, depth * 0.24), w = length - EAVES, d = depth - EAVES
    add(wall, new THREE.BoxGeometry(w, tall + base, d).translate(0, (tall - base) / 2, 0), { id, tint })
    if (seen === 'mixed') add('granite', new THREE.BoxGeometry(w + 0.12, 2.8 + base, d + 0.12).translate(0, (2.8 - base) / 2, 0), { id: id + 0.3 })
    const gable = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise * (d / depth))])
    add(wall, new THREE.ExtrudeGeometry(gable, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2).translate(0, tall, 0), { id, tint })
    const slope = Math.hypot(depth / 2, rise) + 0.12
    for (const side of [1, -1]) add(kind === 2 ? 'slate' : kind ? 'roof' : 'metal', new THREE.BoxGeometry(length, 0.16, slope).rotateX(side * Math.atan2(rise, depth / 2)).translate(0, tall + rise / 2 + 0.06, side * depth / 4), { tint: rnd.between(0.88, 1.06) })
    if (w > 4) for (let floor = 0; floor * 2.7 + 2.3 < tall; floor++) for (const side of [1, -1]) {
      const windows = Math.max(1, Math.floor(w / 2.9))
      for (let i = 0; i < windows; i++) {
        const u = (i + 0.5) / windows * w - w / 2, door = !floor && i === Math.floor(windows / 2) && side === 1, hh = door ? 2 : 1.15, y = door ? 1 : floor * 2.7 + 1.55
        add('line', new THREE.BoxGeometry(1.25, hh + 0.25, 0.08).translate(u, y, side * d / 2))
        add(door ? 'wood' : rnd.next() < 0.4 ? 'green' : 'glass', new THREE.BoxGeometry(1, hh, 0.14).translate(u, y, side * d / 2))
      }
      const ends = d > 6 ? Math.floor(d / 4) : 0
      for (let i = 0; i < ends; i++) {
        const u = (i + 0.5) / ends * d - d / 2, y = floor * 2.7 + 1.55
        add('line', new THREE.BoxGeometry(0.08, 1.4, 1.25).translate(side * w / 2, y, u))
        add('glass', new THREE.BoxGeometry(0.14, 1.15, 1).translate(side * w / 2, y, u))
      }
    }
    if (kind && w > 4 && rnd.next() < 0.6) add('plaster', new THREE.BoxGeometry(0.6, 1.5, 0.6).translate(length * 0.25, tall + rise, depth * 0.12))
  })

  for (const [x, z, y] of turbines) {
    const kit = kitAt(x, z), hub = vec(x, y + 78, z), turn = rnd.next() * 2
    kit.pole('line', vec(x, y - 5, z), hub, 2, 1.2, { id: 0.9 })
    for (let i = 0; i < 3; i++) {
      const a = turn + i * 2.0944
      kit.pole('line', hub, hub.clone().add(vec(cos30(a), Math.cos(a) * 40, Math.sin(a) * 14)), 1.3, 0.3, { id: 0.9 })
    }
  }

  for (const kit of kits.values()) group.add(kit.build(material))
  const thin = wires.build(material)
  thin.traverse(o => o.layers.set(1)) // no shadow, see View
  group.add(thin)
  return group
}

/** The blades turn in a plane that faces the prevailing wind. */
const cos30 = (a: number) => Math.sin(a) * 37
