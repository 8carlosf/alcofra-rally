import * as THREE from 'three'
import { vec } from '../world/kit'
import type { Size } from './body'
import type { Marks } from './marks'

/** What the car is doing, told to it every frame. Speeds in m/s, accelerations in m/s². */
export interface Moves {
  speed: number
  /** Speed of the rear tyres when it is not the car's own: higher when they spin, 0 when they lock. */
  rear?: number
  /** Angle of the front wheels, to the left. */
  steer: number
  /** Acceleration forwards (braking is negative) and to the left. */
  ahead: number; left: number
  /** From 0 to 1. */
  gas: number
  /** How much the front and the rear tyres slide or spin, from 0 to 1. */
  skid?: [front: number, rear: number]
  brake: boolean; lights: boolean
  /** How hard the brakes are pressed, from 0 to 1, and whether ABS is at work. */
  press?: number; chatter?: boolean
  /** How strong a bang starts in the exhaust now, from 0 to 1. */
  bang?: number
  /** How hard the nitro pushes, from 0 to 1. */
  nitro?: number
  /** How far the wheels move up and down from the plane of the car to reach uneven ground. */
  twist?: number
}
export type Lamp = 'head' | 'tail' | 'brake' | 'reverse'

/** How far the body leans for each m/s², the most it answers to, and how quickly and loosely it springs back. */
const PITCH = 0.0065, ROLL = 0.006, MOST = 10, SPRING = 9, DAMPING = 0.4
/** Height the body leans about. */
const PIVOT = 0.3
const PUFFS = 48
/** Seconds that folding headlamps take to come up. */
const RISE = 0.7
/** Seconds that a flame lasts. */
const BURN = 0.13
/** Light of a flame out of the exhaust, and of the nitro. */
const FIRE = new THREE.Color(1, 0.42, 0.1), JET = new THREE.Color(0.12, 0.35, 1)

/** A car that can be put on the road: `group` is the car, and `trail` (smoke and tyre marks) goes into the scene beside it, to stay behind. */
export class Car {
  readonly group = new THREE.Group()
  readonly trail = new THREE.Group()
  private lean = { x: 0, z: 0 }
  private swing = { x: 0, z: 0 }
  private puffs: { mesh: THREE.Mesh; going: THREE.Vector3; age: number; life: number; size: number }[]
  private due = 0
  private flames: THREE.Object3D[]
  private jets: THREE.Object3D[]
  /** What the fire at its pipes lights up: how strongly in each colour, black for none. */
  readonly blaze = new THREE.Color(0, 0, 0)
  /** How strong the last bang was. */
  private bang = 0
  private burn = 0
  private blast = 0
  /** How long its flames are, in metres. */
  flame = 0
  /** Times the usual lean of the body. */
  sway = 1
  /** How far folding headlamps are up, from 0 to 1. */
  private up = 0
  /** Where the light of the left headlight comes from, on the body. */
  readonly lamp: THREE.Vector3

  /** The wheels are front left, front right, rear left, rear right. The pipes are where the exhaust ends, on the body. */
  constructor(readonly body: THREE.Group, readonly wheels: THREE.Group[], readonly lamps: Record<Lamp, THREE.Object3D>, readonly pipes: THREE.Vector3[], puff: THREE.Mesh, flame: THREE.Object3D, jet: THREE.Object3D, private marks: Marks, private size: Size, private folds?: { group: THREE.Group; lit: THREE.Object3D; turn: number }) {
    this.group.add(body, ...wheels)
    const up = folds?.lit
    if (up) folds.group.rotation.x = folds.turn
    const { min, max } = new THREE.Box3().setFromObject(up ?? lamps.head)
    if (up) { folds.group.rotation.x = 0; up.visible = false }
    this.lamp = vec(max.x - 0.08, (min.y + max.y) / 2, max.z)
    for (const lamp of Object.values(lamps)) { lamp.visible = false; body.add(lamp) }
    this.puffs = Array.from({ length: PUFFS }, () => ({ mesh: puff.clone(), going: vec(0, 0, 0), age: 1, life: 1, size: 0 }))
    const [flames, jets] = [flame, jet].map(kind => pipes.map(at => { const one = kind.clone(); one.position.copy(at); return one }))
    this.flames = flames
    this.jets = jets
    // Layer 1 casts no shadow.
    for (const { mesh } of this.puffs) { mesh.visible = false; mesh.layers.set(1); this.trail.add(mesh) }
    this.trail.add(marks.mesh)
  }

