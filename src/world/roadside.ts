import type { Paint } from './tarmac'

type Side = 'left' | 'right'
export interface Along { from: number; to: number; side: Side }
export type Wall = Along & { height: number; role: 'granite' | 'plaster' | 'metal'; /** Metres from the edge of the road, if not as usual. */ out?: number }
type Sign = 'stop' | 'warn' | 'round' | 'board' | 'bus'
/** Everything beside one road. */
export interface Sides {
  paint: Paint[]; barriers: Along[]; walls: Wall[]; hedges: (Along & { height: number })[]; vines: (Along & { rows: number })[]
  /** Lines of poles with wires. Every other one has a lamp in the villages. */
  poles: (Along & { lamps?: boolean })[]
  gutters: Along[]
  /** Small wooden granaries on stone feet. */
  barns: { at: number; side: Side }[]
  signs?: { at: number; side: Side; kind: Sign }[]
}


// What stands beside the first road, written down from Street View by distance from the start (docs/road-notes.md). Ends are good to about 50 m.
// The other roads have theirs in the baked data, from tools/survey.txt.
const PAINT: Paint[] = [
  { from: 130, to: 420, edge: 0.8 },
  { from: 420, to: 1330, edge: 0.7, centre: 0.45 },
  { from: 2930, to: 3090, edge: 0.8, centre: 0.4 },
  { from: 3970, to: 4058, edge: 1, centre: 1, fresh: 0.8 },
  { from: 4740, to: 4860, centre: 0.35 },
  { from: 6110, to: 7110, edge: 1, centre: 1, fresh: 1 },
  { from: 8140, to: 8290, edge: 0.6 },
  { from: 9440, to: 9556, edge: 0.5, fresh: 0.3 },
]
/** Middle of each zebra crossing on the first road, from the aerial photos. */
export const CROSSINGS = [1795, 2877, 3327, 3633, 5128]

