<script lang="ts">
  import { onMount } from 'svelte'
  import { CARS } from './car/cars'
  import { photos } from './car/photo'
  import { CAMERAS, Ride } from './car/ride'
  import { Sound } from './car/sound'
  import Controls from './Controls.svelte'
  import Dash from './Dash.svelte'
  import Menu from './Menu.svelte'
  import { View } from './render/view'
  import type { Road } from './road'
  import { buildWorld } from './world/world'

  const EYE = 1.25
  let canvas: HTMLCanvasElement
  let view: View
  let world = $state.raw<Awaited<ReturnType<typeof buildWorld>>>()
  const road = $derived(world?.road)
  /** Behind the menu the camera travels the road by itself, as it does for watching. */
  let mode = $state<'menu' | 'drive' | 'watch'>('menu')
  let car = $state(0), pictures = $state.raw<string[]>([])
  let ride = $state.raw<Ride>(), driven = $state(0), sound: Sound | undefined, muted = $state(false)
  /** The hidden menu for trying things out, opened with the ` key. */
  let dev = $state(false), camera = $state(0)
  /** The list of controls is open, and the drive waits. */
  let help = $state(false)
  let dash = $state.raw({ kmh: 0, revs: 0, gear: 1, s: 0, done: false }), rate = $state(0)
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
    view.zoom(62)
    view.camera.rotation.set(climb - 0.03 + tilt, heading + Math.PI + turn, 0, 'YXZ')
  }

  onMount(() => {
    let id = 0
    const start = async () => {
      pictures = photos(CARS)
      view = new View(canvas)
      const { road: way, update } = world = await buildWorld(view)
      if (import.meta.env.DEV) Object.assign(window, { rally: { view, road: way, update, go: (to: number) => { s = to; playing = false }, get ride() { return ride } } })
      let last = performance.now(), frames = 0, since = last
      id = requestAnimationFrame(function tick(now) {
        const dt = (now - last) / 1000
        last = now
        if (++frames && now - since > 500) { rate = Math.round(frames * 1000 / (now - since)); frames = 0; since = now }
        if (mode === 'drive' && ride) { if (!help) drive(ride, Math.min(dt, 0.05)) }
        else {
          if (playing) s = Math.min(s + (mode === 'menu' ? 30 : speed) / 3.6 * Math.min(dt, 0.1), way.length)
          if (s >= way.length) { if (mode === 'menu') s = 0; else playing = false }
          place(view, way)
        }
        update(view.camera.position)
        view.frame(dt)
        id = requestAnimationFrame(tick)
      })
    }
    start().catch(error => { console.error(error); failed = true })
    return () => { cancelAnimationFrame(id); sound?.close(); view?.dispose() }
  })

  const keys = new Set<string>()
  const on = (name: string) => Number(keys.has(name))
  function drive(ride: Ride, dt: number) {
    ride.update(dt, { gas: on('ArrowUp'), brake: on('ArrowDown'), steer: on('ArrowLeft') - on('ArrowRight'), handbrake: keys.has(' ') })
    sound?.update(dt, ride.revs, ride.moves, ride.drive)
    dash = { kmh: Math.round(Math.abs(ride.drive.ahead) * 3.6), revs: ride.revs, gear: ride.drive.ahead < -0.1 ? 0 : ride.drive.gear + 1, s: ride.land.s, done: ride.done }
  }
  /** Moves between the menu, driving and watching. The car waits, silent and out of sight, while it is not being driven. */
  function go(to: typeof mode) {
    mode = to
    if (ride) ride.held = false
    keys.clear()
    ahead()
    playing = true
    ride?.show(to === 'drive')
    sound?.pause(to !== 'drive')
  }
  function showHelp(on: boolean) {
    help = on
    keys.clear()
    if (mode === 'drive') sound?.pause(on)
  }
  function start() {
    ride?.remove(); sound?.close()
    world!.land.s = 0
    ride = new Ride(view, world!.land, CARS[car])
    driven = car
    ride.camera = CAMERAS[camera]
    sound = new Sound(CARS[car].voice)
    sound.mute(muted)
    go('drive')
  }
  function watch() {
    if (ride) s = ride.land.s
    go('watch')
  }

  let from = [0, 0]
  function grab(e: PointerEvent) {
    // While driving the right button turns the camera. For watching, any button does.
    if (!e.isPrimary || mode === 'menu' || (mode === 'drive' && e.button !== 2)) return
    if (mode === 'drive') ride!.held = true
    canvas.setPointerCapture(e.pointerId)
    from = [e.clientX, e.clientY]
  }
  function look(e: PointerEvent) {
    if (!e.isPrimary || !canvas.hasPointerCapture(e.pointerId)) return
    const x = (e.clientX - from[0]) * 0.0035, y = (e.clientY - from[1]) * 0.0035
    if (mode === 'drive') ride!.look(-1.5 * x, y)
    else { turn += x; tilt = Math.min(Math.max(tilt + y, -1.2), 1.2) }
    from = [e.clientX, e.clientY]
  }
  function toggle() {
    if (road && s >= road.length) s = 0
    playing = !playing
  }
  const ahead = () => { turn = tilt = 0 }
  function key(e: KeyboardEvent) {
    // By place as well, as on many keyboards ` only makes accents.
    if (e.key === '`' || e.code === 'Backquote') { dev = !dev; e.preventDefault(); return }
    if (e.key === '?' || (help && e.key === 'Escape')) { showHelp(!help); e.preventDefault(); e.stopImmediatePropagation(); return }
    // Enter and Tab still reach its button, nothing else gets through.
    if (help) { e.stopImmediatePropagation(); return }
    // The menu has keys of its own.
    if (mode === 'menu') return
    if (e.key === 'Escape') { go('menu'); e.stopImmediatePropagation(); return }
    if (mode === 'drive') {
      const letter = e.key.toLowerCase()
      keys.add(e.key)
      if (e.repeat) { /* held down */ }
      else if (letter === 'l') ride!.lights = !ride!.lights
      else if (letter === 'r') ride!.put()
      else if (letter === 'm') sound?.mute(muted = !muted)
      if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault()
      return
    }
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return
    if (e.key === ' ') toggle()
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') s = Math.min(Math.max(s + (e.key === 'ArrowLeft' ? -50 : 50), 0), road?.length ?? 0)
    else return
    e.preventDefault()
  }
