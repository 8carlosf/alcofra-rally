import * as THREE from 'three'
import type { Role } from '../render/looks'
import { vec } from '../world/kit'
import { assemble, numberPlate, sheet, steps, STROKES, type Size } from './body'
import type { Specs } from './drive'
import { cut, loft, outline, Shell, type Area, type Skin } from './shell'

/** Alpine A110 of 2017, on 18-inch wheels. Where the numbers come from is in docs/car-notes.md. */
export const ALPINE: Size = { length: 4.18, width: 1.798, height: 1.252, wheelbase: 2.42, front: 1.555, rear: 1.55, wheel: 0.323, tyre: 0.22, lean: 0.3 }
/**
 * 1,103 kg with a driver, and a turbo four behind the seats: 252 hp at 6,000 rpm and 320 Nm from 2,000. That is strong
 * enough, so it is not tuned. Seven gears; which of its two axle ratios belongs to which gear is worked out, not read.
 */
export const ALPINE_SPECS: Specs = {
  size: ALPINE, mass: 1178, front: 0.44, grip: 1.1, gears: [15.31, 10.03, 6.42, 4.9, 3.92, 3.19, 2.68],
  engine: { power: 185000, tuned: 1, idle: 84, clutch: 210, best: 400, wide: 477, peak: 628, down: 290, up: 680, heavy: 0.06, red: 6650 },
}

