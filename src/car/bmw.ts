import * as THREE from 'three'
import type { Role } from '../render/looks'
import { vec } from '../world/kit'
import { assemble, numberPlate, type Size } from './body'
import type { Specs } from './drive'
import { above, ahead, behind, beyond, cut, inside, loft, net, outline, Shell, slab, swell, under, within, type Area } from './shell'

/** BMW M3 of 1986, the E30. Where the numbers come from is in docs/car-notes.md. The track is a guess. */
export const BMW: Size = { length: 4.345, width: 1.68, height: 1.37, wheelbase: 2.562, front: 1.412, rear: 1.424, wheel: 0.305, tyre: 0.215, lean: 0.55 }
/** 1,165 kg with a driver, 200 hp at 6,750 rpm and 240 Nm at 4,750. The balance is a guess. */
export const BMW_SPECS: Specs = {
  size: BMW, mass: 1240, front: 0.52, grip: 1.1, brakes: { hold: 1.06, abs: true }, gears: [12.09, 7.8, 5.75, 4.1, 3.25],
  engine: { power: 147000, tuned: 1, idle: 92, clutch: 330, best: 500, wide: 440, peak: 707, down: 360, up: 750, heavy: 0.04, red: 7250 },
}

const LOWER = net([
  [2.05, 0.12, [0.74, 0.77, 0.77, 0.72, 0.56, 0.38, 0.19], [0.17, 0.165, 0.165, 0.165, 0.165, 0.165, 0.165, 0.165]],
  [2.095, 0.12, [0.77, 0.8, 0.8, 0.74, 0.57, 0.38, 0.19], [0.17, 0.25, 0.32, 0.34, 0.34, 0.34, 0.34, 0.34]],
  [2.1, 0.12, [0.77, 0.8, 0.8, 0.74, 0.57, 0.38, 0.19], [0.17, 0.32, 0.46, 0.5, 0.5, 0.5, 0.5, 0.5]],
  [2.05, 0.1, [0.76, 0.79, 0.79, 0.73, 0.57, 0.38, 0.19], [0.17, 0.33, 0.49, 0.545, 0.55, 0.55, 0.55, 0.55]],
  [2.04, 0.1, [0.76, 0.79, 0.79, 0.73, 0.57, 0.38, 0.19], [0.17, 0.34, 0.56, 0.68, 0.71, 0.715, 0.715, 0.715]],
  [1.97, 0.1, [0.77, 0.8, 0.8, 0.745, 0.58, 0.39, 0.2], [0.17, 0.34, 0.58, 0.735, 0.765, 0.775, 0.775, 0.775]],
  [1.6, 0.05, [0.78, 0.815, 0.82, 0.76, 0.6, 0.4, 0.2], [0.17, 0.36, 0.6, 0.785, 0.82, 0.83, 0.83, 0.83]],
  [1.28, 0, [0.79, 0.825, 0.83, 0.77, 0.61, 0.41, 0.2], [0.17, 0.36, 0.62, 0.825, 0.86, 0.87, 0.87, 0.87]],
  [0.8, 0, [0.77, 0.81, 0.815, 0.77, 0.62, 0.41, 0.21], [0.17, 0.36, 0.64, 0.87, 0.91, 0.915, 0.915, 0.915]],
  [0.2, 0, [0.77, 0.805, 0.81, 0.77, 0.62, 0.41, 0.21], [0.17, 0.36, 0.65, 0.88, 0.92, 0.925, 0.925, 0.925]],
  [-0.6, 0, [0.77, 0.805, 0.81, 0.77, 0.62, 0.41, 0.21], [0.17, 0.36, 0.655, 0.89, 0.93, 0.935, 0.935, 0.935]],
  [-1.28, 0, [0.79, 0.825, 0.83, 0.775, 0.62, 0.41, 0.21], [0.17, 0.36, 0.66, 0.9, 0.94, 0.945, 0.945, 0.945]],
  [-1.8, 0, [0.78, 0.815, 0.82, 0.765, 0.61, 0.4, 0.2], [0.23, 0.38, 0.66, 0.91, 0.955, 0.96, 0.96, 0.96]],
  [-2.13, -0.05, [0.77, 0.805, 0.81, 0.755, 0.6, 0.4, 0.2], [0.26, 0.39, 0.65, 0.915, 0.965, 0.97, 0.97, 0.97]],
  [-2.17, -0.05, [0.76, 0.795, 0.8, 0.745, 0.6, 0.4, 0.2], [0.27, 0.39, 0.62, 0.82, 0.86, 0.86, 0.86, 0.86]],
  [-2.17, -0.05, [0.76, 0.79, 0.795, 0.74, 0.59, 0.39, 0.2], [0.27, 0.38, 0.52, 0.57, 0.575, 0.575, 0.575, 0.575]],
  [-2.225, -0.06, [0.78, 0.81, 0.81, 0.75, 0.59, 0.39, 0.2], [0.28, 0.36, 0.47, 0.515, 0.52, 0.52, 0.52, 0.52]],
  [-2.23, -0.06, [0.77, 0.8, 0.8, 0.74, 0.58, 0.39, 0.19], [0.28, 0.325, 0.355, 0.365, 0.365, 0.365, 0.365, 0.365]],
  [-2.15, -0.06, [0.74, 0.76, 0.76, 0.7, 0.55, 0.37, 0.18], [0.27, 0.27, 0.27, 0.27, 0.27, 0.27, 0.27, 0.27]],
], 0.92)
const CABIN = net([
  [0.86, 0.12, [0.68, 0.65, 0.55, 0.38, 0.19], [0.85, 0.88, 0.895, 0.9, 0.9, 0.9]],
  [0.74, 0.12, [0.71, 0.67, 0.57, 0.39, 0.2], [0.85, 0.94, 0.955, 0.965, 0.97, 0.97]],
  [0.5, 0.1, [0.72, 0.66, 0.565, 0.39, 0.2], [0.85, 1.1, 1.13, 1.145, 1.15, 1.15]],
  [0.22, 0.08, [0.73, 0.655, 0.57, 0.39, 0.195], [0.85, 1.28, 1.335, 1.355, 1.36, 1.36]],
  [-0.05, 0.03, [0.73, 0.655, 0.575, 0.395, 0.195], [0.85, 1.295, 1.354, 1.367, 1.371, 1.371]],
  [-0.5, 0, [0.73, 0.655, 0.575, 0.395, 0.195], [0.85, 1.295, 1.354, 1.367, 1.371, 1.371]],
  [-1.05, 0, [0.73, 0.655, 0.575, 0.395, 0.195], [0.85, 1.28, 1.35, 1.362, 1.366, 1.366]],
  [-1.24, 0, [0.72, 0.65, 0.565, 0.39, 0.19], [0.85, 1.19, 1.24, 1.255, 1.26, 1.26]],
  [-1.43, 0, [0.7, 0.645, 0.56, 0.385, 0.19], [0.85, 1.03, 1.06, 1.07, 1.075, 1.075]],
  [-1.57, 0, [0.66, 0.62, 0.53, 0.37, 0.19], [0.82, 0.91, 0.925, 0.93, 0.93, 0.93]],
  [-1.72, 0, [0.6, 0.56, 0.48, 0.34, 0.17], [0.76, 0.8, 0.8, 0.8, 0.8, 0.8]],
])

