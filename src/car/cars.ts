import { ALPINE_SPECS, buildAlpine } from './alpine'
import { buildElCamino, ELCAMINO_SPECS } from './elcamino'
import { buildMazda, MAZDA_SPECS } from './mazda'
import { FOUR, V8, type Voice } from './note'
import { buildStarlet, STARLET_SPECS } from './starlet'

/** The cars to choose from. Where the facts come from is in docs/car-notes.md. */
export const CARS = [
  {
    name: 'Toyota Starlet', model: 'KP61', build: buildStarlet, specs: STARLET_SPECS, about: 'Light and eager. Spins its rear wheels.',
    facts: { Engine: '1.3 pushrod four', Weight: '700 kg', Power: '101 PS, tuned', '0 to 100': '7.7 s' },
    // Pushrods and rockers tick, and all its pipes are on one side of the engine, close together.
    voice: { manifold: 0.45, exhaust: 2.9, uneven: 0.16, ticking: 0.5, intake: 0.5, pipes: FOUR } satisfies Voice,
  },
  {
    name: 'Mazda 808', model: 'Coupé, automatic', build: buildMazda, specs: MAZDA_SPECS, about: 'Heavier and calmer. Holds the road.',
    facts: { Engine: '1.3 overhead cam four', Weight: '850 kg', Power: '84 PS, tuned', '0 to 100': '11.1 s' },
    // A longer stroke and a longer car sound deeper, and a camshaft in the head is quieter.
    voice: { manifold: 0.6, exhaust: 3.3, uneven: 0.1, ticking: 0.22, intake: 0.35, pipes: FOUR } satisfies Voice,
  },
  {
    name: 'Chevrolet El Camino', model: '1986', build: buildElCamino, specs: ELCAMINO_SPECS, about: 'Long, heavy, very strong.',
    facts: { Engine: '5.7 V8, GM ZZ4', Weight: '1,470 kg', Power: '360 PS', '0 to 100': '6.0 s' },
    // Two exhausts, one for each side of the engine, that run the length of a long car.
    voice: { manifold: 0.5, exhaust: 4.3, uneven: 0.08, ticking: 0.12, intake: 0.6, pipes: V8 } satisfies Voice,
  },
  {
    name: 'Alpine A110', model: '2017', build: buildAlpine, specs: ALPINE_SPECS, about: 'Low and light, engine in the middle.',
    facts: { Engine: '1.8 turbo four', Weight: '1,103 kg', Power: '252 PS', '0 to 100': '4.9 s' },
    // The exhaust is short, as the engine sits right in front of it. The turbo smooths the beat and whistles.
    voice: { manifold: 0.35, exhaust: 1.6, uneven: 0.05, ticking: 0.08, intake: 0.3, turbo: 0.06, pipes: FOUR } satisfies Voice,
  },
]
export type Choice = (typeof CARS)[number]