// The two skins, each row from the outer edge to the middle. The lower one starts under the nose and ends under the tail.
const LOWER: [number, number, number][][] = [
  [[0.8, 0.17, 1.654], [0.76, 0.17, 1.77], [0.7, 0.17, 1.866], [0.62, 0.17, 1.933], [0.52, 0.17, 1.981], [0.4, 0.17, 2.02], [0.2, 0.17, 2.049], [0, 0.17, 2.058]],
  [[0.845, 0.16, 1.558], [0.81, 0.27, 1.702], [0.755, 0.31, 1.827], [0.665, 0.32, 1.923], [0.55, 0.32, 2.001], [0.41, 0.32, 2.049], [0.2, 0.32, 2.078], [0, 0.32, 2.087]],
  [[0.87, 0.15, 1.42], [0.86, 0.32, 1.577], [0.81, 0.42, 1.731], [0.715, 0.46, 1.856], [0.59, 0.47, 1.943], [0.43, 0.475, 2.01], [0.2, 0.48, 2.049], [0, 0.48, 2.058]],
  [[0.875, 0.15, 1.28], [0.885, 0.34, 1.42], [0.865, 0.5, 1.567], [0.79, 0.575, 1.692], [0.66, 0.6, 1.818], [0.46, 0.605, 1.914], [0.22, 0.6, 1.962], [0, 0.605, 1.981]],
  [[0.875, 0.15, 1.1], [0.9, 0.34, 1.2], [0.9, 0.54, 1.32], [0.855, 0.68, 1.45], [0.745, 0.735, 1.567], [0.5, 0.7, 1.692], [0.24, 0.7, 1.76], [0, 0.71, 1.779]],
  [[0.865, 0.14, 0.9], [0.89, 0.32, 0.95], [0.895, 0.54, 1.02], [0.86, 0.72, 1.1], [0.765, 0.81, 1.2], [0.54, 0.775, 1.32], [0.26, 0.79, 1.38], [0, 0.795, 1.4]],
  [[0.85, 0.14, 0.62], [0.87, 0.32, 0.64], [0.875, 0.54, 0.67], [0.85, 0.73, 0.72], [0.775, 0.83, 0.78], [0.56, 0.835, 0.88], [0.27, 0.855, 0.93], [0, 0.86, 0.95]],
  [[0.845, 0.14, 0.3], [0.86, 0.3, 0.3], [0.845, 0.52, 0.32], [0.852, 0.72, 0.34], [0.795, 0.835, 0.36], [0.58, 0.87, 0.4], [0.28, 0.87, 0.42], [0, 0.87, 0.43]],
  [[0.845, 0.14, -0.05], [0.85, 0.28, -0.05], [0.815, 0.47, -0.05], [0.862, 0.69, -0.05], [0.8, 0.84, -0.05], [0.58, 0.87, -0.05], [0.28, 0.87, -0.05], [0, 0.87, -0.05]],
  [[0.85, 0.14, -0.4], [0.835, 0.26, -0.36], [0.785, 0.41, -0.38], [0.875, 0.66, -0.4], [0.81, 0.85, -0.4], [0.6, 0.88, -0.4], [0.3, 0.88, -0.4], [0, 0.88, -0.4]],
  [[0.86, 0.14, -0.75], [0.855, 0.26, -0.72], [0.85, 0.42, -0.74], [0.885, 0.73, -0.75], [0.825, 0.865, -0.75], [0.63, 0.9, -0.75], [0.3, 0.9, -0.75], [0, 0.9, -0.75]],
  [[0.87, 0.15, -1.1], [0.907, 0.33, -1.1], [0.912, 0.55, -1.1], [0.902, 0.76, -1.1], [0.83, 0.89, -1.1], [0.64, 0.93, -1.1], [0.3, 0.95, -1.1], [0, 0.955, -1.1]],
  [[0.87, 0.17, -1.4], [0.902, 0.35, -1.4], [0.912, 0.57, -1.4], [0.89, 0.77, -1.4], [0.815, 0.885, -1.4], [0.62, 0.915, -1.4], [0.3, 0.935, -1.42], [0, 0.94, -1.43]],
  [[0.85, 0.2, -1.639], [0.87, 0.38, -1.639], [0.88, 0.58, -1.639], [0.86, 0.76, -1.63], [0.785, 0.855, -1.63], [0.6, 0.88, -1.648], [0.3, 0.9, -1.686], [0, 0.905, -1.695]],
  [[0.81, 0.23, -1.778], [0.825, 0.41, -1.797], [0.83, 0.6, -1.797], [0.815, 0.76, -1.788], [0.76, 0.845, -1.806], [0.6, 0.87, -1.862], [0.3, 0.885, -1.908], [0, 0.89, -1.918]],
  [[0.78, 0.24, -1.834], [0.795, 0.42, -1.853], [0.795, 0.6, -1.853], [0.785, 0.76, -1.843], [0.74, 0.842, -1.871], [0.59, 0.868, -1.936], [0.3, 0.88, -1.983], [0, 0.885, -1.996]],
  [[0.76, 0.24, -1.871], [0.77, 0.42, -1.89], [0.77, 0.6, -1.89], [0.765, 0.74, -1.871], [0.73, 0.815, -1.899], [0.585, 0.835, -1.964], [0.3, 0.845, -2.01], [0, 0.85, -2.02]],
  [[0.74, 0.24, -1.899], [0.75, 0.41, -1.927], [0.745, 0.57, -1.918], [0.735, 0.69, -1.89], [0.7, 0.75, -1.899], [0.565, 0.765, -1.955], [0.29, 0.77, -1.992], [0, 0.775, -2.001]],
  [[0.7, 0.24, -1.936], [0.71, 0.4, -1.964], [0.7, 0.52, -1.955], [0.68, 0.61, -1.936], [0.64, 0.64, -1.945], [0.51, 0.65, -1.992], [0.26, 0.65, -2.02], [0, 0.65, -2.024]],
  [[0.66, 0.24, -1.964], [0.66, 0.38, -2.01], [0.65, 0.46, -2.02], [0.61, 0.5, -2.02], [0.56, 0.51, -2.029], [0.43, 0.51, -2.057], [0.22, 0.51, -2.071], [0, 0.51, -2.075]],
  [[0.58, 0.235, -1.992], [0.57, 0.32, -2.029], [0.55, 0.35, -2.038], [0.5, 0.36, -2.048], [0.45, 0.36, -2.057], [0.35, 0.36, -2.071], [0.18, 0.36, -2.08], [0, 0.36, -2.085]],
  [[0.5, 0.22, -1.983], [0.48, 0.22, -2.001], [0.45, 0.22, -2.01], [0.41, 0.22, -2.02], [0.36, 0.22, -2.029], [0.28, 0.22, -2.038], [0.15, 0.22, -2.048], [0, 0.22, -2.048]],
]
const CABIN: [number, number, number][][] = [
  [[0.7, 0.8, 0.74], [0.68, 0.81, 0.8], [0.6, 0.82, 0.88], [0.46, 0.83, 0.96], [0.24, 0.835, 1.02], [0, 0.84, 1.04]],
  [[0.76, 0.8, 0.55], [0.69, 0.87, 0.6], [0.595, 0.91, 0.68], [0.46, 0.93, 0.765], [0.24, 0.942, 0.82], [0, 0.945, 0.84]],
  [[0.8, 0.8, 0.3], [0.69, 0.93, 0.33], [0.565, 1.045, 0.39], [0.435, 1.08, 0.46], [0.23, 1.095, 0.505], [0, 1.1, 0.52]],
  [[0.815, 0.8, 0.05], [0.69, 0.98, 0.05], [0.545, 1.145, 0.1], [0.41, 1.21, 0.15], [0.22, 1.23, 0.19], [0, 1.235, 0.2]],
  [[0.815, 0.8, -0.17], [0.69, 0.99, -0.17], [0.55, 1.17, -0.17], [0.41, 1.235, -0.16], [0.22, 1.251, -0.15], [0, 1.256, -0.15]],
  [[0.81, 0.8, -0.5], [0.69, 0.985, -0.5], [0.55, 1.165, -0.5], [0.41, 1.23, -0.5], [0.22, 1.246, -0.5], [0, 1.252, -0.5]],
  [[0.79, 0.8, -0.82], [0.68, 0.96, -0.82], [0.545, 1.115, -0.83], [0.41, 1.175, -0.84], [0.22, 1.195, -0.85], [0, 1.2, -0.85]],
  [[0.75, 0.78, -1.12], [0.665, 0.91, -1.12], [0.56, 1.01, -1.15], [0.42, 1.06, -1.18], [0.225, 1.08, -1.2], [0, 1.085, -1.2]],
  [[0.7, 0.77, -1.26], [0.65, 0.86, -1.3], [0.57, 0.915, -1.36], [0.43, 0.95, -1.42], [0.23, 0.97, -1.47], [0, 0.975, -1.48]],
  [[0.65, 0.76, -1.36], [0.62, 0.82, -1.42], [0.555, 0.84, -1.52], [0.43, 0.85, -1.62], [0.23, 0.855, -1.68], [0, 0.86, -1.7]],
]

