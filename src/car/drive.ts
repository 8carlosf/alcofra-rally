import type { Land } from '../world/land'
import type { Size } from './body'
import type { Moves } from './car'

/** How an engine runs. Its speeds are in radians a second. */
export interface Engine {
  /** Watts as sold, and how much more than that it gets here. */
  power: number; tuned: number
  /** Speeds where it idles, where it stays while the clutch slips, where it pulls hardest and where it has the most power. */
  idle: number; clutch: number; best: number; peak: number
  /** How far from its best speed it has lost a third of its pull. A turbo pulls evenly over a wide range. */
  wide: number
  /** Changes down below one speed and up above the other. It gives nothing from 30 above that. */
  down: number; up: number
  /** How hard it is to spin up, in kg m². */
  heavy: number
  /** A turbo that comes late: the share of the pull it gives, the speeds where it starts and where it can give all of it, and about how many seconds it takes to get there. */
  turbo?: { share: number; from: number; full: number; wait: number }
  /** Turns a minute where the red starts on the rev counter. */
  red: number
}
/** What the physics needs to know about a car: kg with the driver. */
export interface Specs {
  size: Size; mass: number; engine: Engine
  /** Share of the weight on the front wheels at rest. */
  front: number
  /** How much better its tyres hold than those of the old cars. */
  grip?: number
  /** How hard the brakes can press, as a share of the weight on each wheel. The grip of the tyres may allow less, and then `abs` keeps the wheels turning. */
  brakes: { hold: number; abs?: true }
  /** Turns of the engine for one turn of the wheels, gear by gear. */
  gears: number[]
  /** How many times harder the torque converter of an automatic pulls at a standstill. It fades as the wheels catch up with the engine. */
  converter?: number
  /** Air drag, for a car that slips through it better than the rest: half the density of air times its drag area, in kg/m. */
  air?: number
  /** Share of the pull that goes to the front wheels of a car that drives all four. */
  fronts?: number
  /** Help for a very strong car: the share of the grip of its rear tyres that the gas may use, so that they hardly spin. */
  tame?: number
}
/** What the driver does: gas and brake from 0 to 1, steer from -1 (right) to 1 (left). */
export interface Controls { gas: number; brake: number; steer: number; handbrake: boolean; /** Pressed, the engine turns freely. */ clutch?: boolean; nitro?: boolean }

