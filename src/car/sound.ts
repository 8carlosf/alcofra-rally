import type { Tune } from '../tune'
import type { Moves } from './car'
import type { Drive } from './drive'
import type { Choice } from './cars'
import { bang, note, RATE } from './note'

/** Engine speeds with a loop of their own. In between, the two nearest are mixed. */
const STEPS = [850, 1300, 1950, 2850, 3900, 5200, 6700, 8300]
const clamp = (x: number) => Math.min(Math.max(x, 0), 1)

/** Everything that can be heard from the car. All of it is made here, nothing is a recording. Needs a click or key press before the browser lets it play. */
export class Sound {
  private context = new AudioContext({ sampleRate: RATE })
  private out = this.context.createGain()
  /** Each kind of sound has a volume of its own, and there is one for everything. */
  private volume = this.context.createGain()
  private motor = this.context.createGain(); private popping = this.context.createGain(); private tyres = this.context.createGain(); private going = this.context.createGain(); private knocks = this.context.createGain()
  private depth = this.context.createGain()
  /** What the engine and its exhaust play into. */
  private engine = new BiquadFilterNode(this.context, { type: 'lowshelf', frequency: 190 })
  private bangs: AudioBuffer[]
  private steps: number[]
  private loops: { rpm: number; step: number; gas: number; source: AudioBufferSourceNode; gain: GainNode }[]
  private noise = this.context.createBuffer(1, RATE * 2, RATE)
  private squeal: GainNode[]; private gravel: GainNode; private road: GainNode; private wind: GainNode; private scrape: GainNode; private rub: GainNode; private squeak: GainNode; private roar: GainNode; private jet: GainNode
  private load = 0; private gear = 0; private shift = 0; private quiet = 0

  constructor(private choice: Choice, tune: Tune) {
    const { specs: { engine: { red } } } = choice, { intake, ticking, turbo = 0 } = choice.voice
    const voice = { ...choice.voice, intake: intake * tune.intake, ticking: ticking * tune.valves, turbo: turbo * tune.turbo }
    // Only holds back the peaks. Pressed harder, everything sounds equally loud and flat.
    const { context, out, noise, engine } = this, level = new DynamicsCompressorNode(context, { threshold: -10, ratio: 6, attack: 0.002, release: 0.12 })
    out.connect(level).connect(this.volume).connect(context.destination)
    for (const part of [this.tyres, this.going, this.knocks]) part.connect(out)
    for (const part of [this.motor, this.popping]) part.connect(engine)
    this.tune(tune)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    // The ground, the car and the trees send the sound of the engine back, a little different to each ear. That gives it depth.
    const echo = context.createBuffer(2, RATE * 0.4, RATE)
    for (const ear of [0, 1]) {
      let low = 0
      const wave = echo.getChannelData(ear)
      for (let i = 0; i < wave.length; i++) wave[i] = (low += 0.25 * (Math.random() * 2 - 1 - low)) * Math.exp(-i / RATE / 0.07)
    }
    engine.connect(out)
    engine.connect(new ConvolverNode(context, { buffer: echo })).connect(this.depth).connect(out)
    this.bangs = (voice.fuel ? [1, 2, 3, 4] : []).map(seed => { const wave = bang(voice, seed), buffer = context.createBuffer(1, wave.length, RATE); buffer.copyToChannel(wave, 0); return buffer })
    // One step past the red is enough.
    this.steps = STEPS.slice(0, 1 + STEPS.findLastIndex(s => s < red + 300))
    const start = context.currentTime + 0.05
    this.loops = this.steps.flatMap((target, step) => [0, 1].map(gas => {
      const { loop, rpm } = note(voice, target, gas), buffer = context.createBuffer(1, loop.length, RATE)
      buffer.copyToChannel(loop, 0)
      // All start together and are kept in time, so mixed loops never cancel out.
      return { rpm, step, gas, source: this.play(buffer, start), gain: context.createGain() }
    }))
    for (const { source, gain } of this.loops) { gain.gain.value = 0; source.connect(gain).connect(this.motor) }
    this.squeal = [780, 1130].map(hz => this.hiss('bandpass', hz, 14, this.tyres))
    this.gravel = this.hiss('lowpass', 700, 0.7, this.tyres)
    this.road = this.hiss('lowpass', 210, 0.7, this.going)
    this.wind = this.hiss('lowpass', 330, 0.5, this.going)
    this.scrape = this.hiss('bandpass', 2300, 2, this.knocks)
    this.rub = this.hiss('bandpass', 420, 0.8, this.knocks)
    this.squeak = this.hiss('bandpass', 2450, 45, this.knocks)
    // The nitro: a deep roar and a softer rush over it, through the same echo as the exhaust.
    this.roar = this.hiss('lowpass', 190, 1.2, this.popping)
    this.jet = this.hiss('bandpass', 620, 0.7, this.popping)
  }

