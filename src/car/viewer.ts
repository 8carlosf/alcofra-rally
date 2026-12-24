// A page for looking at the cars while they are being made. It is not part of the build.
import * as THREE from 'three'
import { View } from '../render/view'
import { Kit } from '../world/kit'
import { Drive } from './drive'
import { buildMazda, MAZDA_SPECS } from './mazda'
import { buildStarlet, STARLET_SPECS } from './starlet'

const canvas = document.querySelector('canvas')!, view = new View(canvas), ask = new URLSearchParams(location.search)
let turn = Number(ask.get('turn') ?? 200), tilt = Number(ask.get('tilt') ?? 12), far = Number(ask.get('far') ?? 7.5)

const car = (ask.get('car') === 'mazda' ? buildMazda : buildStarlet)(view.material.bind(view)), { group } = car
const floor = new THREE.CircleGeometry(400, 64).rotateX(-Math.PI / 2)
floor.setAttribute('info', new THREE.Float32BufferAttribute(Array.from({ length: floor.attributes.position.count }, () => [1, 0.5]).flat(), 2))
view.scene.add(group, car.trail, new THREE.Mesh(floor, view.material('tarmac')))
view.camera.fov = 32
// Stripes on the ground, to see it move.
const stripes = new Kit()
for (let i = -30; i <= 30; i++) stripes.box('line', [600, 0.01, 0.12], [0, 0.005, i * 10], { id: 0.5 }).box('line', [0.12, 0.01, 600], [i * 10, 0.005, 0], { id: 0.5 })
view.scene.add(stripes.build(view.material.bind(view)))

canvas.onpointerdown = e => canvas.setPointerCapture(e.pointerId)
canvas.onpointermove = e => {
  if (!canvas.hasPointerCapture(e.pointerId)) return
  turn -= e.movementX * 0.4
  tilt = Math.min(Math.max(tilt + e.movementY * 0.3, 1), 89)
}
canvas.onwheel = e => { far = Math.min(Math.max(far * Math.exp(e.deltaY * 0.001), 2), 40) }

let triangles = 0
group.traverse(o => { if (o instanceof THREE.Mesh) triangles += o.geometry.attributes.position.count / 3 })
console.log(`${triangles} triangles`)

const keys = new Set<string>(), drive = new Drive(ask.get('car') === 'mazda' ? MAZDA_SPECS : STARLET_SPECS), speedo = document.querySelector('output')!
let lights = false, behind = 0
onkeydown = e => { if (e.key === 'l' && !e.repeat) lights = !lights; keys.add(e.key); if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault() }
onkeyup = e => keys.delete(e.key)
onblur = () => keys.clear()
if (import.meta.env.DEV) Object.assign(window, { drive, car })

let last = performance.now()
requestAnimationFrame(function tick(now) {
  const dt = Math.min((now - last) / 1000, 0.05), at = group.position
  last = now
  const on = (key: string) => Number(keys.has(key))
  const moves = drive.update(dt, { gas: on('ArrowUp'), brake: on('ArrowDown'), steer: on('ArrowLeft') - on('ArrowRight'), handbrake: keys.has(' ') }, lights)
  at.set(drive.x, 0, drive.z)
  group.rotation.y = drive.heading
  car.update(dt, moves)
  speedo.value = `${Math.round(Math.abs(drive.ahead) * 3.6)} km/h, gear ${drive.gear + 1}`
  // The camera swings round a little late, so slides show.
  behind += (drive.heading - behind) * dt * 4
  view.camera.position.setFromSphericalCoords(far, THREE.MathUtils.degToRad(90 - tilt), THREE.MathUtils.degToRad(turn) + behind).add(at).y += 0.6
  view.camera.lookAt(at.x, 0.6, at.z)
  view.frame(dt)
  requestAnimationFrame(tick)
})
