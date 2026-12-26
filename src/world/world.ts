import * as THREE from 'three'
import type { View } from '../render/view'
import { Ground } from './ground'
import { Horizon } from './horizon'
import { Land } from './land'
import { type Index, readMap, readRoads } from './map'
import { Plants } from './plants'
import { buildSideRoads, buildTarmac } from './tarmac'
import { buildThings } from './things'

const get = async (name: string) => {
  const response = await fetch(`./data/${name}`)
  if (!response.ok) throw new Error(`${name}: ${response.status}`)
  return response.arrayBuffer()
}

/** The list of roads and tracks. */
export async function loadIndex() {
  const [list, lines] = await Promise.all(['world.json', 'roads.bin'].map(get)), index = JSON.parse(new TextDecoder().decode(list)) as Index
  return { index, roads: readRoads(index, lines) }
}

/** Loads some squares of the map and builds what is seen there. */
export async function buildScene(view: View, { index, roads }: Awaited<ReturnType<typeof loadIndex>>, squares: number[]) {
  const map = await readMap(index, roads, squares, get), material = view.material.bind(view), horizon = new Horizon(), scene = new THREE.Group()
  // Building takes seconds, so the page gets a turn between the parts.
  const breathe = () => new Promise(done => setTimeout(done))
  await breathe()
  scene.add(buildTarmac(map, material('road'), material('verge')), buildSideRoads(map.squares, map.where, material('road'), material('earth'), material('water')))
  await breathe()
  scene.add(buildThings(map, material))
  await breathe()
  const ground = new Ground(map.tiles, map.heights, map.kinds, horizon, material('ground'), view.shadowOf.GROUND)
  await breathe()
  return { map, scene, ground, plants: new Plants(map.plants, horizon, role => view.material(role, true), view.shadowOf.PLANT) }
}

/** Loads what one track needs and builds it, or everything for driving freely. */
export async function buildWorld(view: View, loaded: Awaited<ReturnType<typeof loadIndex>>, choice?: Index['tracks'][number]) {
  const built = await buildScene(view, loaded, choice?.squares ?? loaded.index.squares.map((_, i) => i)), { map } = built, route = choice && loaded.roads[choice.road]
  return { ...built, choice, route, land: new Land(map, route) }
}
export type World = Awaited<ReturnType<typeof buildWorld>>
