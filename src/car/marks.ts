import * as THREE from 'three'

/** Pieces of mark kept before the oldest are drawn over, and how long a piece is. */
const PIECES = 3000, LENGTH = 0.3

/** Black lines that sliding tyres leave on the ground, in world metres. */
export class Marks {
  readonly mesh: THREE.Mesh
  private next = 0
  /** For each wheel that is sliding: the piece it is drawing, and where that starts. */
  private live: ({ piece: number; from: THREE.Vector3 } | undefined)[] = []

  constructor(material: THREE.Material) {
    const g = new THREE.BufferGeometry(), points = PIECES * 4
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(points * 3).map((_, i) => Number(i % 3 === 1)), 3))
    // Half as light as the tarmac, and with its id, so that the marks get no outline.
    g.setAttribute('info', new THREE.BufferAttribute(new Float32Array(points * 2).fill(0.5), 2))
    g.setIndex(Array.from({ length: PIECES }, (_, i) => [0, 1, 2, 2, 1, 3].map(k => i * 4 + k)).flat())
    this.mesh = new THREE.Mesh(g, material)
    this.mesh.frustumCulled = false
    // Layer 1 casts no shadow.
    this.mesh.layers.set(1)
  }

  /** Call every frame for each wheel, with the point where it touches the ground and half its width, to its side. */
  draw(wheel: number, sliding: boolean, at: THREE.Vector3, half: THREE.Vector3) {
    if (!sliding) { this.live[wheel] = undefined; return }
    const { position } = this.mesh.geometry.attributes
    const edge = (i: number) => { position.setXYZ(i, at.x - half.x, at.y - half.y, at.z - half.z); position.setXYZ(i + 1, at.x + half.x, at.y + half.y, at.z + half.z) }
    let live = this.live[wheel]
    if (!live || live.from.distanceTo(at) > LENGTH) {
      if (live) edge(live.piece * 4 + 2)
      this.live[wheel] = live = { piece: this.next, from: at.clone() }
      this.next = (this.next + 1) % PIECES
      edge(live.piece * 4)
    }
    edge(live.piece * 4 + 2)
    position.needsUpdate = true
  }
}
