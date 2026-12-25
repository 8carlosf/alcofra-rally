import * as THREE from 'three'
import type { Role } from '../render/looks'
import { vec } from '../world/kit'
import { assemble, numberPlate, sheet, type Size } from './body'
import type { Specs } from './drive'
import { above, ahead, behind, beyond, cut, inside, loft, net, outline, Shell, turned, under, within, type Area } from './shell'

/** Mazda MX-5 Miata of 1990, the first one, with its roof up. Where the numbers come from is in docs/car-notes.md. */
export const MIATA: Size = { length: 3.97, width: 1.675, height: 1.235, wheelbase: 2.265, front: 1.41, rear: 1.42, wheel: 0.289, tyre: 0.185, lean: 0.8 }
/** 980 kg with a driver, 115 hp at 6,500 rpm and 136 Nm at 5,500. Not tuned: light and well geared, it does without. Its balance and axle ratio are guesses. */
export const MIATA_SPECS: Specs = {
  size: MIATA, mass: 1055, front: 0.51, grip: 1.04, brakes: { hold: 1 }, gears: [13.48, 8.12, 5.72, 4.3, 3.5],
  engine: { power: 86000, tuned: 1.15, idle: 89, clutch: 420, best: 540, wide: 480, peak: 681, down: 350, up: 735, heavy: 0.03, red: 7000 },
}

const LOWER = net([
  [1.85, 0.36, [0.66, 0.68, 0.68, 0.62, 0.5, 0.35, 0.17], [0.19, 0.18, 0.175, 0.17, 0.17, 0.17, 0.17, 0.17]],
  [1.925, 0.36, [0.72, 0.755, 0.76, 0.69, 0.55, 0.37, 0.19], [0.19, 0.24, 0.27, 0.28, 0.28, 0.28, 0.28, 0.28]],
  [1.935, 0.35, [0.74, 0.785, 0.795, 0.72, 0.57, 0.39, 0.19], [0.19, 0.32, 0.4, 0.42, 0.42, 0.42, 0.42, 0.42]],
  [1.87, 0.32, [0.745, 0.795, 0.81, 0.745, 0.585, 0.39, 0.2], [0.18, 0.35, 0.47, 0.52, 0.525, 0.52, 0.52, 0.52]],
  [1.69, 0.25, [0.75, 0.8, 0.82, 0.755, 0.6, 0.4, 0.2], [0.17, 0.35, 0.52, 0.625, 0.645, 0.63, 0.625, 0.625]],
  [1.4, 0.14, [0.75, 0.805, 0.835, 0.77, 0.61, 0.41, 0.2], [0.16, 0.35, 0.56, 0.72, 0.745, 0.72, 0.71, 0.71]],
  [1.13, 0.05, [0.75, 0.81, 0.837, 0.775, 0.62, 0.42, 0.21], [0.16, 0.35, 0.56, 0.735, 0.77, 0.76, 0.755, 0.755]],
  [0.8, 0, [0.73, 0.79, 0.82, 0.775, 0.63, 0.42, 0.21], [0.16, 0.33, 0.54, 0.725, 0.785, 0.79, 0.79, 0.79]],
  [0.4, 0, [0.72, 0.775, 0.805, 0.77, 0.64, 0.42, 0.21], [0.16, 0.32, 0.52, 0.7, 0.775, 0.79, 0.79, 0.79]],
  [-0.1, 0, [0.72, 0.775, 0.805, 0.77, 0.64, 0.42, 0.21], [0.16, 0.32, 0.52, 0.7, 0.775, 0.79, 0.79, 0.79]],
  [-0.55, 0, [0.72, 0.775, 0.805, 0.77, 0.64, 0.42, 0.21], [0.16, 0.32, 0.52, 0.7, 0.775, 0.79, 0.79, 0.79]],
  [-0.85, 0, [0.735, 0.79, 0.825, 0.78, 0.64, 0.42, 0.21], [0.16, 0.33, 0.54, 0.715, 0.79, 0.8, 0.8, 0.8]],
  [-1.13, 0, [0.75, 0.81, 0.843, 0.785, 0.64, 0.42, 0.21], [0.17, 0.35, 0.56, 0.735, 0.8, 0.815, 0.815, 0.815]],
  [-1.45, -0.02, [0.74, 0.8, 0.835, 0.775, 0.63, 0.42, 0.21], [0.2, 0.36, 0.56, 0.72, 0.79, 0.81, 0.815, 0.815]],
  [-1.76, -0.07, [0.72, 0.775, 0.8, 0.75, 0.61, 0.41, 0.2], [0.23, 0.37, 0.54, 0.685, 0.75, 0.77, 0.775, 0.775]],
  [-1.96, -0.16, [0.7, 0.75, 0.77, 0.73, 0.59, 0.4, 0.2], [0.25, 0.38, 0.51, 0.62, 0.68, 0.7, 0.705, 0.705]],
  [-1.99, -0.19, [0.68, 0.73, 0.745, 0.7, 0.57, 0.39, 0.2], [0.25, 0.37, 0.47, 0.525, 0.545, 0.55, 0.55, 0.55]],
  [-2.065, -0.22, [0.7, 0.75, 0.765, 0.715, 0.58, 0.39, 0.2], [0.25, 0.34, 0.42, 0.455, 0.465, 0.465, 0.465, 0.465]],
  [-2.045, -0.22, [0.66, 0.68, 0.68, 0.64, 0.53, 0.36, 0.18], [0.22, 0.25, 0.27, 0.28, 0.28, 0.28, 0.28, 0.28]],
  [-1.9, -0.2, [0.6, 0.61, 0.61, 0.57, 0.48, 0.33, 0.17], [0.18, 0.18, 0.18, 0.18, 0.18, 0.18, 0.18, 0.18]],
], 1.0207)
const CABIN = net([
  [0.72, 0.3, [0.66, 0.62, 0.54, 0.38, 0.19], [0.67, 0.76, 0.77, 0.775, 0.78, 0.78]],
  [0.55, 0.22, [0.7, 0.65, 0.57, 0.4, 0.2], [0.67, 0.83, 0.86, 0.875, 0.88, 0.88]],
  [0.28, 0.18, [0.71, 0.63, 0.55, 0.39, 0.2], [0.67, 0.97, 1.02, 1.045, 1.05, 1.05]],
  [0.04, 0.14, [0.71, 0.61, 0.53, 0.38, 0.19], [0.67, 1.08, 1.155, 1.18, 1.19, 1.19]],
  [-0.22, 0, [0.71, 0.61, 0.53, 0.38, 0.19], [0.67, 1.1, 1.2, 1.228, 1.24, 1.242]],
  [-0.55, 0, [0.71, 0.61, 0.53, 0.38, 0.19], [0.67, 1.09, 1.19, 1.22, 1.23, 1.23]],
  [-0.8, 0, [0.7, 0.61, 0.53, 0.38, 0.19], [0.67, 1.06, 1.16, 1.195, 1.205, 1.205]],
  [-1, 0, [0.68, 0.6, 0.52, 0.37, 0.19], [0.67, 1, 1.08, 1.11, 1.12, 1.12]],
  [-1.16, 0, [0.65, 0.58, 0.5, 0.36, 0.18], [0.67, 0.86, 0.89, 0.91, 0.92, 0.92]],
  [-1.22, 0, [0.6, 0.55, 0.47, 0.34, 0.17], [0.66, 0.7, 0.71, 0.72, 0.72, 0.72]],
])

