import * as THREE from 'three'
import type { Role } from '../render/looks'
import { vec } from '../world/kit'
import { assemble, numberPlate, sheet, steps, type Size } from './body'
import type { Specs } from './drive'
import { above, ahead, behind, beyond, cut, inside, loft, net, outline, Shell, swell, under, within, type Area } from './shell'

/** McLaren F1. Where the numbers come from is in docs/car-notes.md. */
export const MCLAREN: Size = { length: 4.287, width: 1.82, height: 1.14, wheelbase: 2.718, front: 1.52, rear: 1.472, wheel: 0.332, tyre: 0.235, lean: 0.35 }
/** 1,140 kg with a driver, 627 hp at 7,400 rpm and 650 Nm at 5,600. It holds the road better than the real one, and helps with the gas, so that anyone can drive it. */
export const MCLAREN_SPECS: Specs = {
  size: MCLAREN, mass: 1215, front: 0.42, grip: 1.42, tame: 0.98, air: 0.34, brakes: { hold: 1.08 }, gears: [7.655, 5.19, 4.05, 3.29, 2.75, 2.2],
  engine: { power: 461000, tuned: 1, idle: 90, clutch: 330, best: 560, wide: 520, peak: 775, down: 400, up: 790, heavy: 0.06, red: 7500 },
}

const LOWER = net([
  [2.25, 0.32, [0.64, 0.67, 0.67, 0.61, 0.47, 0.32, 0.16], [0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12]],
  [2.325, 0.33, [0.73, 0.77, 0.77, 0.69, 0.52, 0.35, 0.18], [0.12, 0.17, 0.2, 0.22, 0.22, 0.22, 0.22, 0.22]],
  [2.34, 0.33, [0.78, 0.83, 0.835, 0.745, 0.55, 0.37, 0.19], [0.12, 0.22, 0.29, 0.32, 0.33, 0.33, 0.33, 0.33]],
  [2.22, 0.28, [0.8, 0.86, 0.87, 0.775, 0.58, 0.39, 0.2], [0.12, 0.26, 0.36, 0.41, 0.42, 0.42, 0.43, 0.43]],
  [1.95, 0.17, [0.82, 0.9, 0.918, 0.81, 0.61, 0.41, 0.2], [0.12, 0.3, 0.44, 0.54, 0.55, 0.53, 0.54, 0.54]],
  [1.65, 0.06, [0.825, 0.9, 0.92, 0.835, 0.63, 0.42, 0.21], [0.12, 0.33, 0.53, 0.69, 0.705, 0.63, 0.62, 0.62]],
  [1.36, 0, [0.825, 0.905, 0.93, 0.84, 0.64, 0.43, 0.21], [0.12, 0.34, 0.58, 0.77, 0.785, 0.71, 0.69, 0.69]],
  [1, 0, [0.79, 0.865, 0.895, 0.82, 0.65, 0.43, 0.21], [0.12, 0.33, 0.57, 0.765, 0.79, 0.76, 0.75, 0.75]],
  [0.5, 0, [0.78, 0.84, 0.87, 0.82, 0.66, 0.44, 0.22], [0.12, 0.3, 0.52, 0.7, 0.755, 0.76, 0.76, 0.76]],
  [0, 0, [0.78, 0.84, 0.87, 0.82, 0.66, 0.44, 0.22], [0.12, 0.3, 0.52, 0.7, 0.76, 0.77, 0.77, 0.77]],
  [-0.5, 0, [0.78, 0.845, 0.88, 0.83, 0.67, 0.44, 0.22], [0.12, 0.31, 0.54, 0.735, 0.79, 0.8, 0.8, 0.8]],
  [-1, 0, [0.79, 0.87, 0.905, 0.84, 0.67, 0.44, 0.22], [0.13, 0.34, 0.58, 0.785, 0.84, 0.85, 0.85, 0.85]],
  [-1.36, 0, [0.79, 0.87, 0.915, 0.84, 0.67, 0.44, 0.22], [0.15, 0.36, 0.6, 0.805, 0.86, 0.87, 0.87, 0.87]],
  [-1.7, -0.05, [0.76, 0.84, 0.875, 0.82, 0.66, 0.44, 0.22], [0.2, 0.38, 0.6, 0.79, 0.84, 0.85, 0.85, 0.85]],
  [-1.88, -0.12, [0.73, 0.8, 0.83, 0.78, 0.63, 0.42, 0.21], [0.25, 0.4, 0.59, 0.75, 0.8, 0.81, 0.81, 0.81]],
  [-1.95, -0.14, [0.7, 0.77, 0.78, 0.73, 0.59, 0.4, 0.2], [0.28, 0.41, 0.54, 0.64, 0.67, 0.68, 0.68, 0.68]],
  [-1.95, -0.14, [0.67, 0.71, 0.71, 0.66, 0.54, 0.37, 0.18], [0.28, 0.35, 0.4, 0.42, 0.43, 0.43, 0.43, 0.43]],
  [-1.88, -0.14, [0.62, 0.63, 0.62, 0.58, 0.48, 0.33, 0.16], [0.25, 0.27, 0.28, 0.28, 0.28, 0.28, 0.28, 0.28]],
  [-1.7, -0.1, [0.55, 0.55, 0.55, 0.5, 0.42, 0.29, 0.15], [0.18, 0.18, 0.18, 0.18, 0.18, 0.18, 0.18, 0.18]],
], 1.009)
const CABIN = net([
  [1.5, 0.35, [0.55, 0.5, 0.42, 0.29, 0.15], [0.66, 0.68, 0.685, 0.69, 0.69, 0.69]],
  [1.3, 0.35, [0.66, 0.6, 0.5, 0.35, 0.18], [0.68, 0.74, 0.76, 0.77, 0.775, 0.775]],
  [0.95, 0.3, [0.7, 0.62, 0.52, 0.37, 0.19], [0.68, 0.87, 0.91, 0.93, 0.935, 0.935]],
  [0.5, 0.2, [0.71, 0.6, 0.5, 0.36, 0.18], [0.68, 0.98, 1.025, 1.045, 1.05, 1.05]],
  [0.1, 0.05, [0.71, 0.585, 0.485, 0.35, 0.18], [0.68, 1.005, 1.06, 1.08, 1.087, 1.088]],
  [-0.35, 0, [0.71, 0.58, 0.48, 0.34, 0.17], [0.7, 0.99, 1.045, 1.066, 1.072, 1.074]],
  [-0.8, 0, [0.7, 0.57, 0.46, 0.33, 0.16], [0.7, 0.94, 1, 1.03, 1.04, 1.045]],
  [-1.2, 0, [0.66, 0.53, 0.42, 0.3, 0.15], [0.7, 0.86, 0.9, 0.92, 0.925, 0.93]],
  [-1.55, 0, [0.56, 0.46, 0.37, 0.26, 0.13], [0.7, 0.78, 0.8, 0.81, 0.81, 0.81]],
])

