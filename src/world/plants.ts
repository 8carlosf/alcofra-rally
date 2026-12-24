import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Role } from '../render/looks'
import { CHANGES } from '../render/shaders'
import { type Pass, PASSES } from '../render/view'
import type { Horizon } from './horizon'
import { Kit, Random, stick, vec } from './kit'

const { sin, cos } = Math

/**
 * What a point does as the camera moves away: change into the next level of detail, at the distances of CHANGES in
 * render/shaders.ts. A loose leaf does so in its own time: LOOSE and a number up to 1 for when.
 */
const LEAF = 2, MID = 3, FAR = 4, VAST = 5, SMALL = 6, LOOSE = 7
type Point = [x: number, y: number, z: number]

/** Tells each point of a shape where it ends up, and how the light falls on it there if that changes too. */
function changes(g: THREE.BufferGeometry, how: number | ((i: number) => number), target: (x: number, y: number, z: number, i: number) => Point, light?: (i: number) => Point) {
  const p = g.attributes.position, n = g.attributes.normal, to: number[] = [], bend: number[] = []
  for (let i = 0; i < p.count; i++) {
    to.push(...target(p.getX(i), p.getY(i), p.getZ(i), i), typeof how === 'number' ? how : how(i))
    bend.push(...(light?.(i) ?? [n.getX(i), n.getY(i), n.getZ(i)]))
  }
  return g.setAttribute('to', new THREE.Float32BufferAttribute(to, 4)).setAttribute('bend', new THREE.Float32BufferAttribute(bend, 3))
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

/** How round the clumps of a tree are close by, further off and far off. The roughest is drawn a little bigger, to look as big. */
const FINE = 2, COARSE = 1, ROUGH = 0, BIGGER = 1.1
const ball = (detail: number) => { const p = new THREE.IcosahedronGeometry(1, detail).attributes.position; return Array.from({ length: p.count }, (_, i) => vec(0, 0, 0).fromBufferAttribute(p, i)) }
/** For each point of a ball, the face of a rougher one it lies over, and its share of the three corners. */
const over = (fine: number, coarse: number) => {
  const corners = ball(coarse), faces = Array.from({ length: corners.length / 3 }, (_, f) => {
    const [a, b, c] = corners.slice(f * 3, f * 3 + 3)
    return new THREE.Matrix3().set(a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z).invert()
  })
  return ball(fine).map(p => {
    let best = { face: 0, share: vec(0, 0, 0), inside: -Infinity }
    faces.forEach((m, f) => { const share = p.clone().applyMatrix3(m), inside = Math.min(share.x, share.y, share.z); if (inside > best.inside) best = { face: f * 3, share, inside } })
    return { ...best, share: best.share.divideScalar(best.share.x + best.share.y + best.share.z) }
  })
}
const OVER = { [LEAF]: over(FINE, COARSE), [MID]: over(COARSE, ROUGH), [VAST]: over(COARSE, ROUGH) }

/** Flattens a ball onto the faces of a rougher one, so that one can take the place of the other unseen. */
function flattens(fine: THREE.BufferGeometry, coarse: THREE.BufferGeometry, how: keyof typeof OVER) {
  const at = vec(0, 0, 0), on = (name: string) => (i: number): Point => {
    const { face, share } = OVER[how][i], sum = vec(0, 0, 0)
    share.toArray().forEach((k, corner) => sum.addScaledVector(at.fromBufferAttribute(coarse.attributes[name], face + corner), k))
    return sum.toArray()
  }
  const place = on('position')
  return changes(fine, how, (_x, _y, _z, i) => place(i), on('normal'))
}

/** Loose leaves round a clump. They share its normals, so they catch light as one soft mass with a ragged edge. */
function leaves(rnd: Random, x: number, y: number, z: number, r: number, squash: number, count: number, size: number, droop = 0) {
  const position: number[] = [], normal: number[] = [], when = Array.from({ length: count }, () => rnd.next() * 0.99), n = vec(0, 0, 0), u = vec(0, 0, 0), v = vec(0, 0, 0)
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
  return changes(g, i => LOOSE + when[Math.floor(i / 6)], (_x, _y, _z, i) => { const k = i - i % 6; return [x + normal[k * 3] * r * 0.7, y + normal[k * 3 + 1] * r * 0.7 * squash, z + normal[k * 3 + 2] * r * 0.7] })
}

interface Crown { leaf: Role; bark: Role; height: number; trunk: number; /** Clumps between these heights, this far out, of about this size. */ low: number; high: number; out: number; clump: number; count: number; squash: number; leafSize: number; droop?: number }

function tree(seed: number, crown: Crown, level: number) {
  const kit = new Kit(), rnd = new Random(seed), loose = new Random(seed + 1), { leaf, bark, height, low, high, out, clump, count, squash, leafSize, droop } = crown
  // From far away a tree is one shape, and then loses its trunk.
  const middle = (low + high) / 2, wide = out + clump * 0.75, whole = blob(seed, 0, middle, 0, wide, ((high - low) / 2 + clump * squash) / wide, 1), bare = low > 5 ? 1 : 0
  const far = stick(vec(0, 0, 0), vec(0, low, 0), crown.trunk * 1.3 * bare, crown.trunk * bare)
  if (level > 4) {
    // Eight faces are plenty for a few pixels.
    const dot = new THREE.OctahedronGeometry(wide * 1.25).scale(1, ((high - low) / 2 + clump * squash) / wide, 1).translate(0, middle, 0), g = mergeVertices(dot.deleteAttribute('uv').deleteAttribute('normal'))
    g.computeVertexNormals()
    return kit.add(leaf, changes(g, 0, () => [0, 0, 0]), { id: 0.1 }).merge()
  }
  if (level > 2) {
    const least = blob(seed, 0, middle, 0, wide * BIGGER, ((high - low) / 2 + clump * squash) / wide, ROUGH)
    kit.add(leaf, level === 3 ? flattens(whole, least, VAST) : least, { id: 0.1 })
    return kit.merge()
  }
  const top = vec(rnd.between(-0.4, 0.4), height * 0.93, rnd.between(-0.4, 0.4)), end = far.attributes.position
  if (level < 2) kit.add(bark, changes(stick(vec(0, -0.6, 0), top, crown.trunk, crown.trunk * 0.35), MID, (_x, _y, _z, i) => [end.getX(i), end.getY(i), end.getZ(i)]), { id: 0 })
  else if (bare) kit.add(bark, changes(far, FAR, (_x, y) => [0, y, 0]), { id: 0 })
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count, a = i * 2.4 + rnd.next(), o = out * rnd.between(0.55, 1) * (t > 0.85 ? 0.25 : 1), y = low + (high - low) * t
    const r = clump * rnd.between(0.75, 1.15), x = cos(a) * o, z = sin(a) * o, look = { id: 0.1 + (i % 2) * 0.05, tint: rnd.between(0.9, 1.08) }, lumps = rnd.next() * 100
    const coarse = blob(lumps, x, y, z, r, squash, COARSE)
    if (level) {
      const rough = blob(lumps, x, y, z, r * BIGGER, squash, ROUGH)
      kit.add(leaf, level === 1 ? flattens(coarse, rough, MID) : changes(rough, FAR, (x, y, z) => [x * 0.45, middle + (y - middle) * 0.45, z * 0.45]), look)
      continue
    }
    const joint = vec(top.x * y / height, y - clump * 0.5, top.z * y / height)
    kit.add(bark, changes(stick(joint, vec(x, y, z), crown.trunk * 0.3, 0.02), LEAF, () => [x, y, z]), { id: 0 })
    kit.add(leaf, flattens(blob(lumps, x, y, z, r * 0.8, squash, FINE), coarse, LEAF), look)
    kit.add(leaf, leaves(loose, x, y, z, r, squash, 84, leafSize, droop), look)
  }
  if (level === 2) {
    // The far shape grows inside the clumps while they draw back into it.
    const p = whole.attributes.position, to = p.array.slice()
    for (let i = 0; i < p.count; i++) p.setXYZ(i, 0, middle, 0)
    kit.add(leaf, changes(whole, FAR, (_x, _y, _z, i) => [to[i * 3], to[i * 3 + 1], to[i * 3 + 2]]), { id: 0.1 })
  }
  return kit.merge()
}

