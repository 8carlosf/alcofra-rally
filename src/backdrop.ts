import type { Car } from './car/car'
import type { Choice } from './car/cars'
import type { Time } from './render/looks'
import { View } from './render/view'
import type { Road } from './road'
import type { Index } from './world/map'
import { buildScene, type loadIndex } from './world/world'

type Loaded = Awaited<ReturnType<typeof loadIndex>>
/** Where on each track the picture is taken, in metres from its start. Without a track it is on the first road. */
const SPOTS: Record<string, number> = { alcofra: 3553, espinho: 2718, cambra: 3166, carvalhal: 200 }
const OPEN = 4650
/** The camera is this far behind the car and above the road. The car shows under the cards of the menu. */
const BEHIND = 8.5, ABOVE = 3
/** The picture needs the map this far round a point this far ahead of the car. */
const ROUND = 350, AHEAD = 200

/** The squares of the map that show from a place on a road. */
export function near({ squares, square }: Pick<Index, 'squares' | 'square'>, road: Road, s: number) {
  const { x, z, dx, dz } = road.at(s), out = (at: number, from: number) => Math.max(from * square - at, at - (from + 1) * square, 0)
  return squares.flatMap((name, i) => { const [a, b] = name.split('_').map(Number); return Math.hypot(out(x + dx * AHEAD, a), out(z + dz * AHEAD, b)) < ROUND ? [i] : [] })
}

/** The still picture behind the menu: the picked car on a small piece of the picked track. It is drawn once for each change. */
export class Backdrop {
  private view: View
  private car?: Car
  private choice?: Choice
  private shown = ''
  private latest = 0
  constructor(canvas: HTMLCanvasElement, private loaded: Loaded) { this.view = new View(canvas) }

  /** Returns whether it was drawn, and not overtaken by a later change. */
  async show(track: Index['tracks'][number] | undefined, choice: Choice, time: Time, s = track ? SPOTS[track.id] ?? track.length / 2 : OPEN) {
    const { view, loaded } = this, mine = ++this.latest, road = loaded.roads[track?.road ?? 0], place = `${track?.id} ${s}`
    if (place !== this.shown) {
      const next = await buildScene(view, loaded, near(loaded.index, road, s))
      if (mine !== this.latest) return false
      view.show(next)
      this.shown = place
    }
    if (choice !== this.choice) {
      if (this.car) view.scene.remove(this.car.group)
      this.car = choice.build(view.material.bind(view))
      this.choice = choice
      this.car.group.rotation.order = 'YXZ'
      view.scene.add(this.car.group)
    }
    const car = this.car!, { x, y, z, dx, dz, grade, bank } = road.at(s), lights = time !== 'day'
    car.group.position.set(x, y, z)
    car.group.rotation.set(-Math.atan(grade), Math.atan2(dx, dz), Math.atan(bank))
    car.update(0, { speed: 0, steer: 0, ahead: 0, left: 0, gas: 0, brake: false, lights })
    view.headlights = lights ? car : undefined
    view.camera.position.set(x - dx * BEHIND, y - grade * BEHIND + ABOVE, z - dz * BEHIND)
    view.camera.lookAt(x + dx * 50, view.camera.position.y + grade * 25, z + dz * 50)
    view.zoom(55)
    view.time(time)
    this.draw()
    return true
  }

  /** Draws it again, for a new size of the window. */
  draw() { if (this.shown) this.view.frame(0) }

  dispose() { this.latest++; this.view.dispose() }
}
