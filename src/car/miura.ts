import * as THREE from 'three'
import type { Role } from '../render/looks'
import { Kit, vec } from '../world/kit'
import { assemble, numberPlate, type Size } from './body'
import type { Specs } from './drive'
import { above, ahead, behind, beyond, cut, inside, loft, net, outline, Shell, turned, under, within, type Area } from './shell'

/** Lamborghini Miura P400 S, on 15-inch wheels. Where the numbers come from is in docs/car-notes.md. */
export const MIURA: Size = { length: 4.36, width: 1.76, height: 1.055, wheelbase: 2.5, front: 1.4, rear: 1.4, wheel: 0.335, tyre: 0.22, lean: 0.6 }
/** 1,293 kg with a driver, and a V12 that lies across the car behind the seats: 370 hp at 7,700 rpm and 388 Nm at 5,500. The balance is a guess. */
export const MIURA_SPECS: Specs = {
  size: MIURA, mass: 1368, front: 0.44, grip: 1.03, air: 0.4, brakes: { hold: 0.94 }, gears: [10.29, 7.08, 5, 4.08, 3.33],
  engine: { power: 272000, tuned: 0.86, idle: 105, clutch: 490, best: 530, wide: 460, peak: 806, down: 400, up: 815, heavy: 0.12, red: 7700 },
}