/** Small plants sink out of sight before they are no longer drawn. */
const gone = (g: THREE.BufferGeometry, how = FAR) => changes(g, how, () => [0, -0.2, 0])

function shrub(seed: number, leaf: Role, height: number, width: number, level: number, leafSize: number) {
  const kit = new Kit(), rnd = new Random(seed), loose = new Random(seed + 1)
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1, o = width * 0.35, r = width * rnd.between(0.45, 0.62), x = cos(a) * o, z = sin(a) * o, squash = height / width * 0.9, y = r * squash * 0.6, lumps = rnd.next() * 100
    const coarse = blob(lumps, x, y, z, r, squash, COARSE)
    if (level) { const rough = blob(lumps, x, y, z, r * BIGGER, squash, ROUGH); kit.add(leaf, level === 1 ? flattens(coarse, rough, MID) : gone(rough), { id: 0.1 }); continue }
    kit.add(leaf, flattens(blob(lumps, x, y, z, r * 0.82, squash, FINE), coarse, LEAF), { id: 0.1 })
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
  return new Kit().add(leaf, gone(g, SMALL), { id: 0 }).merge()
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
/** By level of detail, closest first. The order matches the numbers in tools/bake.py. Null is not drawn. */
const KINDS: ((level: number) => Parts | null)[] = [
  level => tree(11, { leaf: 'eucalyptus', bark: 'pale', height: 15, trunk: TRUNKS[0], low: 6.5, high: 15, out: 2, clump: 1.5, count: 9, squash: 0.95, leafSize: 0.34, droop: 0.9 }, level),
  level => tree(23, { leaf: 'pine', bark: 'bark', height: 12, trunk: TRUNKS[1], low: 6, high: 12, out: 2, clump: 1.6, count: 7, squash: 0.62, leafSize: 0.3 }, level),
  level => tree(37, { leaf: 'oak', bark: 'bark', height: 7, trunk: TRUNKS[2], low: 2.2, high: 7, out: 2.1, clump: 1.6, count: 9, squash: 0.85, leafSize: 0.24 }, level),
  level => tree(43, { leaf: 'olive', bark: 'bark', height: 4, trunk: TRUNKS[3], low: 1.7, high: 3.8, out: 1.2, clump: 0.95, count: 6, squash: 0.85, leafSize: 0.17 }, level),
  level => tree(59, { leaf: 'oak', bark: 'cork', height: 9, trunk: TRUNKS[4], low: 4.6, high: 9, out: 2.8, clump: 1.7, count: 9, squash: 0.75, leafSize: 0.22 }, level),
  level => level > 2 ? null : shrub(61, 'bush', 1.7, 1.9, level, 0.22),
  level => level > 2 ? null : shrub(67, 'heather', 0.9, 1.5, level, 0.12),
  level => level > 1 ? null : fan(73, 'bracken', 26, 1.15, 0.24, 0.8),
  level => level > 1 ? null : fan(79, 'dry', 14, 0.55, 0.05, 0.5),
  level => level > 2 ? null : boulder(),
]
/** From here a tree is some four pixels wide. */
const DOT = 1800
/** Where each level of detail ends. By then every point has finished changing, so the swap cannot be seen. */
const ENDS = [CHANGES.leaf[1], CHANGES.mid[1], CHANGES.far[1], CHANGES.vast[1], DOT, Infinity]
/** Plants are first looked for by squares this big. Plants for each row of the texture. */
const TILE = 50, ROW = 512
/** No plant is taller. */
const TALL = 30

/** Every plant. For each pass, `pick` finds the plants it can see and how much detail each needs, and fills the scene of that pass. */
export class Plants {
  /** Two dots for each plant: place and size, then how it is turned and its height. */
  readonly texture: THREE.DataTexture
  readonly scenes: Record<Pass, THREE.Scene>
  private tiles: { sphere: THREE.Sphere; top: number; kinds: { kind: number; list: Float32Array }[] }[]
  private lists: Record<Pass, ({ which: THREE.InstancedBufferAttribute; count: number; meshes: THREE.Mesh<THREE.InstancedBufferGeometry>[] } | null)[][]>
  private sizes: { middle: number; radius: number }[]
  private frustum = new THREE.Frustum()
  private matrix = new THREE.Matrix4()

  constructor(private data: Float32Array, private horizon: Horizon, material: (role: Role) => THREE.Material, shadow: THREE.Material) {
    const count = data.length / 4, rnd = new Random(97), dots = new Float32Array(ROW * 8 * Math.ceil(count / ROW)), kinds = KINDS.map(() => 0), tiles = new Map<string, number[]>()
    for (let i = 0; i < count; i++) {
      const [x, y, z] = data.subarray(i * 4), { kind, size } = plantOf(data[i * 4 + 3]), turn = rnd.next() * 6.28, key = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`
      dots.set([x, y, z, size, cos(turn), sin(turn), size * rnd.between(0.85, 1.2), 0], i * 8)
      kinds[kind]++
      const list = tiles.get(key)
      if (list) list.push(i); else tiles.set(key, [i])
    }
    this.texture = new THREE.DataTexture(dots, ROW * 2, dots.length / ROW / 8, THREE.RGBAFormat, THREE.FloatType)
    this.texture.needsUpdate = true
    const shapes = KINDS.map(kind => ENDS.map((_, level) => kind(level)?.map(([role, g]) => [role, mergeVertices(g)] as const) ?? null))
    this.sizes = shapes.map(([close]) => {
      const box = new THREE.Box3()
      for (const [, g] of close!) { g.computeBoundingBox(); box.union(g.boundingBox!) }
      return { middle: (box.min.y + box.max.y) / 2, radius: box.min.distanceTo(box.max) / 2 * 1.2 }
    })
    this.tiles = [...tiles.values()].map(list => {
      const box = new THREE.Box3()
      for (const i of list) box.expandByPoint(vec(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]))
      return { kinds: KINDS.map((_, kind) => ({ kind, list: new Float32Array(list.filter(i => plantOf(data[i * 4 + 3]).kind === kind)) })).filter(k => k.list.length), top: box.max.y + TALL, sphere: box.expandByScalar(20).getBoundingSphere(new THREE.Sphere()) }
    })
    const passes = Object.keys(PASSES) as Pass[], each = <T>(make: (pass: Pass) => T) => Object.fromEntries(passes.map(pass => [pass, make(pass)])) as Record<Pass, T>
    this.scenes = each(() => { const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false; return scene })
    this.lists = each(pass => shapes.map((levels, kind) => levels.map(parts => {
      if (!parts) return null
      const which = new THREE.InstancedBufferAttribute(new Float32Array(kinds[kind]), 1).setUsage(THREE.DynamicDrawUsage)
      const meshes = parts.map(([role, shape]) => {
        const g = new THREE.InstancedBufferGeometry()
        g.setIndex(shape.index)
        for (const name in shape.attributes) g.setAttribute(name, shape.attributes[name])
        g.setAttribute('which', which)
        const mesh = new THREE.Mesh(g, pass === 'eye' ? material(role) : shadow)
        mesh.frustumCulled = false
        this.scenes[pass].add(mesh)
        return mesh
      })
      return { which, count: 0, meshes }
    })))
  }

  /** `eye` is where the player looks from, also when it is the sun that looks. */
  pick(pass: Pass, camera: THREE.Camera, eye: THREE.Vector3) {
    const { data, frustum, sizes } = this, lists = this.lists[pass], least = PASSES[pass]
    const planes = frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).planes
    for (const levels of lists) for (const list of levels) if (list) list.count = 0
    const levelAt = (far: number) => { let level = least; while (far > ENDS[level]) level++; return level }
    for (const { sphere, top, kinds } of this.tiles) {
      if (!frustum.intersectsSphere(sphere) || (pass === 'eye' && this.horizon.hides(sphere.center.x, sphere.center.z, TILE * 0.71 + 6, top))) continue
      const away = Math.hypot(sphere.center.x - eye.x, sphere.center.z - eye.z), closest = levelAt(away - sphere.radius)
      // Far off, a whole tile is of one level, and not worth a closer look.
      if (closest > 1 && closest === levelAt(away + sphere.radius)) {
        for (const { kind, list } of kinds) { const into = lists[kind][closest]; if (into) { into.which.array.set(list, into.count); into.count += list.length } }
        continue
      }
      for (const { kind, list } of kinds) plants: for (const i of list) {
        const x = data[i * 4], z = data[i * 4 + 2], size = (data[i * 4 + 3] - kind) * 2.5, y = data[i * 4 + 1] + sizes[kind].middle * size, r = sizes[kind].radius * size
        for (const { normal: n, constant } of planes) if (n.x * x + n.y * y + n.z * z + constant < -r) continue plants
        const into = lists[kind][levelAt(Math.hypot(x - eye.x, z - eye.z))]
        if (into) into.which.array[into.count++] = i
      }
    }
    for (const levels of lists) for (const list of levels) if (list) {
      for (const mesh of list.meshes) { mesh.visible = list.count > 0; mesh.geometry.instanceCount = list.count }
      if (!list.count) continue
      list.which.clearUpdateRanges()
      list.which.addUpdateRange(0, list.count)
      list.which.needsUpdate = true
    }
  }
}
