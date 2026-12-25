import * as THREE from 'three'
import type { Role } from '../render/looks'
import { vec } from '../world/kit'
import { assemble, numberPlate, type Size } from './body'
import type { Specs } from './drive'
import { above, ahead, behind, beyond, cut, inside, loft, net, outline, Shell, slab, under, within, type Area } from './shell'

/** Ferrari F40. Where the numbers come from is in docs/car-notes.md. */
export const F40: Size = { length: 4.358, width: 1.97, height: 1.124, wheelbase: 2.45, front: 1.594, rear: 1.606, wheel: 0.325, tyre: 0.26, lean: 0.35 }
/** 1,235 kg with a driver, 478 hp at 7,000 rpm and 577 Nm at 4,000 from two turbos that come late. Balance and boost are guesses. The help with the gas is not on the real one. */
export const F40_SPECS: Specs = {
  size: F40, mass: 1310, front: 0.42, grip: 1.25, tame: 0.98, air: 0.37, brakes: { hold: 1.15 }, gears: [7.56, 4.7, 3.36, 2.62, 2.1],
  engine: { power: 351600, tuned: 1, idle: 105, clutch: 440, best: 450, wide: 480, peak: 733, down: 390, up: 800, heavy: 0.12, red: 7750, turbo: { share: 0.4, from: 220, full: 390, wait: 0.35 } },
}

const LOWER = net([
  [2.14, 0.28, [0.7, 0.72, 0.72, 0.66, 0.53, 0.36, 0.18], [0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12]],
  [2.23, 0.28, [0.76, 0.8, 0.8, 0.73, 0.57, 0.38, 0.19], [0.12, 0.18, 0.22, 0.24, 0.25, 0.25, 0.25, 0.25]],
  [2.23, 0.28, [0.79, 0.84, 0.845, 0.77, 0.6, 0.4, 0.2], [0.12, 0.24, 0.31, 0.345, 0.35, 0.35, 0.35, 0.35]],
  [2.16, 0.28, [0.81, 0.87, 0.88, 0.8, 0.62, 0.41, 0.2], [0.11, 0.27, 0.36, 0.395, 0.4, 0.395, 0.39, 0.39]],
  [1.9, 0.22, [0.83, 0.9, 0.92, 0.83, 0.64, 0.42, 0.21], [0.11, 0.3, 0.44, 0.515, 0.525, 0.5, 0.485, 0.485]],
  [1.6, 0.12, [0.86, 0.93, 0.95, 0.86, 0.65, 0.43, 0.21], [0.11, 0.32, 0.53, 0.675, 0.69, 0.62, 0.59, 0.59]],
  [1.25, 0.04, [0.87, 0.94, 0.96, 0.87, 0.66, 0.43, 0.22], [0.11, 0.34, 0.58, 0.76, 0.775, 0.7, 0.67, 0.67]],
  [0.9, 0, [0.86, 0.93, 0.95, 0.87, 0.68, 0.44, 0.22], [0.11, 0.33, 0.57, 0.755, 0.79, 0.765, 0.755, 0.755]],
  [0.4, 0, [0.86, 0.92, 0.94, 0.87, 0.69, 0.45, 0.22], [0.11, 0.3, 0.52, 0.7, 0.76, 0.77, 0.77, 0.77]],
  [-0.2, 0, [0.86, 0.92, 0.94, 0.87, 0.69, 0.45, 0.22], [0.11, 0.3, 0.52, 0.7, 0.76, 0.77, 0.77, 0.77]],
  [-0.7, 0, [0.87, 0.935, 0.96, 0.9, 0.71, 0.46, 0.23], [0.11, 0.32, 0.55, 0.74, 0.79, 0.8, 0.8, 0.8]],
  [-1.2, 0, [0.89, 0.96, 0.985, 0.93, 0.74, 0.48, 0.24], [0.12, 0.34, 0.58, 0.79, 0.85, 0.86, 0.86, 0.86]],
  [-1.7, 0, [0.89, 0.96, 0.985, 0.94, 0.76, 0.5, 0.25], [0.13, 0.35, 0.6, 0.81, 0.865, 0.87, 0.87, 0.87]],
  [-2, 0, [0.88, 0.95, 0.975, 0.93, 0.76, 0.5, 0.25], [0.15, 0.36, 0.6, 0.8, 0.86, 0.865, 0.865, 0.865]],
  [-2.075, 0, [0.87, 0.94, 0.96, 0.915, 0.74, 0.49, 0.24], [0.16, 0.36, 0.6, 0.78, 0.83, 0.835, 0.835, 0.835]],
  [-2.09, 0, [0.85, 0.92, 0.94, 0.89, 0.72, 0.47, 0.23], [0.17, 0.35, 0.5, 0.61, 0.64, 0.64, 0.64, 0.64]],
  [-2.085, 0, [0.84, 0.88, 0.89, 0.83, 0.67, 0.44, 0.22], [0.18, 0.28, 0.34, 0.37, 0.37, 0.37, 0.37, 0.37]],
  [-2, 0, [0.8, 0.82, 0.82, 0.76, 0.62, 0.41, 0.2], [0.17, 0.17, 0.17, 0.17, 0.17, 0.17, 0.17, 0.17]],
], 1.0108)
const CABIN = net([
  [1.05, 0.2, [0.68, 0.62, 0.52, 0.36, 0.18], [0.7, 0.73, 0.745, 0.75, 0.755, 0.755]],
  [0.93, 0.2, [0.72, 0.65, 0.55, 0.38, 0.19], [0.7, 0.78, 0.8, 0.81, 0.815, 0.815]],
  [0.6, 0.15, [0.74, 0.65, 0.555, 0.39, 0.2], [0.7, 0.91, 0.95, 0.965, 0.97, 0.97]],
  [0.27, 0.1, [0.75, 0.63, 0.535, 0.38, 0.19], [0.7, 1.01, 1.07, 1.095, 1.105, 1.105]],
  [-0.05, 0, [0.75, 0.63, 0.53, 0.38, 0.19], [0.7, 1.03, 1.1, 1.122, 1.13, 1.132]],
  [-0.5, 0, [0.75, 0.64, 0.54, 0.38, 0.19], [0.7, 1, 1.07, 1.095, 1.105, 1.105]],
  [-1, 0, [0.74, 0.65, 0.56, 0.39, 0.2], [0.7, 0.93, 0.98, 1, 1.005, 1.005]],
  [-1.45, 0, [0.72, 0.66, 0.57, 0.4, 0.2], [0.7, 0.87, 0.9, 0.915, 0.92, 0.92]],
  [-1.8, 0, [0.68, 0.63, 0.55, 0.39, 0.2], [0.66, 0.78, 0.8, 0.81, 0.81, 0.81]],
])

