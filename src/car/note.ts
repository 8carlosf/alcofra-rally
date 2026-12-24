import { Random } from '../world/kit'

/** What makes one engine sound different from another. */
export interface Voice {
  /** Metres from the valves to the end of the manifold, and to the end of the exhaust. */
  manifold: number; exhaust: number
  /** How much the cylinders differ, the ticking of the valve gear, and the rush of air into the carburettor. */
  uneven: number; ticking: number; intake: number
  /** How loud a turbo whistles under gas. */
  turbo?: number
  /** The exhaust pipe each cylinder blows into, in firing order, over two turns. */
  pipes: number[]
}
/** Four cylinders that share one pipe. */
export const FOUR = [0, 0, 0, 0]
/** A cross-plane V8 with a pipe for each side fires left, right, right, left, right, left, left, right: 1-8-4-3-6-5-7-2, with the odd ones on the left. */
export const V8 = [0, 1, 1, 0, 1, 0, 0, 1]
export const RATE = 44100
/** Speed of sound in hot exhaust gas, m/s. */
const GAS = 520
/** With two pipes: how much a pulse gains for each beat its pipe has had to empty, and how much longer and quieter the second one is. */
const CROWD = 0.2, LONGER = 0.07, FURTHER = 0.25

/** How often the whistle of a turbo swings for each turn of the engine, times two. */
const WHISTLE = 57

/**
 * A loop of the sound of an engine at one speed, with the gas open (1) or shut (0). The cylinders fire evenly over two
 * turns, and each time a pulse of gas runs down its exhaust and echoes in it. Returns the exact speed too, as the loop
 * is a whole number of samples.
 */
export function note({ manifold, exhaust, uneven, ticking, intake, turbo = 0, pipes }: Voice, rpm: number, gas: number) {
  const cycles = Math.max(4, Math.round(1.5 * rpm / 120)), length = Math.round(cycles * 120 / rpm * RATE), rnd = new Random(7 + Math.round(rpm)), fires = pipes.length, beat = length / cycles / fires
  const banks = Array.from({ length: Math.max(...pipes) + 1 }, () => new Float32Array(length)), rest = new Float32Array(length)
  const cylinder = pipes.map(() => 1 + uneven * rnd.between(-1, 1)), late = pipes.map(() => uneven * rnd.between(-0.12, 0.12))
  // Gas from the cylinder before still fills the pipe when that one fired just before, so the pulse is weaker. In a four they are all alike.
  const gap = (k: number) => { let n = 1; while (pipes[(k + fires - n) % fires] !== pipes[k]) n++; return n }
  const room = pipes.map((_, k) => 1 + CROWD * (gap(k) - banks.length))
  // Burning is less regular when little air gets in.
  const wild = gas ? 0.06 : 0.22, width = RATE * (gas ? 0.0011 : 0.0017)
  for (let k = 0; k < cycles * fires; k++) {
    const at = Math.round((k + 0.25 + late[k % fires]) * beat + rnd.between(-1, 1) * wild * 0.05 * beat), strength = cylinder[k % fires] * room[k % fires] * (1 + rnd.between(-wild, wild))
    const pulses = banks[pipes[k % fires]]
    for (let i = 0; i < width * 9; i++) pulses[(at + i) % length] += strength * (i / width) * Math.exp(1 - i / width)
    // Two valves open and two close for each cylinder.
    for (const part of [0.1, 0.62]) {
      const tick = Math.round((k + part + rnd.between(-0.02, 0.02)) * beat), loud = ticking * rnd.between(0.5, 1), pitch = rnd.between(2600, 3800)
      for (let i = 0; i < RATE * 0.004; i++) rest[(tick + i) % length] += loud * Math.sin(2 * Math.PI * pitch * i / RATE) * Math.exp(-i / (RATE * 0.0007))
    }
  }
  const noise = Array.from({ length }, () => rnd.between(-1, 1)), out = new Float32Array(length), open = gas ? 0.34 : 0.17
  banks.forEach((pulses, bank) => {
    const mean = pulses.reduce((a, b) => a + b, 0) / length
    // The second pipe is a little longer and further from the ear.
    const lags = [2 * manifold / GAS, 2 * exhaust * (1 + LONGER * bank) / GAS].map(t => Math.round(t * RATE)), echoes = lags.map(lag => new Float32Array(lag)), dull = [0, 0]
    let muffled = 0, muffledMore = 0
    // Goes round until the echoes have settled, so that the end of the loop runs into its start.
    for (let n = 0; n < length * 2; n++) {
      const i = n % length
      let x = pulses[i] - mean
      echoes.forEach((echo, p) => {
        const j = n % lags[p]
        dull[p] += 0.45 * (echo[j] - dull[p])
        // The open end sends each pulse back upside down.
        x -= [0.42, 0.5][p] * dull[p]
        echo[j] = x
      })
      muffled += open * (x - muffled); muffledMore += open * 1.6 * (muffled - muffledMore)
      if (n >= length) out[i] += muffledMore * (1 - FURTHER * bank)
    }
  })
  let air = 0, airLow = 0
  for (let n = 0; n < length * 2; n++) {
    const i = n % length
    air += 0.16 * (noise[i] - air); airLow += 0.03 * (air - airLow)
    const breath = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i / beat - 0.1))
    if (n >= length) out[i] += (air - airLow) * intake * breath * (gas ? 3 : 0.5) + rest[i] * (gas ? 0.5 : 0.35) + turbo * gas * Math.sin(2 * Math.PI * WHISTLE * cycles * i / length)
  }
  const loud = (gas ? 0.2 : 0.11) / Math.sqrt(out.reduce((a, b) => a + b * b, 0) / length)
  return { loop: out.map(v => Math.tanh(v * loud)), rpm: cycles * 120 * RATE / length }
}
