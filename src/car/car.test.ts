import * as THREE from 'three'
import { expect, it } from 'vitest'
import { ALPINE, buildAlpine } from './alpine'
import { AUDI, buildAudi } from './audi'
import { BMW, buildBmw } from './bmw'
import { buildElCamino, ELCAMINO } from './elcamino'
import { buildF40, F40 } from './f40'
import { buildMazda, MAZDA } from './mazda'
import { buildMcLaren, MCLAREN } from './mclaren'
import { buildMiata, MIATA } from './miata'
import { buildMiura, MIURA } from './miura'
import { buildMustang, MUSTANG } from './mustang'
import { buildPorsche, PORSCHE } from './porsche'
import { buildStarlet, STARLET } from './starlet'

it.each([['Starlet', buildStarlet, STARLET], ['Mazda', buildMazda, MAZDA], ['El Camino', buildElCamino, ELCAMINO], ['Alpine', buildAlpine, ALPINE], ['Porsche', buildPorsche, PORSCHE], ['Miura', buildMiura, MIURA], ['Miata', buildMiata, MIATA],
  ['Mustang', buildMustang, MUSTANG], ['M3', buildBmw, BMW], ['R8', buildAudi, AUDI], ['F40', buildF40, F40], ['McLaren', buildMcLaren, MCLAREN]] as const)('the %s is as big as the real one and stands on its wheels', (_, build, size) => {
  const { group, wheels } = build(() => new THREE.MeshBasicMaterial()), all = new THREE.Box3(), body = new THREE.Box3(), p = new THREE.Vector3()
  group.updateMatrixWorld(true)
  group.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    const at = o.geometry.attributes.position
    for (let i = 0; i < at.count; i++) {
      all.expandByPoint(p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld))
      // The published width leaves out the mirrors, which stand higher than this.
      if (p.y < 0.8) body.expandByPoint(p)
    }
  })
  expect(all.max.z - all.min.z).toBeCloseTo(size.length, 2)
  expect(body.max.x - body.min.x).toBeCloseTo(size.width, 2)
  expect(all.max.y).toBeCloseTo(size.height, 2)
  expect(all.min.y).toBeCloseTo(0, 2)
  const [fl, fr, rl, rr] = wheels.map(w => w.position)
  expect(fl.z - rl.z).toBeCloseTo(size.wheelbase)
  expect(fl.x - fr.x).toBeCloseTo(size.front)
  expect(rl.x - rr.x).toBeCloseTo(size.rear)
})

it('leans on its springs, rolls its wheels, brakes with lights and blows smoke', () => {
  const car = buildStarlet(() => new THREE.MeshBasicMaterial()), still = { speed: 10, steer: 0, ahead: 0, left: 0, gas: 0, brake: false, lights: false }
  const run = (moves: object) => { for (let i = 0; i < 180; i++) car.update(1 / 60, { ...still, ...moves }); car.group.updateMatrixWorld(true) }
  const at = (x: number, y: number, z: number) => car.body.localToWorld(new THREE.Vector3(x, y, z))
  run({ ahead: -8, brake: true })
  expect(at(0, 0.5, 1.8).y).toBeLessThan(at(0, 0.5, -1.8).y - 0.1)
  expect(car.lamps.brake.visible).toBe(true)
  run({ ahead: 5, gas: 1 })
  expect(at(0, 0.5, 1.8).y).toBeGreaterThan(at(0, 0.5, -1.8).y + 0.1)
  expect(car.lamps.brake.visible).toBe(false)
  // In a left bend the body leans to the right, where x is negative.
  run({ left: 8, steer: 0.2 })
  expect(at(-0.7, 0.5, 0).y).toBeLessThan(at(0.7, 0.5, 0).y - 0.05)
  expect(car.wheels.map(w => w.position.y)).toEqual(Array(4).fill(STARLET.wheel))
  // One of them is the tyre marks.
  expect(car.trail.children.filter(p => p.visible).length).toBeGreaterThan(1)
  // Locked rear wheels stop, the front ones keep rolling.
  const before = car.wheels.map(w => w.rotation.x)
  car.update(0.01, { ...still, rear: 0 })
  expect(Math.cos(car.wheels[0].rotation.x - before[0])).toBeCloseTo(Math.cos(0.1 / STARLET.wheel))
  expect(car.wheels[2].rotation.x).toBe(before[2])
})

it.each([['Miura', buildMiura], ['Miata', buildMiata], ['F40', buildF40]] as const)('the lamps of the %s come up with the lights and go down again', (_, build) => {
  const car = build(() => new THREE.MeshBasicMaterial()), { group, lit, turn } = car['folds']!
  const run = (seconds: number, lights: boolean) => { for (let t = 0; t < seconds; t += 0.05) car.update(0.05, { speed: 0, steer: 0, ahead: 0, left: 0, gas: 0, brake: false, lights }); return group.rotation.x / turn }
  expect(run(0.1, false)).toBeCloseTo(0)
  const half = run(0.3, true)
  expect(half).toBeGreaterThan(0.1)
  expect(half).toBeLessThan(0.9)
  expect(run(1, true)).toBeCloseTo(1)
  expect(lit.visible).toBe(true)
  expect(run(1, false)).toBeCloseTo(0)
  expect(lit.visible).toBe(false)
})

it('lights up with a bang and with the nitro, and only then', () => {
  const car = buildStarlet(() => new THREE.MeshBasicMaterial()), moves = { speed: 30, steer: 0, ahead: 0, left: 0, gas: 1, brake: false, lights: false }, { blaze } = car
  const run = (more: object, frames = 1) => { for (let i = 0; i < frames; i++) car.update(1 / 60, { ...moves, ...more }) }
  const parts = car.body.children.length
  run({})
  expect([blaze.r, blaze.b]).toEqual([0, 0])
  run({ bang: 1 })
  expect(blaze.r).toBeGreaterThan(blaze.b)
  run({}, 30)
  expect(blaze.r).toBe(0)
  run({ nitro: 1 }, 10)
  expect(blaze.b).toBeGreaterThan(blaze.r)
  expect(car.body.children.length).toBeGreaterThan(parts)
  run({}, 30)
  expect([blaze.b, car.body.children.length]).toEqual([0, parts])
})
