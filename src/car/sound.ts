import type { Moves } from './car'
import type { Drive } from './drive'
import { note, RATE, type Voice } from './note'

/** Engine speeds with a loop of their own. In between, the two nearest are mixed. */
const STEPS = [850, 1500, 2400, 3600, 4900, 6200]
const clamp = (x: number) => Math.min(Math.max(x, 0), 1)

/** Everything that can be heard from the car. All of it is made here, nothing is a recording. Needs a click or key press before the browser lets it play. */
export class Sound {
  private context = new AudioContext({ sampleRate: RATE })
  private out = this.context.createGain()
  private loops: { rpm: number; step: number; gas: number; source: AudioBufferSourceNode; gain: GainNode }[]
  private noise = this.context.createBuffer(1, RATE * 2, RATE)
  private squeal: GainNode[]; private gravel: GainNode; private road: GainNode; private wind: GainNode; private scrape: GainNode
  private load = 0; private gear = 0; private shift = 0; private quiet = 0

  constructor(voice: Voice) {
    const { context, out, noise } = this, level = context.createDynamicsCompressor()
    out.connect(level).connect(context.destination)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const start = context.currentTime + 0.05
    this.loops = STEPS.flatMap((target, step) => [0, 1].map(gas => {
      const { loop, rpm } = note(voice, target, gas), buffer = context.createBuffer(1, loop.length, RATE)
      buffer.copyToChannel(loop, 0)
      // All start together and are kept in time, so mixed loops never cancel out.
      return { rpm, step, gas, source: this.play(buffer, start), gain: context.createGain() }
    }))
    for (const { source, gain } of this.loops) { gain.gain.value = 0; source.connect(gain).connect(out) }
    this.squeal = [780, 1130].map(hz => this.hiss('bandpass', hz, 14))
    this.gravel = this.hiss('lowpass', 700, 0.7)
    this.road = this.hiss('lowpass', 210, 0.7)
    this.wind = this.hiss('bandpass', 520, 0.5)
    this.scrape = this.hiss('bandpass', 2300, 2)
  }

  private play(buffer: AudioBuffer, at = 0) {
    const source = this.context.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.start(at)
    return source
  }

  /** Noise with a colour, silent until it is turned up. */
  private hiss(type: BiquadFilterType, frequency: number, Q: number) {
    const filter = new BiquadFilterNode(this.context, { type, frequency, Q }), gain = new GainNode(this.context, { gain: 0 })
    this.play(this.noise).connect(filter).connect(gain).connect(this.out)
    return gain
  }

  /** Call every frame. `revs` are turns a minute. */
  update(dt: number, revs: number, { gas, skid = [0, 0] }: Moves, { ahead, gear, loose, hit }: Drive) {
    const now = this.context.currentTime, set = (param: AudioParam, to: number) => param.setTargetAtTime(to, now, 0.02)
    this.shift = gear === this.gear ? this.shift - dt : 0.14
    this.gear = gear
    this.load += ((this.shift > 0 ? 0 : gas) - this.load) * Math.min(1, dt * 14)
    const next = STEPS.findIndex(s => s > revs), high = next < 0 ? STEPS.length - 1 : Math.max(next, 1), mix = clamp((revs - STEPS[high - 1]) / (STEPS[high] - STEPS[high - 1]))
    for (const { rpm, step, gas, source, gain } of this.loops) {
      source.playbackRate.setValueAtTime(revs / rpm, now)
      set(gain.gain, (step === high ? mix : step === high - 1 ? 1 - mix : 0) * (gas ? this.load : 1 - this.load) * (0.65 + 0.35 * revs / 6200))
    }
    const speed = Math.abs(ahead), soft = (loose[0] + loose[1]) / 2, slide = Math.max(skid[0] * (1 - loose[0]), skid[1] * (1 - loose[1]))
    this.squeal.forEach((gain, i) => set(gain.gain, slide * [0.5, 0.3][i]))
    set(this.gravel.gain, soft * clamp(speed / 12) * 0.35 + soft * Math.max(...skid) * 0.2)
    set(this.road.gain, clamp(speed / 35) * 0.3)
    set(this.wind.gain, clamp(speed / 45) ** 2 * 0.22)
    set(this.scrape.gain, hit > 0 && speed > 1 ? 0.12 : 0)
    this.quiet -= dt
    if (hit > 1.2 && this.quiet < 0) { this.quiet = 0.15; this.thump(clamp(hit / 12)) }
  }

  /** The bang of running into something. */
  private thump(strength: number) {
    const { context, noise, out } = this, now = context.currentTime
    for (const [type, frequency, last, loud] of [['lowpass', 170, 0.25, 2.2], ['bandpass', 1500, 0.09, 0.5]] as const) {
      const source = new AudioBufferSourceNode(context, { buffer: noise }), gain = context.createGain()
      gain.gain.setValueAtTime(loud * (0.25 + 0.75 * strength), now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + last)
      source.connect(new BiquadFilterNode(context, { type, frequency })).connect(gain).connect(out)
      source.start(now, Math.random())
      source.stop(now + last)
    }
  }

  mute(on: boolean) { this.out.gain.setTargetAtTime(on ? 0 : 1, this.context.currentTime, 0.02) }
  pause(on: boolean) { return on ? this.context.suspend() : this.context.resume() }
  close() { return this.context.close() }
}
