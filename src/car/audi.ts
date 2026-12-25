import * as THREE from 'three'
import type { Role } from '../render/looks'
import { vec } from '../world/kit'
import { assemble, numberPlate, type Size } from './body'
import type { Specs } from './drive'
import { above, ahead, behind, beyond, cut, inside, loft, net, outline, Shell, under, within, type Area } from './shell'

/** Audi R8 4.2 of 2007. Where the numbers come from is in docs/car-notes.md. The track is a guess. */
export const AUDI: Size = { length: 4.431, width: 1.904, height: 1.249, wheelbase: 2.65, front: 1.61, rear: 1.595, wheel: 0.335, tyre: 0.25, lean: 0.35 }
/** 1,560 kg with a driver, 420 hp at 7,800 rpm and 430 Nm from 4,500 to 6,000. It drives all four wheels, the rear ones most. */
export const AUDI_SPECS: Specs = {
  size: AUDI, mass: 1635, front: 0.44, grip: 1.2, fronts: 0.3, brakes: { hold: 1.25, abs: true }, gears: [15.14, 9.38, 6.5, 4.88, 3.9, 3.21],
  engine: { power: 309000, tuned: 0.95, idle: 84, clutch: 330, best: 560, wide: 560, peak: 817, down: 400, up: 855, heavy: 0.08, red: 8250 },
}

const LOWER = net([
  [2.155, 0.3, [0.72, 0.75, 0.75, 0.67, 0.52, 0.35, 0.18], [0.13, 0.13, 0.13, 0.13, 0.13, 0.13, 0.13, 0.13]],
  [2.23, 0.3, [0.79, 0.835, 0.84, 0.75, 0.56, 0.38, 0.19], [0.13, 0.2, 0.25, 0.27, 0.28, 0.28, 0.28, 0.28]],
  [2.255, 0.3, [0.83, 0.88, 0.885, 0.79, 0.59, 0.4, 0.2], [0.13, 0.28, 0.38, 0.43, 0.44, 0.44, 0.44, 0.44]],
  [2.21, 0.29, [0.84, 0.9, 0.91, 0.81, 0.61, 0.41, 0.2], [0.13, 0.32, 0.46, 0.55, 0.58, 0.59, 0.59, 0.59]],
  [2.02, 0.2, [0.85, 0.92, 0.935, 0.83, 0.63, 0.42, 0.21], [0.13, 0.34, 0.52, 0.64, 0.665, 0.665, 0.665, 0.665]],
  [1.7, 0.08, [0.86, 0.935, 0.955, 0.855, 0.65, 0.43, 0.22], [0.13, 0.36, 0.59, 0.755, 0.775, 0.74, 0.73, 0.73]],
  [1.33, 0, [0.86, 0.94, 0.965, 0.865, 0.67, 0.44, 0.22], [0.13, 0.37, 0.62, 0.815, 0.835, 0.795, 0.78, 0.78]],
  [0.95, 0, [0.83, 0.89, 0.92, 0.85, 0.68, 0.45, 0.22], [0.13, 0.35, 0.6, 0.8, 0.835, 0.825, 0.82, 0.82]],
  [0.4, 0, [0.81, 0.87, 0.9, 0.85, 0.69, 0.45, 0.23], [0.13, 0.32, 0.57, 0.76, 0.815, 0.82, 0.82, 0.82]],
  [-0.2, 0, [0.81, 0.87, 0.9, 0.85, 0.69, 0.45, 0.23], [0.13, 0.32, 0.57, 0.77, 0.825, 0.83, 0.83, 0.83]],
  [-0.6, 0, [0.815, 0.88, 0.905, 0.855, 0.7, 0.46, 0.23], [0.13, 0.34, 0.6, 0.8, 0.85, 0.855, 0.855, 0.855]],
  [-1, 0, [0.835, 0.905, 0.935, 0.87, 0.7, 0.46, 0.23], [0.14, 0.37, 0.63, 0.84, 0.89, 0.895, 0.895, 0.895]],
  [-1.33, 0, [0.85, 0.925, 0.96, 0.88, 0.7, 0.46, 0.23], [0.15, 0.38, 0.64, 0.85, 0.9, 0.905, 0.905, 0.905]],
  [-1.75, -0.05, [0.82, 0.9, 0.925, 0.86, 0.68, 0.45, 0.22], [0.24, 0.41, 0.64, 0.83, 0.875, 0.88, 0.88, 0.88]],
  [-2.05, -0.14, [0.79, 0.86, 0.88, 0.82, 0.65, 0.43, 0.22], [0.27, 0.42, 0.62, 0.78, 0.82, 0.825, 0.825, 0.825]],
  [-2.17, -0.18, [0.77, 0.83, 0.845, 0.78, 0.62, 0.41, 0.2], [0.28, 0.41, 0.57, 0.69, 0.72, 0.725, 0.725, 0.725]],
  [-2.18, -0.18, [0.75, 0.79, 0.8, 0.74, 0.59, 0.39, 0.2], [0.28, 0.37, 0.46, 0.5, 0.51, 0.51, 0.51, 0.51]],
  [-2.12, -0.18, [0.71, 0.73, 0.73, 0.67, 0.54, 0.36, 0.18], [0.27, 0.27, 0.27, 0.27, 0.27, 0.27, 0.27, 0.27]],
  [-1.95, -0.15, [0.64, 0.64, 0.64, 0.58, 0.47, 0.32, 0.16], [0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25]],
], 1.016)
const CABIN = net([
  [1.02, 0.35, [0.7, 0.65, 0.55, 0.38, 0.19], [0.78, 0.81, 0.82, 0.83, 0.83, 0.83]],
  [0.85, 0.3, [0.73, 0.68, 0.57, 0.4, 0.2], [0.76, 0.86, 0.885, 0.9, 0.905, 0.905]],
  [0.5, 0.22, [0.74, 0.67, 0.56, 0.39, 0.2], [0.76, 1, 1.04, 1.06, 1.065, 1.065]],
  [0.15, 0.15, [0.75, 0.64, 0.54, 0.38, 0.19], [0.76, 1.1, 1.16, 1.19, 1.2, 1.2]],
  [-0.2, 0, [0.75, 0.63, 0.53, 0.38, 0.19], [0.76, 1.13, 1.215, 1.245, 1.255, 1.258]],
  [-0.6, 0, [0.75, 0.62, 0.52, 0.37, 0.19], [0.76, 1.11, 1.19, 1.22, 1.23, 1.23]],
  [-1.05, 0, [0.74, 0.62, 0.52, 0.37, 0.18], [0.78, 1.02, 1.08, 1.11, 1.12, 1.12]],
  [-1.5, 0, [0.7, 0.6, 0.5, 0.36, 0.18], [0.78, 0.92, 0.96, 0.975, 0.98, 0.98]],
  [-1.9, 0, [0.62, 0.55, 0.47, 0.33, 0.17], [0.74, 0.82, 0.84, 0.85, 0.85, 0.85]],
])