const G = 9.81
/** What the two small fours share. The real ones are weak for these hills, so they get more power. */
export const FOUR = { tuned: 1.4, idle: 90, clutch: 330, best: 400, wide: 315, peak: 586, down: 290, up: 650, heavy: 0.03, red: 6000 }
/** How driving feels, the same for every car. */
export interface Feel {
  /** Tyre grip, and that of the rear against the front: lower slides sooner. */
  grip: number; rear: number
  /** Share of the grip that is lost off the tarmac when the wheels turn at DIG metres a second or faster. */
  loose: number
  /** How suddenly a tyre lets go: at 1 it holds as well sliding as not, at 1.45 it keeps three quarters, at 1.7 less than half. */
  fade: number
  /** How far past the grip the steering goes, and how quickly the wheels turn, in radians a second. */
  lock: number; quick: number
  /** Help: how strongly the car steers into a slide by itself, and turns the way the driver asked. */
  catches: number; calm: number
  /** How quickly the car comes to travel the way it points, without losing speed. Real cars do not do that. */
  carve: number
  /** Times the power of the car, how hard it brakes, whatever its tyres hold, and the speed that each gear and the car itself reach, with the same pull. */
  power: number; brakes: number; reach: number
}
/** From a real car to a toy, in even steps. */
export const STYLES = {
  /** Real weight and tyres, with some help. The grip is about a fifth better than a good road tyre of the time. */
  Natural: { grip: 1.1, rear: 0.99, loose: 0.4, fade: 1.45, lock: 0.2, quick: 3.5, catches: 0.8, calm: 1.5, carve: 0, power: 1, brakes: 1, reach: 1 },
  /** The same car on a good day: still slides, but forgives more. */
  Lively: { grip: 1.25, rear: 1.04, loose: 0.33, fade: 1.37, lock: 0.18, quick: 4, catches: 0.75, calm: 2.8, carve: 1, power: 1.2, brakes: 1.2, reach: 1.07 },
  /** Brakes late, and goes nearly where it points. */
  Bold: { grip: 1.42, rear: 1.07, loose: 0.26, fade: 1.28, lock: 0.15, quick: 4.5, catches: 0.7, calm: 3.8, carve: 2.4, power: 1.45, brakes: 1.4, reach: 1.14 },
  /** Goes where it points, and hardly slides. */
  Arcade: { grip: 1.6, rear: 1.1, loose: 0.2, fade: 1.2, lock: 0.12, quick: 5, catches: 0.6, calm: 5, carve: 4, power: 1.75, brakes: 1.6, reach: 1.22 },
} satisfies Record<string, Feel>
/** Off the tarmac: the speed of the wheels where all of `loose` is lost, how much of that is lost when they hardly turn and bite into the ground, and how much of the weight drags. */
const DIG = 10, BITTEN = 0.1, SOFT = 0.08
/** Running into something: how much of the speed comes back, and how much scraping along it slows. */
const BOUNCE = 0.2, SCRAPE = 0.25
/** Height of the weight, air and rolling drag, share of the power that reaches the road. */
const HEIGHT = 0.5, AIR = 0.47, ROLLING = 0.014, DRIVE = 0.85
/** Seconds a change of gear takes, and how hard the wheels are to spin up. */
const CHANGE = 0.05, WHEELS = 1.8
/** Seconds before the car may change down again: after the driver changed up, after it did so by itself, and after it did so with spinning wheels. */
const KEEP = 3, SETTLE = 1.5, SPUN = 5
/** Shares of the engine speed where it changes up. The car itself, not just its spinning wheels, must be this fast to change up, and changing down must leave the engine below the other. Without these it goes up and down all the time. */
const EARNED = 0.5, ROOM = 0.8
/** With the clutch pressed, how quickly the engine picks up and drops, in radians a second each second. Let go above the speed of the wheels, how quickly it drops and how much harder it pulls meanwhile. */
const REV = 1500, DUMP = 800, BITE = 1.8
/** What the driver hears and sees while the clutch slips at a start: shares of `clutch` where the engine begins, and where the wheels have caught up with it. */
const BEGIN = 0.65, CAUGHT = 1.15
/** Nitro: how hard it pushes, in m/s², and how quickly it comes and goes. It fades out near the most that the highest gear can do. */
const NITRO = 6, RUSH = 9, FADE = 3.5
const REVERSE = 6, STEP = 1 / 240
const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b)
const toward = (x: number, to: number, most: number) => x + clamp(to - x, -most, most)

/** Share of its grip a tyre gives for how much it slips: all of it at 0.2 (12 degrees sideways), and by `fade` how much when it slides freely. */
const tyre = (slip: number, fade: number) => Math.sin(fade * Math.atan(9 * slip))
const FULL = 0.21
/** Share of its most torque an engine gives at a speed. */
const torque = ({ best, wide, up }: Engine, speed: number) => speed > up + 30 ? 0 : 1 - 0.35 * ((speed - best) / wide) ** 2

/**
 * Driving that follows real weight, power, gears, weight transfer and tyre slip, with help on top: the car turns
 * its wheels into a slide by itself, and resists spinning round.
 * Without land the ground is flat and all tarmac.
 * shortcut: the wheels never leave the ground, upgrade when crests should make the car jump.
 */
export class Drive {
  feel: Feel = STYLES.Natural
  x = 0; z = 0
  /** Direction the car points in, about the upright axis: 0 is along +z, more is to the left. */
  heading = 0
  /** Speed forwards and to the left, seen from the car, and how fast it turns. */
  ahead = 0; left = 0; turn = 0
  /** From 0, and radians a second. */
  gear = 0; engine = 0
  /** The engine as it is heard and shown: at a start it climbs with the wheels, where `engine` stays at one speed until they have caught up. */
  heard = 0
  /** Height, rise per metre forwards and to the left, and how far the wheels must move from flat to all touch the ground. */
  y = 0; grade = 0; lean = 0; twist = 0
  /** How loose the ground is under the front and the rear wheels, from 0 to 1. */
  loose: [front: number, rear: number] = [0, 0]
  /** Speed into something it ran into since the last update. */
  hit = 0
  /** How hard the nitro pushes, from 0 to 1. */
  nitro = 0
  private steer = 0
  private pull = { ahead: 0, left: 0 }
  /** Speed of the rear tyres where they touch the road. */
  private rear = 0
  private skid: [number, number] = [0, 0]
  private locks = false
  private changing = 0
  /** How much of its push the turbo gives, from 0 to 1. */
  private boost = 0
  private kept = 0
  /** The clutch is pressed, or was let go and still slips. */
  private open = false
  private rest = 0
  constructor(private specs: Specs, private land?: Land) {}