export function buildAlpine(material: (role: Role) => THREE.Material) {
  const shell = new Shell({ size: ALPINE }), axle = ALPINE.wheelbase / 2, ARCH = 0.355, MIDDLE = 0.325
  /** How far outside the wheel arches a place is. */
  const clear: Area = ([x, y, z]) => x < 0.45 ? 1 : Math.hypot(Math.abs(z) - axle, y - MIDDLE) - ARCH
  const lower = cut(loft(LOWER, 7), clear), cabin = loft(CABIN, 9)
  /** How far the car reaches at a height, at the front (1) or the back (-1). */
  const reach = (end: number, y: number) => end * lower.reduce((most, c) => c[0] < 0.27 && Math.abs(c[1] - y) < 0.06 ? Math.max(most, end * c[2]) : most, 0)
  const ahead = (from: number): Area => c => c[2] - from, behind = (to: number): Area => c => to - c[2]
  const round = (x: number, y: number, r: number): Area => c => r - Math.hypot(c[0] - x, (c[1] - y) * 1.15)
  const above = (y: number): Area => c => c[1] - y, under = (y: number): Area => c => y - c[1], flank: Area = c => c[0] - 0.7

  const door = outline('side', [[0.75, 0.19], [0.75, 0.19], [0.75, 0.5], [0.72, 0.95], [0.72, 0.95], [-0.55, 0.95], [-0.55, 0.95], [-0.57, 0.7], [-0.54, 0.45], [-0.42, 0.19], [-0.42, 0.19]])
  const bonnet = outline('above', [[-0.6, 0.7], [0.6, 0.7], [0.6, 0.7], [0.63, 0.95], [0.61, 1.2], [0.53, 1.42], [0.39, 1.59], [0.2, 1.69], [0, 1.72], [-0.2, 1.69]])
  const lid = outline('above', [[-0.55, -1.2], [0.55, -1.2], [0.55, -1.2], [0.57, -1.45], [0.5, -1.68], [0.36, -1.83], [0.18, -1.9], [0, -1.92], [-0.2, -1.9]])
  shell.paint('azure', cut(loft(LOWER, 5), clear), [[flank, door], [above(0.6), bonnet], [above(0.8), lid]])
  shell.paint('azure', loft(CABIN, 5))

  // Glass, each pane in a black edge.
  const inside = (area: Area, edge: number): Area => c => area(c) - edge
  const pane = (area: Area, end: Area, edge: number) => { shell.patch('dark', cabin, [end, area], 0.004); shell.patch('glass', cabin, [end, inside(area, edge)], 0.007, 0.55) }
  pane(outline('end', [[-0.68, 0.84], [0.68, 0.84], [0.68, 0.84], [0.59, 1], [0.48, 1.16], [0.48, 1.16], [0.32, 1.183], [0.16, 1.192], [0, 1.195], [-0.16, 1.192], [-0.32, 1.183]]), ahead(0.05), 0.02)
  pane(outline('end', [[-0.66, 0.8], [0.66, 0.8], [0.66, 0.8], [0.69, 0.9], [0.62, 1.03], [0.5, 1.12], [0.34, 1.155], [0.17, 1.17], [0, 1.175], [-0.17, 1.17], [-0.34, 1.155]]), behind(-0.7), 0.022)
  const side = outline('side', [[0.6, 0.85], [0.6, 0.85], [0.38, 0.985], [0.16, 1.085], [-0.06, 1.125], [-0.3, 1.125], [-0.5, 1.085], [-0.67, 0.99], [-0.8, 0.885], [-0.8, 0.885], [-0.45, 0.865], [0.1, 0.85]])
  const post = (c: number[]) => c[2] + 0.5 - (c[1] - 0.86) * 0.28
  shell.patch('dark', cabin, [side])
  for (const part of [(c: number[]) => post(c) - 0.03, (c: number[]) => -0.03 - post(c)]) shell.patch('glass', cabin, [inside(side, 0.014), part], 0.007, 0.55)
  // Slots over the engine.
  shell.patch('dark', cabin, [behind(-1.4)], 0.009)
  for (const z of [-1.44, -1.49, -1.54]) shell.patch('slate', cabin, [c => 0.58 - c[0], c => c[2] - z - 0.2 * c[0] ** 2, c => z + 0.014 + 0.2 * c[0] ** 2 - c[2]], 0.013, 1.1)

  /** Where the skin is at a place seen from the front (1) or the back (-1). */
  const on = (skin: Skin, end: number, x: number, y: number) => {
    let far = -Infinity
    for (let i = 0; i < skin.length; i += 3) {
      const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = [skin[i], skin[i + 1], skin[i + 2]], d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
      const p = ((by - cy) * (Math.abs(x) - cx) + (cx - bx) * (y - cy)) / d, q = ((cy - ay) * (Math.abs(x) - cx) + (ax - cx) * (y - cy)) / d
      if (p >= -0.01 && q >= -0.01 && p + q <= 1.01) far = Math.max(far, end * (p * az + q * bz + (1 - p - q) * cz))
    }
    return vec(x, y, end * (far + 0.004))
  }
  const name = (skin: Skin, end: number, up: number, wide: number, high: number) => [...'ALPINE'].forEach((letter, i) => STROKES[letter].forEach(points => {
    const at = (k: number) => on(skin, end, end * ((i - 2.5) * wide / 5 + (points[k] - 0.3) * high * 1.1), up + (points[k + 1] - 0.5) * high)
    for (let k = 0; k + 3 < points.length; k += 2) shell.pole('metal', at(k), at(k + 2), 0.0035, 0.0035, { id: 0.5 })
  }))
  const strip = (ax: number, ay: number, bx: number, by: number, half: number): Area => c => half - Math.abs((c[0] - ax) * (by - ay) - (c[1] - ay) * (bx - ax)) / Math.hypot(bx - ax, by - ay)

  // Front: a mouth that is widest at the bottom, two slanting lamps, two round ones and an opening at each corner.
  const front = cut(loft(LOWER.slice(0, 9), 12), clear, ahead(1.2)), mouth = outline('end', [[-0.69, 0.255], [-0.69, 0.255], [-0.35, 0.238], [0, 0.232], [0.35, 0.238], [0.69, 0.255], [0.69, 0.255], [0.6, 0.35], [0.47, 0.41], [0.47, 0.41], [0.2, 0.405], [-0.2, 0.405], [-0.47, 0.41], [-0.47, 0.41], [-0.6, 0.35]])
  shell.patch('azure', front, [inside(mouth, -0.016)], 0.003, 1.16)
  shell.patch('dark', front, [mouth], 0.006, 0.7)
  for (const y of [0.275, 0.313, 0.351]) shell.patch('metal', front, [inside(mouth, 0.012), above(y), under(y + 0.007)], 0.011, 0.7)
  shell.patch('dark', front, [under(0.19)], 0.004, 0.8)
  name(front, 1, 0.452, 0.42, 0.036)
  const lamp = outline('end', [[0.515, 0.565], [0.63, 0.538], [0.75, 0.58], [0.82, 0.665], [0.797, 0.735], [0.69, 0.728], [0.58, 0.665]])
  const lens = (role: Role, r: number, out: number, tint: number, to = shell.lit.head as Shell['lit']['head'] | Shell) => {
    shell.patch(role, front, [lamp, round(0.69, 0.643, r)], out, tint, to)
    shell.patch(role, front, [round(0.4, 0.52, r * 1.15)], out + 0.008, tint, to)
  }
  shell.patch('azure', front, [round(0.4, 0.52, 0.118)], 0.005, 1.14)
  shell.patch('dark', front, [round(0.4, 0.52, 0.098)], 0.01, 1.3)
  shell.patch('dark', front, [lamp], 0.004, 1.3)
  shell.patch('metal', front, [inside(lamp, 0.014), c => 0.625 - c[1] - 0.35 * (c[0] - 0.6), c => 0.68 - c[0]], 0.007, 0.8)
  shell.patch('metal', front, [inside(lamp, 0.014), c => c[0] - 0.735, above(0.67)], 0.007, 0.6)
  lens('metal', 0.075, 0.009, 1, shell)
  lens('dark', 0.058, 0.012, 1.6, shell)
  lens('metal', 0.036, 0.015, 0.85, shell)
  lens('line', 0.068, 0.021, 4)
  const corner = outline('side', [[1.6, 0.49], [1.6, 0.49], [1.68, 0.27], [1.76, 0.26], [1.89, 0.48], [1.89, 0.48]])
  shell.patch('azure', front, [c => c[0] - 0.55, inside(corner, -0.016)], 0.003, 1.16)
  shell.patch('dark', front, [c => c[0] - 0.55, corner], 0.006, 0.8)
  numberPlate(shell, 'A110-M5P', ['line', 'dark'], 0.345, reach(1, 0.345) + 0.016)

  // Rear: under the lip of the tail a hollow with the name and the plate, between lamps of two crossed bars. Below it a bumper edge, a black diffuser with fins and one exhaust in the middle.
  const back = cut(lower, behind(-1.6)), tail = outline('end', [[0.35, 0.8], [0.35, 0.8], [0.6, 0.812], [0.84, 0.8], [0.84, 0.8], [0.835, 0.71], [0.74, 0.68], [0.54, 0.715]])
  shell.patch('azure', back, [outline('end', [[-0.35, 0.815], [0.35, 0.815], [0.35, 0.815], [0.55, 0.685], [0.6, 0.52], [0.6, 0.52], [0.2, 0.505], [-0.2, 0.505], [-0.6, 0.52], [-0.6, 0.52], [-0.55, 0.685], [-0.35, 0.815]])], 0.003, 0.84)
  shell.patch('azure', back, [above(0.812), under(0.832), c => 0.74 - c[0]], 0.004, 0.62)
  shell.patch('azure', back, [above(0.47), under(0.497)], 0.004, 1.18)
  shell.patch('dark', back, [tail], 0.004, 1.3)
  shell.patch('accent', back, [inside(tail, 0.014)], 0.007, 0.5)
  for (const [kit, out, tint] of [[shell, 0.01, 1], [shell.lit.tail, 0.013, 0.4], [shell.lit.brake, 0.016, 4]] as const)
    [strip(0.42, 0.79, 0.84, 0.705, 0.012), strip(0.5, 0.72, 0.84, 0.79, 0.012)].forEach((bar, i) => shell.patch(kit === shell ? 'accent' : 'glow', back, [inside(tail, 0.014), bar], out + 0.001 * i, tint, kit))
  name(back, -1, 0.755, 0.42, 0.036)
  const hexagon = (y: number, w: number, h: number, slant: number) => outline('end', [[w, 0], [w, 0], [w - slant, h], [w - slant, h], [slant - w, h], [slant - w, h], [-w, 0], [-w, 0], [slant - w, -h], [slant - w, -h], [w - slant, -h], [w - slant, -h]].map(([x, v]) => [x, y + v]))
  numberPlate(shell, 'A110-M5P', ['line', 'dark'], 0.61, reach(-1, 0.61) - 0.012)
  const diffuser = outline('end', [[-0.78, 0.1], [0.78, 0.1], [0.78, 0.1], [0.74, 0.3], [0.6, 0.375], [0.6, 0.375], [0.3, 0.385], [0, 0.385], [-0.3, 0.385]])
  shell.patch('metal', back, [inside(diffuser, -0.012)], 0.004, 0.8)
  shell.patch('dark', back, [diffuser], 0.007, 0.9)
  shell.patch('accent', back, [above(0.345), under(0.36), c => c[0] - 0.44, c => 0.58 - c[0]], 0.012, 0.8)
  shell.patch('line', back, [outline('end', [[0.4, 0.295], [0.52, 0.29], [0.52, 0.31], [0.4, 0.315]])], 0.012, 4, shell.lit.reverse)
  for (const s of [1, -1]) for (const x of [0.22, 0.36]) shell.box('dark', [0.014, 0.1, 0.16], [s * x, 0.24, -1.96], { tint: 1.7 })
  shell.patch('metal', back, [hexagon(0.3, 0.125, 0.058, 0.042)], 0.018, 0.95)
  shell.patch('dark', back, [hexagon(0.3, 0.1, 0.039, 0.031)], 0.021, 0.4)
  shell.pipes.push(vec(0, 0.3, reach(-1, 0.3) - 0.02))

  // Handles and marker lamps.
  const flanks = cut(lower, flank)
  shell.patch('dark', flanks, [outline('side', [[-0.22, 0.75], [-0.33, 0.785], [-0.44, 0.75], [-0.33, 0.715]])], 0.004, 1.4)
  shell.patch('metal', flanks, [above(0.546), under(0.566), ahead(0.79), behind(0.86)], 0.005)
  // The hollow that runs along the door and turns down in front of the rear wheel.
  shell.patch('azure', flanks, [outline('side', [[0.3, 0.6], [0.3, 0.6], [0.05, 0.634], [-0.25, 0.638], [-0.5, 0.575], [-0.62, 0.44], [-0.66, 0.25], [-0.66, 0.25], [-0.56, 0.29], [-0.47, 0.42], [-0.32, 0.52], [-0.05, 0.572]])], 0.002, 0.84)
  for (const s of [1, -1]) {
    shell.box('azure', [0.018, 0.022, 0.21], [s * 0.856, 0.752, -0.33])
    shell.pole('azure', vec(s * 0.76, 0.86, 0.5), vec(s * 0.87, 0.925, 0.46), 0.028, 0.028)
    shell.add('azure', new THREE.SphereGeometry(1, 18, 12).scale(0.09, 0.062, 0.115).rotateY(s * 0.2).translate(s * 0.885, 0.95, 0.45))
    shell.add('glass', new THREE.CircleGeometry(1, 18).scale(0.07, 0.048, 1).rotateY(Math.PI + s * 0.2).translate(s * 0.878, 0.95, 0.375))
    // The dark hollow round each wheel.
    for (const z of [axle, -axle]) shell.add('dark', sheet(steps(-0.5, Math.PI + 0.5, 20), [0, 1, 2], (a, i) => vec(s * (i < 2 ? 0.45 : 0.8), MIDDLE + (i ? ARCH + 0.004 : 0) * Math.sin(a), z + (i ? ARCH + 0.004 : 0) * Math.cos(a))), { tint: 0.5 })
    for (const [x, z] of [[0.35, 0.96], [-0.3, 0.9]]) if (s > 0) shell.pole('dark', vec(x, 0.875, z), vec(x - 0.3, 0.9, z - 0.02), 0.007, 0.005)
  }
  shell.box('dark', [1.5, 0.04, 1.5], [0, 0.17, 0], { tint: 0.5 }).box('dark', [1, 0.04, 3.7], [0, 0.21, 0], { tint: 0.5 })
  return assemble(shell, 0.246, { role: 'metal', tint: 0.85, spokes: 10, pair: 0.17, wide: [0.014, 0.017], lip: 0.012, deep: 0.03 }, material)
}
