import { Random } from '../world/kit'
import type { Fuel } from './pops'

/** What makes one engine sound different from another. */
export interface Voice {
  /** Metres from the valves to the end of the manifold, and to the end of the exhaust. */
  manifold: number; exhaust: number
  /** How much the cylinders differ, the ticking of the valve gear, and the rush of air into the carburettor. */
  uneven: number; ticking: number; intake: number
  /** How loud a turbo whistles under gas. */
  turbo?: number
  /** Pops and bangs. An engine that burns all its fuel has none. */
  fuel?: Fuel
  /** The exhaust pipe each cylinder blows into, in firing order, over two turns. */
  pipes: number[]
}
/** Four cylinders that share one pipe. */
export const FOUR = [0, 0, 0, 0]
/** A cross-plane V8 with a pipe for each side fires left, right, right, left, right, left, left, right: 1-8-4-3-6-5-7-2, with the odd ones on the left. */
export const V8 = [0, 1, 1, 0, 1, 0, 0, 1]
/** Ford's 351 fires 1-3-7-2-6-5-4-8, with 1 to 4 on the right. */
export const FORD = [0, 0, 1, 0, 1, 1, 0, 1]
/** A flat-plane V8 fires left and right by turns, like two fours. */
export const FLAT = [0, 1, 0, 1, 0, 1, 0, 1]
/** A flat six fires left and right by turns, 1-6-2-4-3-5, and the way to the turbo is longer for one side. */
export const SIX = [0, 1, 0, 1, 0, 1]
/** A V12 fires left and right by turns, 1-7-5-11-3-9-6-12-2-8-4-10, through a pipe for each side. */
export const V12 = [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1]
export const RATE = 44100
/** Speed of sound in hot exhaust gas, m/s. */
const GAS = 520
/** With two pipes: how much a pulse gains for each beat its pipe has had to empty, and how much longer and quieter the second one is. */
const CROWD = 0.5, LONGER = 0.07, FURTHER = 0.55

/** How often the whistle of a turbo swings for each turn of the engine, times two. */
const WHISTLE = 57

/** How long a burst of gas takes to pass the valve, and how long the rest is pushed out, in seconds. */
const BURST = 0.00035, REST = 0.0022
/** The rush of gas in each burst, against its push. */
const RUSH = 0.22

/** A burst that comes suddenly and dies away. */
const burst = (seconds: number) => Float32Array.from({ length: Math.round(seconds * 8 * RATE) }, (_, i) => { const t = i / RATE / seconds; return t * Math.exp(1 - t) })
const SHARP = burst(BURST), WIDE = burst(REST)

/** Lets through what is near one pitch. */
function ring(hz: number, Q: number) {
  const w = 2 * Math.PI * hz / RATE, k = Math.sin(w) / 2 / Q, a = 1 + k
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  return (x: number) => { const y = (k * (x - x2) + 2 * Math.cos(w) * y1 - (1 - k) * y2) / a; x2 = x1; x1 = x; y2 = y1; y1 = y; return y }
}

/** The way through manifold, exhaust and silencer to the ear. `open` is how much of the high notes gets out. */
function exhaustPipe({ manifold, exhaust }: Voice, bank: number, open: number) {
  // The second pipe is a little longer.
  const lags = [2 * manifold / GAS, 2 * exhaust * (1 + LONGER * bank) / GAS].map(t => Math.round(t * RATE)), echoes = lags.map(lag => new Float32Array(lag)), dull = [0, 0], chest = ring(125, 0.8), barks = [ring(480, 0.6), ring(1100, 0.8)]
  let n = 0, muffled = 0, muffledMore = 0
  return (x: number) => {
    echoes.forEach((echo, p) => {
      const j = n % lags[p]
      dull[p] += 0.45 * (echo[j] - dull[p])
      // The open end sends each pulse back upside down.
      x -= [0.42, 0.5][p] * dull[p]
      echo[j] = x
    })
    n++
    muffled += open * (x - muffled); muffledMore += open * 1.6 * (muffled - muffledMore)
    return muffledMore + CHEST * chest(x) + open * (BARK[0] * barks[0](x) + BARK[1] * barks[1](x))
  }
}
/** How much the silencer and the body boom along, and how much the bark on top gets out when it is open. Set so that the notes spread as they do in recordings of real cars. */
const CHEST = 0.6, BARK = [13, 6]

/**
 * A loop of the sound of an engine at one speed, with the gas open (1) or shut (0). The cylinders fire evenly over two
 * turns, and each time a burst of gas runs down its exhaust and echoes in it. The hiss is part of the bursts: a steady
 * one sounds like a vacuum cleaner. Returns the exact speed too, as the loop is a whole number of samples.
 */