  /** Puts the car somewhere, standing still. */
  put(x: number, z: number, heading: number) {
    Object.assign(this, { x, z, heading, ahead: 0, left: 0, turn: 0, gear: 0, engine: 0, heard: 0, steer: 0, rear: 0, pull: { ahead: 0, left: 0 }, skid: [0, 0], open: false, kept: 0, boost: 0, nitro: 0 })
    this.stand()
  }

  /** Changes gear up (1) or down (-1) once. The car goes on changing gear by itself, but keeps a higher gear for a while. Not down into a gear that would turn the engine too fast. */
  shift(by: 1 | -1) {
    const { gears, size: { wheel }, engine: { up } } = this.specs, to = this.gear + by
    if (to < 0 || to >= gears.length || (by < 0 && Math.max(Math.abs(this.ahead), Math.abs(this.rear)) / wheel * gears[to] / this.feel.reach > up)) return
    this.gear = to
    this.changing = CHANGE
    this.kept = by > 0 ? KEEP : 0
  }

  /** Feels the ground under each wheel. */
  private stand() {
    if (!this.land) return
    const { wheelbase, front, rear } = this.specs.size, s = Math.sin(this.heading), c = Math.cos(this.heading)
    const [fl, fr, rl, rr] = [[wheelbase, front], [wheelbase, -front], [-wheelbase, rear], [-wheelbase, -rear]].map(([f, l]) => this.land!.under(this.x + (s * f + c * l) / 2, this.z + (c * f - s * l) / 2))
    this.y = (fl.y + fr.y + rl.y + rr.y) / 4
    this.grade = (fl.y + fr.y - rl.y - rr.y) / 2 / wheelbase
    this.lean = (fl.y + rl.y - fr.y - rr.y) / (front + rear)
    this.twist = (fl.y - fr.y - rl.y + rr.y) / 4
    this.loose = [(fl.loose + fr.loose) / 2, (rl.loose + rr.loose) / 2]
  }

  /** Keeps the car, a row of circles, out of solid things: moves and turns it clear, and takes away the speed into them. */
  private collide() {
    if (!this.land) return
    const { size: { width, length, wheelbase }, mass, front } = this.specs, r = width / 2, spin = mass * wheelbase ** 2 * front * (1 - front), end = length / 2 - r
    for (const solid of this.land.solids(this.x, this.z)) for (const o of [end, -end, end / 3, -end / 3]) {
      const s = Math.sin(this.heading), c = Math.cos(this.heading), x = this.x + s * o, z = this.z + c * o, lx = solid.bx - solid.ax, lz = solid.bz - solid.az
      const t = clamp(((x - solid.ax) * lx + (z - solid.az) * lz) / (lx * lx + lz * lz || 1), 0, 1), dx = x - solid.ax - lx * t, dz = z - solid.az - lz * t, far = Math.hypot(dx, dz) || 1e-6, deep = r + solid.r - far
      if (deep <= 0) continue
      const nx = dx / far, nz = dz / far, ax = s * o - nx * r, az = c * o - nz * r
      // How easily a push along a direction moves the point that touches.
      const give = (px: number, pz: number) => 1 / mass + (az * px - ax * pz) ** 2 / spin
      const push = (px: number, pz: number, j: number) => {
        const wx = px * j / mass, wz = pz * j / mass
        this.ahead += wx * s + wz * c; this.left += wx * c - wz * s; this.turn += (az * px - ax * pz) * j / spin
      }
      const speed = (px: number, pz: number) => (this.ahead * s + this.left * c + this.turn * az) * px + (this.ahead * c - this.left * s - this.turn * ax) * pz
      const clear = deep / give(nx, nz)
      this.x += nx * clear / mass; this.z += nz * clear / mass; this.heading += (az * nx - ax * nz) * clear / spin
      const into = -speed(nx, nz)
      if (into <= 0) continue
      const j = into * (1 + (into > 1 ? BOUNCE : 0)) / give(nx, nz), along = speed(-nz, nx)
      push(nx, nz, j)
      push(-nz, nx, clamp(-along / give(-nz, nx), -SCRAPE * j, SCRAPE * j))
      this.hit = Math.max(this.hit, into)
    }
  }

