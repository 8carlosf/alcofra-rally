import type * as THREE from 'three'
import type { Role } from '../render/looks'
import { vec } from '../world/kit'
import { assemble, Body, line, numberPlate, sheet, steps, type Points, type Size } from './body'
import type { Specs } from './drive'

/** Chevrolet El Camino of 1986 on 17-inch wheels. Where the numbers come from is in docs/car-notes.md. */
export const ELCAMINO: Size = { length: 5.121, width: 1.826, height: 1.407, wheelbase: 2.974, front: 1.486, rear: 1.468, wheel: 0.326, tyre: 0.245 }
/**
 * 1,470 kg with a driver, and a GM ZZ4 V8: 355 hp at 5,250 rpm, most torque at 3,500, no more than 5,800. That is strong
 * enough, so it is not tuned. The gears are a 200-4R automatic and a 3.73 axle, which is a guess. An automatic has no
 * clutch, but its converter slips in the same way.
 */
export const ELCAMINO_SPECS: Specs = {
  size: ELCAMINO, mass: 1545, front: 0.58, brakes: { hold: 0.86 }, gears: [10.22, 5.86, 3.73, 2.5],
  engine: { power: 264700, tuned: 1, idle: 73, clutch: 210, best: 367, wide: 315, peak: 550, down: 230, up: 577, heavy: 0.2, red: 5500 },
}