export function note(voice: Voice, rpm: number, gas: number) {
  const { uneven, ticking, intake, turbo = 0, pipes } = voice
  const cycles = Math.max(8, Math.round(rpm / 120)), length = Math.round(cycles * 120 / rpm * RATE), rnd = new Random(7 + Math.round(rpm)), fires = pipes.length, beat = length / cycles / fires
  const banks = Array.from({ length: Math.max(...pipes) + 1 }, () => new Float32Array(length)), rest = new Float32Array(length)
  const cylinder = pipes.map(() => 1 + (0.1 + uneven) * rnd.between(-1, 1)), late = pipes.map(() => uneven * rnd.between(-0.3, 0.3))
  // Gas from the cylinder before still fills the pipe when that one fired just before, so the pulse is weaker. In a four they are all alike.
  const gap = (k: number) => { let n = 1; while (pipes[(k + fires - n) % fires] !== pipes[k]) n++; return n }
  const room = pipes.map((_, k) => 1 + CROWD * (gap(k) - banks.length))
  // Burning is less regular when little air gets in.
  const wild = gas ? 0.1 : 0.3, push = gas ? 0.3 : 0.6
  const noise = Float32Array.from({ length }, () => rnd.between(-1, 1))
  for (let k = 0; k < cycles * fires; k++) {
    const at = Math.round((k + 0.25 + late[k % fires] + rnd.between(-1, 1) * wild * 0.1) * beat), strength = cylinder[k % fires] * room[k % fires] * (1 + rnd.between(-wild, wild))
    const pulses = banks[pipes[k % fires]]
    for (let i = 0; i < WIDE.length; i++) { const j = (at + i) % length; pulses[j] += strength * ((SHARP[i] ?? 0) + WIDE[i] * (push + RUSH * noise[j])) }
    // Two valves open and two close for each cylinder.
    for (const part of [0.1, 0.62]) {
      const tick = Math.round((k + part + rnd.between(-0.02, 0.02)) * beat), loud = ticking * rnd.between(0.5, 1), pitch = rnd.between(2600, 3800)
      for (let i = 0; i < RATE * 0.004; i++) rest[(tick + i) % length] += loud * Math.sin(2 * Math.PI * pitch * i / RATE) * Math.exp(-i / (RATE * 0.0007))
    }
  }
  const out = new Float32Array(length)
  // Goes round twice, until the echoes have settled, so that the end of the loop runs into its start.
  banks.forEach((pulses, bank) => {
    const mean = pulses.reduce((a, b) => a + b, 0) / length, pipe = exhaustPipe(voice, bank, gas ? 0.17 : 0.1)
    for (let n = 0; n < length * 2; n++) { const y = pipe(pulses[n % length] - mean); if (n >= length) out[n - length] += y * (1 - FURTHER * bank) }
  })
  // The throats of the intake honk along with every gulp of air.
  const honk = [ring(360, 1.6), ring(840, 2.5)]
  for (let n = 0; n < length * 2; n++) {
    const i = n % length, gulp = Math.max(Math.sin(2 * Math.PI * (i / beat - 0.1)), 0) ** 2, air = gulp * (1 + 0.4 * noise[i]), y = honk[0](air) + 0.7 * honk[1](air)
    if (n >= length) out[i] += y * intake * (gas ? 1.6 : 0.2) + rest[i] * (gas ? 0.12 : 0.14) + turbo * gas * Math.sin(2 * Math.PI * WHISTLE * cycles * i / length)
  }
  const loud = (gas ? 0.2 : 0.11) / Math.sqrt(out.reduce((a, b) => a + b * b, 0) / length)
  return { loop: out.map(v => Math.tanh(v * loud)), rpm: cycles * 120 * RATE / length }
}

/** Fuel that goes off in the exhaust: a hard crack and a thud, that echo in the same pipes. */
export function bang(voice: Voice, seed: number) {
  const rnd = new Random(seed), pipe = exhaustPipe(voice, 0, 0.4), crack = rnd.between(0.0006, 0.0018), hz = rnd.between(65, 95), out = new Float32Array(RATE * 0.35)
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE, thud = Math.sin(2 * Math.PI * hz * (t + 0.02 * (1 - Math.exp(-t / 0.02)))) * Math.exp(-t / 0.045)
    out[i] = pipe((1 + 2.5 * rnd.between(-1, 1)) * Math.min(t / 0.0002, 1) * Math.exp(-t / crack) + 0.12 * rnd.between(-1, 1) * Math.exp(-t / 0.05)) + 0.14 * thud
  }
  const most = out.reduce((a, b) => Math.max(a, Math.abs(b)), 0)
  // Pressed flat at the top, as a bang is louder than any speaker.
  return out.map((v, i) => Math.tanh(2.5 * v / most) * Math.min((out.length - i) / 2000, 1))
}
