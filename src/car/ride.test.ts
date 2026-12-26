import * as THREE from 'three'
import { expect, it } from 'vitest'
import { index, load, newLand, road } from '../baked'
import type { View } from '../render/view'
import { CAMERAS, START } from '../tune'
import { CARS } from './cars'
import { pilot } from './pilot'
import { Ride } from './ride'

const DT = 1 / 30, view = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), material: () => new THREE.MeshBasicMaterial(), zoom: () => {}, tilt: () => {}, rush: () => {} } as unknown as View
const none = { gas: 0, brake: 0, steer: 0, handbrake: false }

it.each(CARS.map(car => [car.name, car] as const))('the %s reaches the end and stops there, with the camera above the ground all the way', (_, choice) => {
  const land = newLand(), ride = new Ride(view, land, choice), { drive } = ride, eye = view.camera.position
  for (let t = 0; t < 900 && !ride.done; t += DT) {
    ride.update(DT, pilot(road, drive, land.s))
    expect(eye.y - land.height(eye.x, eye.z), `camera at ${land.s}`).toBeGreaterThan(0.69)
    expect(Math.hypot(eye.x - drive.x, eye.z - drive.z), `camera at ${land.s}`).toBeCloseTo(CAMERAS.Far.behind)
  }
  expect(ride.done).toBe(true)
  for (let t = 0; t < 5; t += DT) ride.update(DT, { ...none, gas: 1 })
  expect(drive.ahead).toBeCloseTo(0, 1)
  expect(land.s).toBeLessThan(road.length - 2)
  // After the end the same key starts from the beginning.
  ride.put()
  expect(land.s).toBeLessThan(10)
})

it('shines its headlights while they are on and the car is in view', () => {
  const ride = new Ride(view, newLand(), CARS[0])
  expect(view.headlights).toBeUndefined()
  ride.lights = true
  ride.update(DT, none)
  expect(view.headlights).toBe(ride.car)
  // On the left of the nose, at the height of a lamp.
  expect(ride.car.lamp.x).toBeGreaterThan(0.4)
  expect(ride.car.lamp.y).toBeGreaterThan(0.5)
  expect(ride.car.lamp.z).toBeGreaterThan(1.5)
  ride.show(false)
  expect(view.headlights).toBeUndefined()
})

it('brakes by itself before the end', () => {
  const land = newLand(), ride = new Ride(view, land, CARS[0]), { drive } = ride
  ride.put(road.length - 60)
  Object.assign(drive, { ahead: 22, rear: 22, gear: 2 })
  let hit = 0
  for (let t = 0; t < 12; t += DT) { ride.update(DT, { ...pilot(road, drive, land.s), gas: 1, brake: 0 }); hit = Math.max(hit, drive.hit) }
  expect(ride.done).toBe(true)
  expect(hit).toBe(0)
})

it('jumps to either end of the road without leaving it or finishing', () => {
  const land = newLand(), ride = new Ride(view, land, CARS[0])
  for (const s of [road.length, 0]) {
    ride.put(s)
    expect(ride.done).toBe(false)
    expect(Math.abs(land.s - s)).toBeLessThan(15)
  }
})

it('puts a stuck car back on the road, pointing the right way', () => {
  const land = newLand(), ride = new Ride(view, land, CARS[0]), { drive } = ride
  ride.put(3000)
  for (let t = 0; t < 4; t += DT) ride.update(DT, { ...none, gas: 1, steer: 1 })
  ride.put()
  const { s, u, at } = road.near(drive.x, drive.z, land.s)
  expect(Math.abs(s - 3000)).toBeLessThan(80)
  expect(Math.abs(u)).toBeLessThan(0.01)
  expect(Math.sin(drive.heading) * at.dx + Math.cos(drive.heading) * at.dz).toBeCloseTo(1)
  expect(drive.ahead).toBe(0)
})