const SIDES = [0.79, 0.85, 0.88, 0.81, 0.64, 0.42, 0.21]
const LOWER = net([
  [1.8, 0.3, [0.66, 0.67, 0.66, 0.6, 0.5, 0.35, 0.18], [0.22, 0.21, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2]],
  [1.97, 0.36, [0.73, 0.75, 0.75, 0.68, 0.54, 0.37, 0.19], [0.27, 0.275, 0.28, 0.28, 0.28, 0.28, 0.28, 0.28]],
  [2.181, 0.4, [0.77, 0.8, 0.8, 0.73, 0.57, 0.39, 0.2], [0.3, 0.35, 0.39, 0.42, 0.43, 0.43, 0.43, 0.43]],
  [2.02, 0.36, [0.79, 0.83, 0.845, 0.77, 0.6, 0.41, 0.2], [0.29, 0.36, 0.44, 0.5, 0.51, 0.5, 0.49, 0.49]],
  [1.8, 0.28, [0.8, 0.85, 0.865, 0.8, 0.62, 0.42, 0.21], [0.27, 0.36, 0.47, 0.585, 0.605, 0.585, 0.57, 0.57]],
  [1.52, 0.16, SIDES, [0.24, 0.36, 0.51, 0.68, 0.715, 0.675, 0.65, 0.65]],
  [1.25, 0.06, SIDES, [0.14, 0.33, 0.53, 0.74, 0.78, 0.73, 0.7, 0.7]],
  [0.95, 0, [0.79, 0.85, 0.87, 0.81, 0.65, 0.42, 0.21], [0.13, 0.32, 0.53, 0.75, 0.805, 0.765, 0.745, 0.745]],
  [0.6, 0, [0.77, 0.83, 0.855, 0.8, 0.65, 0.43, 0.22], [0.12, 0.3, 0.52, 0.71, 0.77, 0.775, 0.775, 0.775]],
  [0.2, 0, [0.76, 0.82, 0.85, 0.8, 0.66, 0.43, 0.22], [0.12, 0.3, 0.49, 0.655, 0.72, 0.74, 0.74, 0.74]],
  [-0.3, 0, [0.76, 0.82, 0.85, 0.8, 0.66, 0.43, 0.22], [0.12, 0.3, 0.5, 0.665, 0.725, 0.73, 0.73, 0.73]],
  [-0.75, 0, [0.77, 0.835, 0.865, 0.815, 0.66, 0.43, 0.22], [0.12, 0.3, 0.53, 0.745, 0.805, 0.8, 0.795, 0.795]],
  [-1.1, 0, [0.79, 0.86, 0.888, 0.825, 0.66, 0.43, 0.22], [0.14, 0.33, 0.58, 0.82, 0.875, 0.865, 0.855, 0.855]],
  [-1.4, 0, [0.79, 0.86, 0.888, 0.82, 0.65, 0.43, 0.22], [0.16, 0.35, 0.59, 0.805, 0.86, 0.855, 0.845, 0.845]],
  [-1.75, -0.05, [0.77, 0.84, 0.86, 0.8, 0.63, 0.42, 0.21], [0.28, 0.4, 0.56, 0.7, 0.75, 0.76, 0.76, 0.76]],
  [-2.08, -0.12, [0.72, 0.78, 0.79, 0.74, 0.6, 0.4, 0.2], [0.36, 0.45, 0.55, 0.635, 0.675, 0.685, 0.685, 0.685]],
  [-2.225, -0.14, [0.7, 0.75, 0.765, 0.72, 0.59, 0.4, 0.2], [0.4, 0.47, 0.55, 0.62, 0.65, 0.655, 0.655, 0.655]],
  [-2.205, -0.14, [0.69, 0.74, 0.75, 0.71, 0.58, 0.39, 0.2], [0.38, 0.43, 0.48, 0.5, 0.5, 0.5, 0.5, 0.5]],
  [-2.09, -0.14, [0.65, 0.68, 0.69, 0.65, 0.54, 0.37, 0.19], [0.36, 0.365, 0.37, 0.37, 0.37, 0.37, 0.37, 0.37]],
  [-1.85, -0.08, [0.58, 0.6, 0.6, 0.57, 0.48, 0.33, 0.17], [0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3]],
], 1.019)
const CABIN = net([
  [0.78, 0.35, [0.66, 0.62, 0.52, 0.36, 0.18], [0.7, 0.73, 0.75, 0.76, 0.765, 0.765]],
  [0.64, 0.3, [0.7, 0.64, 0.54, 0.38, 0.19], [0.7, 0.78, 0.815, 0.83, 0.835, 0.835]],
  [0.35, 0.22, [0.71, 0.62, 0.515, 0.37, 0.19], [0.7, 0.85, 0.91, 0.935, 0.945, 0.945]],
  [0.05, 0.15, [0.72, 0.6, 0.5, 0.36, 0.18], [0.7, 0.91, 1, 1.025, 1.035, 1.04]],
  [-0.25, 0, [0.72, 0.6, 0.5, 0.36, 0.18], [0.7, 0.93, 1.035, 1.055, 1.062, 1.064]],
  [-0.6, 0, [0.72, 0.6, 0.5, 0.36, 0.18], [0.7, 0.91, 1, 1.03, 1.04, 1.04]],
  [-1, 0, [0.7, 0.58, 0.48, 0.35, 0.18], [0.7, 0.85, 0.92, 0.95, 0.96, 0.96]],
  [-1.45, 0, [0.64, 0.55, 0.46, 0.34, 0.17], [0.68, 0.78, 0.82, 0.84, 0.85, 0.85]],
  [-1.85, 0, [0.55, 0.49, 0.42, 0.31, 0.16], [0.6, 0.68, 0.705, 0.715, 0.72, 0.72]],
  [-2.05, 0, [0.5, 0.45, 0.38, 0.29, 0.15], [0.5, 0.55, 0.57, 0.58, 0.58, 0.58]],
])