export function buildF40(material: (role: Role) => THREE.Material) {
  const shell = new Shell({ size: F40 }), ARCH = 0.347, MIDDLE = 0.325
  const clear = shell.arches(ARCH, MIDDLE)
  const lower = cut(loft(LOWER, 6), clear), cabin = loft(CABIN, 8), flanks = cut(loft(LOWER, 10), clear, beyond(0.75)), front = cut(lower, ahead(1)), back = cut(lower, behind(-1.95))
  const door = outline('side', [[0.72, 0.2], [0.72, 0.2], [0.74, 0.5], [0.7, 0.95], [0.7, 0.95], [-0.4, 0.95], [-0.4, 0.95], [-0.42, 0.55], [-0.35, 0.36], [-0.12, 0.2], [-0.12, 0.2]])
  const bonnet = outline('above', [[-0.72, 1.02], [0.72, 1.02], [0.72, 1.02], [0.7, 1.4], [0.66, 1.78], [0.66, 1.78], [0, 1.84], [-0.66, 1.78], [-0.66, 1.78], [-0.7, 1.4]])
  shell.paint('red', cut(loft(LOWER, 5), clear), [[beyond(0.75), door], [above(0.45), bonnet], [behind(-0.86)]])
  shell.paint('red', loft(CABIN, 5), [[behind(-0.86)]])
  // The black line round its waist.
  shell.patch('dark', lower, [above(0.424), under(0.438)], 0.003)

  // Glass: a wide windscreen, the side windows and the clear cover over the engine with its slots.
  shell.pane(cabin, [ahead(0.1)], outline('end', [[-0.66, 0.79], [0.66, 0.79], [0.66, 0.79], [0.6, 0.92], [0.5, 1.045], [0.5, 1.045], [0.3, 1.068], [0, 1.076], [-0.3, 1.068], [-0.5, 1.045], [-0.5, 1.045], [-0.6, 0.92]]), 0.018)
  const side = outline('side', [[0.6, 0.77], [0.6, 0.77], [0.22, 1], [0.22, 1], [0, 1.03], [-0.36, 1.01], [-0.6, 0.94], [-0.82, 0.83], [-0.82, 0.83], [-0.74, 0.79], [-0.5, 0.775]])
  shell.patch('dark', cabin, [side])
  for (const parts of [[ahead(0.29)], [behind(0.27), ahead(-0.34)], [behind(-0.38)]]) shell.patch('glass', cabin, [inside(side, 0.016), ...parts], 0.007, 0.55)
  const cover = outline('above', [[-0.43, -0.66], [0.43, -0.66], [0.43, -0.66], [0.5, -1.2], [0.5, -1.62], [0.5, -1.62], [-0.5, -1.62], [-0.5, -1.62], [-0.5, -1.2]])
  shell.pane(cabin, [above(0.8), cover], c => 0.47 - c[0], 0.012)
  for (let z = -0.8; z > -1.54; z -= 0.095) shell.patch('dark', cabin, [above(0.8), beyond(0.07), within(0.36), behind(z), ahead(z - 0.04)], 0.012, 0.8)

  // Air intakes: two in the bonnet, two on each side, all shaped like a drop.
  const drop = (a: number, b: number, x: number, w: number) => outline('above', [[x, a], [x + w * 0.35, (a + b) / 2], [x + w, b], [x + w, b], [x - w, b], [x - w, b], [x - w * 0.35, (a + b) / 2]])
  shell.patch('dark', front, [above(0.5), drop(1.62, 1.34, 0.3, 0.075)], 0.003, 0.7)
  shell.patch('dark', flanks, [outline('side', [[-0.2, 0.71], [-0.2, 0.71], [-0.57, 0.75], [-0.57, 0.75], [-0.54, 0.6], [-0.54, 0.6]])], 0.004, 0.7)
  shell.patch('dark', flanks, [outline('side', [[-0.12, 0.4], [-0.12, 0.4], [-0.68, 0.41], [-0.68, 0.41], [-0.68, 0.21], [-0.68, 0.21], [-0.42, 0.25]])], 0.004, 0.7)
  for (let k = 0; k < 4; k++) shell.patch('dark', flanks, [above(0.5), under(0.68), behind(-1.76 - k * 0.055), ahead(-1.79 - k * 0.055)], 0.004, 0.7)

  // Nose: a wide slot between two small ducts, over a black lip that stands out.
  shell.patch('dark', front, [outline('end', [[-0.36, 0.215], [0.36, 0.215], [0.36, 0.215], [0.39, 0.3], [0.39, 0.3], [-0.39, 0.3], [-0.39, 0.3], [-0.36, 0.215]])], 0.004, 0.6)
  shell.patch('dark', front, [outline('end', [[0.52, 0.215], [0.52, 0.215], [0.67, 0.22], [0.67, 0.22], [0.67, 0.3], [0.67, 0.3], [0.52, 0.3], [0.52, 0.3]])], 0.004, 0.6)
  shell.wrap('dark', [[0.86, 1.62], [0.855, 1.8], [0.79, 1.98], [0.6, 2.12], [0.31, 2.195], [0, 2.215]], [[-0.12, 0.165], [0, 0.152], [0.024, 0.132], [0.024, 0.118], [-0.12, 0.11]], { tint: 1.1 })
  // Dark glass over the fixed lamps, and lids over the ones that come up.
  const fine = cut(loft(LOWER.slice(0, 7), 12), ahead(1.45)), covers = outline('above', [[0.43, 1.97], [0.43, 1.97], [0.47, 1.72], [0.47, 1.72], [0.83, 1.67], [0.83, 1.67], [0.8, 1.84], [0.72, 1.91], [0.72, 1.91]]), high = above(0.36)
  shell.patch('dark', fine, [covers, high], 0.004)
  shell.patch('glass', fine, [inside(covers, 0.013), high], 0.007, 0.42)
  shell.patch('slate', fine, [inside(covers, 0.05), high, within(0.7)], 0.01, 0.9)
  shell.patch('roof', fine, [inside(covers, 0.026), high, beyond(0.74)], 0.01, 1)
  shell.patch('roof', cut(lower, beyond(0.8)), [above(0.445), under(0.475), ahead(1.62), behind(1.86)], 0.008, 1.15)
  shell.wink('red', loft(LOWER.slice(1, 8), 14), [0.48, 0.78], [1.66, 1.44], 0.8, [0.1, 0.058], false)
  shell.patch('gold', front, [outline('above', [[-0.03, 1.93], [0.03, 1.93], [0.03, 1.93], [0.03, 1.97], [0.03, 1.97], [-0.03, 1.97], [-0.03, 1.97], [-0.03, 1.93]]), high], 0.006, 1.4)

  // Tail: black mesh, two round lamps on each side, three pipes in the middle, and the great wing.
  shell.patch('dark', back, [above(0.47), under(0.76), within(0.86)], 0.004, 0.8)
  for (let y = 0.48; y < 0.75; y += 0.028) shell.patch('slate', back, [above(y), under(y + 0.007), within(0.85)], 0.007, 0.7)
  shell.taillamp(0.735, 0.625, -2.094, 0.092, 'roof')
  shell.round('metal', -1, [0.735, 0.625, -2.094], [[0.034, 0.012], [0, 0.017]], 1.1)
  shell.taillamp(0.545, 0.625, -2.094, 0.092)
  shell.patch('dark', back, [outline('end', [[-0.17, 0.25], [0.17, 0.25], [0.21, 0.31], [0.17, 0.37], [-0.17, 0.37], [-0.21, 0.31]])], 0.005, 0.8)
  shell.patch('accent', back, [beyond(0.6), within(0.75), above(0.3), under(0.36)], 0.006, 0.8)
  shell.patch('dark', back, [under(0.225)], 0.006, 0.9)
  shell.sign('dark', 'F40', 0.946, [-1.92, 0.97], 0.075)
  shell.tips([0.1, 0, -0.1], 0.31, -2.088, 0.042)
  numberPlate(shell, 'F40-V8T', ['line', 'dark'], 0.6, -2.1, 0.4)
  shell.both(s => { shell.add('red', slab([[-1.6, 0.8], [-1.7, 1.065], [-1.76, 1.09], [-2.09, 1.1], [-2.09, 0.7], [-1.7, 0.7]], s * 0.905, s * 0.945)) })
  shell.add('red', slab([[-1.78, 1.062], [-1.8, 1.078], [-1.95, 1.09], [-2.09, 1.105], [-2.09, 1.08], [-1.95, 1.062]], -0.91, 0.91))

  shell.patch('yellow', flanks, [outline('side', [[0.905, 0.705], [0.905, 0.705], [0.82, 0.705], [0.82, 0.705], [0.825, 0.63], [0.862, 0.595], [0.9, 0.63]])], 0.005, 1.5)
  shell.hollows(ARCH, MIDDLE, 0.86)
  shell.mirrors('red', [0.93, 0.86, 0.5], [0.085, 0.055, 0.07], 0.2)
  shell.pole('dark', vec(0.1, 0.83, 0.93), vec(-0.1, 1.02, 0.5), 0.009, 0.006)
  shell.box('dark', [1.6, 0.04, 1.6], [0, 0.14, 0], { tint: 0.5 }).box('dark', [1, 0.04, 3.9], [0, 0.18, 0.05], { tint: 0.5 })
  return assemble(shell, 0.225, { role: 'metal', tint: 1.35, spokes: 5, wide: [0.05, 0.026], lip: 0.045, deep: 0.03 }, material)
}