const BARRIERS: Along[] = [
  { from: 130, to: 290, side: 'right' }, { from: 930, to: 1180, side: 'right' }, { from: 1835, to: 1890, side: 'right' }, { from: 2740, to: 2900, side: 'right' }, { from: 3830, to: 3875, side: 'right' },
  { from: 4560, to: 4640, side: 'left' }, { from: 5570, to: 5760, side: 'right' }, { from: 5770, to: 5815, side: 'left' }, { from: 5790, to: 5880, side: 'right' }, { from: 8322, to: 8375, side: 'left' }, { from: 9130, to: 9320, side: 'right' },
]
const WALLS: Wall[] = [
  { from: 1712, to: 1762, side: 'left', height: 0.9, role: 'granite' }, { from: 1786, to: 1806, side: 'left', height: 0.7, role: 'granite' }, { from: 1840, to: 1900, side: 'left', height: 1.6, role: 'granite' }, { from: 1910, to: 1965, side: 'left', height: 1.5, role: 'granite' },
  { from: 2085, to: 2107, side: 'left', height: 0.7, role: 'granite' }, { from: 2120, to: 2165, side: 'left', height: 1.4, role: 'granite' }, { from: 2100, to: 2150, side: 'right', height: 1.5, role: 'granite' }, { from: 1975, to: 2075, side: 'left', height: 1.3, role: 'granite' },
  { from: 2175, to: 2330, side: 'right', height: 0.7, role: 'granite' }, { from: 2185, to: 2260, side: 'left', height: 1.1, role: 'granite' },
  { from: 2385, to: 2500, side: 'right', height: 0.7, role: 'granite' }, { from: 2590, to: 2650, side: 'right', height: 0.9, role: 'granite' },
  { from: 2690, to: 2765, side: 'left', height: 1.3, role: 'granite' }, { from: 2935, to: 2990, side: 'left', height: 1.2, role: 'granite' }, { from: 3060, to: 3110, side: 'left', height: 1.2, role: 'granite' }, { from: 3170, to: 3215, side: 'left', height: 2, role: 'granite' }, { from: 3385, to: 3425, side: 'left', height: 1.1, role: 'granite' },
  { from: 3520, to: 3585, side: 'right', height: 0.8, role: 'granite' }, { from: 3545, to: 3595, side: 'left', height: 1.5, role: 'granite' }, { from: 4025, to: 4110, side: 'left', height: 0.8, role: 'granite' }, { from: 4170, to: 4262, side: 'left', height: 0.8, role: 'granite' },
  { from: 4948, to: 4990, side: 'right', height: 0.8, role: 'plaster' }, { from: 5110, to: 5160, side: 'right', height: 0.8, role: 'plaster' }, { from: 5170, to: 5230, side: 'left', height: 1.2, role: 'granite' }, { from: 5240, to: 5300, side: 'left', height: 1, role: 'granite' }, { from: 5335, to: 5410, side: 'left', height: 1, role: 'granite' }, { from: 5425, to: 5495, side: 'left', height: 1.5, role: 'plaster' }, { from: 5430, to: 5480, side: 'right', height: 0.6, role: 'plaster' }, { from: 5495, to: 5560, side: 'left', height: 2.8, role: 'plaster' },
  { from: 5995, to: 6040, side: 'right', height: 0.8, role: 'plaster' }, { from: 9528, to: 9550, side: 'right', height: 1.2, role: 'granite' },
]
const HEDGES: Sides['hedges'] = [
  { from: 20, to: 110, side: 'left', height: 1.9 }, { from: 2200, to: 2320, side: 'left', height: 2.6 }, { from: 3560, to: 3610, side: 'left', height: 2.2 }, { from: 4062, to: 4130, side: 'right', height: 1.3 }, { from: 4185, to: 4250, side: 'right', height: 2.6 }, { from: 4272, to: 4312, side: 'left', height: 0.8 }, { from: 5050, to: 5095, side: 'left', height: 2.2 },
]
const VINES: Sides['vines'] = [
  { from: 4180, to: 4265, side: 'left', rows: 4 }, { from: 4335, to: 4440, side: 'right', rows: 7 }, { from: 3395, to: 3480, side: 'right', rows: 5 }, { from: 3925, to: 3965, side: 'left', rows: 3 }, { from: 4028, to: 4060, side: 'right', rows: 4 },
]
const POLES: Sides['poles'] = [
  { from: 1385, to: 2110, side: 'right', lamps: true }, { from: 2210, to: 2690, side: 'left', lamps: true }, { from: 3395, to: 3960, side: 'right', lamps: true }, { from: 3990, to: 4190, side: 'right' }, { from: 4200, to: 4470, side: 'right' },
  { from: 4790, to: 4990, side: 'left' }, { from: 5010, to: 5700, side: 'right', lamps: true }, { from: 5990, to: 6100, side: 'right', lamps: true }, { from: 7370, to: 7480, side: 'right' },
]
/** A new road has a concrete gutter where the hill drains onto it. */
const GUTTERS: Along[] = [{ from: 6110, to: 7110, side: 'left' }, { from: 6480, to: 6700, side: 'right' }, { from: 9500, to: 9552, side: 'left' }]
const SIGNS: Sides['signs'] = [
  ...([[1306, 'left'], [1312, 'right'], [1724, 'left'], [2092, 'right'], [2600, 'left'], [2762, 'right'], [3062, 'right'], [3228, 'left'], [3486, 'left'], [4022, 'right'], [4330, 'left'], [5162, 'left'], [5536, 'left'], [6030, 'right'], [7102, 'right']] as const).map(([at, side]) => ({ at, side, kind: 'bus' as const })),
  { at: 1185, side: 'left', kind: 'round' }, { at: 2815, side: 'right', kind: 'warn' }, { at: 3035, side: 'right', kind: 'board' }, { at: 3965, side: 'right', kind: 'warn' }, { at: 4030, side: 'left', kind: 'board' }, { at: 9010, side: 'left', kind: 'round' }, { at: 9530, side: 'right', kind: 'stop' },
]
export const FIRST: Sides = { paint: PAINT, barriers: BARRIERS, walls: WALLS, hedges: HEDGES, vines: VINES, poles: POLES, gutters: GUTTERS, barns: [], signs: SIGNS }