export function buildBmw(material: (role: Role) => THREE.Material) {
  const shell = new Shell({ size: BMW }), ARCH = 0.345, MIDDLE = 0.32
  const clear = shell.arches(ARCH, MIDDLE)
  // Its square wheel arches: flat on top with a cut corner, and a skirt that runs from one to the other.
  const box: Area = ([x, y, z]) => { const dz = Math.abs(Math.abs(z) - BMW.wheelbase / 2), dy = y - MIDDLE; return x < 0.55 ? -1 : Math.min(ARCH + 0.12 - dz, ARCH + 0.085 - dy, (ARCH * 1.5 + 0.09 - dz - dy) * 0.7) }
  const skirt: Area = ([x, y, z]) => x < 0.55 ? -1 : Math.min(0.3 - y, 1.1 - Math.abs(z))
  const body = swell(cut(loft(LOWER, 16), clear), c => Math.max(box(c), skirt(c)), 0.085, 0.035)
  const lower = body, cabin = loft(CABIN, 8), flanks = cut(lower, beyond(0.68)), front = cut(lower, ahead(1.7)), back = cut(lower, behind(-1.9))
  const door = outline('side', [[0.68, 0.3], [0.68, 0.3], [0.7, 0.6], [0.68, 1], [0.68, 1], [-0.52, 1], [-0.52, 1], [-0.53, 0.6], [-0.5, 0.3], [-0.5, 0.3]])
  const bonnet = outline('above', [[-0.7, 0.86], [0.7, 0.86], [0.7, 0.86], [0.69, 1.5], [0.67, 2.3], [0.67, 2.3], [-0.67, 2.3], [-0.67, 2.3], [-0.69, 1.5]])
  const boot = outline('above', [[-0.66, -1.72], [0.66, -1.72], [0.66, -1.72], [0.66, -2.4], [0.66, -2.4], [-0.66, -2.4], [-0.66, -2.4]])
  shell.paint('white', body, [[beyond(0.68), door], [box, c => c[0] - 0.6], [above(0.73), bonnet], [above(0.57), boot]])
  shell.paint('white', loft(CABIN, 5))

  shell.pane(cabin, [ahead(0)], outline('end', [[-0.665, 0.945], [0.665, 0.945], [0.665, 0.945], [0.6, 1.13], [0.53, 1.29], [0.53, 1.29], [0.3, 1.308], [0, 1.312], [-0.3, 1.308], [-0.53, 1.29], [-0.53, 1.29], [-0.6, 1.13]]), 0.02)
  shell.pane(cabin, [behind(-1.05)], outline('end', [[-0.63, 0.99], [0.63, 0.99], [0.63, 0.99], [0.57, 1.15], [0.51, 1.285], [0.51, 1.285], [0, 1.3], [-0.51, 1.285], [-0.51, 1.285], [-0.57, 1.15]]), 0.02)
  const side = outline('side', [[0.62, 0.94], [0.62, 0.94], [0.2, 1.26], [0.2, 1.26], [-0.1, 1.287], [-0.98, 1.285], [-0.98, 1.285], [-1.27, 1.03], [-1.27, 1.03], [-1.15, 0.94], [-1.15, 0.94]])
  shell.patch('dark', cabin, [side])
  for (const part of [ahead(-0.46), behind(-0.56)]) shell.patch('glass', cabin, [inside(side, 0.024), part], 0.007, 0.55)

  // Front: four round lamps in a black grille, with the two kidneys in the middle.
  const FACE = 2.03, LAMPS = [[0.405, 0.074], [0.59, 0.079]], grille = outline('end', [[-0.72, 0.545], [0.72, 0.545], [0.72, 0.545], [0.72, 0.71], [0.72, 0.71], [-0.72, 0.71], [-0.72, 0.71], [-0.72, 0.545]])
  shell.patch('dark', front, [grille, ahead(1.94)], 0.005, 0.6)
  for (let y = 0.575; y < 0.69; y += 0.024) shell.patch('slate', front, [above(y), under(y + 0.006), beyond(0.14), within(0.7), c => Math.min(...LAMPS.map(([x, r]) => Math.hypot(c[0] - x, c[1] - 0.627) - r))], 0.008, 0.6)
  for (const [x, r] of LAMPS) shell.headlamp(x, 0.627, FACE - x ** 2 * 0.17 + 0.006, r)
  const kidney = (edge: number) => outline('end', [[0.01 + edge, 0.55 + edge], [0.08, 0.543 + edge], [0.133 - edge, 0.57], [0.128 - edge, 0.69], [0.1, 0.722 - edge], [0.02 + edge, 0.722 - edge]])
  shell.patch('metal', front, [kidney(0)], 0.016)
  shell.patch('dark', front, [kidney(0.011)], 0.019, 0.7)
  for (const x of [0.034, 0.055, 0.076, 0.097]) shell.patch('slate', front, [kidney(0.011), beyond(x), within(x + 0.006)], 0.022, 1)
  // The three colours and the name in the grille, and the round badge at both ends.
  ;(['azure', 'blue', 'red'] as const).forEach((role, i) => shell.box(role, [0.013, 0.036, 0.01], [-0.17 - i * 0.015, 0.63, 2.045]))
  shell.write('metal', 'M3', front, 1, 0.63, 0.036, 0.034, 0.0045, 0.012, -0.245)
  for (const [skin, badge] of [[cut(front, above(0.72)), (r: number): Area => c => r - Math.hypot(c[0], c[2] - 1.94)], [back, (r: number): Area => c => r - Math.hypot(c[0], c[1] - 0.865)]] as const) {
    shell.patch('dark', skin, [badge(0.043)], 0.004)
    shell.patch('azure', skin, [badge(0.033)], 0.006, 1.2)
    const high = (c: number[]) => skin === back ? c[1] - 0.865 : 1.94 - c[2]
    shell.patch('white', skin, [badge(0.033), beyond(0), within(0.033), high], 0.008)
  }
  // Bumpers with a black strip all round, amber lamps and a wide mouth below.
  shell.patch('dark', lower, [above(0.432), under(0.46), c => Math.abs(c[2]) - 1.75], 0.01, 1.2)
  shell.patch('roof', front, [beyond(0.47), within(0.7), above(0.35), under(0.41)], 0.007, 1.15)
  shell.patch('dark', front, [outline('end', [[-0.4, 0.21], [0.4, 0.21], [0.4, 0.21], [0.43, 0.335], [0.43, 0.335], [-0.43, 0.335], [-0.43, 0.335], [-0.4, 0.21]])], 0.004, 0.6)
  shell.patch('dark', front, [beyond(0.5), within(0.68), above(0.22), under(0.31)], 0.004, 0.7)
  shell.patch('dark', front, [under(0.2), ahead(1.75)], 0.01, 1.1)
  numberPlate(shell, 'M3-E30', ['line', 'dark'], 0.38, 2.112)

  // Rear: square lamps in three colours, and the wing on the high boot.
  const lamp: Area[] = [above(0.6), under(0.8), beyond(0.42), within(0.735), behind(-2.05)]
  shell.patch('dark', back, [above(0.59), under(0.81), beyond(0.41), within(0.745), behind(-2.04)], 0.005)
  shell.stop(back, [...lamp, under(0.7)])
  shell.patch('accent', back, [...lamp, above(0.71), within(0.55)], 0.01, 0.65)
  shell.patch('roof', back, [...lamp, above(0.71), beyond(0.56)], 0.01, 1.15)
  shell.patch('metal', back, [above(0.6), under(0.7), beyond(0.42), within(0.5)], 0.019, 0.9)
  shell.patch('line', back, [above(0.6), under(0.7), beyond(0.42), within(0.5)], 0.022, 4, shell.lit.reverse)
  numberPlate(shell, 'M3-E30', ['line', 'dark'], 0.69, -2.176)
  shell.both(s => { shell.add('white', slab([[-1.82, 0.94], [-1.97, 1.075], [-2.21, 1.12], [-2.19, 0.9]], s * 0.635, s * 0.71), { tint: 0.95 }) })
  shell.add('white', slab([[-1.93, 1.05], [-1.94, 1.085], [-2.08, 1.115], [-2.215, 1.14], [-2.215, 1.09], [-2.08, 1.06]], -0.68, 0.68))
  shell.write('metal', 'M3', back, -1, 0.86, 0.045, 0.036, 0.004, 0.004, -0.5)
  shell.tips([0.5, 0.415], 0.25, -2.215, 0.03)

  shell.patch('dark', flanks, [above(0.79), under(0.815), behind(-0.32), ahead(-0.47)], 0.014, 1.1)
  shell.patch('roof', flanks, [above(0.55), under(0.575), behind(0.88), ahead(0.8)], 0.006, 1.1)
  shell.hollows(ARCH, MIDDLE, 0.8)
  shell.mirrors('white', [0.86, 1, 0.5], [0.085, 0.06, 0.06], 0.18)
  for (const x of [0.46, -0.1]) shell.pole('dark', vec(x, 0.955, 0.8), vec(x - 0.4, 1.01, 0.7), 0.008, 0.006)
  shell.box('dark', [1.45, 0.04, 1.6], [0, 0.18, 0], { tint: 0.5 }).box('dark', [0.95, 0.04, 3.9], [0, 0.2, -0.05], { tint: 0.5 })
  return assemble(shell, 0.232, { role: 'slate', tint: 1.1, spokes: 20, lace: 0.3, wide: [0.006, 0.006], lip: 0.05, deep: 0.03 }, material)
}
