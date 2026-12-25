import type * as THREE from 'three'
import type { Role } from '../render/looks'
import { vec } from '../world/kit'
import { rail } from '../world/things'
import { assemble, Body, numberPlate, steps, type Size } from './body'
import { FOUR, type Specs } from './drive'

/** Toyota Starlet KP61, 3-door, with the last of its three fronts. Where the numbers come from is in docs/car-notes.md. */
export const STARLET: Size = { length: 3.725, width: 1.525, height: 1.37, wheelbase: 2.3, front: 1.29, rear: 1.275, wheel: 0.281, tyre: 0.165 }
/** 700 kg and 72 PS as sold, with a driver. The balance and the gears are guesses. */
export const STARLET_SPECS: Specs = { size: STARLET, mass: 775, engine: { ...FOUR, power: 53000 }, front: 0.53, brakes: { hold: 0.91 }, gears: [14.8, 8.7, 5.6, 3.9, 3.4] }

export function buildStarlet(material: (role: Role) => THREE.Material) {
  const FRONT = 1.845, BACK = FRONT - STARLET.length
  const body = new Body({
    size: STARLET, paint: ['slate', 1], nose: 1.7, tail: -1.73, door: [-0.5, 0.64], roof: [-1.1, 0.2], arch: [0.335, 0.3],
    plan: [[-1.73, 0.69], [-1.66, 0.72], [-1.45, 0.74], [-1, 0.75], [0, 0.757], [1.2, 0.75], [1.5, 0.735], [1.63, 0.712], [1.7, 0.68]],
    tuck: [[0.2, -0.045], [0.265, -0.037], [0.41, -0.02], [0.43, -0.004], [0.6, 0], [0.74, 0], [0.755, -0.013], [0.9, -0.04], [1.1, -0.11], [1.32, -0.19]],
    top: [[-1.73, 0.8], [-1.7, 0.845], [-1.63, 0.905], [-1.4, 1.085], [-1.1, 1.285], [-1, 1.302], [-0.75, 1.313], [-0.4, 1.317], [-0.05, 1.309], [0.12, 1.295], [0.2, 1.275], [0.64, 0.9], [1.3, 0.865], [1.6, 0.825], [1.7, 0.79]],
    crown: [[-1.73, 0.005], [-1.4, 0.03], [-1.1, 0.04], [-0.75, 0.05], [-0.4, 0.053], [-0.05, 0.05], [0.2, 0.04], [0.64, 0.02], [1.7, 0.005]],
    bulge: [[-1.73, -0.03], [-1.1, -0.03], [-0.4, 0], [0.2, 0.06], [0.64, 0.1], [1.7, 0.03]],
    sill: [[-1.73, 0.34], [-1.5, 0.3], [-0.8, 0.2], [0.8, 0.2], [1.45, 0.28], [1.7, 0.3]], lean: [0.045, 0.02],
    windows: [[-1.19, -0.545], [-0.455, 0.535]], belt: [[-1.2, 0.927], [0.55, 0.927]], frame: 'dark',
    sash: [[-1.2, 0.93], [-0.98, 1.2], [-0.93, 1.24], [-0.4, 1.264], [0.13, 1.24], [0.18, 1.21], [0.54, 0.93]],
  })
  const { nose, tail } = body, flat = (y: number) => () => y
  // Front: a dark panel right across, with slats, lamps and clear corners.
  body.band(nose, 'dark', 0.672, flat(0.59), flat(0.772), 0.004)
  for (const y of [0.612, 0.65, 0.688, 0.726]) body.band(nose, 'dark', 0.36, flat(y), flat(y + 0.022), 0.012, 2.2)
  body.bumper('dark', FRONT - 0.008, 1.5, 0.4, 0.15, STARLET.width / 2)
  body.bumper('dark', BACK, -1.56, 0.455, 0.115, STARLET.width / 2)
  for (const s of [1, -1]) {
    body.lamp(['head'], nose, [0.165, 0.125], 0.015, [s * 0.49, 0.682], 0.012)
    body.plate(nose, 'metal', [0.06, 0.135], 0.01, [s * 0.622, 0.68], 0.012)
    body.box('roof', [0.15, 0.05, 0.02], [s * 0.45, 0.455, FRONT - 0.013])
    body.box('roof', [0.012, 0.035, 0.09], [s * (body.half(1.47, 0.68) + 0.004), 0.68, 1.47])
    body.box('dark', [0.025, 0.03, 0.12], [s * 0.752, 0.825, -0.37])
    // Tail lamps: amber over red, white by the plate.
    body.plate(tail, 'dark', [0.3, 0.155], 0.01, [s * 0.505, 0.705], 0.006)
    body.plate(tail, 'roof', [0.19, 0.06], 0.008, [s * 0.547, 0.743], 0.012)
    body.lamp(['reverse'], tail, [0.075, 0.06], 0.008, [s * 0.409, 0.743], 0.012)
    body.lamp(['tail', 'brake'], tail, [0.27, 0.062], 0.008, [s * 0.507, 0.674], 0.012)
    // Fender mirror: a square head on a broad arm that leans back.
    const head = vec(s * 0.72, 0.995, 1.13)
    body.pole('dark', vec(s * 0.655, 0.85, 1.25), head.clone().add(vec(-s * 0.03, 0.005, 0.02)), 0.032, 0.02)
    body.box('dark', [0.14, 0.08, 0.07], [head.x, head.y, head.z])
    body.box('metal', [0.125, 0.066, 0.006], [head.x, head.y, head.z - 0.036])
  }
  // Rear window, and a small spoiler over it.
  for (const [role, inset, out, tint] of [['dark', 0, 0.004, 1], ['glass', 0.02, 0.008, 0.55]] as const)
    body.add(role, body.spread(-1.5 + inset, -1.15 - inset, out, steps(-0.82 + inset, 0.82 - inset, 12)), { tint })
  body.paint(rail(steps(-0.92, 0.92, 10).map(t => body.over(t, -1.1).add(vec(0, 0.002, -0.05))), 0.13, 0.028))
  body.paint(body.side(-1, -1.52, -1.38, flat(0.63), flat(0.77), 0.004))
  body.wipers()
  for (const [y, z] of [[0.45, FRONT], [0.7, tail(0, 0.7, 0.012)]]) {
    const strip = numberPlate(body, 'KP-61-84', ['line', 'dark'], y, z)
    strip('blue', -0.2425)
    strip('field', 0.2425)
  }
  body.exhaust(0.5, 0.25, -1.83)
  return assemble(body, 0.18, { role: 'pale', tint: 0.38, spokes: 6, wide: [0.024, 0.03], lip: 0.008, deep: 0.018 }, material)
}
