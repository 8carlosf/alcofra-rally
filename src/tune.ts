import { STYLES } from './car/drive'

/** The cameras to choose from: angle of view, metres behind the car and above it, the point it looks at, ahead of the car and up, and how much tilt shift it has. The sliders of the dev menu start from these. */
export const CAMERAS = {
  Far: { fov: 45, behind: 8.4, above: 2.4, ahead: 0, up: 1, tilt: 0 },
  Close: { fov: 62, behind: 6.2, above: 2.1, ahead: 2, up: 0.9, tilt: 0 },
  High: { fov: 40, behind: 14, above: 5.5, ahead: 6, up: 0.5, tilt: 0.3 },
}

/** What the dev menu can change: the name of each slider, where it starts, its ends, and its step. Those that start at 1 multiply what the car has. */
export const SLIDERS = {
  Handling: {
    grip: ['Grip', STYLES.Natural.grip, 0.5, 2.5], rear: ['Rear grip', STYLES.Natural.rear, 0.6, 1.3], loose: ['Lost off road', STYLES.Natural.loose, 0, 0.8],
    fade: ['Sudden slides', STYLES.Natural.fade, 1, 1.8], lock: ['Extra steering', STYLES.Natural.lock, 0, 0.5], quick: ['Steering speed', STYLES.Natural.quick, 1, 8],
    catches: ['Catch slides', STYLES.Natural.catches, 0, 1.5], calm: ['Help turning', STYLES.Natural.calm, 0, 8], carve: ['Go where it points', STYLES.Natural.carve, 0, 8],
    power: ['Power', 1, 0.3, 3], brakes: ['Brakes', 1, 0.3, 3], reach: ['Top speed', 1, 0.5, 2],
  },
  Sound: {
    volume: ['Everything', 1, 0, 1.5], engine: ['Engine', 1, 0, 2], pops: ['Pops and bangs', 1.5, 0, 3], often: ['Pops, how often', 1, 0, 2], tyres: ['Tyres and gravel', 1, 0, 2], road: ['Road and wind', 1, 0, 2], knocks: ['Brakes and knocks', 1, 0, 2],
    bass: ['Engine bass', 8, -6, 18], echo: ['Engine echo', 0.45, 0, 1.5], intake: ['Intake roar', 1, 0, 3], valves: ['Valve ticking', 1, 0, 3], turbo: ['Turbo whistle', 1, 0, 3],
  },
  'Camera and looks': {
    behind: ['Metres behind', CAMERAS.Far.behind, 3, 30], above: ['Metres above', CAMERAS.Far.above, 0.5, 20], ahead: ['Looks ahead', CAMERAS.Far.ahead, 0, 15], up: ['Looks up', CAMERAS.Far.up, -2, 5],
    fov: ['Angle of view', CAMERAS.Far.fov, 20, 100], tilt: ['Tilt shift', CAMERAS.Far.tilt, 0, 2], rush: ['Acceleration effect', 0, 0, 2], swing: ['Follows quickly', 4, 1, 15],
    sway: ['Body lean', 1, 0, 5], flames: ['Flames', 1, 0, 3], pace: ['Speed of time', 1, 0.2, 1.5],
  },
} as const satisfies Record<string, Record<string, readonly [name: string, start: number, least: number, most: number]>>

type Keys<T> = T extends unknown ? keyof T : never
export type Setting = Keys<(typeof SLIDERS)[keyof typeof SLIDERS]>
export type Tune = Record<Setting, number>
/** These are part of the loops of the engine, which have to be made anew. */
export const BAKED: Setting[] = ['intake', 'valves', 'turbo']
export const START = Object.fromEntries(Object.values(SLIDERS).flatMap(group => Object.entries(group).map(([key, [, start]]) => [key, start]))) as Tune

/** What was saved, as text. Anything missing or odd in it starts as usual. */
export function readTune(saved: string | null): Tune {
  let found: Partial<Record<string, unknown>> = {}
  try { found = JSON.parse(saved ?? '{}') ?? {} } catch { /* starts as usual */ }
  return Object.fromEntries(Object.entries(START).map(([key, start]) => [key, Number.isFinite(found[key]) ? found[key] : start])) as Tune
}
/** Only what was changed, as text. */
export const writeTune = (tune: Tune) => JSON.stringify(Object.fromEntries(Object.entries(tune).filter(([key, value]) => value !== START[key as Setting])))