  /** Call after `group` has been put in its new place. */
  update(dt: number, { speed, rear = speed, steer, ahead, left, gas, skid = [0, 0], brake, lights, twist = 0, bang = 0, nitro = 0 }: Moves) {
    dt = Math.min(dt, 0.05)
    // The body squats, dives and leans out of the bend on its springs. The wheels stay on the ground.
    const { lean, swing, body, size: { lean: share = 1 } } = this, most = (a: number) => THREE.MathUtils.clamp(a, -MOST, MOST)
    for (const [axis, to] of [['x', -PITCH * most(ahead)], ['z', ROLL * most(left)]] as const) {
      swing[axis] += (SPRING ** 2 * (share * this.sway * to - lean[axis]) - 2 * DAMPING * SPRING * swing[axis]) * dt
      lean[axis] += swing[axis] * dt
    }
    body.rotation.set(lean.x, 0, lean.z)
    body.position.set(0, PIVOT, 0).sub(vec(0, PIVOT, 0).applyEuler(body.rotation))

    this.wheels.forEach((wheel, i) => {
      wheel.rotation.x = (wheel.rotation.x + (i < 2 ? speed : rear) / this.size.wheel * dt) % (2 * Math.PI)
      if (i < 2) wheel.rotation.y = steer
      wheel.position.y = this.size.wheel + (i === 0 || i === 3 ? twist : -twist)
    })
    this.lamps.head.visible = this.lamps.tail.visible = lights
    if (this.folds) {
      this.up = THREE.MathUtils.clamp(this.up + (lights ? dt : -dt) / RISE, 0, 1)
      this.folds.group.rotation.x = this.folds.turn * THREE.MathUtils.smoothstep(this.up, 0, 1)
      this.folds.lit.visible = lights
    }
    this.lamps.brake.visible = brake
    this.lamps.reverse.visible = speed < -0.1
    this.blow(dt, speed, gas)
    this.spit(dt, bang, nitro)
    this.slide(dt, skid)
  }

  /** Marks and smoke from tyres that slide or spin, seen from where the car stands now. */
  private slide(dt: number, skid: [number, number]) {
    const { group, size } = this
    group.updateWorldMatrix(true, false)
    const half = vec(size.tyre / 2, 0, 0).transformDirection(group.matrixWorld).multiplyScalar(size.tyre / 2)
    this.wheels.forEach((wheel, i) => {
      const slides = skid[i < 2 ? 0 : 1], at = group.localToWorld(vec(wheel.position.x, wheel.position.y - size.wheel + 0.012, wheel.position.z))
      this.marks.draw(i, slides > 0.05, at, half)
      if (Math.random() < slides * 14 * dt) this.puff(at.setY(at.y + 0.1), vec(Math.random() - 0.5, 0.5, Math.random() - 0.5), 0.9, 0.22 + 0.15 * slides)
    })
  }

  /** Flames out of the exhaust: there at once, and gone as soon. Only a strong bang gets that far, but each one lights up what is round it. The nitro burns blue for as long as it pushes. */
  private spit(dt: number, bang: number, nitro: number) {
    this.burn -= dt
    if (bang) { this.bang = bang; this.blast = BURN }
    this.blast -= dt
    this.blaze.copy(FIRE).multiplyScalar(this.bang * (0.4 + this.flame) * Math.max(this.blast / BURN, 0))
    if (nitro > 0.02) this.blaze.add(new THREE.Color(JET).multiplyScalar(nitro * (0.8 + 0.35 * Math.random())))
    for (const jet of this.jets) {
      const long = nitro * (0.65 + 0.35 * Math.random())
      jet.scale.set(0.3 * long + 0.03, 0.3 * long + 0.03, 1.5 * long)
      jet.rotation.z = Math.random() * 6
      if (nitro <= 0.02) jet.removeFromParent(); else if (!jet.parent) this.body.add(jet)
    }
    if (this.flame && bang > 0.35) {
      this.burn = BURN
      for (const f of this.flames) { const long = this.flame * bang * (0.7 + 0.6 * Math.random()); f.scale.set(0.36 * long + 0.05, 0.36 * long + 0.05, long); f.rotation.z = Math.random() * 6 }
    }
    // Not part of the car while there are none, or they would count for its size.
    for (const f of this.flames) if (this.burn <= 0) f.removeFromParent(); else if (!f.parent) this.body.add(f)
  }

  private blow(dt: number, speed: number, gas: number) {
    for (const p of this.puffs) {
      if (!p.mesh.visible) continue
      p.age += dt
      const k = p.age / p.life
      if (k >= 1) { p.mesh.visible = false; continue }
      p.mesh.position.addScaledVector(p.going, dt)
      p.going.multiplyScalar(Math.exp(-3 * dt)).y += 0.8 * dt
      p.mesh.scale.setScalar(p.size * Math.sin(Math.PI * Math.sqrt(k)))
    }
    this.due += dt * (5 + 15 * gas)
    if (this.due < 1) return
    this.due %= 1
    // Pushed out backwards, but half carried along by the car.
    const push = speed / 2 - 0.8 - gas
    this.body.updateWorldMatrix(true, false)
    this.puff(this.body.localToWorld(this.pipes[Math.floor(Math.random() * this.pipes.length)].clone()), vec((Math.random() - 0.5) * 0.4, 0.1, push).transformDirection(this.group.matrixWorld).multiplyScalar(Math.abs(push)), 0.5, 0.04 + 0.05 * gas)
  }

  private puff(at: THREE.Vector3, going: THREE.Vector3, life: number, size: number) {
    const p = this.puffs.find(p => !p.mesh.visible)
    if (!p) return
    Object.assign(p, { going, age: 0, life: life * (1 + 0.5 * Math.random()), size: size + 0.03 * Math.random() })
    p.mesh.position.copy(at)
    p.mesh.rotation.y = Math.random() * 6
    p.mesh.scale.setScalar(0.001)
    p.mesh.visible = true
  }
}
