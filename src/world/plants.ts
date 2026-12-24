import * as THREE from 'three'
import type { Role } from '../render/looks'
import { Kit, Random, stick, vec } from './kit'

const { sin, cos } = Math

/** What a point does as the camera moves away: change into the next level of detail, close by (LEAF) or far off (FAR), or shrink to nothing (SMALL). The distances are in render/shaders.ts. */
const LEAF = 2, FAR = 3, SMALL = 4
type Point = [x: number, y: number, z: number]

/** Tells each point of a shape where it ends up. */
function changes(g: THREE.BufferGeometry, how: number, target: (x: number, y: number, z: number, i: number) => Point) {
  const p = g.attributes.position, to: number[] = []
  for (let i = 0; i < p.count; i++) to.push(...target(p.getX(i), p.getY(i), p.getZ(i), i), how)
  return g.setAttribute('to', new THREE.Float32BufferAttribute(to, 4))
}

/** A lumpy ball with soft light. `lumps` picks where the lumps are. */
function blob(lumps: number, x: number, y: number, z: number, r: number, squash: number, detail: number) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, normal: number[] = [], v = vec(0, 0, 0)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    const k = r * (1 + 0.13 * (sin(v.x * 3.7 + lumps) * cos(v.y * 4.6 + lumps * 2) + 0.6 * sin(v.z * 6.8 + v.x * 4 + lumps * 3)))
    p.setXYZ(i, x + v.x * k, y + v.y * k * squash, z + v.z * k)
    normal.push(v.x, v.y / squash, v.z)
  }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.normalizeNormals()
  return g
}

/** How round the clumps of a tree are close by and further off. */
const FINE = 2, COARSE = 1
const ball = (detail: number) => { const p = new THREE.IcosahedronGeometry(1, detail).attributes.position; return Array.from({ length: p.count }, (_, i) => vec(0, 0, 0).fromBufferAttribute(p, i)) }
/** For each point of a fine ball, the face of a coarse one it lies over, and its share of the three corners. */
const over = (() => {
  const corners = ball(COARSE), faces = Array.from({ length: corners.length / 3 }, (_, f) => {
    const [a, b, c] = corners.slice(f * 3, f * 3 + 3)
    return new THREE.Matrix3().set(a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z).invert()
  })
  return ball(FINE).map(p => {
    let best = { face: 0, share: vec(0, 0, 0), inside: -Infinity }
    faces.forEach((m, f) => { const share = p.clone().applyMatrix3(m), inside = Math.min(share.x, share.y, share.z); if (inside > best.inside) best = { face: f * 3, share, inside } })
    return { ...best, share: best.share.divideScalar(best.share.x + best.share.y + best.share.z) }
  })
})()

/** Flattens a fine ball onto the faces of a coarse one, so that one can take the place of the other unseen. */
function flattens(fine: THREE.BufferGeometry, coarse: THREE.BufferGeometry) {
  const to = coarse.attributes.position, at = vec(0, 0, 0)
  return changes(fine, LEAF, (_x, _y, _z, i) => {
    const { face, share } = over[i], sum = vec(0, 0, 0)
    share.toArray().forEach((k, corner) => sum.addScaledVector(at.fromBufferAttribute(to, face + corner), k))
    return sum.toArray()
  })
}