it('looks round, stays out of houses, and goes back behind the car, sooner at speed', () => {
  const land = newLand(), ride = new Ride(view, land, CARS[0]), { drive } = ride, eye = view.camera.position
  /** How far the camera is from straight behind, in radians. */
  const round = () => { const a = Math.atan2(drive.x - eye.x, drive.z - eye.z) - drive.heading; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) }
  const after = (speed: number) => {
    ride.put(8000)
    ride.held = true
    ride.look(1.5, 0.3)
    ride.update(DT, none)
    const turned = round()
    for (let t = 0; t < 1; t += DT) ride.update(DT, none)
    expect(round()).toBeCloseTo(turned, 1)
    ride.held = false
    for (let t = 0; t < 0.5; t += DT) { drive.ahead = speed; ride.update(DT, none) }
    return round() / turned
  }
  const still = after(0), fast = after(20)
  expect(still).toBeLessThan(0.85)
  expect(fast).toBeLessThan(still - 0.2)
  let pulled = 0
  for (let s = 1800; s < 3700; s += 20) for (const side of [-1.5, 1.5]) {
    ride.put(s)
    ride.held = true
    ride.look(side, 0)
    ride.update(DT, none)
    expect(land.sight(drive.x, drive.z, eye.x, eye.z), `at ${s} m`).toBe(1)
    expect(eye.y - land.height(eye.x, eye.z)).toBeGreaterThan(0.69)
    if (Math.hypot(eye.x - drive.x, eye.z - drive.z) < 7) pulled++
    ride.held = false
  }
  expect(pulled).toBeGreaterThan(10)
})

it('puts a car that is far from the track back on it, but not when driving freely', async () => {
  const far = (ride: Ride, off: number) => { const { x, z } = road.beside(3000, off); ride.put(3000); ride.drive.put(x, z, 0); ride.update(DT, none); return Math.hypot(ride.drive.x - road.at(3000).x, ride.drive.z - road.at(3000).z) }
  const ride = new Ride(view, newLand(), CARS[0])
  expect(far(ride, 200)).toBeGreaterThan(150)
  expect(far(ride, 600)).toBeLessThan(5)
  expect(far(new Ride(view, (await load()).land(), CARS[0]), 600)).toBeGreaterThan(500)
})

it('jumps to the road nearest to any place on the map', async () => {
  const { map, land } = await load(), ride = new Ride(view, land(), CARS[0])
  for (const [name, x, z] of [...index.places, ['off the map', 9000, 9000] as const]) {
    ride.jump(x, z)
    const least = Math.min(...map.ways.flatMap(({ road }) => Array.from({ length: Math.ceil(road.length / 10) }, (_, i) => { const p = road.at(i * 10); return Math.hypot(p.x - x, p.z - z) })))
    expect(Math.hypot(ride.drive.x - x, ride.drive.z - z), name).toBeLessThan(least + 20)
    ride.update(DT, none)
    expect(map.where.covered(ride.drive.x, ride.drive.z, 0), name).toBe(true)
  }
})

it('the acceleration effect shows while the car speeds up, not while it goes fast', () => {
  let rush = 0
  const ride = new Ride({ ...view, rush: (much: number) => { rush = much } } as unknown as View, newLand(), CARS.find(({ name }) => name === 'Ferrari F40')!), go = (seconds: number, controls: object) => { for (let t = 0; t < seconds; t += DT) ride.update(DT, { ...none, ...controls }) }
  go(1, { gas: 1 })
  expect(rush).toBe(0)
  ride.tune({ ...START, rush: 1 })
  ride.put(3000)
  go(1, { gas: 1 })
  expect(rush).toBeGreaterThan(0.4)
  Object.assign(ride.drive, { ahead: 40, rear: 40, gear: 3 })
  go(1, {})
  expect(ride.drive.ahead).toBeGreaterThan(30)
  expect(rush).toBeLessThan(0.05)
})