export function buildAudi(material: (role: Role) => THREE.Material) {
  const shell = new Shell({ size: AUDI }), ARCH = 0.357, MIDDLE = 0.336
  const clear = shell.arches(ARCH, MIDDLE)
  const lower = cut(loft(LOWER, 6), clear), cabin = loft(CABIN, 8), flanks = cut(lower, beyond(0.7)), front = cut(lower, ahead(1.2)), back = cut(lower, behind(-1.8))
  const door = outline('side', [[0.72, 0.27], [0.72, 0.27], [0.73, 0.6], [0.66, 0.95], [0.66, 0.95], [-0.32, 0.95], [-0.32, 0.95], [-0.32, 0.6], [-0.2, 0.27], [-0.2, 0.27]])
  const bonnet = outline('above', [[-0.68, 0.98], [0.68, 0.98], [0.68, 0.98], [0.66, 1.5], [0.5, 2], [0.36, 2.16], [0.36, 2.16], [-0.36, 2.16], [-0.36, 2.16], [-0.5, 2], [-0.66, 1.5]])
  shell.paint('silver', cut(loft(LOWER, 5), clear), [[beyond(0.7), door], [above(0.55), bonnet]])
  shell.paint('silver', loft(CABIN, 5))

  // Glass, with a long pane over the engine.
  shell.pane(cabin, [ahead(0)], outline('end', [[-0.67, 0.865], [0.67, 0.865], [0.67, 0.865], [0.61, 1.01], [0.5, 1.155], [0.5, 1.155], [0.3, 1.185], [0, 1.196], [-0.3, 1.185], [-0.5, 1.155], [-0.5, 1.155], [-0.61, 1.01]]), 0.018)
  const side = outline('side', [[0.62, 0.855], [0.62, 0.855], [0.2, 1.09], [0.2, 1.09], [-0.05, 1.13], [-0.38, 1.125], [-0.38, 1.125], [-0.4, 0.87], [-0.4, 0.87], [0, 0.85]])
  shell.pane(cabin, [side], behind(1), 0.016)
  const rear = outline('above', [[-0.47, -0.58], [0.47, -0.58], [0.47, -0.58], [0.48, -1.2], [0.42, -1.79], [0.42, -1.79], [-0.42, -1.79], [-0.42, -1.79], [-0.48, -1.2]])
  shell.patch('dark', cabin, [above(0.86), rear])
  shell.patch('glass', cabin, [above(0.86), inside(rear, 0.018)], 0.007, 0.55)
  // A mesh across the tail, and vents beside the glass.
  const slot = outline('above', [[-0.56, -1.95], [0.56, -1.95], [0.56, -1.95], [0.55, -1.99], [0.55, -1.99], [-0.55, -1.99], [-0.55, -1.99], [-0.56, -1.95]])
  shell.patch('dark', back, [above(0.75), slot], 0.004, 0.9)
  for (let k = 0; k < 5; k++) shell.patch('dark', cabin, [above(0.8), beyond(0.5), within(0.55), behind(-1.05 - k * 0.06), ahead(-1.085 - k * 0.06)], 0.005, 0.8)

  // The blade behind each door, dark on a silver car, with the air intake in front of it and the round filler cap in it.
  const blade = outline('side', [[-0.4, 1.17], [-0.4, 1.17], [-0.42, 0.88], [-0.37, 0.6], [-0.25, 0.25], [-0.25, 0.25], [-0.72, 0.25], [-0.72, 0.25], [-0.84, 0.45], [-0.93, 0.7], [-0.95, 0.95], [-0.9, 1.17], [-0.9, 1.17]])
  const near = cut(loft(LOWER.slice(8, 15), 14), clear, beyond(0.6), ahead(-1), behind(0))
  for (const skin of [near, cut(loft(CABIN, 14), beyond(0.5))]) { shell.patch('dark', skin, [blade], 0.01, 0.7); shell.patch('slate', skin, [inside(blade, 0.012)], 0.0245, 0.55) }
  shell.patch('dark', near, [outline('side', [[-0.36, 0.84], [-0.36, 0.84], [-0.28, 0.6], [-0.17, 0.27], [-0.17, 0.27], [-0.27, 0.27], [-0.27, 0.27], [-0.39, 0.6], [-0.43, 0.84], [-0.43, 0.84]])], 0.005, 0.6)
  const cap = (r: number): Area => c => r - Math.hypot(c[2] + 0.62, c[1] - 1.01), upper = cut(loft(CABIN, 14), beyond(0.5))
  shell.patch('dark', upper, [cap(0.06)], 0.026)
  shell.patch('metal', upper, [cap(0.054)], 0.028)

  // Front: one tall grille, an intake with bars on each side, and slim lamps over them with a row of small lights.
  const grille = outline('end', [[-0.3, 0.19], [0.3, 0.19], [0.3, 0.19], [0.42, 0.31], [0.42, 0.31], [0.4, 0.57], [0.4, 0.57], [-0.4, 0.57], [-0.4, 0.57], [-0.42, 0.31], [-0.42, 0.31], [-0.3, 0.19]])
  shell.patch('metal', front, [grille], 0.004, 0.9)
  shell.patch('dark', front, [inside(grille, 0.014)], 0.007, 0.6)
  for (let y = 0.235; y < 0.54; y += 0.042) shell.patch('slate', front, [inside(grille, 0.018), above(y), under(y + 0.009)], 0.012, 0.8)
  const intake = outline('end', [[0.52, 0.2], [0.8, 0.22], [0.8, 0.22], [0.83, 0.32], [0.84, 0.43], [0.84, 0.43], [0.5, 0.45], [0.5, 0.45]])
  shell.patch('dark', front, [intake], 0.004, 0.6)
  for (let y = 0.25; y < 0.44; y += 0.05) shell.patch('slate', front, [inside(intake, 0.012), above(y), under(y + 0.012)], 0.01, 0.7)
  const lamp = outline('end', [[0.45, 0.47], [0.45, 0.47], [0.65, 0.465], [0.89, 0.505], [0.89, 0.505], [0.88, 0.665], [0.88, 0.665], [0.67, 0.59], [0.46, 0.505], [0.46, 0.505]])
  shell.patch('dark', front, [lamp, ahead(1.6)], 0.004)
  shell.patch('slate', front, [inside(lamp, 0.012), ahead(1.52)], 0.007, 0.65)
  for (const [x, y, r] of [[0.64, 0.532, 0.02], [0.765, 0.562, 0.027]]) {
    const ring = outline('end', Array.from({ length: 12 }, (_, k): [number, number] => [x + r * Math.cos(k * Math.PI / 6), y + r * 0.85 * Math.sin(k * Math.PI / 6)]))
    shell.patch('metal', front, [ring], 0.011, 1.1)
    shell.patch('lamp', front, [ring], 0.016, 4, shell.lit.head)
  }
  // The row of small lights along the lower edge, which is always on.
  for (let k = 0; k < 12; k++) { const x = 0.475 + k * 0.033, y = 0.482 + Math.max(x - 0.65, 0) * 0.13; shell.patch('lamp', front, [beyond(x), within(x + 0.019), above(y), under(y + 0.015), ahead(1.5)], 0.014, 2.5) }
  // Four rings.
  for (const x of [-0.087, -0.029, 0.029, 0.087]) shell.add('metal', new THREE.TorusGeometry(0.036, 0.006, 6, 24).rotateX(-0.65).translate(x, 0.612, 2.165))
  for (const x of [-0.087, -0.029, 0.029, 0.087]) shell.add('metal', new THREE.TorusGeometry(0.036, 0.006, 6, 24).rotateX(0.4).translate(x, 0.755, -2.16))
  numberPlate(shell, 'R8-V8-42', ['line', 'dark'], 0.37, 2.25, 0.44)

  // Rear: wide lamps over black slats, two pairs of round pipes.
  const tail = outline('end', [[0.46, 0.6], [0.46, 0.6], [0.88, 0.6], [0.88, 0.6], [0.86, 0.72], [0.8, 0.755], [0.8, 0.755], [0.41, 0.735], [0.41, 0.735]])
  shell.patch('dark', back, [tail, behind(-1.78)], 0.005)
  shell.stop(back, [inside(tail, 0.012), behind(-1.8)])
  shell.patch('line', back, [inside(tail, 0.02), above(0.65), under(0.665), within(0.6)], 0.02, 4, shell.lit.reverse)
  const vent = outline('end', [[0.42, 0.39], [0.42, 0.39], [0.76, 0.4], [0.82, 0.45], [0.84, 0.585], [0.84, 0.585], [0.42, 0.585], [0.42, 0.585]])
  shell.patch('dark', back, [vent, behind(-1.78)], 0.004, 0.6)
  for (let y = 0.42; y < 0.57; y += 0.04) shell.patch('slate', back, [inside(vent, 0.012), above(y), under(y + 0.012), behind(-1.79)], 0.01, 0.7)
  shell.patch('dark', back, [under(0.34), within(0.72)], 0.005, 0.9)
  shell.tips([0.62, -0.62], 0.3, -2.04, 0.05)
  shell.tips([0.505, -0.505], 0.3, -2.085, 0.05)
  shell.write('metal', 'R8', back, -1, 0.665, 0.05, 0.04, 0.0045, 0.004, 0.32)
  numberPlate(shell, 'R8-V8-42', ['line', 'dark'], 0.5, -2.17, 0.46)

  shell.patch('dark', flanks, [under(0.2), ahead(-0.95), behind(0.95)], 0.004, 1)
  shell.patch('metal', flanks, [above(0.7), under(0.725), behind(-0.12), ahead(-0.28)], 0.012, 0.8)
  shell.hollows(ARCH, MIDDLE, 0.8)
  shell.mirrors('silver', [0.94, 0.94, 0.55], [0.105, 0.062, 0.075], 0.27)
  for (const x of [0.5, -0.12]) shell.pole('dark', vec(x, 0.895, 0.9), vec(x - 0.4, 0.945, 0.8), 0.008, 0.006)
  shell.box('dark', [1.5, 0.04, 1.7], [0, 0.16, 0], { tint: 0.5 }).box('dark', [0.95, 0.04, 3.8], [0, 0.2, 0.05], { tint: 0.5 })
  return assemble(shell, 0.27, { role: 'metal', tint: 1.35, spokes: 10, pair: 0.14, wide: [0.022, 0.026], lip: 0.022, deep: 0.025 }, material)
}
