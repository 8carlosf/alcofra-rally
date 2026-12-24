import { Random } from '../world/kit'

/** What makes one engine sound different from another. */
export interface Voice {
  /** Metres from the valves to the end of the manifold, and to the end of the exhaust. */
  manifold: number; exhaust: number
  /** How much the cylinders differ, the ticking of the valve gear, and the rush of air into the carburettor. */
  uneven: number; ticking: number; intake: number
}
export const RATE = 44100
/** Speed of sound in hot exhaust gas, m/s. */
const GAS = 520

/**
 * A loop of the sound of a four-cylinder engine at one speed, with the gas open (1) or shut (0). A cylinder fires
 * every half turn, and each time a pulse of gas runs down the exhaust and echoes in it. Returns the exact speed too,
 * as the loop is a whole number of samples.
 */
export function note({ manifold, exhaust, uneven, ticking, intake }: Voice, rpm: number, gas: number) {
  const cycles = Math.max(4, Math.round(1.5 * rpm / 120)), length = Math.round(cycles * 120 / rpm * RATE), rnd = new Random(7 + Math.round(rpm)), quarter = length / cycles / 4
  const pulses = new Float32Array(length), rest = new Float32Array(length)
  const cylinder = [0, 1, 2, 3].map(() => 1 + uneven * rnd.between(-1, 1)), late = [0, 1, 2, 3].map(() => uneven * rnd.between(-0.12, 0.12))
  // Burning is less regular when little air gets in.
  const wild = gas ? 0.06 : 0.22, width = RATE * (gas ? 0.0011 : 0.0017)
  for (let k = 0; k < cycles * 4; k++) {
    const at = Math.round((k + 0.25 + late[k % 4]) * quarter + rnd.between(-1, 1) * wild * 0.05 * quarter), strength = cylinder[k % 4] * (1 + rnd.between(-wild, wild))
    for (let i = 0; i < width * 9; i++) pulses[(at + i) % length] += strength * (i / width) * Math.exp(1 - i / width)
    // Two valves open and two close in each quarter of the cycle.
    for (const part of [0.1, 0.62]) {
      const tick = Math.round((k + part + rnd.between(-0.02, 0.02)) * quarter), loud = ticking * rnd.between(0.5, 1), pitch = rnd.between(2600, 3800)
      for (let i = 0; i < RATE * 0.004; i++) rest[(tick + i) % length] += loud * Math.sin(2 * Math.PI * pitch * i / RATE) * Math.exp(-i / (RATE * 0.0007))
    }
  }
  const noise = Array.from({ length }, () => rnd.between(-1, 1)), mean = pulses.reduce((a, b) => a + b, 0) / length
  const out = new Float32Array(length), lags = [2 * manifold / GAS, 2 * exhaust / GAS].map(t => Math.round(t * RATE)), pipes = lags.map(lag => new Float32Array(lag)), dull = [0, 0], open = gas ? 0.34 : 0.17
  let muffled = 0, muffledMore = 0, air = 0, airLow = 0
  // Goes round until the echoes have settled, so that the end of the loop runs into its start.
  for (let n = 0; n < length * 2; n++) {
    const i = n % length
    let x = pulses[i] - mean
    pipes.forEach((pipe, p) => {
      const j = n % lags[p]
      dull[p] += 0.45 * (pipe[j] - dull[p])
      // The open end sends each pulse back upside down.
      x -= [0.42, 0.5][p] * dull[p]
      pipe[j] = x
    })
    muffled += open * (x - muffled); muffledMore += open * 1.6 * (muffled - muffledMore)
    air += 0.16 * (noise[i] - air); airLow += 0.03 * (air - airLow)
    const breath = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i / quarter - 0.1))
    out[i] = muffledMore + (air - airLow) * intake * breath * (gas ? 3 : 0.5) + rest[i] * (gas ? 0.5 : 0.35)
  }
  const loud = (gas ? 0.2 : 0.11) / Math.sqrt(out.reduce((a, b) => a + b * b, 0) / length)
  return { loop: out.map(v => Math.tanh(v * loud)), rpm: cycles * 120 * RATE / length }
}