export function buildElCamino(material: (role: Role) => THREE.Material) {
  const FRONT = 2.46, BACK = FRONT - ELCAMINO.length, SILVER = 0.93, GREY = 0.72
  const body = new Body({
    size: ELCAMINO, paint: ['metal', SILVER], nose: 2.27, tail: -2.56, door: [-0.585, 0.83], roof: [-0.43, 0.3], arch: [0.37, 0.3],
    plan: [[-2.56, 0.85], [-2.45, 0.875], [-2, 0.892], [-1.487, 0.897], [0, 0.897], [1.487, 0.897], [1.9, 0.885], [2.15, 0.865], [2.27, 0.84]],
    tuck: [[0.2, -0.05], [0.3, -0.03], [0.44, -0.008], [0.46, 0], [0.7, 0], [0.85, -0.015], [0.945, -0.04], [1.33, -0.2], [1.41, -0.21]],
    top: [[-2.56, 0.93], [-2.52, 0.96], [-2.12, 0.985], [-1.59, 1], [-1.1, 1.035], [-0.89, 1.09], [-0.715, 1.19], [-0.56, 1.28], [-0.43, 1.325], [-0.25, 1.338], [0.1, 1.338], [0.24, 1.325], [0.3, 1.305], [0.83, 0.945], [1.39, 0.912], [2, 0.85], [2.27, 0.815]],
    crown: [[-2.56, 0], [-0.8, 0], [-0.43, 0.035], [-0.25, 0.069], [0.1, 0.069], [0.3, 0.055], [0.83, 0.04], [1.4, 0.04], [2, 0.025], [2.27, 0.01]],
    bulge: [[-2.56, -0.02], [-2.4, 0], [-0.25, 0], [0.3, 0.07], [0.83, 0.15], [1.6, 0.08], [2.27, 0.04]],
    sill: [[-2.56, 0.38], [-2, 0.32], [-1.1, 0.2], [1.1, 0.2], [1.9, 0.27], [2.27, 0.33]], lean: [0, 0],
    windows: [[-0.72, 0.69]], frame: 'metal', belt: [[-0.74, 0.955], [-0.5, 0.945], [0.71, 0.937]],
    sash: [[-0.74, 0.965], [-0.36, 1.275], [-0.25, 1.295], [0.24, 1.295], [0.3, 1.265], [0.7, 0.95]],
    bed: [[-2.56, 2], [-2.5, 2], [-2.499, 0.7], [-0.781, 0.7], [-0.78, 0.98], [-0.45, 1.36], [-0.43, 2]],
  })
  const { nose, tail } = body, flat = (y: number) => () => y

  // Dark grey roof, sails and bed rails, with a bright line under them.
  const waist: Points = [[-2.56, 0.925], [-0.76, 0.955], [-0.75, 0.975], [-0.36, 1.297], [-0.25, 1.316], [0.24, 1.316]], under = line(waist)
  body.add('slate', body.spread(-0.44, 0.31, 0.004), { tint: GREY })
  for (const s of [1, -1]) {
    body.add('slate', body.side(s, -2.55, 0.29, under, body.top, 0.004), { tint: GREY, id: 0.3 })
    body.add('slate', body.spread(-2.55, -0.43, 0.004, [s * 0.86, s * 0.93, s].sort((a, b) => a - b)), { tint: GREY, id: 0.3 })
    body.add('metal', body.side(s, -2.55, -0.76, z => under(z) - 0.014, under, 0.007), { tint: 1.15 })
    // Dark grey lower side, in three parts so that the gaps of the door show, between two bright lines.
    for (const [from, to] of [[-2.55, -0.585], [-0.585, 0.83], [0.83, 2.26]]) {
      const reach = (y: number) => (z: number) => Math.max(y, body.low(z))
      body.add('slate', body.side(s, from, to, body.low, reach(0.455), 0.004), { tint: GREY })
      body.add('metal', body.side(s, from, to, reach(0.455), reach(0.473), 0.008), { tint: 1.15 })
    }
    body.box('metal', [0.014, 0.028, 2.1], [s * 0.862, 0.235, 0], { tint: 1.15 })
    for (const z of [1.487, -1.487]) body.add('metal', sheet(steps(0, Math.PI, 20), [0, 1], (a, v) => {
      const r = 0.367 + v * 0.05, y = 0.3 + r * Math.sin(a), at = z + r * Math.cos(a)
      return vec(s * (body.half(at, y) + 0.016), y, at)
    }), { tint: 1.15 })
    // The slanting post between the door glass and the small window behind it.
    for (const [role, wide, out] of [['metal', 0.034, 0.01], ['dark', 0.016, 0.013]] as const) body.add(role, sheet([-wide, wide], [0, 0.5, 1], (u, v) => {
      const y = 0.945 + v * 0.345, z = -0.53 + v * 0.24 + u
      return vec(s * (body.half(z, y) + out), y, z)
    }))
    // Marker lamps, handle and mirror.
    body.add('roof', body.side(s, 1.93, 2.07, flat(0.53), flat(0.575), 0.008))
    body.add('accent', body.side(s, -2.4, -2.26, flat(0.395), flat(0.435), 0.01))
    body.box('metal', [0.025, 0.035, 0.15], [s * 0.89, 0.8, -0.48], { tint: 0.6 })
    body.pole('metal', vec(s * 0.85, 0.95, 0.56), vec(s * 0.95, 0.985, 0.54), 0.03, 0.03, { tint: SILVER })
    body.box('metal', [0.17, 0.11, 0.09], [s * 1, 1.01, 0.56], { tint: SILVER })
    body.box('glass', [0.145, 0.085, 0.006], [s * 1, 1.01, 0.513])
  }
  // Room for the wheels in the bed, and the lid over the filler.
  for (const s of [1, -1]) body.box('dark', [0.2, 0.1, 0.8], [s * 0.67, 0.745, -1.487], { tint: 1.7 })
  body.add('metal', body.side(1, -2.2, -2.04, flat(0.575), flat(0.745), 0.004), { tint: SILVER })
  // The window at the back of the cab, between the sails.
  const pane = steps(-0.8, 0.8, 12)
  body.add('glass', sheet(pane, [-0.74, -0.5], (t, z) => body.inside(t, z, 0.012)), { tint: 0.55 })

  // Cowl hood: rises towards the windscreen and is open at the back.
  const rise = line([[0.93, 0.08], [1.3, 0.066], [2.05, 0.004]]), wide = line([[0.93, 0.36], [2.05, 0.25]])
  const scoop = (u: number, z: number, h = rise(z)) => body.over(u * wide(z) / body.half(z, body.top(z)), z, Math.abs(u) === 1 ? -0.004 : h)
  body.paint(sheet([-1, -0.72, -0.35, 0, 0.35, 0.72, 1], steps(0.93, 2.05, 8), (u, z) => scoop(u, z)))
  body.add('dark', sheet([-1, -0.72, 0, 0.72, 1], [0, 1], (u, v) => scoop(u, 0.93, v ? 0.08 : 0)))

  // Front: an egg-crate grille between two pairs of square lamps, with a strip of clear lamps under them.
  body.band(nose, 'metal', 0.83, flat(0.545), flat(0.812), 0.004, 1.1)
  body.band(nose, 'dark', 0.42, flat(0.56), flat(0.785), 0.01, 0.7)
  for (const x of steps(-0.39, 0.39, 13)) body.plate(nose, 'slate', [0.009, 0.22], 0.002, [x, 0.6725], 0.016, 1.1)
  for (const y of steps(0.6, 0.745, 4)) body.band(nose, 'slate', 0.415, flat(y - 0.0045), flat(y + 0.0045), 0.018, 1.1)
  // Bumpers: chrome, a black strip and two uprights.
  const chrome = (end: number, stop: number) => {
    const d = Math.sign(end)
    body.bumper('metal', end - d * 0.02, stop, 0.32, 0.2, 0.9)
    body.bumper('dark', end - d * 0.01, stop, 0.45, 0.05, 0.908)
    for (const x of [0.3, -0.3]) body.box('dark', [0.055, 0.22, 0.05], [x, 0.42, end - d * 0.025])
  }
  chrome(FRONT, 2.06)
  chrome(BACK, -2.44)
  // Tail lamps are in the bumper, which falls back a little to the sides.
  const bumper = (x: number, _: number, out: number) => BACK + 0.02 + 0.02 * Math.abs(x) / 0.75 - out
  for (const s of [1, -1]) {
    body.plate(nose, 'dark', [0.4, 0.15], 0.008, [s * 0.63, 0.715], 0.008)
    for (const x of [0.535, 0.725]) body.lamp(['head'], nose, [0.175, 0.115], 0.01, [s * x, 0.715], 0.014)
    body.plate(nose, 'metal', [0.38, 0.05], 0.006, [s * 0.63, 0.595], 0.012, 0.7)
    body.lamp(['tail', 'brake'], bumper, [0.25, 0.085], 0.008, [s * 0.59, 0.39], 0.006)
    body.lamp(['reverse'], bumper, [0.085, 0.085], 0.008, [s * 0.415, 0.39], 0.006)
    body.exhaust(s * 0.48, 0.265, -2.62, 0.034)
  }
  // The tailgate, with a hollow for the plate.
  body.band(tail, 'metal', 0.76, flat(0.555), flat(0.915), 0.006, SILVER)
  body.plate(tail, 'slate', [0.47, 0.2], 0.03, [0, 0.69], 0.01, 1)
  body.plate(tail, 'dark', [0.43, 0.165], 0.02, [0, 0.69], 0.013)
  numberPlate(body, 'ZZ4-86', ['line', 'blue'], 0.69, tail(0, 0.69, 0.02), 0.39)
  body.wipers()
  return assemble(body, 0.222, { role: 'slate', tint: 0.8, spokes: 5, wide: [0.02, 0.034], lip: 0.045, deep: 0.05 }, material)
}