export function buildMcLaren(material: (role: Role) => THREE.Material) {
  const shell = new Shell({ size: MCLAREN }), ARCH = 0.352, MIDDLE = 0.332
  const clear = shell.arches(ARCH, MIDDLE)
  // The hollow in each side, deep behind the front wheel and running out along the door.
  const hollow = outline('side', [[0.93, 0.53], [0.93, 0.53], [0.45, 0.48], [-0.12, 0.49], [-0.18, 0.465], [-0.13, 0.43], [0.1, 0.31], [0.29, 0.22], [0.38, 0.205], [0.66, 0.28]])
  const body = swell(cut(loft(LOWER, 13), clear), c => c[0] > 0.6 ? hollow(c) : -1, -0.06, 0.11)
  const lower = body, cabin = loft(CABIN, 8), flanks = cut(lower, beyond(0.68)), front = cut(lower, ahead(1.2)), back = cut(lower, behind(-1.72))
  // The doors reach far forward and swing up with a piece of the roof.
  const door = outline('side', [[0.98, 0.62], [0.98, 0.62], [0.86, 0.47], [0.5, 0.17], [0.5, 0.17], [0.28, 0.17], [0.28, 0.17], [-0.05, 0.42], [-0.32, 0.68], [-0.32, 0.9], [-0.32, 0.9], [0.98, 0.9], [0.98, 0.9]])
  shell.paint('orange', body, [[beyond(0.68), door], [behind(-0.98)], [above(0.5), outline('above', [[-0.4, 1.2], [0.4, 1.2], [0.4, 1.2], [0.24, 1.8], [0.24, 1.8], [-0.24, 1.8], [-0.24, 1.8], [-0.4, 1.2]])]])
  shell.paint('orange', loft(CABIN, 5), [[behind(-0.98)]])

  // Glass: the drop of a windscreen, side windows with a smaller one in them, two panes behind with a spine between.
  shell.pane(cabin, [ahead(0.24)], outline('end', [[-0.6, 0.755], [0.6, 0.755], [0.6, 0.755], [0.56, 0.9], [0.46, 1.01], [0.46, 1.01], [0.28, 1.036], [0, 1.043], [-0.28, 1.036], [-0.46, 1.01], [-0.46, 1.01], [-0.56, 0.9]]), 0.018)
  const side = outline('side', [[0.86, 0.755], [0.86, 0.755], [0.62, 0.88], [0.3, 0.995], [0, 1.02], [-0.3, 0.985], [-0.6, 0.9], [-0.78, 0.81], [-0.72, 0.78], [-0.3, 0.76]])
  shell.patch('dark', cabin, [side])
  for (const parts of [[ahead(-0.27)], [behind(-0.31)]]) shell.patch('glass', cabin, [inside(side, 0.014), ...parts], 0.007, 0.55)
  const small = outline('side', [[0.44, 0.765], [0.44, 0.765], [0.36, 0.845], [0.22, 0.875], [-0.2, 0.88], [-0.2, 0.88], [-0.24, 0.765], [-0.24, 0.765]])
  shell.patch('dark', cabin, [small], 0.011, 1)
  shell.patch('glass', cabin, [inside(small, 0.009)], 0.014, 0.5)
  const rear = outline('above', [[0.085, -0.42], [0.085, -0.42], [0.36, -0.46], [0.36, -0.46], [0.33, -0.85], [0.26, -1.2], [0.26, -1.2], [0.085, -1.22], [0.085, -1.22]])
  shell.pane(cabin, [above(0.8), rear], ahead(-1.23), 0.014)
  // The intake on the roof with its black mouth, and slots along the spine.
  shell.add('orange', sheet(steps(0, 1, 12), steps(0, Math.PI, 12), (u, a) => vec(0.17 * (1 - 0.5 * u) * Math.cos(a), 1.052 - 0.107 * u * u + 0.088 * (1 - 0.75 * u) * Math.sin(a), 0.36 - 1.25 * u)), { id: 0.3 })
  shell.add('dark', new THREE.CircleGeometry(1, 20, 0, Math.PI).scale(0.15, 0.073, 1).translate(0, 1.054, 0.363), { tint: 0.6 })
  for (let z = -0.75; z > -1.15; z -= 0.09) shell.patch('dark', cabin, [above(0.8), within(0.045), behind(z), ahead(z - 0.03)], 0.006, 0.7)

  // Sides: the hollow is darker, with two openings at its front.
  shell.patch('orange', flanks, [inside(hollow, 0.012)], 0.004, 0.42)
  shell.patch('dark', flanks, [outline('side', [[0.92, 0.54], [0.92, 0.54], [0.42, 0.495], [0.42, 0.495], [0.6, 0.41], [0.9, 0.42], [0.9, 0.42]])], 0.009, 0.7)
  shell.patch('dark', flanks, [outline('side', [[0.9, 0.39], [0.9, 0.39], [0.62, 0.38], [0.42, 0.265], [0.42, 0.265], [0.62, 0.262], [0.84, 0.32]])], 0.009, 0.7)
  shell.patch('dark', flanks, [under(0.17), ahead(-0.98), behind(0.98)], 0.004, 1.1)

  // Nose: a square mouth at each corner, and black lamp pods with two round units in each.
  const mouth = outline('end', [[0.3, 0.2], [0.3, 0.2], [0.66, 0.19], [0.74, 0.22], [0.75, 0.3], [0.68, 0.325], [0.4, 0.325], [0.3, 0.29]])
  shell.patch('dark', front, [mouth], 0.004, 0.6)
  shell.patch('dark', front, [under(0.155)], 0.028, 1.1)
  shell.patch('dark', front, [outline('end', [[-0.04, 0.27], [0, 0.25], [0.04, 0.27], [0, 0.29]])], 0.004, 0.7)
  shell.patch('dark', front, [above(0.6), within(0.2), ahead(1.24), behind(1.31)], 0.005, 0.7)
  const fine = cut(loft(LOWER.slice(1, 9), 12), ahead(1.4)), pod = outline('above', [[0.36, 2.03], [0.36, 2.03], [0.47, 1.78], [0.47, 1.78], [0.62, 1.66], [0.77, 1.6], [0.77, 1.6], [0.8, 1.78], [0.7, 1.95], [0.7, 1.95]]), high = above(0.34)
  shell.patch('dark', fine, [pod, high], 0.005, 0.9)
  for (const [x, z, r] of [[0.535, 1.875, 0.05], [0.665, 1.8, 0.064]]) {
    const ring = (edge: number) => outline('above', Array.from({ length: 12 }, (_, k): [number, number] => [x + (r - edge) * Math.cos(k * Math.PI / 6), z + (r - edge) * 1.2 * Math.sin(k * Math.PI / 6)]))
    shell.patch('metal', fine, [ring(0), high], 0.01, 0.8)
    shell.patch('metal', fine, [ring(0.012), high], 0.013, 1.15)
    shell.patch('lamp', fine, [ring(0.01), high], 0.017, 4, shell.lit.head)
  }
  shell.patch('roof', fine, [outline('end', [[0.4, 0.365], [0.4, 0.365], [0.68, 0.36], [0.72, 0.385], [0.68, 0.405], [0.42, 0.4], [0.42, 0.4]])], 0.007, 1.2)

  // Tail: black mesh from side to side, two round lamps at each end, a wide slot, and the pipes in the middle.
  const mesh = outline('end', [[-0.66, 0.5], [0, 0.49], [0.66, 0.5], [0.7, 0.58], [0.66, 0.68], [0, 0.7], [-0.66, 0.68], [-0.7, 0.58]])
  shell.patch('dark', back, [mesh], 0.004, 0.8)
  for (let y = 0.505; y < 0.69; y += 0.026) shell.patch('slate', back, [inside(mesh, 0.01), above(y), under(y + 0.006)], 0.007, 0.7)
  shell.taillamp(0.43, 0.59, -1.937, 0.084)
  shell.taillamp(0.585, 0.59, -1.908, 0.084)
  // Slots in the bumper, the black panel with the pipes, and the grille on the deck.
  for (const y of [0.4, 0.438]) for (const [a, b] of [[0.06, 0.26], [0.29, 0.62]]) shell.patch('dark', back, [beyond(a), within(b), above(y), under(y + 0.022)], 0.004, 0.7)
  shell.patch('dark', back, [outline('end', [[-0.36, 0.2], [0.36, 0.2], [0.36, 0.2], [0.33, 0.37], [0.33, 0.37], [-0.33, 0.37], [-0.33, 0.37], [-0.36, 0.2]])], 0.005, 0.8)
  shell.tips([0.24, 0.135, -0.135, -0.24], 0.31, -1.888, 0.044)
  const deck = cut(lower, behind(-1.3), above(0.7))
  shell.patch('dark', deck, [within(0.22), behind(-1.5), ahead(-1.68)], 0.004, 0.8)
  for (const z of [-1.5, -1.56, -1.62]) shell.patch('dark', deck, [beyond(0.28), within(0.44), behind(z), ahead(z - 0.026)], 0.004, 0.8)
  numberPlate(shell, 'F1-S70-2', ['line', 'dark'], 0.59, -1.96, 0.44)

  shell.patch('roof', flanks, [above(0.52), under(0.55), ahead(0.93), behind(0.98)], 0.006, 1.15)
  shell.hollows(ARCH, MIDDLE, 0.74)
  shell.mirrors('orange', [0.88, 0.86, 0.78], [0.085, 0.055, 0.07], 0.2)
  shell.pole('dark', vec(0, 0.805, 1.27), vec(0.05, 0.988, 0.82), 0.009, 0.006)
  shell.box('dark', [1.45, 0.04, 1.7], [0, 0.15, 0], { tint: 0.5 }).box('dark', [0.9, 0.04, 3.7], [0, 0.19, 0.2], { tint: 0.5 })
  return assemble(shell, 0.225, { role: 'metal', tint: 1.35, spokes: 5, wide: [0.042, 0.056], lip: 0.024, deep: 0.03 }, material)
}