export function buildMiata(material: (role: Role) => THREE.Material) {
  const shell = new Shell({ size: MIATA }), ARCH = 0.325, MIDDLE = 0.3
  const clear = shell.arches(ARCH, MIDDLE)
  const lower = cut(loft(LOWER, 6), clear), cabin = loft(CABIN, 8), flanks = cut(lower, beyond(0.68)), front = cut(lower, ahead(1)), back = cut(lower, behind(-1.6))
  const door = outline('side', [[0.53, 0.25], [0.53, 0.25], [0.55, 0.5], [0.52, 0.72], [0.45, 0.9], [0.45, 0.9], [-0.62, 0.9], [-0.62, 0.9], [-0.61, 0.6], [-0.52, 0.25], [-0.52, 0.25]])
  const bonnet = outline('above', [[-0.62, 0.62], [0.62, 0.62], [0.62, 0.62], [0.58, 1.1], [0.5, 1.45], [0.36, 1.61], [0, 1.67], [-0.36, 1.61], [-0.5, 1.45], [-0.58, 1.1]])
  const boot = outline('above', [[-0.52, -1.27], [0.52, -1.27], [0.52, -1.27], [0.53, -1.6], [0.5, -2.1], [0.5, -2.1], [-0.5, -2.1]])
  shell.paint('red', cut(loft(LOWER, 5), clear), [[beyond(0.68), door], [above(0.5), bonnet], [above(0.52), boot]])
  // The hood is cloth, the frame of the windscreen is painted.
  const cloth: Area = c => Math.min((c[1] - 1.15) * 0.4 - c[2], Math.max(c[1] - 1.05, -0.6 - c[2]))
  shell.patch('red', cabin, [c => -cloth(c)], 0)
  shell.patch('dark', cabin, [cloth], 0, 1.25)
  shell.pane(cabin, [ahead(0.02)], outline('end', [[-0.63, 0.83], [0.63, 0.83], [0.63, 0.83], [0.58, 0.97], [0.505, 1.12], [0.505, 1.12], [0.3, 1.15], [0, 1.158], [-0.3, 1.15], [-0.505, 1.12], [-0.505, 1.12], [-0.58, 0.97]]), 0.018)
  shell.pane(cabin, [behind(-0.6)], outline('end', [[-0.42, 0.91], [0.42, 0.91], [0.47, 0.95], [0.44, 1.05], [0.36, 1.085], [0, 1.1], [-0.36, 1.085], [-0.44, 1.05], [-0.47, 0.95]]), 0.016)
  const side = outline('side', [[0.38, 0.8], [0.38, 0.8], [0.02, 1.085], [0.02, 1.085], [-0.2, 1.125], [-0.48, 1.11], [-0.62, 1.05], [-0.7, 0.93], [-0.72, 0.8], [-0.72, 0.8]]), bar = (c: number[]) => c[2] - 0.19
  shell.patch('dark', cabin, [side])
  for (const part of [(c: number[]) => bar(c) - 0.012, (c: number[]) => -0.012 - bar(c)]) shell.patch('glass', cabin, [inside(side, 0.016), part], 0.007, 0.55)

  // Front: one smiling mouth, clear lamps under the folding ones.
  shell.patch('dark', front, [outline('end', [[-0.44, 0.345], [-0.35, 0.275], [0, 0.245], [0.35, 0.275], [0.44, 0.345], [0.35, 0.365], [0, 0.36], [-0.35, 0.365]])], 0.004, 0.6)
  shell.patch('metal', front, [outline('end', [[0.4, 0.495], [0.5, 0.48], [0.62, 0.485], [0.67, 0.51], [0.6, 0.53], [0.46, 0.532]])], 0.006, 0.95)
  shell.patch('roof', front, [beyond(0.68), above(0.36), under(0.4), ahead(1.49), behind(1.63)], 0.006, 1.15)

  shell.wink('red', loft(LOWER.slice(2, 9), 14), [0.37, 0.6], [1.55, 1.31], 0.85, [0.077, 0.077])

  // Rear: oval lamps, amber outside and red inside with a clear round one.
  const oval = outline('end', [[0.36, 0.575], [0.4, 0.52], [0.54, 0.505], [0.67, 0.515], [0.735, 0.565], [0.715, 0.63], [0.6, 0.66], [0.43, 0.65]])
  shell.patch('dark', back, [oval], 0.004)
  shell.patch('accent', back, [inside(oval, 0.01), within(0.6)], 0.008, 1.5)
  shell.patch('roof', back, [inside(oval, 0.01), beyond(0.605)], 0.008, 1.6)
  const disc: Area = c => 0.04 - Math.hypot(c[0] - 0.435, c[1] - 0.585)
  shell.patch('metal', back, [disc], 0.012, 0.9)
  shell.patch('line', back, [disc], 0.015, 4, shell.lit.reverse)
  shell.patch('glow', back, [inside(oval, 0.01), beyond(0.485), within(0.6)], 0.011, 0.4, shell.lit.tail)
  shell.patch('glow', back, [inside(oval, 0.01), beyond(0.485), within(0.6)], 0.014, 4, shell.lit.brake)
  shell.patch('red', back, [above(0.44), under(0.452)], 0.003, 0.6)
  shell.patch('accent', back, [above(0.725), under(0.742), within(0.09), behind(-1.8)], 0.006, 0.7)
  shell.patch('accent', flanks, [above(0.36), under(0.4), behind(-1.62), ahead(-1.74)], 0.007, 0.8)
  shell.patch('roof', flanks, [above(0.522), under(0.558), ahead(0.63), behind(0.68)], 0.008, 1.15)
  numberPlate(shell, 'MX5-NA16', ['line', 'dark'], 0.585, -2.03, 0.42)
  shell.pole('metal', vec(-0.45, 0.23, -1.7), vec(-0.45, 0.225, -2.03), 0.027, 0.027).pole('dark', vec(-0.45, 0.226, -2), vec(-0.45, 0.225, -2.032), 0.021, 0.021, { tint: 0.4 })
  shell.pipes.push(vec(-0.45, 0.225, -2.05))

  shell.patch('dark', flanks, [under(0.215), ahead(-0.85), behind(0.85)], 0.004, 1)
  shell.patch('metal', flanks, [outline('side', [[-0.4, 0.665], [-0.4, 0.695], [-0.53, 0.695], [-0.53, 0.665]])], 0.006, 0.95)
  shell.hollows(ARCH, MIDDLE, 0.76)
  shell.both(s => {
    shell.pole('red', vec(s * 0.68, 0.8, 0.27), vec(s * 0.8, 0.845, 0.26), 0.035, 0.03)
    shell.add('red', new THREE.SphereGeometry(1, 16, 10).scale(0.095, 0.06, 0.06).translate(s * 0.86, 0.865, 0.26))
    shell.add('glass', new THREE.CircleGeometry(1, 16).scale(0.078, 0.047, 1).rotateY(Math.PI).translate(s * 0.86, 0.865, 0.2))
  })
  for (const x of [0.44, -0.12]) shell.pole('dark', vec(x, 0.845, 0.67), vec(x - 0.36, 0.895, 0.57), 0.007, 0.005)
  shell.box('dark', [1.4, 0.04, 1.4], [0, 0.18, 0], { tint: 0.5 }).box('dark', [0.95, 0.04, 3.4], [0, 0.2, -0.05], { tint: 0.5 })
  return assemble(shell, 0.196, { role: 'metal', tint: 1.35, spokes: 7, wide: [0.032, 0.054], lip: 0.012, deep: 0.02 }, material)
}
