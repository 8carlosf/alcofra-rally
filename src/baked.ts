// The baked data read from disk, for the tests.
import { readFileSync } from 'node:fs'
import { Road } from './road'
import type { Tiles } from './world/ground'
import type { SideRoads } from './world/tarmac'
import type { Things } from './world/things'

const file = (name: string) => { const b = readFileSync(`public/data/${name}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
export const world = JSON.parse(readFileSync('public/data/world.json', 'utf8')) as Tiles & Things & SideRoads
export const samples = new Float32Array(file('road.bin')), heights = new Uint16Array(file('ground.bin')), plants = new Float32Array(file('plants.bin'))
export const road = new Road(samples, world.length)
