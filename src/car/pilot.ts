import type { Road } from '../road'
import type { Controls, Drive } from './drive'

/** Drives a car along the road by itself, for the tests: looks ahead, steers there, and slows down for bends. */
export function pilot(road: Road, drive: Drive, s: number, top = 25): Controls {
  const u = Math.max(drive.ahead, 0), far = 5 + 0.45 * u, to = road.at(s + far), dx = to.x - drive.x, dz = to.z - drive.z
  const off = Math.atan2(Math.sin(Math.atan2(dx, dz) - drive.heading), Math.cos(Math.atan2(dx, dz) - drive.heading))
  let pace = top
  for (let d = 0; d < 60; d += 4) {
    const a = road.at(s + d), b = road.at(s + d + 4), bend = Math.abs(a.dx * b.dz - a.dz * b.dx) / 4
    pace = Math.min(pace, Math.sqrt(4.5 / Math.max(bend, 1e-4) + 2 * 3 * d))
  }
  return { gas: u < pace ? 0.7 : 0, brake: u > pace + 1 ? 0.6 : 0, steer: Math.max(-1, Math.min(1, off * 2.5)), handbrake: false }
}
