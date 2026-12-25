import * as THREE from 'three'
import type { Role } from '../render/looks'
import { vec } from '../world/kit'
import { assemble, numberPlate, type Size } from './body'
import type { Specs } from './drive'
import { above, ahead, behind, beyond, cut, inside, loft, net, outline, Shell, swell, under, within, type Area } from './shell'

/** Ford Mustang fastback of 1967, done up as Eleanor was for the film of 2000. Where the numbers come from is in docs/car-notes.md. The track is a guess. */
export const MUSTANG: Size = { length: 4.663, width: 1.801, height: 1.311, wheelbase: 2.743, front: 1.51, rear: 1.52, wheel: 0.33, tyre: 0.25, lean: 0.8 }
/** About 1,470 kg with a driver, and a 5.8-litre V8 of 400 hp. The gears are those of Ford's own four-speed with a guessed 3.5 axle. */
export const MUSTANG_SPECS: Specs = {
  size: MUSTANG, mass: 1545, front: 0.55, grip: 0.98, brakes: { hold: 0.88 }, gears: [9.73, 6.76, 4.76, 3.5],
  engine: { power: 298000, tuned: 1, idle: 78, clutch: 300, best: 400, wide: 340, peak: 576, down: 250, up: 620, heavy: 0.2, red: 6000 },
}

