import * as THREE from 'three'
import type { View } from '../render/view'
import type { Land } from '../world/land'
import type { Car, Moves } from './car'
import { START as USUAL, type Tune } from '../tune'
import type { Choice } from './cars'
import { Drive, type Controls } from './drive'
import { Pops } from './pops'

/** Least height above the ground. */
const CLEAR = 0.7
/** After looking round, the camera goes back this quickly at a standstill, and more for each m/s. */
const BACK = 0.5, FASTER = 0.12
/** The acceleration in m/s² where the speed effect starts and where it is full, how quickly it follows, so that a change of gear does not show, and how much wider the view gets. */
const GENTLE = 1, HARD = 7, FOLLOW = 4, WIDER = 0.15
/** Where the drive begins, and how far from the end it is over. */
const START = 8, END = 12

/** A car this far from the track goes back to where it left it, as only the land round the track is loaded. */
const AWAY = 250

/** Where driving freely begins: on the first road, in the middle of Alcofra. */
const MIDDLE = 3300

/** One drive: the car, the camera behind it, and the end if there is one. */
export class Ride {
  readonly drive: Drive
  readonly car: Car
  /** Turns of the engine a minute, as the needle and the ear follow them. */
  revs: number
  private pops: Pops
  done = false
  lights = false
  moves!: Moves
  private tuned!: Tune
  /** The camera is being turned by hand. */
  held = false
  /** How far it is turned round the car and up. */
  private turn = 0
  private tilt = 0
  /** Share of its distance the camera keeps, so that it stays out of houses. */
  private room = 1
  private angle = 0
  private climb = 0
  /** How hard the car speeds up, from 0 to 1. */
  private surge = 0
  /** The nitro was on. */
  private lit = false

  constructor(private view: View, readonly land: Land, private choice: Choice) {
    this.drive = new Drive(choice.specs, land)
    this.revs = choice.specs.engine.idle * 30 / Math.PI
    this.car = choice.build(view.material.bind(view))
    this.pops = new Pops(choice.voice.fuel, choice.specs.engine.red)
    this.tune(USUAL)
    this.car.group.rotation.order = 'YXZ'
    view.scene.add(this.car.group, this.car.trail)
    if (land.route) this.put(START)
    else { land.on = { which: 0, s: MIDDLE }; this.put() }
  }

  /** Takes the settings of the dev menu. */
  tune(to: Tune) {
    this.tuned = this.drive.feel = to
    this.pops.often = to.often
    this.car.sway = to.sway
    this.car.flame = (this.choice.voice.fuel?.flame ?? 0) * to.flames
  }

  /** Puts the car on the middle of the road, pointing the right way. Starts a track again from the beginning once its end is reached. Without a track it is the nearest road, the way the car was going. */
  put(s = this.done ? START : this.land.s) {
    const { land, drive } = this, { route, on } = land, { road } = land.way
    s = route ? Math.min(Math.max(s, START), route.length - END) : Math.min(Math.max(on.s, Math.min(START, road.length / 2)), road.length - Math.min(START, road.length / 2))
    const at = (route ?? road).at(s), back = !route && at.dx * Math.sin(drive.heading) + at.dz * Math.cos(drive.heading) < 0 ? -1 : 1, { x, z } = at, dx = at.dx * back, dz = at.dz * back, grade = at.grade * back
    if (route) land.s = s
    this.done = false
    this.drive.put(x, z, Math.atan2(dx, dz))
    this.angle = this.drive.heading
    this.climb = grade
    this.turn = this.tilt = this.surge = 0
    this.update(0, { gas: 0, brake: 0, steer: 0, handbrake: false })
  }

  /** Goes to the road closest to a point on the map, when driving freely. */
  jump(x: number, z: number) {
    this.land.on = this.land.closest(x, z)
    this.put()
  }

