import type * as THREE from 'three'
import type { Role } from '../render/looks'
import { vec } from '../world/kit'
import { assemble, Body, line, numberPlate, sheet, steps, type Size } from './body'
import { FOUR, type Specs } from './drive'

/** Mazda 808 coupé. Where the numbers come from is in docs/car-notes.md. */
export const MAZDA: Size = { length: 4.075, width: 1.595, height: 1.355, wheelbase: 2.31, front: 1.3, rear: 1.29, wheel: 0.292, tyre: 0.175 }
/** 850 kg and 44 kW as sold, with a driver. The balance is a guess. The gears are its three-speed automatic, with a guessed 3.9 axle and converter. */
export const MAZDA_SPECS: Specs = { size: MAZDA, mass: 925, engine: { ...FOUR, power: 44000 }, front: 0.54, brakes: { hold: 0.84 }, gears: [9.59, 5.69, 3.9], converter: 2 }

export function buildMazda(material: (role: Role) => THREE.Material) {
  const FRONT = 1.96, BACK = FRONT - MAZDA.length
  const body = new Body({
    size: MAZDA, paint: ['gold', 1], nose: 1.86, tail: -2.03, door: [-0.47, 0.65], roof: [-0.95, 0.2], arch: [0.345, 0.27],
    plan: [[-2.03, 0.7], [-1.95, 0.735], [-1.7, 0.765], [-1.155, 0.7855], [-0.5, 0.775], [0.4, 0.778], [1.155, 0.7855], [1.5, 0.77], [1.75, 0.74], [1.86, 0.7]],
    tuck: [[0.2, -0.04], [0.285, -0.03], [0.42, -0.018], [0.432, 0], [0.6, 0], [0.72, -0.004], [0.8, -0.02], [0.9, -0.055], [1, -0.1], [1.3, -0.225]],
    top: [[-2.03, 0.8], [-2, 0.86], [-1.9, 0.895], [-1.5, 0.965], [-1.25, 1.06], [-0.95, 1.19], [-0.7, 1.26], [-0.35, 1.29], [-0.05, 1.295], [0.12, 1.285], [0.2, 1.265], [0.65, 0.885], [1.2, 0.86], [1.65, 0.81], [1.8, 0.78], [1.86, 0.755]],
    crown: [[-2.03, 0.005], [-1.9, 0.015], [-1.5, 0.045], [-0.95, 0.055], [-0.35, 0.065], [0.2, 0.05], [0.65, 0.045], [1.2, 0.04], [1.86, 0.01]],
    bulge: [[-2.03, -0.03], [-0.95, -0.05], [-0.35, 0], [0.2, 0.06], [0.65, 0.12], [1.5, 0.05], [1.86, 0.045]],
    sill: [[-2.03, 0.44], [-1.6, 0.33], [-0.82, 0.22], [0.82, 0.22], [1.55, 0.26], [1.86, 0.27]], lean: [-0.02, -0.01],
    windows: [[-1.02, -0.5], [-0.42, 0.52]], frame: 'metal',
    belt: [[-1.04, 0.99], [-0.75, 0.94], [-0.45, 0.915], [0.53, 0.905]],
    sash: [[-1.04, 1.06], [-0.8, 1.165], [-0.6, 1.215], [-0.4, 1.235], [0.1, 1.225], [0.17, 1.19], [0.53, 0.91]],
  })
  const { nose, tail } = body
  // Front: a honeycomb grille that dips in the middle, between two pairs of round lamps.
  const foot = line([[-0.33, 0.6], [-0.28, 0.555], [0, 0.525], [0.28, 0.555], [0.33, 0.6]]), brow = line([[-0.7, 0.748], [0, 0.752], [0.7, 0.748]])
  body.band(nose, 'metal', 0.335, x => foot(x) - 0.012, brow, 0.006)
  body.band(nose, 'dark', 0.32, foot, x => brow(x) - 0.012, 0.01, 0.6)
  for (let row = 0; row < 4; row++) for (let i = -5; i <= 5; i++) {
    const x = (i + (row % 2) / 2) * 0.056, y = 0.713 - row * 0.043
    if (Math.abs(x) > 0.3 || y - 0.022 < foot(x)) continue
    const cell = steps(0, 5, 5).map(k => [x + 0.021 * Math.sin(k * Math.PI / 3), y + 0.021 * Math.cos(k * Math.PI / 3)])
    // Two thin rings of a hexagon, one inside the other, leave a bar between the cells.
    body.add('dark', sheet([0, 1, 2, 3, 4, 5, 6], [1, 1.3], (k, r) => { const [a, b] = cell[k % 6], X = x + (a - x) * r, Y = y + (b - y) * r; return vec(X, Y, nose(X, Y, 0.014)) }), { tint: 2.4, id: 0.4 })
  }
  body.plate(nose, 'metal', [0.075, 0.035], 0.01, [0, 0.705], 0.022)
  body.bumper('metal', FRONT, 1.68, 0.4, 0.085, 0.775)
  body.bumper('metal', BACK, -1.86, 0.5, 0.095, 0.775)
  for (const s of [1, -1]) {
    body.plate(nose, 'slate', [0.345, 0.185], 0.04, [s * 0.512, 0.65], 0.008, 0.6)
    for (const x of [0.43, 0.595]) {
      body.plate(nose, 'dark', [0.156, 0.156], 0.0779, [s * x, 0.652], 0.018)
      body.lamp(['head'], nose, [0.13, 0.13], 0.0649, [s * x, 0.652], 0.024)
    }
    // The bright strip over the lamps, and the ribbed panel round the corner.
    body.plate(nose, 'metal', [0.36, 0.012], 0.004, [s * 0.517, 0.746], 0.02)
    body.add('metal', body.side(s, 1.77, 1.857, () => 0.565, () => 0.735, 0.006), { tint: 0.8 })
    body.box('roof', [0.16, 0.05, 0.02], [s * 0.46, 0.36, nose(0.46, 0.36, 0.004)])
    // Marker lamps, handle, mirror and the strip along the sill.
    body.add('metal', body.side(s, 1.53, 1.69, () => 0.612, () => 0.68, 0.006))
    body.add('roof', body.side(s, 1.555, 1.675, () => 0.622, () => 0.67, 0.01))
    body.add('metal', body.side(s, -1.97, -1.83, () => 0.685, () => 0.75, 0.006))
    body.add('accent', body.side(s, -1.955, -1.845, () => 0.695, () => 0.74, 0.01))
    body.box('metal', [0.03, 0.03, 0.16], [s * 0.755, 0.795, -0.34])
    body.box('metal', [0.012, 0.02, 1.55], [s * 0.752, 0.245, 0])
    body.pole('metal', vec(s * 0.715, 0.9, 0.44), vec(s * 0.81, 0.955, 0.42), 0.012, 0.012)
    body.pole('metal', vec(s * 0.81, 0.965, 0.47), vec(s * 0.81, 0.965, 0.41), 0.03, 0.058)
    body.pole('metal', vec(s * 0.81, 0.965, 0.485), vec(s * 0.81, 0.965, 0.47), 0.001, 0.03)
    body.pole('glass', vec(s * 0.81, 0.965, 0.411), vec(s * 0.81, 0.965, 0.409), 0.056, 0.001)
    // Vent behind the side window, and ribbed bright strips beside the rear one.
    body.add('dark', body.side(s, -1.13, -1.045, () => 0.985, z => body.top(z) - 0.035, 0.006))
    for (const z of steps(-1.42, -1, 6)) body.add('metal', sheet([0.8, 0.94], [0, 0.055], (t, d) => body.over(s * t, z + d, 0.012 + d * 0.25)), { tint: 0.85 })
    // Tail lamps in a bright panel: amber outside, then red, then white.
    body.plate(tail, 'metal', [0.5, 0.15], 0.03, [s * 0.41, 0.7], 0.006)
    body.plate(tail, 'slate', [0.47, 0.125], 0.022, [s * 0.41, 0.7], 0.01)
    body.plate(tail, 'roof', [0.13, 0.105], 0.015, [s * 0.57, 0.7], 0.018)
    body.lamp(['tail'], tail, [0.05, 0.035], 0.004, [s * 0.57, 0.668], 0.022)
    body.lamp(['tail', 'brake'], tail, [0.11, 0.105], 0.015, [s * 0.44, 0.7], 0.018)
    body.lamp(['reverse'], tail, [0.055, 0.105], 0.012, [s * 0.345, 0.7], 0.018)
  }
  for (const [role, inset, out, tint] of [['metal', 0, 0.004, 1], ['glass', 0.02, 0.008, 0.55]] as const)
    body.add(role, body.spread(-1.47 + inset, -0.97 - inset, out, steps(-0.78 + inset, 0.78 - inset, 12)), { tint })
  body.paint(body.side(1, -1.45, -1.29, () => 0.74, () => 0.86, 0.004))
  body.wipers()
  numberPlate(body, 'MZD-808', ['dark', 'line'], 0.34, FRONT - 0.02)
  numberPlate(body, 'MZD-808', ['dark', 'line'], 0.43, BACK + 0.03)
  body.exhaust(-0.45, 0.27, -2.07)
  return assemble(body, 0.195, { role: 'metal', tint: 0.75, spokes: 8, wide: [0.012, 0.02], lip: 0.055, deep: 0.05 }, material)
}
