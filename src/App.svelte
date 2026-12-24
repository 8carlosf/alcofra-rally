<script lang="ts">
  import { onMount } from 'svelte'
  import { View } from './render/view'
  import type { Road } from './road'
  import { buildWorld } from './world/world'

  const EYE = 1.25
  let canvas: HTMLCanvasElement
  let road = $state.raw<Road>()
  let failed = $state(false)
  let playing = $state(true)
  let speed = $state(50)
  let s = $state(0)
  /** Where the user looks, turned away from straight ahead. */
  let turn = $state(0), tilt = $state(0)
  const here = $derived(road?.at(s))
  const looking = $derived(Math.abs(turn) + Math.abs(tilt) > 0.01)

  function place(view: View, way: Road) {
    const at = way.at(s), ahead = way.at(Math.min(s + 9, way.length)), behind = way.at(Math.max(s - 1, 0))
    const heading = Math.atan2(ahead.x - behind.x, ahead.z - behind.z), climb = Math.atan2(ahead.y - behind.y, Math.hypot(ahead.x - behind.x, ahead.z - behind.z))
    view.camera.position.set(at.x, at.y + EYE, at.z)
    view.camera.rotation.set(climb - 0.03 + tilt, heading + Math.PI + turn, 0, 'YXZ')
  }

  onMount(() => {
    let view: View, id = 0
    const start = async () => {
      view = new View(canvas)
      const world = await buildWorld(view), way = road = world.road
      if (import.meta.env.DEV) Object.assign(window, { rally: { view, road: way, update: world.update, go: (to: number) => { s = to; playing = false } } })
      let last = performance.now()
      id = requestAnimationFrame(function tick(now) {
        const dt = (now - last) / 1000
        last = now
        if (playing) s = Math.min(s + speed / 3.6 * Math.min(dt, 0.1), way.length)
        if (s >= way.length) playing = false
        place(view, way)
        world.update(view.camera.position)
        view.frame(dt)
        id = requestAnimationFrame(tick)
      })
    }
    start().catch(error => { console.error(error); failed = true })
    return () => { cancelAnimationFrame(id); view?.dispose() }
  })

  let from = [0, 0]
  function grab(e: PointerEvent) {
    if (!e.isPrimary) return
    canvas.setPointerCapture(e.pointerId)
    from = [e.clientX, e.clientY]
  }
  function look(e: PointerEvent) {
    if (!e.isPrimary || !canvas.hasPointerCapture(e.pointerId)) return
    turn += (e.clientX - from[0]) * 0.0035
    tilt = Math.min(Math.max(tilt + (e.clientY - from[1]) * 0.0035, -1.2), 1.2)
    from = [e.clientX, e.clientY]
  }
  function toggle() {
    if (road && s >= road.length) s = 0
    playing = !playing
  }
  const ahead = () => { turn = tilt = 0 }
  function key(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return
    if (e.key === ' ') toggle()
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') s = Math.min(Math.max(s + (e.key === 'ArrowLeft' ? -50 : 50), 0), road?.length ?? 0)
    else return
    e.preventDefault()
  }
</script>

<svelte:window onkeydown={key} />

<canvas bind:this={canvas} class="fixed inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing" aria-label="View from the road. Drag to look around."
  onpointerdown={grab} onpointermove={look}></canvas>

{#if failed}
  <p class="fixed inset-0 grid place-items-center p-8 text-center text-xl">The road could not be loaded. This demo needs WebGL 2 and its data files.</p>
{:else if !here}
  <p class="fixed inset-0 grid place-items-center text-xl" aria-live="polite">Loading the road</p>
{:else}
  <footer class="card pointer-events-auto fixed right-(--right) bottom-(--bottom) left-(--left) mx-auto grid max-w-2xl gap-1 px-4 py-2">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
      <button class="button bg-red w-20 py-1 font-semibold text-white" onclick={toggle}>{playing ? 'Pause' : 'Drive'}</button>
      <label class="flex items-center gap-2">Speed <input class="w-28 accent-teal" type="range" min="10" max="150" step="5" bind:value={speed} /><span class="w-18 whitespace-nowrap tabular-nums">{speed} km/h</span></label>
      {#if looking}<button class="button px-3 py-1" onclick={ahead}>Look ahead</button>{/if}
      <span class="ml-auto tabular-nums">{(s / 1000).toFixed(2)} km, {here.y.toFixed(0)} m up, {(here.grade * 100).toFixed(0)}%</span>
    </div>
    <input class="w-full accent-red" type="range" min="0" max={road!.length} step="1" bind:value={s} aria-label="Place along the road" />
    <p class="text-xs text-ink/70">Road © <a class="underline" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors. Aerial photos, land cover and contours: DGT, CC BY 4.0. Heights: contains modified Copernicus data.</p>
  </footer>
{/if}