const LOWER = net([
  [2.1, 0.01, [0.76, 0.79, 0.79, 0.73, 0.58, 0.39, 0.2], [0.19, 0.185, 0.18, 0.18, 0.18, 0.18, 0.18, 0.18]],
  [2.195, 0.09, [0.79, 0.83, 0.83, 0.77, 0.6, 0.4, 0.2], [0.19, 0.24, 0.28, 0.29, 0.29, 0.29, 0.29, 0.29]],
  [2.195, 0.09, [0.79, 0.83, 0.835, 0.77, 0.6, 0.4, 0.2], [0.19, 0.3, 0.41, 0.44, 0.44, 0.44, 0.44, 0.44]],
  [2.125, 0.02, [0.78, 0.82, 0.83, 0.765, 0.6, 0.4, 0.2], [0.19, 0.33, 0.47, 0.5, 0.5, 0.5, 0.5, 0.5]],
  [2.1, 0, [0.78, 0.82, 0.835, 0.775, 0.61, 0.4, 0.2], [0.19, 0.34, 0.56, 0.7, 0.71, 0.71, 0.71, 0.71]],
  [2.268, 0.16, [0.78, 0.825, 0.84, 0.785, 0.61, 0.4, 0.2], [0.19, 0.35, 0.6, 0.755, 0.765, 0.765, 0.765, 0.765]],
  [2.255, 0.14, [0.78, 0.825, 0.84, 0.785, 0.61, 0.4, 0.2], [0.19, 0.35, 0.61, 0.79, 0.82, 0.825, 0.825, 0.825]],
  [2, 0.02, [0.79, 0.835, 0.845, 0.78, 0.61, 0.41, 0.2], [0.18, 0.36, 0.62, 0.81, 0.84, 0.85, 0.855, 0.855]],
  [1.7, 0, [0.8, 0.845, 0.855, 0.79, 0.62, 0.41, 0.2], [0.18, 0.37, 0.64, 0.83, 0.86, 0.875, 0.885, 0.885]],
  [1.37, 0, [0.81, 0.85, 0.865, 0.8, 0.63, 0.42, 0.21], [0.18, 0.38, 0.65, 0.84, 0.875, 0.895, 0.91, 0.91]],
  [0.85, 0, [0.79, 0.84, 0.86, 0.8, 0.64, 0.43, 0.21], [0.18, 0.36, 0.63, 0.84, 0.885, 0.905, 0.92, 0.92]],
  [0.2, 0, [0.77, 0.82, 0.845, 0.795, 0.64, 0.43, 0.21], [0.18, 0.36, 0.61, 0.815, 0.865, 0.885, 0.89, 0.89]],
  [-0.5, 0, [0.78, 0.83, 0.855, 0.8, 0.65, 0.43, 0.21], [0.18, 0.36, 0.62, 0.835, 0.885, 0.9, 0.9, 0.9]],
  [-0.95, 0, [0.81, 0.86, 0.885, 0.82, 0.66, 0.44, 0.22], [0.18, 0.38, 0.68, 0.95, 0.985, 0.97, 0.955, 0.955]],
  [-1.37, 0, [0.82, 0.87, 0.895, 0.83, 0.66, 0.44, 0.22], [0.2, 0.39, 0.69, 0.955, 0.99, 0.98, 0.965, 0.965]],
  [-1.9, 0, [0.8, 0.845, 0.865, 0.805, 0.64, 0.43, 0.21], [0.24, 0.41, 0.66, 0.885, 0.92, 0.92, 0.915, 0.915]],
  [-2.2, 0, [0.78, 0.82, 0.84, 0.785, 0.62, 0.41, 0.2], [0.27, 0.42, 0.65, 0.85, 0.885, 0.89, 0.89, 0.89]],
  [-2.4, 0, [0.77, 0.81, 0.825, 0.775, 0.61, 0.41, 0.2], [0.29, 0.43, 0.68, 0.93, 1.02, 1.035, 1.035, 1.035]],
  [-2.425, 0, [0.77, 0.81, 0.825, 0.77, 0.61, 0.41, 0.2], [0.29, 0.43, 0.65, 0.86, 0.94, 0.95, 0.95, 0.95]],
  [-2.34, 0, [0.77, 0.805, 0.815, 0.76, 0.6, 0.4, 0.2], [0.29, 0.42, 0.62, 0.78, 0.8, 0.805, 0.805, 0.805]],
  [-2.33, 0, [0.77, 0.8, 0.81, 0.755, 0.6, 0.4, 0.2], [0.29, 0.41, 0.54, 0.575, 0.58, 0.58, 0.58, 0.58]],
  [-2.405, 0, [0.77, 0.8, 0.81, 0.75, 0.59, 0.4, 0.2], [0.29, 0.4, 0.51, 0.54, 0.54, 0.54, 0.54, 0.54]],
  [-2.405, 0, [0.77, 0.8, 0.805, 0.745, 0.59, 0.4, 0.2], [0.29, 0.36, 0.4, 0.41, 0.41, 0.41, 0.41, 0.41]],
  [-2.345, 0, [0.755, 0.785, 0.785, 0.725, 0.575, 0.385, 0.195], [0.285, 0.34, 0.37, 0.38, 0.38, 0.38, 0.38, 0.38]],
  [-2.3, 0, [0.73, 0.75, 0.75, 0.69, 0.55, 0.37, 0.19], [0.27, 0.27, 0.27, 0.27, 0.27, 0.27, 0.27, 0.27]],
], 0.9934)
const CABIN = net([
  [0.86, 0.2, [0.68, 0.64, 0.54, 0.37, 0.19], [0.84, 0.87, 0.885, 0.89, 0.89, 0.89]],
  [0.7, 0.2, [0.7, 0.66, 0.56, 0.39, 0.2], [0.84, 0.93, 0.95, 0.96, 0.965, 0.965]],
  [0.45, 0.15, [0.71, 0.65, 0.55, 0.385, 0.19], [0.84, 1.08, 1.115, 1.13, 1.135, 1.135]],
  [0.17, 0.12, [0.71, 0.62, 0.53, 0.37, 0.19], [0.84, 1.21, 1.27, 1.29, 1.3, 1.3]],
  [-0.15, 0, [0.71, 0.61, 0.52, 0.37, 0.19], [0.84, 1.225, 1.29, 1.312, 1.317, 1.317]],
  [-0.6, 0, [0.71, 0.61, 0.52, 0.37, 0.19], [0.84, 1.21, 1.27, 1.295, 1.3, 1.3]],
  [-1.1, 0, [0.7, 0.61, 0.52, 0.37, 0.18], [0.84, 1.13, 1.18, 1.2, 1.205, 1.205]],
  [-1.6, 0, [0.69, 0.61, 0.52, 0.37, 0.18], [0.84, 1.02, 1.055, 1.07, 1.075, 1.075]],
  [-2.05, 0, [0.68, 0.62, 0.53, 0.37, 0.18], [0.82, 0.91, 0.925, 0.93, 0.93, 0.93]],
  [-2.3, 0, [0.62, 0.57, 0.48, 0.34, 0.17], [0.76, 0.8, 0.8, 0.8, 0.8, 0.8]],
])