/** Loose leaves round a clump. They share its normals, so they catch light as one soft mass with a ragged edge. */
function leaves(rnd: Random, x: number, y: number, z: number, r: number, squash: number, count: number, size: number, droop = 0) {
  const position: number[] = [], normal: number[] = [], n = vec(0, 0, 0), u = vec(0, 0, 0), v = vec(0, 0, 0)
  for (let k = 0; k < count; k++) {
    n.set(rnd.between(-1, 1), rnd.between(-1, 1), rnd.between(-1, 1)).normalize()
    u.set(rnd.between(-1, 1), rnd.between(-1, 1) - droop, rnd.between(-1, 1)).normalize()
    v.crossVectors(u, n).normalize()
    const d = r * rnd.between(0.74, 1.14), l = size * rnd.between(0.7, 1.3)
    for (const [s, t] of [[1, 0], [0, 0.45], [-1, 0], [1, 0], [-1, 0], [0, -0.45]] as const) {
      position.push(x + n.x * d + (u.x * s + v.x * t) * l, y + (n.y * d) * squash + (u.y * s + v.y * t) * l, z + n.z * d + (u.z * s + v.z * t) * l)
      normal.push(n.x, n.y, n.z)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  // Each leaf shrinks away into the clump.
  return changes(g, LEAF, (_x, _y, _z, i) => { const k = i - i % 6; return [x + normal[k * 3] * r * 0.7, y + normal[k * 3 + 1] * r * 0.7 * squash, z + normal[k * 3 + 2] * r * 0.7] })
}

interface Crown { leaf: Role; bark: Role; height: number; trunk: number; /** Clumps between these heights, this far out, of about this size. */ low: number; high: number; out: number; clump: number; count: number; squash: number; leafSize: number; droop?: number }

function tree(seed: number, crown: Crown, level: number) {
  const kit = new Kit(), rnd = new Random(seed), loose = new Random(seed + 1), { leaf, bark, height, low, high, out, clump, count, squash, leafSize, droop } = crown
  // From far away a tree is one shape, and then loses its trunk.
  const middle = (low + high) / 2, wide = out + clump * 0.75, whole = blob(seed, 0, middle, 0, wide, ((high - low) / 2 + clump * squash) / wide, 1), bare = low > 5 ? 1 : 0
  const far = stick(vec(0, 0, 0), vec(0, low, 0), crown.trunk * 1.3 * bare, crown.trunk * bare)
  if (level > 1) {
    kit.add(leaf, whole, { id: 0.1 })
    if (level === 2 && bare) kit.add(bark, far, { id: 0 })
    return kit.merge()
  }
  const top = vec(rnd.between(-0.4, 0.4), height * 0.93, rnd.between(-0.4, 0.4)), end = far.attributes.position
  kit.add(bark, changes(stick(vec(0, -0.6, 0), top, crown.trunk, crown.trunk * 0.35), FAR, (_x, _y, _z, i) => [end.getX(i), end.getY(i), end.getZ(i)]), { id: 0 })
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count, a = i * 2.4 + rnd.next(), o = out * rnd.between(0.55, 1) * (t > 0.85 ? 0.25 : 1), y = low + (high - low) * t
    const r = clump * rnd.between(0.75, 1.15), x = cos(a) * o, z = sin(a) * o, look = { id: 0.1 + (i % 2) * 0.05, tint: rnd.between(0.9, 1.08) }, lumps = rnd.next() * 100
    const coarse = blob(lumps, x, y, z, r, squash, COARSE)
    if (level) { kit.add(leaf, changes(coarse, FAR, (x, y, z) => [x * 0.45, middle + (y - middle) * 0.45, z * 0.45]), look); continue }
    const joint = vec(top.x * y / height, y - clump * 0.5, top.z * y / height)
    kit.add(bark, changes(stick(joint, vec(x, y, z), crown.trunk * 0.3, 0.02), LEAF, () => [x, y, z]), { id: 0 })
    kit.add(leaf, flattens(blob(lumps, x, y, z, r * 0.8, squash, FINE), coarse), look)
    kit.add(leaf, leaves(loose, x, y, z, r, squash, 84, leafSize, droop), look)
  }
  if (level) {
    // The far shape grows inside the clumps while they draw back into it.
    const p = whole.attributes.position, to = p.array.slice()
    for (let i = 0; i < p.count; i++) p.setXYZ(i, 0, middle, 0)
    kit.add(leaf, changes(whole, FAR, (_x, _y, _z, i) => [to[i * 3], to[i * 3 + 1], to[i * 3 + 2]]), { id: 0.1 })
  }
  return kit.merge()
}

/** Small plants sink out of sight before they are no longer drawn. */
const gone = (g: THREE.BufferGeometry) => changes(g, SMALL, () => [0, -0.2, 0])

function shrub(seed: number, leaf: Role, height: number, width: number, level: number, leafSize: number) {
  const kit = new Kit(), rnd = new Random(seed), loose = new Random(seed + 1)
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1, o = width * 0.35, r = width * rnd.between(0.45, 0.62), x = cos(a) * o, z = sin(a) * o, squash = height / width * 0.9, y = r * squash * 0.6, lumps = rnd.next() * 100
    const coarse = blob(lumps, x, y, z, r, squash, COARSE)
    if (level) { kit.add(leaf, gone(coarse), { id: 0.1 }); continue }
    kit.add(leaf, flattens(blob(lumps, x, y, z, r * 0.82, squash, FINE), coarse), { id: 0.1 })
    kit.add(leaf, leaves(loose, x, y, z, r, squash, 80, leafSize, -0.8), { id: 0.1 })
  }
  return kit.merge()
}

