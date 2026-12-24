import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { COLOURS, LEAVES, type Role } from '../render/looks'

export class Random {
  private seed: number
  constructor(seed: number) { this.seed = seed }
  next = () => (this.seed = (this.seed * 16807) % 2147483647) / 2147483647
  between = (a: number, b: number) => a + (b - a) * this.next()
}

type Vec = [x: number, y: number, z: number]
interface Look { tint?: number; id?: number; /** Turn about the upright axis. */ turn?: number }

let nextId = 0

/** The shape of a tapered pole between two points. */
export function stick(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), 7, 1, true)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
}

/** Collects shapes by role and merges them, so a stretch of road is a few draw calls. */
export class Kit {
  private parts = new Map<Role, THREE.BufferGeometry[]>()

  /** Adds a shape already in place. `tint` scales its colour, and shapes with different ids get a line between them. */
  add(role: Role, source: THREE.BufferGeometry, { tint = 1, id = (nextId = (nextId + 0.137) % 1) }: Look = {}) {
    const g = source.index ? source.toNonIndexed() : source
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'to' && name !== 'bend') g.deleteAttribute(name)
    const info = new Float32Array(g.attributes.position.count * 2)
    for (let i = 0; i < info.length; i += 2) info.set([tint, id], i)
    g.setAttribute('info', new THREE.BufferAttribute(info, 2))
    this.parts.set(role, [...(this.parts.get(role) ?? []), g])
    return this
  }

  /** A box centred on a point. */
  box(role: Role, [w, h, d]: Vec, [x, y, z]: Vec, look: Look = {}) {
    return this.add(role, new THREE.BoxGeometry(w, h, d).rotateY(look.turn ?? 0).translate(x, y, z), look)
  }

  /** A tapered pole between two points. */
  pole(role: Role, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, look?: Look) {
    return this.add(role, stick(a, b, r0, r1), look)
  }

  /** One geometry for each role. */
  merge() { return [...this.parts].map(([role, list]) => [role, mergeGeometries(list)] as const) }

  build(material: (role: Role) => THREE.Material) {
    const group = new THREE.Group()
    for (const [role, geometry] of this.merge()) group.add(new THREE.Mesh(geometry, material(role)))
    return group
  }
}

/** One geometry out of several roles, for material('mixed'). */
export function mix(parts: (readonly [Role, THREE.BufferGeometry])[]) {
  return mergeGeometries(parts.map(([role, g]) => {
    const count = g.attributes.position.count, { r, g: green, b } = new THREE.Color(COLOURS[role]), leaf = LEAVES.includes(role) ? 1 : 0, stone = role === 'granite' ? 1 : 0
    g.setAttribute('paint', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [r, green, b]).flat(), 3))
    return g.setAttribute('sort', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [leaf, stone]).flat(), 2))
  }))
}

export const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
