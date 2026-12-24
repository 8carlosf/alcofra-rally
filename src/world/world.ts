import { Road } from '../road'
import type { View } from '../render/view'
import { buildGround, type Tiles } from './ground'
import { Land } from './land'
import { buildPlants } from './plants'
import { PAINT } from './roadside'
import { buildSideRoads, buildTarmac, type SideRoads } from './tarmac'
import { buildThings, type Things } from './things'

const load = async (name: string) => {
  const response = await fetch(`./data/${name}`)
  if (!response.ok) throw new Error(`${name}: ${response.status}`)
  return response
}

/** Loads the baked data and fills the scene. Returns the road, the data, the land to drive on, and what to call when the camera has moved. */
export async function buildWorld(view: View) {
  const [world, ...files] = await Promise.all([
    load('world.json').then(r => r.json() as Promise<Tiles & Things & SideRoads>), ...['road.bin', 'ground.bin', 'kinds.bin', 'plants.bin'].map(name => load(name).then(r => r.arrayBuffer())),
  ]) as [Tiles & Things & SideRoads, ...ArrayBuffer[]]
  const [samples, heights, kinds, plants] = files, road = new Road(new Float32Array(samples), world.length), material = view.material.bind(view), trees = new Float32Array(plants)
  view.scene.add(
    buildGround(world, new Uint16Array(heights), new Uint8Array(kinds), material('ground')),
    buildTarmac(road, PAINT, world.mouths, material('road'), material('dry')),
    buildSideRoads(world, material('road'), material('earth')),
    buildThings(road, world, material),
  )
  return { road, world, land: new Land(road, world, new Uint16Array(heights), trees), update: buildPlants(trees, view.scene, material) }
}