  /** Moves the car on by dt seconds. Returns what the picture of the car needs. */
  update(dt: number, controls: Controls, lights = false): Moves {
    this.rest += Math.min(dt, 0.1)
    this.hit = 0
    // The nitro is no use without gas, so it brings its own.
    const nitro = !!controls.nitro && !controls.brake && !controls.handbrake && !controls.clutch
    controls = { ...controls, nitro, gas: nitro ? 1 : controls.gas }
    while (this.rest >= STEP) { this.rest -= STEP; this.step(controls) }
    const back = this.ahead < -0.1
    return {
      speed: this.ahead, rear: this.rear, steer: this.steer, ahead: this.pull.ahead, left: this.pull.left, skid: this.skid, twist: this.twist,
      press: this.ahead > 0.1 ? controls.brake : back ? controls.gas : 0, chatter: this.locks && !!this.specs.brakes.abs, nitro: this.nitro,
      gas: back ? controls.brake : controls.gas, brake: back ? controls.gas > 0 : controls.brake > 0 && this.ahead > 0.1, lights,
    }
  }

  /** Force of the engine at the tyres, and how heavy the tyres and the engine are to spin up. Changes gear by itself. */
  private drive(go: number, backwards: boolean, pressed = false, held = false) {
    const { engine, size: { wheel: radius }, gears, converter = 1 } = this.specs, { power, tuned, idle, clutch, peak, down, up, heavy } = engine, { reach } = this.feel, ratio = gears[this.gear] / reach, share = DRIVE * this.feel.power * reach * tuned * power / (peak * torque(engine, peak))
    const tied = Math.max(Math.abs(this.rear) / radius * ratio, go ? clutch : idle)
    this.open = pressed || (this.open && this.engine !== tied)
    this.engine = pressed ? toward(this.engine, idle + go * (up - idle), REV * STEP) : this.open ? toward(this.engine, tied, DUMP * STEP) : tied
    const wheels = Math.abs(this.rear) / radius * ratio
    this.heard = go && !this.open && wheels < clutch * CAUGHT ? clutch * BEGIN + wheels * (1 - BEGIN / CAUGHT) : this.engine
    this.changing -= STEP
    this.kept -= STEP
    if (backwards) this.gear = 0
    else if (this.changing < 0 && !this.open) {
      const to = this.engine > up && !held && Math.abs(this.ahead) / radius * ratio > EARNED * up && this.gear < gears.length - 1 ? 1 : this.gear > 0 && this.kept <= 0 && (this.engine < down || (go && this.engine <= clutch)) && wheels * gears[this.gear - 1] / gears[this.gear] < ROOM * up ? -1 : 0
      if (to) { this.gear += to; this.changing = CHANGE; if (to > 0) this.kept = Math.abs(this.rear) > 1.3 * Math.abs(this.ahead) ? SPUN : SETTLE }
    }
    const extra = 1 + (converter - 1) * Math.max(1 - Math.abs(this.rear) / radius * ratio / clutch, 0)
    const pull = extra * (go && this.open && this.engine > tied ? BITE : go * torque(engine, this.engine))
    const { turbo } = engine, push = turbo ? go * clamp((this.engine - turbo.from) / (turbo.full - turbo.from), 0, 1) : 0
    if (turbo) this.boost += (push - this.boost) * Math.min(STEP / turbo.wait, 1)
    const force = this.changing > 0 || pressed ? 0 : pull * (turbo ? 1 - turbo.share * (1 - this.boost) : 1) * share * ratio / radius
    return [force, ((pressed ? 0 : heavy) * ratio ** 2 + WHEELS) / radius ** 2]
  }

