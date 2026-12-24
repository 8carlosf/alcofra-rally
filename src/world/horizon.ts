/** Directions round the eye, and rings of distance, each a quarter further out than the last. */
const COLUMNS = 256, RINGS = 48, STEP = Math.log(1.25), FIRST = 10
const TURN = Math.PI * 2

/** How high the hills reach in every direction from the eye, to tell what they hide. Heights are slopes: metres up for each metre away. */
export class Horizon {
  private slopes = new Float32Array(COLUMNS * RINGS)
  private x = 0; private y = 0; private z = 0

  private ring = (far: number) => far < FIRST ? 0 : Math.min(Math.floor(Math.log(far / FIRST) / STEP) + 1, RINGS - 1)

  /** Looks round from a point. `tiles` are squares of ground that are nowhere lower than `low`. */
  look(x: number, y: number, z: number, tiles: [x: number, z: number, size: number, low: number, ...rest: number[]][]) {
    const { slopes } = this
    this.x = x; this.y = y; this.z = z
    slopes.fill(-Infinity)
    for (const [a, b, size, low] of tiles) {
      const u = a + size / 2 - x, v = b + size / 2 - z, half = size / 2
      const near = Math.hypot(Math.max(Math.abs(u) - half, 0), Math.max(Math.abs(v) - half, 0)), far = Math.hypot(Math.abs(u) + half, Math.abs(v) + half)
      if (near < 1) continue
      const middle = Math.atan2(v, u), up = low - y, slope = up / (up > 0 ? far : near), row = this.ring(far) * COLUMNS
      let least = 0, most = 0
      for (const p of [u - half, u + half]) for (const q of [v - half, v + half]) {
        let d = Math.atan2(q, p) - middle
        if (d > Math.PI) d -= TURN; else if (d < -Math.PI) d += TURN
        least = Math.min(least, d); most = Math.max(most, d)
      }
      // Only columns that the tile fills from side to side.
      for (let c = Math.ceil((middle + least) / TURN * COLUMNS), end = Math.floor((middle + most) / TURN * COLUMNS); c < end; c++) {
        const at = row + ((c % COLUMNS) + COLUMNS) % COLUMNS
        if (slope > slopes[at]) slopes[at] = slope
      }
    }
    for (let i = COLUMNS; i < slopes.length; i++) slopes[i] = Math.max(slopes[i], slopes[i - COLUMNS])
  }

  /** Whether nearer hills hide everything within `r` of a point on the map, up to the height `top`. */
  hides(x: number, z: number, r: number, top: number) {
    const u = x - this.x, v = z - this.z, away = Math.hypot(u, v), near = away - r, ring = near > 0 ? this.ring(near) - 1 : -1
    if (ring < 0) return false
    const up = top - this.y, slope = up / (up > 0 ? near : away + r), middle = Math.atan2(v, u), wide = Math.asin(r / away)
    for (let c = Math.floor((middle - wide) / TURN * COLUMNS), end = Math.floor((middle + wide) / TURN * COLUMNS); c <= end; c++) {
      if (this.slopes[ring * COLUMNS + ((c % COLUMNS) + COLUMNS) % COLUMNS] < slope) return false
    }
    return true
  }
}