  update(dt: number, controls: Controls) {
    const { drive, car, land } = this, left = land.route ? land.route.length - land.s : Infinity
    this.done ||= left < END
    // Near the end the car brakes by itself, to stop just short of it.
    if (drive.ahead > 0.5 && drive.ahead ** 2 > 12 * (left - END + 6)) controls = { ...controls, gas: 0, brake: 1 }
    else if (this.done && drive.ahead > -0.5) controls = { ...controls, gas: 0, brake: 0, handbrake: true }
    this.moves = drive.update(dt, controls, this.lights)
    if (land.strayed(drive.x, drive.z, AWAY)) return this.put()
    this.revs += (drive.heard * 30 / Math.PI - this.revs) * Math.min(1, dt * 16)
    // What is left of the nitro goes off once it is let go.
    const lit = drive.nitro > 0.5 && this.moves.gas > 0.5, out = this.lit && !lit && drive.nitro > 0.3
    this.lit = lit
    this.moves.bang = this.pops.update(dt, this.moves.gas, this.revs, drive.gear) || Number(out)
    car.group.position.set(drive.x, drive.y, drive.z)
    car.group.rotation.set(-Math.atan(drive.grade), drive.heading, Math.atan(drive.lean))
    car.update(dt, this.moves)
    this.view.headlights = this.lights ? car : undefined
    this.view.fire = car
    this.follow(dt)
  }

  /** Turns the camera round the car by hand: to the left, and up. */
  look(left: number, up: number) {
    this.turn = Math.atan2(Math.sin(this.turn + left), Math.cos(this.turn + left))
    this.tilt = Math.min(Math.max(this.tilt + up, -0.25), 1.1)
  }

  /** The camera swings round a little late, so slides show, and stays above the ground. */
  private follow(dt: number) {
    const { drive, land, view: { camera }, tuned: { fov, behind, above, ahead, up, tilt, swing, rush } } = this, late = Math.min(1, dt * swing)
    this.angle += (drive.heading - this.angle) * late
    this.climb += (drive.grade - this.climb) * late
    if (!this.held) { const back = Math.exp(-dt * (BACK + FASTER * Math.abs(drive.ahead))); this.turn *= back; this.tilt *= back }
    const s = Math.sin(this.angle + this.turn), c = Math.cos(this.angle + this.turn), climb = this.climb * Math.cos(this.turn), rise = above - climb * behind
    const far = behind * Math.cos(this.tilt) - rise * Math.sin(this.tilt), high = rise * Math.cos(this.tilt) + behind * Math.sin(this.tilt)
    // Pulls in at once in front of a house, and goes back out gently.
    const free = land.sight(drive.x, drive.z, drive.x - s * far, drive.z - c * far)
    this.room = Math.min(free < 1 ? Math.max(free - 0.5 / far, 0.1) : 1, this.room + dt)
    const x = drive.x - s * far * this.room, z = drive.z - c * far * this.room
    camera.position.set(x, Math.max(drive.y + high, land.height(x, z) + CLEAR), z)
    camera.lookAt(drive.x + s * ahead, drive.y + up + climb * ahead, drive.z + c * ahead)
    // Speeding up pulls the picture wide and smears its edges. The nitro does so in any case.
    this.surge += (Math.min(Math.max((this.moves.ahead - GENTLE) / (HARD - GENTLE), 0), 1) - this.surge) * Math.min(1, dt * FOLLOW)
    const fast = Math.max(rush * this.surge, 0.7 * drive.nitro)
    this.view.zoom(Math.min(fov * (1 + WIDER * fast), 120))
    this.view.tilt(tilt)
    this.view.rush(fast)
  }

  show(on: boolean) {
    this.car.group.visible = this.car.trail.visible = on
    if (!on) this.rest()
  }
  /** Leaves the picture as it was without a car. */
  private rest() { this.view.headlights = this.view.fire = undefined; this.view.rush(0) }
  remove() { this.rest(); this.view.scene.remove(this.car.group, this.car.trail) }
}
