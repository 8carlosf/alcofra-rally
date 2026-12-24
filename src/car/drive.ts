import type { Moves } from './car'

/** What the physics needs to know about a car: kg with the driver, watts of the engine as sold, metres. */
export interface Specs {
  mass: number; power: number; wheelbase: number; radius: number
  /** Share of the weight on the front wheels at rest. */
  front: number
  /** Turns of the engine for one turn of the wheels, gear by gear. */
  gears: number[]
}
/** What the driver does: gas and brake from 0 to 1, steer from -1 (right) to 1 (left). */
export interface Controls { gas: number; brake: number; steer: number; handbrake: boolean }

const G = 9.81
/** The real engines are weak for these hills, so both cars get this much more. */
const TUNED = 1.4
/** Tyre grip, about a fifth better than a good road tyre of the time. */
const GRIP = 1.1
/** Height of the weight, air and rolling drag, share of the power that reaches the road. */
const HEIGHT = 0.5, AIR = 0.47, ROLLING = 0.014, DRIVE = 0.85
/** Engine speeds in radians a second: most power, change up, change down, and the least while the clutch slips. */
const PEAK = 586, UP = 650, DOWN = 290, CLUTCH = 330, CHANGE = 0.05
/** How hard the engine and the wheels are to spin up. */
const ENGINE = 0.03, WHEELS = 1.8
const REVERSE = 6, STEP = 1 / 240
const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b)
const toward = (x: number, to: number, most: number) => x + clamp(to - x, -most, most)

/** Share of its grip a tyre gives for how much it slips: all of it at 0.2 (12 degrees sideways), three quarters when it slides freely. */
const tyre = (slip: number) => Math.sin(1.45 * Math.atan(9 * slip))
const FULL = 0.21
/** Rear grip against the front, how far past the grip the steering goes, and how strongly the car helps to hold a slide and to end it. */
const STEADY = 0.99, EAGER = 0.2, CATCH = 0.8, CALM = 1.5
/** Share of the most torque at an engine speed. */
const torque = (engine: number) => engine > UP + 30 ? 0 : 1 - 0.35 * ((engine - 400) / 315) ** 2

/**
 * Driving that follows real weight, power, gears, weight transfer and tyre slip, with help on top: the car turns
 * its wheels into a slide by itself, and resists spinning round.
 * shortcut: the ground is flat and all tarmac, upgrade when the car goes on the road.
 */
export class Drive {
  x = 0; z = 0
  /** Direction the car points in, about the upright axis: 0 is along +z, more is to the left. */
  heading = 0
  /** Speed forwards and to the left, seen from the car, and how fast it turns. */
  ahead = 0; left = 0; turn = 0
  /** From 0, and radians a second. */
  gear = 0; engine = 0
  private steer = 0
  private pull = { ahead: 0, left: 0 }
  /** Speed of the rear tyres where they touch the road. */
  private rear = 0
  private skid: [number, number] = [0, 0]
  private changing = 0
  private rest = 0
  constructor(private specs: Specs) {}

  /** Moves the car on by dt seconds. Returns what the picture of the car needs. */
  update(dt: number, controls: Controls, lights = false): Moves {
    this.rest += Math.min(dt, 0.1)
    while (this.rest >= STEP) { this.rest -= STEP; this.step(controls) }
    const back = this.ahead < -0.1
    return {
      speed: this.ahead, rear: this.rear, steer: this.steer, ahead: this.pull.ahead, left: this.pull.left, skid: this.skid,
      gas: back ? controls.brake : controls.gas, brake: back ? controls.gas > 0 : controls.brake > 0 && this.ahead > 0.1, lights,
    }
  }

  /** Force of the engine at the tyres, and how heavy the tyres and the engine are to spin up. Changes gear by itself. */
  private drive(go: number, backwards: boolean) {
    const { power, radius, gears } = this.specs, ratio = gears[this.gear], share = DRIVE * TUNED * power / (PEAK * torque(PEAK))
    this.engine = Math.max(Math.abs(this.rear) / radius * ratio, go ? CLUTCH : 90)
    this.changing -= STEP
    if (backwards) this.gear = 0
    else if (this.changing < 0) {
      const to = this.engine > UP && this.gear < gears.length - 1 ? 1 : this.engine < DOWN && this.gear > 0 ? -1 : go && this.engine <= CLUTCH && this.gear > 0 ? -1 : 0
      if (to) { this.gear += to; this.changing = CHANGE }
    }
    const force = this.changing > 0 ? 0 : go * share * torque(this.engine) * ratio / radius
    return [force, (ENGINE * ratio ** 2 + WHEELS) / radius ** 2]
  }

