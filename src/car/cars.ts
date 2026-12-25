import { ALPINE_SPECS, buildAlpine } from './alpine'
import { buildElCamino, ELCAMINO_SPECS } from './elcamino'
import { buildMazda, MAZDA_SPECS } from './mazda'
import { AUDI_SPECS, buildAudi } from './audi'
import { BMW_SPECS, buildBmw } from './bmw'
import { buildF40, F40_SPECS } from './f40'
import { buildMcLaren, MCLAREN_SPECS } from './mclaren'
import { buildMiata, MIATA_SPECS } from './miata'
import { buildMiura, MIURA_SPECS } from './miura'
import { FLAT, FORD, FOUR, SIX, V12, V8, type Voice } from './note'
import { buildMustang, MUSTANG_SPECS } from './mustang'
import { buildPorsche, PORSCHE_SPECS } from './porsche'
import { buildStarlet, STARLET_SPECS } from './starlet'

/** The cars to choose from. Those marked `dev` are only in the dev menu. Where the facts come from is in docs/car-notes.md. */
export const CARS = [
  {
    name: 'Toyota Starlet', model: 'KP61', build: buildStarlet, specs: STARLET_SPECS, about: 'Light and eager. Spins its rear wheels.',
    facts: { Engine: '1.3 pushrod four', Weight: '700 kg', Power: '101 PS, tuned', '0 to 100': '7.7 s' },
    // Pushrods and rockers tick, and all its pipes are on one side of the engine, close together.
    voice: { manifold: 0.45, exhaust: 2.9, uneven: 0.16, ticking: 0.5, intake: 0.5, fuel: { lift: 0.5, shift: 0, loud: 0.45, flame: 0.2 }, pipes: FOUR } satisfies Voice,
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
    dev: true, name: 'Alpine A110', model: '2017', build: buildAlpine, specs: ALPINE_SPECS, about: 'Low and light, engine in the middle.',
    facts: { Engine: '1.8 turbo four', Weight: '1,103 kg', Power: '252 PS', '0 to 100': '4.9 s' },
    // The exhaust is short, as the engine sits right in front of it. The turbo smooths the beat and whistles.
    voice: { manifold: 0.35, exhaust: 1.6, uneven: 0.05, ticking: 0.08, intake: 0.3, turbo: 0.06, fuel: { lift: 0.75, shift: 0.2, loud: 0.5 }, pipes: FOUR } satisfies Voice,
  },
  {
    name: 'Porsche 930', model: 'Turbo 3.3', build: buildPorsche, specs: PORSCHE_SPECS, about: 'The turbo comes late, then all at once.',
    facts: { Engine: '3.3 turbo flat six', Weight: '1,300 kg', Power: '300 PS', '0 to 100': '5.5 s' },
    // Air-cooled, so nothing hides the clatter of its chains and valves. The turbo and one large silencer take the edge off the exhaust.
    voice: { manifold: 0.55, exhaust: 1.9, uneven: 0.09, ticking: 0.25, intake: 0.35, turbo: 0.05, fuel: { lift: 0.7, shift: 0.15, loud: 0.8, flame: 0.45 }, pipes: SIX } satisfies Voice,
  },
  {
    name: 'Lamborghini Miura', model: 'P400 S', build: buildMiura, specs: MIURA_SPECS, about: 'Loves to rev. Its lamps lie down to sleep.',
    facts: { Engine: '3.9 V12, across the car', Weight: '1,293 kg', Power: '370 PS', '0 to 100': '5.6 s' },
    // Twelve open carburettor throats right behind the driver, chains for four camshafts, and hardly any silencer.
    voice: { manifold: 0.6, exhaust: 1.7, uneven: 0.07, ticking: 0.25, intake: 0.75, fuel: { lift: 0.65, shift: 0, loud: 0.65, flame: 0.35 }, pipes: V12 } satisfies Voice,
  },
  {
    name: 'Mazda Miata', model: 'NA 1.6', build: buildMiata, specs: MIATA_SPECS, about: 'Light and willing. L makes it wink.',
    facts: { Engine: '1.6 twin cam four', Weight: '980 kg', Power: '132 PS, tuned', '0 to 100': '8.6 s' },
    voice: { manifold: 0.55, exhaust: 3, uneven: 0.08, ticking: 0.18, intake: 0.45, pipes: FOUR } satisfies Voice,
  },
  {
    dev: true, name: 'Ford Mustang', model: 'Eleanor', build: buildMustang, specs: MUSTANG_SPECS, about: 'Loud, heavy in the nose, easy to slide.',
    facts: { Engine: '5.8 V8', Weight: '1,470 kg', Power: '400 PS', '0 to 100': '5.5 s' },
    // The pipes end in the sills, so the exhaust is short and barks.
    voice: { manifold: 0.6, exhaust: 2.2, uneven: 0.05, ticking: 0.12, intake: 0.6, fuel: { lift: 0.65, shift: 0.1, loud: 0.8, flame: 0.3 }, pipes: FORD } satisfies Voice,
  },
  {
    name: 'BMW M3', model: 'E30', build: buildBmw, specs: BMW_SPECS, about: 'Sharp and well balanced. Keep it revving.',
    facts: { Engine: '2.3 twin cam four', Weight: '1,165 kg', Power: '200 PS', '0 to 100': '6.6 s' },
    // Four throttles of its own for four big cylinders: a hard rasp.
    voice: { manifold: 0.75, exhaust: 3.2, uneven: 0.07, ticking: 0.22, intake: 0.75, pipes: FOUR } satisfies Voice,
  },
  {
    name: 'Audi R8', model: '4.2, 2007', build: buildAudi, specs: AUDI_SPECS, about: 'Drives all four wheels. Very sure of itself.',
    facts: { Engine: '4.2 V8', Weight: '1,560 kg', Power: '420 PS', '0 to 100': '4.5 s' },
    voice: { manifold: 0.5, exhaust: 1.6, uneven: 0.05, ticking: 0.08, intake: 0.5, pipes: V8 } satisfies Voice,
  },
  {
    name: 'Ferrari F40', model: '1987', build: buildF40, specs: F40_SPECS, about: 'Two turbos and nothing it does not need.',
    facts: { Engine: '2.9 twin turbo V8', Weight: '1,235 kg', Power: '478 PS', '0 to 100': '4.1 s' },
    voice: { manifold: 0.45, exhaust: 1.5, uneven: 0.07, ticking: 0.12, intake: 0.45, turbo: 0.07, fuel: { lift: 0.85, shift: 0.3, loud: 0.9, flame: 0.55 }, pipes: FLAT } satisfies Voice,
  },
  {
    dev: true, name: 'McLaren F1', model: '1993', build: buildMcLaren, specs: MCLAREN_SPECS, about: 'The fastest here, and it corners like nothing else.',
    facts: { Engine: '6.1 V12', Weight: '1,140 kg', Power: '627 PS', '0 to 100': '3.2 s' },
    // The air box sits over the driver, so it howls through its intake.
    voice: { manifold: 0.55, exhaust: 1.4, uneven: 0.04, ticking: 0.1, intake: 0.9, pipes: V12 } satisfies Voice,
  },
]
export type Choice = (typeof CARS)[number]