export function buildMustang(material: (role: Role) => THREE.Material) {
  const shell = new Shell({ size: MUSTANG }), ARCH = 0.37, MIDDLE = 0.335
  const clear = shell.arches(ARCH, MIDDLE)
  // A raised bonnet, and a haunch behind the scoop in the flank.
  const bulge = outline('above', [[-0.33, 0.84], [0.33, 0.84], [0.33, 0.84], [0.33, 1.3], [0.32, 1.46], [0.26, 1.52], [0, 1.53], [-0.26, 1.52], [-0.32, 1.46], [-0.33, 1.3]])
  const haunch = outline('side', [[-0.76, 0.86], [-0.76, 0.86], [-0.74, 0.7], [-0.82, 0.48], [-0.82, 0.48], [-1.05, 0.6], [-1.05, 0.88]])
  const body = swell(swell(cut(loft(LOWER, 13), clear), c => c[1] > 0.7 ? bulge(c) : -1, 0.075, 0.11), c => c[0] > 0.6 ? haunch(c) : -1, 0.035, 0.04)
  const lower = body, cabin = loft(CABIN, 8), flanks = cut(lower, beyond(0.68)), front = cut(lower, ahead(1.75)), back = cut(lower, behind(-2.1))
  const door = outline('side', [[0.66, 0.3], [0.66, 0.3], [0.68, 0.6], [0.66, 1], [0.66, 1], [-0.52, 1], [-0.52, 1], [-0.53, 0.6], [-0.5, 0.3], [-0.5, 0.3]])
  const bonnet = outline('above', [[-0.7, 0.86], [0.7, 0.86], [0.7, 0.86], [0.7, 1.5], [0.69, 2.1], [0.69, 2.1], [-0.69, 2.1], [-0.69, 2.1], [-0.7, 1.5]])
  const boot = outline('above', [[-0.62, -2.06], [0.62, -2.06], [0.62, -2.06], [0.62, -2.6], [0.62, -2.6], [-0.62, -2.6], [-0.62, -2.6]])
  shell.paint('pepper', body, [[beyond(0.68), door], [above(0.72), bonnet], [above(0.8), boot]])
  shell.paint('pepper', loft(CABIN, 5))
  // Two black stripes from nose to tail.
  const stripe: Area[] = [beyond(0.045), within(0.25)]
  shell.patch('dark', lower, [...stripe, c => c[4] + 0.8], 0.003, 1)
  shell.patch('dark', cabin, stripe, 0.003, 1)
  // The black mouth of the scoop in the bonnet.
  shell.patch('dark', lower, [above(0.7), within(0.27), ahead(1.462), behind(1.512)], 0.006, 0.45)

  shell.pane(cabin, [ahead(0)], outline('end', [[-0.655, 0.94], [0.655, 0.94], [0.655, 0.94], [0.59, 1.1], [0.5, 1.225], [0.5, 1.225], [0.3, 1.245], [0, 1.252], [-0.3, 1.245], [-0.5, 1.225], [-0.5, 1.225], [-0.59, 1.1]]), 0.02)
  const rear = outline('above', [[-0.5, -0.98], [0.5, -0.98], [0.5, -0.98], [0.53, -1.75], [0.53, -1.75], [-0.53, -1.75], [-0.53, -1.75]])
  shell.patch('metal', cabin, [above(0.95), rear], 0.006, 0.9)
  shell.patch('dark', cabin, [above(0.95), inside(rear, 0.012)], 0.008)
  shell.patch('glass', cabin, [above(0.95), inside(rear, 0.025)], 0.011, 0.55)
  const side = outline('side', [[0.58, 0.93], [0.58, 0.93], [0.17, 1.185], [0.17, 1.185], [-0.1, 1.215], [-0.5, 1.2], [-0.5, 1.2], [-0.6, 0.94], [-0.6, 0.94]])
  shell.patch('metal', cabin, [side], 0.004, 0.9)
  shell.patch('dark', cabin, [inside(side, 0.01)], 0.006)
  for (const part of [ahead(0.3), behind(0.28)]) shell.patch('glass', cabin, [inside(side, 0.02), part], 0.009, 0.55)
  // The scoop where the small rear window was, and the one in the flank.
  shell.patch('dark', cabin, [outline('side', [[-0.7, 1.13], [-0.7, 1.13], [-0.98, 1.08], [-0.98, 1.08], [-0.9, 0.95], [-0.9, 0.95], [-0.74, 0.95], [-0.74, 0.95]])], 0.005, 0.7)
  shell.patch('pepper', cabin, [outline('side', [[-0.77, 1.12], [-0.77, 1.12], [-0.98, 1.08], [-0.98, 1.08], [-0.9, 0.95], [-0.9, 0.95], [-0.81, 0.95], [-0.81, 0.95]])], 0.02, 1.05)
  shell.patch('dark', flanks, [outline('side', [[-0.58, 0.83], [-0.58, 0.83], [-0.75, 0.85], [-0.75, 0.85], [-0.76, 0.7], [-0.86, 0.46], [-0.86, 0.46], [-0.74, 0.44], [-0.62, 0.6]])], 0.006, 0.7)

  // Front: a grille of thin bars between the lamps, and under it a deep mouth with two big driving lamps in it.
  const grille = outline('end', [[-0.52, 0.505], [0.52, 0.505], [0.52, 0.505], [0.57, 0.6], [0.555, 0.735], [0.555, 0.735], [-0.555, 0.735], [-0.555, 0.735], [-0.57, 0.6], [-0.52, 0.505]])
  shell.patch('metal', front, [grille], 0.005, 0.8)
  shell.patch('dark', front, [inside(grille, 0.01)], 0.008, 0.7)
  for (let y = 0.52; y < 0.73; y += 0.021) shell.patch('slate', front, [inside(grille, 0.012), above(y), under(y + 0.007)], 0.012, 1.7)
  shell.round('dark', 1, [0.685, 0.615, 2.105], [[0.104, -0.06], [0.104, 0.004], [0.08, 0.006]], 0.9)
  shell.headlamp(0.685, 0.615, 2.107, 0.09)
  shell.patch('dark', front, [outline('end', [[-0.33, 0.25], [0.33, 0.25], [0.33, 0.25], [0.39, 0.47], [0.39, 0.47], [-0.39, 0.47], [-0.39, 0.47], [-0.33, 0.25]])], 0.004, 0.6)
  shell.round('dark', 1, [0.115, 0.36, 2.185], [[0.092, -0.06], [0.096, 0.004]], 1)
  shell.headlamp(0.115, 0.36, 2.187, 0.088)
  for (let y = 0.265; y < 0.46; y += 0.024) shell.patch('slate', front, [within(0.32), above(y), under(y + 0.007), c => Math.hypot(c[0] - 0.115, c[1] - 0.36) - 0.09], 0.008, 1.5)
  shell.round('metal', 1, [0.6, 0.38, 2.145], [[0.036, -0.03], [0.036, 0.012], [0, 0.018]], 0.95)

  // A lip that stands out along the bottom.
  shell.wrap('pepper', [[0.8, 1.76], [0.8, 1.95], [0.78, 2.07], [0.6, 2.14], [0.3, 2.175], [0, 2.185]], [[-0.06, 0.262], [0.015, 0.245], [0.05, 0.215], [0.045, 0.19], [-0.1, 0.182]])

  // Rear: a long red lamp on each side under the upturned tail, and round clear ones in the bumper.
  const lamp = outline('end', [[0.14, 0.6], [0.14, 0.6], [0.71, 0.6], [0.735, 0.67], [0.71, 0.75], [0.14, 0.75], [0.14, 0.75]]), tail = cut(lower, behind(-2.25))
  shell.patch('dark', tail, [above(0.565), under(0.79), within(0.77)], 0.005, 1)
  shell.patch('metal', tail, [lamp], 0.009, 1)
  shell.stop(tail, [inside(lamp, 0.013)])
  shell.box('gold', [0.05, 0.13, 0.02], [0, 0.67, -2.345])
  shell.round('metal', -1, [0.58, 0.475, -2.395], [[0.045, -0.03], [0.045, 0.01], [0, 0.014]], 0.95)
  shell.round('line', -1, [0.58, 0.475, -2.395], [[0.036, 0.014], [0, 0.018]], 4, shell.lit.reverse)
  numberPlate(shell, '67-GT-351', ['line', 'dark'], 0.475, -2.413, 0.4)
  // The filler cap on the left, behind the scoop.
  shell.pole('metal', vec(0.56, 1.045, -1.32), vec(0.625, 1.067, -1.32), 0.056, 0.05).add('metal', new THREE.CircleGeometry(0.052, 20).rotateY(Math.PI / 2).rotateZ(0.33).translate(0.626, 1.0675, -1.32), { tint: 0.9 })

  // The exhausts end in the sills, in front of the rear wheels. A double line runs above them.
  shell.patch('dark', flanks, [above(0.285), under(0.325), ahead(-0.95), behind(0.95)], 0.004)
  shell.patch('dark', flanks, [above(0.335), under(0.345), ahead(-0.95), behind(0.95)], 0.004)
  shell.both(s => {
    for (const y of [0.18, 0.24]) shell.pole('metal', vec(s * 0.835, y, 0.8), vec(s * 0.845, y, -0.94), 0.03, 0.03).pole('dark', vec(s * 0.845, y, -0.9), vec(s * 0.8455, y, -0.943), 0.023, 0.023, { tint: 0.4 })
    shell.pipes.push(vec(s * 0.86, 0.2, -0.95))
  })
  shell.patch('metal', flanks, [above(0.755), under(0.78), behind(-0.33), ahead(-0.47)], 0.014)
  shell.hollows(ARCH, MIDDLE, 0.82)
  shell.mirrors('metal', [0.86, 0.98, 0.42], [0.065, 0.055, 0.06], 0.16)
  for (const x of [0.46, -0.12]) shell.pole('dark', vec(x, 0.945, 0.765), vec(x - 0.38, 1.01, 0.66), 0.008, 0.006)
  shell.box('dark', [1.5, 0.04, 1.7], [0, 0.19, 0], { tint: 0.5 }).box('dark', [0.95, 0.04, 4.1], [0, 0.22, -0.08], { tint: 0.5 })
  return assemble(shell, 0.235, { role: 'metal', tint: 1.35, spokes: 10, pair: 0.08, wide: [0.018, 0.028], lip: 0.035, deep: 0.05 }, material)
}