export function buildMiura(material: (role: Role) => THREE.Material) {
  const shell = new Shell({ size: MIURA }), ARCH = 0.36, MIDDLE = 0.335
  const clear = shell.arches(ARCH, MIDDLE)
  const lower = cut(loft(LOWER, 6), clear), cabin = loft(CABIN, 8), flanks = cut(lower, beyond(0.7)), front = cut(lower, ahead(1.2)), back = cut(lower, behind(-1.7))
  const door = outline('side', [[0.6, 0.27], [0.6, 0.27], [0.59, 0.55], [0.55, 0.9], [0.55, 0.9], [-0.62, 0.9], [-0.62, 0.9], [-0.55, 0.68], [-0.4, 0.45], [-0.26, 0.27], [-0.26, 0.27]])
  const rear: Area = c => -0.79 - c[2]
  shell.paint('verde', cut(loft(LOWER, 5), clear), [[beyond(0.7), door], [rear]])
  shell.paint('verde', loft(CABIN, 5), [[rear]])

  // Glass, and the stack of slats behind each door.
  shell.pane(cabin, [ahead(0)], outline('end', [[-0.62, 0.79], [0.62, 0.79], [0.62, 0.79], [0.55, 0.9], [0.47, 0.985], [0.47, 0.985], [0.3, 1.01], [0, 1.018], [-0.3, 1.01], [-0.47, 0.985], [-0.47, 0.985], [-0.55, 0.9]]), 0.017)
  const side = outline('side', [[0.38, 0.725], [0.38, 0.725], [-0.01, 0.96], [-0.01, 0.96], [-0.2, 0.995], [-0.5, 0.985], [-0.69, 0.95], [-0.69, 0.95], [-0.49, 0.72], [-0.49, 0.72], [0, 0.715]])
  const slats: Area = c => -0.24 - c[2] - (c[1] - 0.75) * 0.75
  shell.patch('dark', cabin, [side])
  shell.patch('glass', cabin, [inside(side, 0.014), c => -slats(c) - 0.02], 0.007, 0.55)
  for (let y = 0.745; y < 0.95; y += 0.04) shell.patch('slate', cabin, [inside(side, 0.01), slats, above(y), under(y + 0.02)], 0.016, 1.5)
  // Six slats instead of a rear window.
  const deck = cut(loft(CABIN, 16), behind(-0.7)), taper: Area = c => 0.5 + (c[2] + 0.74) * 0.09 - c[0]
  shell.patch('dark', deck, [behind(-0.74), ahead(-1.68), taper], 0.004, 0.6)
  for (let k = 0; k < 6; k++) { const z = -0.76 - k * 0.155; shell.patch('dark', deck, [inside(taper, 0.008), behind(z), ahead(z - 0.1)], 0.022, 1.35) }

  // Front: a black mouth with the bumper across it, grilles in the bonnet.
  const mouth = outline('end', [[-0.68, 0.3], [0, 0.3], [0.68, 0.3], [0.72, 0.35], [0.66, 0.385], [0, 0.39], [-0.66, 0.385], [-0.72, 0.35]])
  shell.patch('dark', front, [mouth], 0.004, 0.7)
  shell.patch('dark', front, [above(0.375), under(0.402), behind(2.3)], 0.014, 1.4)
  shell.both(s => shell.box('metal', [0.2, 0.05, 0.05], [s * 0.53, 0.338, 1.88], { turn: s * 0.3 }).box('roof', [0.05, 0.045, 0.05], [s * 0.66, 0.338, 1.795], { turn: s * 0.5, tint: 1.15 }))
  for (const x of [0.06]) shell.patch('dark', front, [beyond(x), within(0.36), ahead(1.38), behind(1.55), above(0.5)], 0.004, 0.7)
  for (let x = 0.075; x < 0.355; x += 0.022) shell.patch('slate', front, [beyond(x), within(x + 0.007), ahead(1.385), behind(1.545), above(0.5)], 0.009, 0.8)
  shell.patch('gold', front, [outline('above', [[-0.026, 1.86], [0.026, 1.86], [0.026, 1.86], [0.024, 1.895], [0, 1.92], [-0.024, 1.895], [-0.026, 1.86]]), above(0.45)], 0.006)

  // Headlamps: they lie in the bonnet and look at the sky, between black lashes. Switched on, they turn up about their front edge.
  const X = 0.6, Z = 1.6, socket = outline('above', Array.from({ length: 16 }, (_, k): [number, number] => { const a = k * Math.PI / 8; return [X + 0.128 * Math.cos(a), Z + 0.215 * Math.sin(a)] })), top = above(0.42)
  shell.patch('dark', front, [socket, top], 0.004, 0.6)
  for (let k = -7; k <= 7; k++) { const x = X + k * 0.0165; shell.patch('dark', front, [inside(socket, 0.003), top, beyond(x - 0.004), within(x + 0.004), c => Math.hypot(c[0] - X, c[2] - Z) - 0.121], 0.012, 2.2) }
  const spot = front.filter(c => c[1] > 0.42).reduce((best, c) => Math.hypot(c[0] - X, c[2] - Z) < Math.hypot(best[0] - X, best[2] - Z) ? c : best), slope = Math.atan2(spot[5], spot[4])
  const pod = shell.pod = { kit: new Kit(), lit: new Kit(), hinge: vec(0, spot[1] - 0.118 * Math.sin(slope), Z + 0.118 * Math.cos(slope)), turn: 0.62 }
  shell.both(s => {
    const lay = (g: THREE.BufferGeometry) => g.rotateX(slope - Math.PI / 2).translate(s * X, spot[1] - 0.004, Z)
    pod.kit.add('dark', lay(turned([[0.105, -0.1], [0.112, -0.02], [0.112, 0.004]])), { tint: 0.8 })
    pod.kit.add('metal', lay(turned([[0.112, 0.002], [0.112, 0.013], [0.1, 0.015], [0.098, 0.008]])))
    pod.kit.add('metal', lay(turned([[0.1, 0.008], [0.06, 0.02], [0, 0.024]])), { tint: 0.8 })
    pod.kit.add('metal', lay(turned([[0.04, 0.0235], [0.037, 0.026]])), { tint: 0.6 })
    pod.lit.add('lamp', lay(turned([[0.097, 0.013], [0.06, 0.026], [0, 0.03]])), { tint: 4 })
  })

  // Rear: a black mesh under the lip, long lamps in it and two exhausts.
  const panel = outline('end', [[-0.68, 0.395], [0.68, 0.395], [0.68, 0.395], [0.7, 0.44], [0.68, 0.485], [0.68, 0.485], [-0.68, 0.485], [-0.68, 0.485], [-0.7, 0.44], [-0.68, 0.395]])
  shell.patch('dark', back, [panel], 0.004, 0.7)
  for (let y = 0.405; y < 0.48; y += 0.022) shell.patch('slate', back, [inside(panel, 0.008), above(y), under(y + 0.006)], 0.008, 0.8)
  const lamp: Area[] = [above(0.505), under(0.585), beyond(0.42), within(0.7)]
  shell.patch('metal', back, [above(0.497), under(0.593), beyond(0.41), within(0.71)], 0.006)
  shell.patch('accent', back, lamp, 0.01, 1.2)
  shell.patch('roof', back, [...lamp, beyond(0.62)], 0.013, 1.6)
  shell.patch('metal', back, [...lamp, within(0.48)], 0.013, 0.9)
  shell.patch('line', back, [...lamp, within(0.48)], 0.016, 4, shell.lit.reverse)
  shell.patch('glow', back, [...lamp, beyond(0.485), within(0.615)], 0.014, 0.4, shell.lit.tail)
  shell.patch('glow', back, [...lamp, beyond(0.485), within(0.615)], 0.017, 4, shell.lit.brake)
  numberPlate(shell, 'P400-L12', ['dark', 'line'], 0.55, -2.238)
  shell.both(s => { shell.pole('metal', vec(s * 0.42, 0.37, -1.95), vec(s * 0.42, 0.362, -2.13), 0.042, 0.042, { tint: 0.85 }).pole('dark', vec(s * 0.42, 0.365, -2.05), vec(s * 0.42, 0.362, -2.133), 0.034, 0.034, { tint: 0.4 }); shell.pipes.push(vec(s * 0.42, 0.362, -2.16)) })

  // The golden sill, with an opening in front of the rear wheel.
  shell.patch('gold', flanks, [under(0.255), ahead(-0.92), behind(0.95)], 0.006, 1.4)
  shell.patch('dark', flanks, [outline('side', [[-0.62, 0.235], [-0.62, 0.235], [-0.88, 0.235], [-0.88, 0.235], [-0.88, 0.13], [-0.88, 0.13], [-0.72, 0.15]])], 0.01, 0.8)
  shell.patch('roof', flanks, [above(0.425), under(0.455), ahead(1.76), behind(1.79)], 0.008, 1.15)
  shell.hollows(ARCH, MIDDLE, 0.77)
  for (const x of [0.44, -0.08]) shell.pole('dark', vec(x, 0.805, 0.72), vec(x - 0.4, 0.868, 0.54), 0.007, 0.005)
  shell.box('dark', [1.52, 0.5, 1.72], [0, 0.4, 0], { tint: 0.5 }).box('dark', [0.95, 0.04, 3.2], [0, 0.2, 0], { tint: 0.5 })
  return assemble(shell, 0.2, { role: 'gold', tint: 1.45, spokes: 10, pair: 0.07, wide: [0.022, 0.03], lip: 0.02, deep: 0.03 }, material)
}
