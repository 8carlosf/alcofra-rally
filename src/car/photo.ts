import * as THREE from 'three'
import { View } from '../render/view'
import type { Choice } from './cars'

/** Takes a picture of each car from the front corner and above, for the menu. */
export function photos(cars: Choice[]) {
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:fixed;left:-2000px;width:520px;height:330px'
  document.body.append(canvas)
  const view = new View(canvas), floor = new THREE.CircleGeometry(2.6, 96).rotateX(-Math.PI / 2)
  floor.setAttribute('info', new THREE.Float32BufferAttribute(Array.from({ length: floor.attributes.position.count }, () => [1, 0.5]).flat(), 2))
  view.scene.add(new THREE.Mesh(floor, view.material('tarmac')))
  // From the side the sun is on. From far off through a long lens nothing gets smaller with distance: 45 degrees round and 35 up.
  view.camera.fov = 13
  view.camera.position.setFromSphericalCoords(19, THREE.MathUtils.degToRad(54.7), THREE.MathUtils.degToRad(-45))
  view.camera.lookAt(0, 0.45, 0)
  const pictures = cars.map(({ build }) => {
    const { group } = build(view.material.bind(view))
    view.scene.add(group)
    view.frame(0)
    view.scene.remove(group)
    return canvas.toDataURL()
  })
  view.dispose()
  canvas.remove()
  return pictures
}