  private step({ gas, brake, steer, handbrake }: Controls) {
    const { mass, wheelbase: L, front } = this.specs, u = this.ahead, v = this.left, speed = Math.hypot(u, v)
    // Distances from the weight to the axles, and the load on each. It moves back under gas and forward under braking.
    const a = L * (1 - front), b = L * front, shift = clamp(mass * this.pull.ahead * HEIGHT / L, -0.4 * mass * G * front, 0.4 * mass * G * front)
    const gripF = GRIP * (mass * G * front - shift), gripR = GRIP * STEADY * (mass * G * (1 - front) + shift)

    // The front wheels turn quickly, a little further than the grip allows at this speed, and into a slide by themselves.
    const most = Math.min(0.6, Math.atan(L * GRIP * G / Math.max(u * u, 1)) + EAGER)
    const drift = u > 3 ? Math.atan2(v, u) : 0, slide = Math.sign(drift) * Math.max(Math.abs(drift) - 0.08, 0)
    this.steer = toward(this.steer, clamp(steer * most + CATCH * slide, -0.7, 0.7), 3.5 * STEP)

    // The brake pedal turns into reverse once the car has stopped, and the other way round.
    const backwards = u < -0.1 || (u < 0.1 && brake > 0 && gas === 0), go = backwards ? brake : gas, stop = backwards ? gas : brake
    const [force, weight] = this.drive(go, backwards), way = Math.sign(u) * Math.min(Math.abs(u) / 0.2, 1)

    // Rear tyres: one grip for driving, braking and holding the car sideways, shared out by which way they slip.
    const pace = Math.max(Math.abs(u), Math.abs(this.rear), 3), slipR = Math.atan2(v - b * this.turn, Math.abs(u))
    if (handbrake) this.rear = 0
    const along = (this.rear - u) / pace, slip = Math.max(Math.hypot(along, slipR), 1e-6)
    const alongR = gripR * tyre(slip) * along / slip, pushR = -gripR * tyre(slip) * slipR / slip
    if (!handbrake) {
      const spin = Math.sign(this.rear) * Math.min(Math.abs(this.rear) / 0.2, 1)
      const drag = spin * (stop * 0.85 * gripR + (go ? 0 : 0.03 * mass * G))
      const engine = backwards ? (u > -REVERSE ? -force : 0) : force
      // Divided by how stiff the tyre is as well, or it would shake at low speed.
      this.rear += (engine - drag - alongR) * STEP / (weight + STEP * (13 * gripR / pace + (stop ? 5 * gripR : 0.15 * mass * G)))
    }

    const brakeF = -way * stop * 0.9 * gripF, slipF = Math.atan2(v + a * this.turn, Math.abs(u)) - this.steer * Math.sign(u)
    const pushF = -gripF * Math.sqrt(1 - (brakeF / gripF) ** 2) * tyre(slipF)
    const onward = (brakeF + alongR - pushF * Math.sin(this.steer) - AIR * u * Math.abs(u) - way * ROLLING * mass * G) / mass
    const across = (pushF * Math.cos(this.steer) + pushR) / mass
    // Help: the turn is drawn gently towards the one the driver asked for, and past 35 degrees of slide the nose is pulled back.
    const asked = clamp(u * Math.tan(steer * most) / L, -GRIP * G / Math.max(speed, 1), GRIP * G / Math.max(speed, 1))
    this.ahead += (onward + this.turn * v) * STEP
    this.left += (across - this.turn * u) * STEP
    this.turn += ((a * pushF * Math.cos(this.steer) - b * pushR) / (mass * a * b) + CALM * (asked - this.turn) + 12 * Math.sign(drift) * Math.max(Math.abs(drift) - 0.6, 0)) * STEP

    // Slip angles mean nothing near standstill, so there the car simply follows its front wheels.
    const free = clamp((speed - 1) / 3, 0, 1), follow = this.ahead * Math.tan(this.steer) / L
    this.turn = follow + (this.turn - follow) * free
    this.left = b * follow + (this.left - b * follow) * free
    if (!go && Math.abs(this.ahead) < 0.05) this.ahead = this.rear = 0

    const mark = (s: number, moving: number) => moving > 1 ? clamp((s - FULL) / 0.3, 0, 1) : 0
    this.skid = [mark(Math.abs(slipF) * free, speed), mark(Math.hypot(along, slipR * free), Math.max(speed, Math.abs(this.rear)))]
    this.pull.ahead += (onward - this.pull.ahead) * STEP * 12
    this.pull.left += ((free ? across : this.ahead * follow) - this.pull.left) * STEP * 12
    this.heading += this.turn * STEP
    const s = Math.sin(this.heading), c = Math.cos(this.heading)
    this.x += (this.ahead * s + this.left * c) * STEP
    this.z += (this.ahead * c - this.left * s) * STEP
  }
}