  private step({ gas, brake, steer, handbrake, clutch, nitro }: Controls) {
    this.stand()
    const { mass, size: { wheelbase: L }, front, grip = 1, fronts = 0, tame, air = AIR, brakes } = this.specs, { feel } = this, hold = brakes.hold * Math.min(feel.brakes, 1), u = this.ahead, v = this.left, speed = Math.hypot(u, v)
    // Distances from the weight to the axles, and the load on each. It moves back under gas and forward under braking.
    // What the brakes do beyond the tyres moves no weight, or the tail would come round.
    const firm = Math.max(feel.brakes, 1), a = L * (1 - front), b = L * front, shift = clamp(mass * this.pull.ahead / (this.pull.ahead < 0 ? firm : 1) * HEIGHT / L, -0.4 * mass * G * front, 0.4 * mass * G * front)
    const [looseF, looseR] = this.loose, lost = (wheel: number) => feel.loose * (BITTEN + (1 - BITTEN) * Math.min(Math.abs(wheel) / DIG, 1)), holds = feel.grip * grip * (1 - lost(u) * looseF)
    const gripF = holds * (mass * G * front - shift), holdsR = feel.grip * grip * (1 - lost(Math.max(Math.abs(u), Math.abs(this.rear))) * looseR) * feel.rear, gripR = holdsR * (mass * G * (1 - front) + shift)

    // The front wheels turn quickly, a little further than the grip allows at this speed, and into a slide by themselves.
    const most = Math.min(0.6, Math.atan(L * holds * G / Math.max(u * u, 1)) + feel.lock)
    const drift = u > 3 ? Math.atan2(v, u) : 0, slide = Math.sign(drift) * Math.max(Math.abs(drift) - 0.08, 0)
    this.steer = toward(this.steer, clamp(steer * most + feel.catches * slide, -0.7, 0.7), feel.quick * STEP)

    // The brake pedal turns into reverse once the car has stopped, and the other way round.
    const backwards = u < -0.1 || (u < 0.1 && brake > 0 && gas === 0), go = backwards ? brake : gas, stop = backwards ? gas : brake
    // Standing still with the handbrake on, gas turns the rear wheels while the front ones hold the car.
    const held = handbrake && !backwards && go > 0 && speed < 0.5
    const [full, weight] = this.drive(go, backwards, clutch, held), way = Math.sign(u) * Math.min(Math.abs(u) / 0.2, 1)

    // Help: on loose ground the gas is fed in, so that wheels that turn slowly do not spin right away.
    const fed = held || handbrake || !looseR ? full : Math.min(full, gripR * (0.9 + Math.abs(this.rear) / DIG) / looseR)
    // Driven front wheels never spin here. What they can't hold is lost.
    const pullF = held || handbrake || backwards ? 0 : Math.min(fed * fronts, 0.8 * gripF), rest = fed - (pullF && fed * fronts)
    const sideways = Math.min(mass * (1 - front) * Math.abs(this.pull.left) / gripR, 0.95), force = held || handbrake || !tame ? rest : Math.min(rest, gripR * tame * Math.sqrt(1 - sideways ** 2))

    // How much of the grip braking may use. ABS gets closer to all of it.
    const share = brakes.abs ? 0.96 : 0.9
    // Rear tyres: one grip for driving, braking and holding the car sideways, shared out by which way they slip.
    const pace = Math.max(Math.abs(u), Math.abs(this.rear), 3), slipR = Math.atan2(v - b * this.turn, Math.abs(u))
    if (handbrake && !held) this.rear = 0
    const along = (this.rear - u) / pace, slip = Math.max(Math.hypot(along, slipR), 1e-6)
    const alongR = gripR * tyre(slip, feel.fade) * along / slip, pushR = -gripR * tyre(slip, feel.fade) * slipR / slip
    if (!handbrake || held) {
      const spin = Math.sign(this.rear) * Math.min(Math.abs(this.rear) / 0.2, 1)
      const drag = spin * (Math.min(stop * hold / holdsR, share - 0.05) * gripR + (go ? 0 : 0.03 * mass * G))
      const engine = backwards ? (u > -REVERSE ? -force : 0) : force
      // Divided by how stiff the tyre is as well, or it would shake at low speed.
      this.rear += (engine - drag - alongR) * STEP / (weight + STEP * (13 * gripR / pace + (stop ? 5 * gripR : 0.15 * mass * G)))
    }

    // Brakes that press harder than the tyres hold drag the front ones along, unless ABS lets go in time.
    const locks = stop > 0 && speed > 2 && stop * hold > share * holds
    const brakeF = -way * Math.min(stop * hold / holds, share) * gripF, slipF = Math.atan2(v + a * this.turn, Math.abs(u)) - this.steer * Math.sign(u)
    const pushF = -gripF * Math.sqrt(1 - ((brakeF + pullF) / gripF) ** 2) * tyre(slipF, feel.fade)
    // The nitro pushes the car itself, so no wheel spins. Help: stops harder than the tyres can, by a share of what these brakes do by themselves. The wheels slow down with the car.
    this.nitro += ((nitro && !backwards ? 1 : 0) - this.nitro) * STEP * (nitro ? RUSH : FADE)
    const { engine: { up }, gears, size: { wheel } } = this.specs, top = (up + 30) * wheel * feel.reach / gears[gears.length - 1]
    const rush = nitro ? this.nitro * mass * NITRO * feel.power * clamp((top - u) / (0.15 * top), 0, 1) : 0
    const more = rush + (firm - 1) * (brakeF - way * Math.min(stop * hold / holdsR, share - 0.05) * gripR)
    if (!handbrake) this.rear += more / mass * STEP
    const onward = held ? 0 : (brakeF + pullF + alongR + more - pushF * Math.sin(this.steer) - air / feel.reach ** 2 * u * Math.abs(u) - way * (ROLLING + SOFT * (looseF + looseR) / 2) * mass * G) / mass
    const across = (pushF * Math.cos(this.steer) + pushR) / mass
    // Help: the turn is drawn gently towards the one the driver asked for, and past 35 degrees of slide the nose is pulled back.
    const asked = clamp(u * Math.tan(steer * most) / L, -holds * G / Math.max(speed, 1), holds * G / Math.max(speed, 1))
    // The hill pulls the car down it, forwards and sideways.
    const hill = -G / Math.sqrt(1 + this.grade ** 2 + this.lean ** 2)
    this.ahead += (onward + hill * this.grade + this.turn * v) * STEP
    this.left += (across + hill * this.lean - this.turn * u) * STEP
    this.turn += ((a * pushF * Math.cos(this.steer) - b * pushR) / (mass * a * b) + feel.calm * (asked - this.turn) + 12 * Math.sign(drift) * Math.max(Math.abs(drift) - 0.6, 0)) * STEP

    if (feel.carve && u > 1) {
      const swing = feel.carve * drift * STEP, c = Math.cos(swing), s = Math.sin(swing), { ahead, left } = this
      this.ahead = ahead * c + left * s; this.left = left * c - ahead * s
    }

    // Slip angles mean nothing near standstill, so there the car simply follows its front wheels.
    const free = clamp((speed - 1) / 3, 0, 1), follow = this.ahead * Math.tan(this.steer) / L
    this.turn = follow + (this.turn - follow) * free
    this.left = b * follow + (this.left - b * follow) * free
    if (!go && Math.abs(this.ahead) < 0.05) this.ahead = this.rear = 0
    if (held) this.ahead = this.left = this.turn = 0

    const mark = (s: number, moving: number) => moving > 1 ? clamp((s - FULL) / 0.3, 0, 1) : 0
    this.locks = locks
    this.skid = [Math.max(mark(Math.abs(slipF) * free, speed), locks && !brakes.abs ? 0.4 : 0), mark(Math.hypot(along, slipR * free), Math.max(speed, Math.abs(this.rear)))]
    this.pull.ahead += (onward - this.pull.ahead) * STEP * 12
    this.pull.left += ((free ? across : this.ahead * follow) - this.pull.left) * STEP * 12
    this.heading += this.turn * STEP
    const s = Math.sin(this.heading), c = Math.cos(this.heading)
    this.x += (this.ahead * s + this.left * c) * STEP
    this.z += (this.ahead * c - this.left * s) * STEP
    this.collide()
  }
}
