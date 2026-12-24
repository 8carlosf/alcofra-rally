/** Numbers per sample in road.bin: x (east), y (up), z (south), bank (rise per metre to the left) and tarmac width. */
export const FIELDS = 5

export interface Place { x: number; y: number; z: number; bank: number; width: number; /** Unit direction of travel on the map. */ dx: number; dz: number; /** Rise per metre. */ grade: number }

/** The centre of the road as a smooth curve, asked for by distance from the start in metres. */
export class Road {
  readonly count: number
  constructor(private data: Float32Array, readonly length: number) { this.count = data.length / FIELDS }

  at(s: number): Place {
    const { data, count, length } = this, step = length / (count - 1)
    const t = Math.min(Math.max(s, 0), length) / step, i = Math.min(Math.floor(t), count - 2), f = t - i
    const get = (k: number, field: number): number => {
      // One step past either end carries straight on.
      const inside = Math.min(Math.max(k, 0), count - 1)
      return k === inside ? data[k * FIELDS + field] : 2 * data[inside * FIELDS + field] - data[(2 * inside - k) * FIELDS + field]
    }
    // Catmull-Rom: passes through every sample, with no kink between them.
    const curve = (field: number) => {
      const a = get(i - 1, field), b = get(i, field), c = get(i + 1, field), d = get(i + 2, field)
      const p = c - a, q = 2 * a - 5 * b + 4 * c - d, r = 3 * (b - c) + d - a
      return { value: b + 0.5 * f * (p + f * (q + f * r)), slope: 0.5 * (p + f * (2 * q + 3 * f * r)) }
    }
    const x = curve(0), y = curve(1), z = curve(2), flat = Math.hypot(x.slope, z.slope)
    const mix = (field: number) => get(i, field) * (1 - f) + get(i + 1, field) * f
    return { x: x.value, y: y.value, z: z.value, bank: mix(3), width: mix(4), dx: x.slope / flat, dz: z.slope / flat, grade: y.slope / flat }
  }

  /** Where a point is along the road, and how far to the left of it. Looks near `s` only, so give it the last answer. */
  near(x: number, z: number, s: number) {
    for (let i = 0; i < 4; i++) { const p = this.at(s); s = Math.min(Math.max(s + (x - p.x) * p.dx + (z - p.z) * p.dz, 0), this.length) }
    const at = this.at(s)
    return { s, u: (x - at.x) * at.dz - (z - at.z) * at.dx, at }
  }

  /** The point `u` metres to the left of the centre at `s`, on the surface. */
  beside(s: number, u: number) {
    const p = this.at(s)
    return { x: p.x + p.dz * u, y: p.y + p.bank * u, z: p.z - p.dx * u }
  }
}