</script>

<svelte:window onkeydown={key} onkeyup={e => keys.delete(e.key)} onblur={() => keys.clear()} oncontextmenu={e => e.preventDefault()} />
<!-- A hidden tab stops drawing, so it must stop sounding too. -->
<svelte:document onvisibilitychange={() => mode === 'drive' && sound?.pause(document.hidden || help)} />

<canvas bind:this={canvas} class="fixed inset-0 h-full w-full touch-none {mode === 'watch' ? 'cursor-grab active:cursor-grabbing' : ''}" aria-label="View from the road. Drag to look around."
  onpointerdown={grab} onpointermove={look} onlostpointercapture={() => { if (ride) ride.held = false }}></canvas>

{#if failed}
  <p class="fixed inset-0 grid place-items-center p-8 text-center text-xl">The road could not be loaded. This demo needs WebGL 2 and its data files.</p>
{:else if mode === 'menu'}
  <Menu bind:car {pictures} {road} world={world?.world} going={!!ride && !dash.done && driven === car} {start} resume={() => go('drive')} {watch} />
{:else if mode === 'drive'}
  <Dash {...dash} length={road!.length} />
  {#if dash.done}<p class="card fixed inset-x-0 top-1/4 mx-auto w-fit px-6 py-3 text-center text-2xl font-bold" role="status">You reached Varzielas<span class="block text-base font-normal">R drives it again. Esc goes to the menu.</span></p>{/if}
{:else if here}
  <footer class="card pointer-events-auto fixed right-(--right) bottom-(--bottom) left-(--left) mx-auto grid max-w-2xl gap-1 px-4 py-2">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
      <button class="button bg-red w-20 py-1 font-semibold text-white" onclick={toggle}>{playing ? 'Pause' : 'Play'}</button>
      <label class="flex items-center gap-2">Speed <input class="w-28 accent-teal" type="range" min="10" max="150" step="5" bind:value={speed} /><span class="w-18 whitespace-nowrap tabular-nums">{speed} km/h</span></label>
      <button class="button px-3 py-1" onclick={() => go('menu')}>Menu</button>
      {#if looking}<button class="button px-3 py-1" onclick={ahead}>Look ahead</button>{/if}
      <span class="ml-auto tabular-nums">{(s / 1000).toFixed(2)} km, {here.y.toFixed(0)} m up, {(here.grade * 100).toFixed(0)}%</span>
    </div>
    <input class="w-full accent-red" type="range" min="0" max={road!.length} step="1" bind:value={s} aria-label="Place along the road" />
    <p class="text-xs text-ink/70">Road © <a class="underline" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors. Aerial photos, land cover and contours: DGT, CC BY 4.0. Heights: contains modified Copernicus data.</p>
  </footer>
{/if}
{#if world}<p class="pointer-events-none fixed top-[max(8px,env(safe-area-inset-top))] right-(--right) rounded bg-ink/60 px-1.5 text-xs text-white tabular-nums">{rate} fps</p>{/if}
{#if help}<Controls close={() => showHelp(false)} />{/if}
{#if dev}
  <section class="card fixed top-3 left-(--left) z-10 px-3 py-2 text-sm" aria-label="Dev menu">
    <h2 class="font-bold">Dev</h2>
    <div class="mt-1 flex items-center gap-2">
      Camera
      {#each CAMERAS as { name }, i (name)}
        <!-- Lets go of the button, or the driving keys would press it. -->
        <button class="button px-3 py-1 {camera === i ? 'bg-teal text-white' : ''}" aria-pressed={camera === i} onclick={e => { camera = i; if (ride) ride.camera = CAMERAS[i]; e.currentTarget.blur() }}>{name}</button>
      {/each}
    </div>
  </section>
{/if}