  /** Takes the settings of the dev menu. Those that shape the engine itself need a new Sound. */
  tune({ volume, engine, pops, tyres, road, knocks, bass, echo }: Tune) {
    for (const [{ gain }, to] of [[this.volume, volume], [this.motor, engine], [this.popping, pops], [this.tyres, tyres], [this.going, road], [this.knocks, knocks], [this.engine, bass], [this.depth, echo]] as const) gain.setTargetAtTime(to, this.context.currentTime, 0.02)
  }

  private play(buffer: AudioBuffer, at = 0) {
    const source = this.context.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.start(at)
    return source
  }

  /** Noise with a colour, silent until it is turned up. */
  private hiss(type: BiquadFilterType, frequency: number, Q: number, into: GainNode) {
    const filter = new BiquadFilterNode(this.context, { type, frequency, Q }), gain = new GainNode(this.context, { gain: 0 })
    this.play(this.noise).connect(filter).connect(gain).connect(into)
    return gain
  }

  /** Call every frame. `revs` are turns a minute. */
  update(dt: number, revs: number, { gas, skid = [0, 0], press = 0, chatter, bang = 0, nitro = 0 }: Moves, { ahead, gear, loose, hit }: Drive) {
    const { steps } = this, now = this.context.currentTime, set = (param: AudioParam, to: number) => param.setTargetAtTime(to, now, 0.02)
    this.shift = gear === this.gear ? this.shift - dt : 0.14
    this.gear = gear
    this.load += ((this.shift > 0 ? 0 : gas) - this.load) * Math.min(1, dt * 14)
    const next = steps.findIndex(s => s > revs), high = next < 0 ? steps.length - 1 : Math.max(next, 1), mix = clamp((revs - steps[high - 1]) / (steps[high] - steps[high - 1]))
    for (const { rpm, step, gas, source, gain } of this.loops) {
      source.playbackRate.setValueAtTime(revs / rpm, now)
      set(gain.gain, (step === high ? mix : step === high - 1 ? 1 - mix : 0) * (gas ? this.load : 1 - this.load) * (0.4 + 0.6 * revs / this.choice.specs.engine.red))
    }
    const speed = Math.abs(ahead), soft = (loose[0] + loose[1]) / 2, slide = Math.max(skid[0] * (1 - loose[0]), skid[1] * (1 - loose[1]))
    this.squeal.forEach((gain, i) => set(gain.gain, slide * [0.5, 0.3][i]))
    set(this.gravel.gain, soft * clamp(speed / 12) * 0.35 + soft * Math.max(...skid) * 0.2)
    set(this.road.gain, clamp(speed / 35) * 0.3)
    set(this.wind.gain, clamp(speed / 45) ** 2 * 0.2)
    set(this.scrape.gain, hit > 0 && speed > 1 ? 0.12 : 0)
    // Pads rub on the discs, more the faster they turn. Weak old brakes also squeak just before the car stands. ABS lets go and grabs again many times a second.
    const { hold } = this.choice.specs.brakes
    set(this.rub.gain, press * clamp(speed / 25) * (chatter && now * 13 % 1 < 0.5 ? 0.05 : 0.22))
    set(this.squeak.gain, press * clamp((7 - speed) / 3) * clamp(speed - 0.3) * clamp((1.02 - hold) * 6) * 0.9)
    set(this.roar.gain, nitro * 0.9)
    set(this.jet.gain, nitro * 0.22)
    if (bang && this.bangs.length) this.pop(bang)
    this.quiet -= dt
    if (hit > 1.2 && this.quiet < 0) { this.quiet = 0.15; this.thump(clamp(hit / 12)) }
  }

  /** Fuel that goes off in the exhaust. */
  private pop(strength: number) {
    const source = new AudioBufferSourceNode(this.context, { buffer: this.bangs[Math.floor(Math.random() * this.bangs.length)], playbackRate: 0.85 + 0.4 * Math.random() })
    source.connect(new GainNode(this.context, { gain: 0.9 * strength * this.choice.voice.fuel!.loud })).connect(this.popping)
    source.start()
  }

  /** The bang of running into something. */
  private thump(strength: number) {
    const { context, noise, knocks } = this, now = context.currentTime
    for (const [type, frequency, last, loud] of [['lowpass', 170, 0.25, 2.2], ['bandpass', 1500, 0.09, 0.5]] as const) {
      const source = new AudioBufferSourceNode(context, { buffer: noise }), gain = context.createGain()
      gain.gain.setValueAtTime(loud * (0.25 + 0.75 * strength), now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + last)
      source.connect(new BiquadFilterNode(context, { type, frequency })).connect(gain).connect(knocks)
      source.start(now, Math.random())
      source.stop(now + last)
    }
  }

  mute(on: boolean) { this.out.gain.setTargetAtTime(on ? 0 : 1, this.context.currentTime, 0.02) }
  pause(on: boolean) { return on ? this.context.suspend() : this.context.resume() }
  close() { return this.context.close() }
}
