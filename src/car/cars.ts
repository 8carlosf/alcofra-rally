import { buildMazda, MAZDA_SPECS } from './mazda'
import type { Voice } from './note'
import { buildStarlet, STARLET_SPECS } from './starlet'

/** The cars to choose from. Where the facts come from is in docs/car-notes.md. */
export const CARS = [
  {
    name: 'Toyota Starlet', model: 'KP61', build: buildStarlet, specs: STARLET_SPECS, about: 'Light and eager. Spins its rear wheels.',
    facts: { Engine: '1.3 pushrod four', Weight: '700 kg', Power: '101 PS, tuned', '0 to 100': '7.7 s' },
    // Pushrods and rockers tick, and all its pipes are on one side of the engine, close together.
    voice: { manifold: 0.45, exhaust: 2.9, uneven: 0.16, ticking: 0.5, intake: 0.5 } satisfies Voice,
  },
  {
    name: 'Mazda 808', model: 'Coupé', build: buildMazda, specs: MAZDA_SPECS, about: 'Heavier and calmer. Holds the road.',
    facts: { Engine: '1.3 overhead cam four', Weight: '850 kg', Power: '84 PS, tuned', '0 to 100': '10.8 s' },
    // A longer stroke and a longer car sound deeper, and a camshaft in the head is quieter.
    voice: { manifold: 0.6, exhaust: 3.3, uneven: 0.1, ticking: 0.22, intake: 0.35 } satisfies Voice,
  },
]
export type Choice = (typeof CARS)[number]