/** Fronds or blades that fan out from one spot. */
function fan(seed: number, leaf: Role, blades: number, length: number, width: number, lean: number) {
  const rnd = new Random(seed), position: number[] = [], normal: number[] = []
  for (let i = 0; i < blades; i++) {
    const a = rnd.between(0, 6.28), l = length * rnd.between(0.6, 1.1), o = lean * rnd.between(0.3, 1), x = rnd.between(-0.2, 0.2), z = rnd.between(-0.2, 0.2), w = width / 2
    const px = -sin(a) * w, pz = cos(a) * w
    position.push(x - px, -0.05, z - pz, x + px, -0.05, z + pz, x + cos(a) * l * o, l * (1 - o * 0.5), z + sin(a) * l * o)
    for (let k = 0; k < 3; k++) normal.push(0.25, 0.94, 0.2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  return new Kit().add(leaf, gone(g), { id: 0 }).merge()
}

function boulder() {
  const g = blob(41, 0, 0.15, 0, 0.8, 0.75, 1)
  g.computeVertexNormals()
  return new Kit().add('rock', gone(g), { id: 0.3 }).merge()
}

/** Thickness of the trunks of the first kinds, which are the trees, from the middle out. */
export const TRUNKS = [0.2, 0.22, 0.2, 0.2, 0.36]
/** Kind and size of a plant, from the last of its four numbers. */
export const plantOf = (n: number) => ({ kind: Math.floor(n), size: (n % 1) * 2.5 })

type Parts = (readonly [Role, THREE.BufferGeometry])[]
/** By level of detail: close, middle, far, very far. The order matches the numbers in tools/bake.py. Null is not drawn. */
const KINDS: ((level: number) => Parts | null)[] = [
  level => tree(11, { leaf: 'eucalyptus', bark: 'pale', height: 15, trunk: TRUNKS[0], low: 6.5, high: 15, out: 2, clump: 1.5, count: 9, squash: 0.95, leafSize: 0.34, droop: 0.9 }, level),
  level => tree(23, { leaf: 'pine', bark: 'bark', height: 12, trunk: TRUNKS[1], low: 6, high: 12, out: 2, clump: 1.6, count: 7, squash: 0.62, leafSize: 0.3 }, level),
  level => tree(37, { leaf: 'oak', bark: 'bark', height: 7, trunk: TRUNKS[2], low: 2.2, high: 7, out: 2.1, clump: 1.6, count: 9, squash: 0.85, leafSize: 0.24 }, level),
  level => tree(43, { leaf: 'olive', bark: 'bark', height: 4, trunk: TRUNKS[3], low: 1.7, high: 3.8, out: 1.2, clump: 0.95, count: 6, squash: 0.85, leafSize: 0.17 }, level),
  level => tree(59, { leaf: 'oak', bark: 'cork', height: 9, trunk: TRUNKS[4], low: 4.6, high: 9, out: 2.8, clump: 1.7, count: 9, squash: 0.75, leafSize: 0.22 }, level),
  level => level > 1 ? null : shrub(61, 'bush', 1.7, 1.9, level, 0.22),
  level => level > 1 ? null : shrub(67, 'heather', 0.9, 1.5, level, 0.12),
  level => level > 1 ? null : fan(73, 'bracken', 26, 1.15, 0.24, 0.8),
  level => level > 1 ? null : fan(79, 'dry', 14, 0.55, 0.05, 0.5),
  level => level > 1 ? null : boulder(),
]
/** Every plant in a tile has finished changing by these distances, so the swap to the next level cannot be seen. They match `changed` in render/shaders.ts. */
const TILE = 80, REACH = [60, 165]
/** Beyond this, plants are drawn in big tiles instead, which saves thousands of draw calls. */
const BIG = 400, VERY_FAR = 700

/** Every plant, drawn in tiles that lose detail with distance. Returns a function that picks the detail for where the camera is. */
export function buildPlants(data: Float32Array, scene: THREE.Scene, material: (role: Role) => THREE.Material) {
  const shapes = KINDS.map(kind => [0, 1, 2, 3].map(kind))
  const rnd = new Random(97), at = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = vec(0, 1, 0), place = vec(0, 0, 0), size = vec(0, 0, 0)
  const matrices = new Float32Array(data.length * 4)
  for (let i = 0; i < data.length; i += 4) {
    const s = plantOf(data[i + 3]).size
    at.compose(place.set(data[i], data[i + 1], data[i + 2]), turn.setFromAxisAngle(up, rnd.next() * 6.28), size.set(s, s * rnd.between(0.85, 1.2), s)).toArray(matrices, i * 4)
  }
  const layer = (width: number, details: number[]) => {
    const tiles = new Map<string, number[][]>()
    for (let i = 0; i < data.length; i += 4) {
      const key = `${Math.floor(data[i] / width)},${Math.floor(data[i + 2] / width)}`
      let tile = tiles.get(key)
      if (!tile) tiles.set(key, tile = KINDS.map(() => []))
      tile[plantOf(data[i + 3]).kind].push(i)
    }
    return [...tiles].map(([key, kinds]) => {
      const [x, z] = key.split(',').map(k => (Number(k) + 0.5) * width), levels = details.map(() => new THREE.Group()), bounds = new THREE.Box3(), sphere = new THREE.Sphere()
      kinds.forEach((list, kind) => {
        if (!list.length) return
        const own = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 16), 16)
        list.forEach((i, k) => { own.array.set(matrices.subarray(i * 4, i * 4 + 16), k * 16); bounds.expandByPoint(place.set(data[i], data[i + 1], data[i + 2])) })
        details.forEach((detail, level) => shapes[kind][detail]?.forEach(([role, geometry]) => {
          const mesh = new THREE.InstancedMesh(geometry, material(role), 0)
          mesh.instanceMatrix = own
          mesh.count = list.length
          mesh.boundingSphere = sphere
          mesh.matrixAutoUpdate = false
          levels[level].add(mesh)
        }))
      })
      bounds.expandByScalar(20).getBoundingSphere(sphere)
      for (const group of levels) scene.add(group)
      return { x, z, levels }
    })
  }
  const small = layer(TILE, [0, 1, 2]), big = layer(BIG, [3]), middle = (v: number) => (Math.floor(v / BIG) + 0.5) * BIG
  return (eye: THREE.Vector3) => {
    const isBig = (x: number, z: number) => Math.hypot(middle(x) - eye.x, middle(z) - eye.z) > VERY_FAR
    for (const { x, z, levels: [group] } of big) group.visible = isBig(x, z)
    for (const { x, z, levels } of small) {
      const far = Math.hypot(Math.max(0, Math.abs(x - eye.x) - TILE / 2), Math.max(0, Math.abs(z - eye.z) - TILE / 2)), now = isBig(x, z) ? 3 : far < REACH[0] ? 0 : far < REACH[1] ? 1 : 2
      levels.forEach((group, level) => (group.visible = level === now))
    }
  }
}
