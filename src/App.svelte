<script lang="ts">
  import { onMount } from 'svelte'
  import { CARS } from './car/cars'
  import { photos } from './car/photo'
  import { STYLES } from './car/drive'
  import { Ride } from './car/ride'
  import { Sound } from './car/sound'
  import Controls from './Controls.svelte'
  import Dash from './Dash.svelte'
  import Menu from './Menu.svelte'
  import { BUTTONS, readPad } from './pad'
  import { TIMES, type Time } from './render/looks'
  import { View } from './render/view'
  import Track from './Track.svelte'
  import type { Road } from './road'
  import { BAKED, CAMERAS, readTune, type Setting, SLIDERS, START, type Tune, writeTune } from './tune'
  import { buildWorld, loadIndex, type World } from './world/world'

  const EYE = 1.25
  let canvas: HTMLCanvasElement
  let view: View
  /** Every road and track, and the world built for the one that was picked. After the last track comes driving freely. */
  let index = $state.raw<Awaited<ReturnType<typeof loadIndex>>>(), world = $state.raw<World>()
  let track = $state(0), ready = $state(-1), loading = $state(false)
  /** What the camera travels by itself: the track, or else the first road. */
  const road = $derived(world && (world.route ?? world.map.ways[0].road))
  let mode = $state<'menu' | 'drive' | 'watch'>('menu')
  let time = $state<Time>('day')
  const times = Object.keys(TIMES) as Time[]
  let car = $state(0), pictures = $state.raw<string[]>([])
  let ride = $state.raw<Ride>(), driven = $state(0), sound: Sound | undefined, muted = $state(false)
  /** The hidden menu for trying things out, opened with the ` key. */
  let dev = $state(false)
  /** Everything the sliders there set. It is kept for the next time. */
  let tune = $state.raw(START)
  try { tune = readTune(localStorage.getItem('tune')) } catch { /* the browser keeps nothing for this page */ }
  const styles = Object.values(STYLES), cameras = Object.values(CAMERAS)
  /** Which of these the sliders are set to, or -1 once one of them was moved. */
  const chosen = (of: Partial<Tune>[]) => of.findIndex(one => Object.entries(one).every(([key, value]) => tune[key as Setting] === value))
  /** The list of controls is open, and the drive waits. */
  let help = $state(false)
  let dash = $state.raw({ kmh: 0, revs: 0, gear: 1, s: 0, done: false, name: '', x: 0, z: 0, heading: 0 }), rate = $state(0)
  let failed = $state(false)
  let playing = $state(true)
  let speed = $state(50)
  let s = $state(0)
  /** Where the user looks, turned away from straight ahead. */
  let turn = $state(0), tilt = $state(0)
  const here = $derived(road?.at(s))
  /** Where along the road the car is, or the camera when it travels alone. */
  const spot = $derived(mode === 'drive' ? dash.s : s)
  const looking = $derived(Math.abs(turn) + Math.abs(tilt) > 0.01)

  function place(view: View, way: Road) {
    const at = way.at(s), ahead = way.at(Math.min(s + 9, way.length)), behind = way.at(Math.max(s - 1, 0))
    const heading = Math.atan2(ahead.x - behind.x, ahead.z - behind.z), climb = Math.atan2(ahead.y - behind.y, Math.hypot(ahead.x - behind.x, ahead.z - behind.z))
    view.camera.position.set(at.x, at.y + EYE, at.z)
    view.zoom(62)
    view.tilt(tune.tilt)
    view.camera.rotation.set(climb - 0.03 + tilt, heading + Math.PI + turn, 0, 'YXZ')
  }

  onMount(() => {
    let id = 0
    const start = async () => {
      pictures = photos(CARS)
      view = new View(canvas)
      index = await loadIndex()
      if (import.meta.env.DEV) Object.assign(window, { rally: { view, go: (to: number) => { s = to; playing = false }, get road() { return road }, get world() { return world }, get ride() { return ride } } })
      let last = performance.now(), frames = 0, since = last
      id = requestAnimationFrame(function tick(now) {
        const dt = (now - last) / 1000
        last = now
        press()
        if (++frames && now - since > 500) { rate = Math.round(frames * 1000 / (now - since)); frames = 0; since = now }
        if (mode === 'drive' && ride) { if (!help) drive(ride, Math.min(dt, 0.05)) }
        else if (mode === 'watch') {
          const way = road!
          if (playing) s = Math.min(s + speed / 3.6 * Math.min(dt, 0.1), way.length)
          if (s >= way.length) playing = false
          place(view, way)
        }
        // The menu has a still picture behind it, so nothing is drawn there.
        if (mode !== 'menu') view.frame(dt)
        id = requestAnimationFrame(tick)
      })
    }
    start().catch(fail)
    return () => { cancelAnimationFrame(id); sound?.close(); view?.dispose() }
  })

  const fail = (error: unknown) => { console.error(error); failed = true }
  /** Loads the world for the track that is picked, unless it is there already, and then goes on. */
  async function open(then: () => void) {
    if (loading || !index) return
    loading = true
    try {
      if (ready !== track) await pick()
      then()
    } catch (error) { fail(error) }
    loading = false
  }
  async function pick() {
    const next = await buildWorld(view, index!, index!.index.tracks[track])
    ride?.remove(); sound?.close()
    ride = sound = undefined
    view.show(next)
    world = next
    ready = track
    s = 0
  }
  function choose(to: number) { if (!loading) track = to }

  /** Sets the time of day. The car has its lights on when it is dark, until L is pressed. */
  function setTime(to: Time) {
    time = to
    view.time(to)
    if (ride) ride.lights = to !== 'day'
  }

  const keys = new Set<string>()
  const on = (name: string) => Number(keys.has(name))
  /** Letters are kept small, or one let go after Shift would stay pressed. */
  const named = (e: KeyboardEvent) => e.key.length === 1 ? e.key.toLowerCase() : e.key
  /** The right stick is turning the camera. */
  let looks = false
  let pressed: boolean[] = []
  const gamepad = () => navigator.getGamepads().find(pad => pad?.connected && pad.mapping === 'standard')
  /** Passes on what is newly pressed on a gamepad as the key that does the same. */
  function press() {
    const now = gamepad()?.buttons.map(b => b.pressed) ?? [], does = BUTTONS[help ? 'help' : mode]
    const fresh = now.flatMap((down, i) => down && !pressed[i] && does[i] ? [does[i]] : [])
    pressed = now
    for (const key of fresh) for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key, cancelable: true }))
  }
  function drive(ride: Ride, dt: number) {
    dt *= tune.pace
    const pad = gamepad(), stick = pad && readPad(pad)
    if (stick?.look.some(Boolean)) { ride.held = looks = true; ride.look(-3 * dt * stick.look[0], 2 * dt * stick.look[1]) }
    else if (looks) ride.held = looks = false
    ride.update(dt, {
      gas: Math.max(on('ArrowUp'), stick?.gas ?? 0), brake: Math.max(on('ArrowDown'), stick?.brake ?? 0),
      steer: Math.min(Math.max(on('ArrowLeft') - on('ArrowRight') + (stick?.steer ?? 0), -1), 1),
      handbrake: keys.has(' ') || !!stick?.handbrake, clutch: keys.has('c') || !!stick?.clutch,
      // Not in the help: it is there to be found.
      nitro: keys.has('n') || !!stick?.nitro,
    })
    sound?.update(dt, ride.revs, ride.moves, ride.drive)
    dash = { kmh: Math.round(Math.abs(ride.drive.ahead) * 3.6), revs: ride.revs, gear: ride.drive.ahead < -0.1 ? 0 : ride.drive.gear + 1, s: ride.land.s, done: ride.done, name: ride.land.way.name, x: ride.drive.x, z: ride.drive.z, heading: ride.drive.heading }
  }
  /** Moves between the menu, driving and watching. The car waits, silent and out of sight, while it is not being driven. */
  function go(to: typeof mode) {
    release()
    mode = to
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
    world!.land.s = 0
    board()
    go('drive')
  }
  /** Puts the driver in the car that is picked. */
  function board() {
    ride?.remove()
    // Or the message at the end of the last drive would still show, and driving freely has no end to name.
    dash = { ...dash, done: false }
    ride = new Ride(view, world!.land, CARS[car])
    driven = car
    ride.lights = time !== 'day'
    ride.tune(tune)
    hear()
  }
  function hear() {
    sound?.close()
    sound = new Sound(CARS[driven], tune)
    sound.mute(muted)
  }
  /** Changes some settings, at once. */
  function set(some: Partial<Tune>) {
    tune = { ...tune, ...some }
    ride?.tune(tune); sound?.tune(tune)
    try { localStorage.setItem('tune', writeTune(tune)) } catch { /* the same */ }
  }
  /** Makes the engine anew, for what is part of its sound. That takes a moment, so not while a slider moves. */
  function rebuild() {
    if (!sound) return
    hear()
    sound.pause(mode !== 'drive' || help)
  }
  /** Picks a car. While driving it takes the place of the other one, standing still. */
  function swap(to: number) {
    car = to
    if (mode !== 'drive') return
    const { land, lights, drive: { x, z, heading } } = ride!, { s, on } = land
    board()
    land.on = on
    ride!.put(s)
    ride!.drive.put(x, z, heading)
    ride!.lights = lights
    sound!.pause(help)
  }
  function watch() {
    if (ride && world!.route) s = ride.land.s
    go('watch')
  }

  /** Jumps along the road: with the car while driving, else with the camera alone. */
  function jump(to: number) {
    if (mode !== 'drive') { s = to; return }
    ride!.put(to)
    dash = { ...dash, s: ride!.land.s, done: false }
  }

  /** A button is held down to look round. */
  let turning = false
  function grab(e: PointerEvent) {
    // While driving the right button turns the camera. For watching, any button does.
    if (!e.isPrimary || mode === 'menu' || (mode === 'drive' && e.button !== 2)) return
    turning = true
    canvas.setPointerCapture(e.pointerId)
    if (mode !== 'drive') return
    ride!.held = true
    // Holds the mouse in place, or it would stop at the edge of the screen before a full turn. Where that is refused, dragging still works.
    Promise.resolve(canvas.requestPointerLock()).then(() => { if (!turning) release() }).catch(() => {})
  }
  function release() {
    turning = false
    if (ride) ride.held = false
    if (document.pointerLockElement) document.exitPointerLock()
  }
  function look(e: PointerEvent) {
    if (!e.isPrimary || !turning) return
    const x = e.movementX * 0.0035, y = e.movementY * 0.0035
    if (mode === 'drive') ride!.look(-1.5 * x, y)
    else { turn += x; tilt = Math.min(Math.max(tilt + y, -1.2), 1.2) }
  }
  /** A drive started from a gamepad is silent until a key or click, as browsers do not count the pad. */
  const unlock = () => { if (mode === 'drive' && !help) sound?.pause(false) }
  function toggle() {
    if (road && s >= road.length) s = 0
    playing = !playing
  }
  const ahead = () => { turn = tilt = 0 }
  function key(e: KeyboardEvent) {
    // By place as well, as on many keyboards ` only makes accents.
    if (e.key === '`' || e.code === 'Backquote') { dev = !dev; e.preventDefault(); return }
    if (e.key === '?' || (help && e.key === 'Escape')) { showHelp(!help); e.preventDefault(); e.stopImmediatePropagation(); return }
    // Held down, it closes only one thing.
    if (e.key === 'Escape' && (dev || e.repeat)) { dev = false; e.preventDefault(); e.stopImmediatePropagation(); return }
    if (named(e) === 'f' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (!e.repeat) (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(console.error)
      e.preventDefault(); return
    }
    // Enter and Tab still reach its button, nothing else gets through.
    if (help) { e.stopImmediatePropagation(); return }
    // The menu has keys of its own.
    if (mode === 'menu') return
    if (e.key === 'Escape') { go('menu'); e.stopImmediatePropagation(); return }
    if (mode === 'drive') {
      const letter = named(e)
      keys.add(letter)
      unlock()
      if (e.repeat) { /* held down */ }
      else if (letter === 'l') ride!.lights = !ride!.lights
      else if (letter === 'r') ride!.put()
      else if (letter === 'e' || letter === 'q') ride!.drive.shift(letter === 'e' ? 1 : -1)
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

<svelte:window onkeydown={key} onkeyup={e => keys.delete(named(e))} onpointerdown={unlock} onblur={() => { keys.clear(); release() }} onpointerup={release} onpointercancel={release} oncontextmenu={e => e.preventDefault()} />
<!-- A hidden tab stops drawing, so it must stop sounding too. -->
<svelte:document onvisibilitychange={() => mode === 'drive' && sound?.pause(document.hidden || help)} />

<canvas bind:this={canvas} class="fixed inset-0 h-full w-full touch-none {mode === 'watch' ? 'cursor-grab active:cursor-grabbing' : ''}" aria-label="View from the road. Drag to look around."
  onpointerdown={grab} onpointermove={look}></canvas>

{#if failed}
  <p class="fixed inset-0 grid place-items-center p-8 text-center text-xl">The road could not be loaded. This demo needs WebGL 2 and its data files.</p>
{:else if mode === 'menu'}
  <Menu bind:car {time} {setTime} {pictures} loaded={index} {track} {choose} {loading} going={!!ride && !dash.done && driven === car && ready === track} start={() => open(start)} resume={() => go('drive')} />
{:else if mode === 'drive'}
  <Dash {...dash} route={world!.route} ways={world!.map.ways} engine={CARS[driven].specs.engine} />
  {#if dash.done}<p class="card fixed inset-x-0 top-1/4 mx-auto w-fit px-6 py-3 text-center text-2xl font-bold" role="status">You reached {world!.choice!.to}<span class="block text-base font-normal">R drives it again. Esc goes to the menu.</span></p>{/if}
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
  </footer>
{/if}
{#if mode !== 'menu'}<p class="pointer-events-none fixed top-[max(8px,env(safe-area-inset-top))] right-(--right) rounded bg-ink/60 px-1.5 text-xs text-white tabular-nums">{rate} fps</p>{/if}
{#if help}<Controls close={() => showHelp(false)} />{/if}
{#if dev}
  <section class="card fixed top-3 left-(--left) z-10 mr-(--right) max-h-[calc(100%-24px)] max-w-2xl overflow-y-auto px-3 py-2 text-sm" aria-label="Dev menu">
    <h2 class="font-bold">Dev</h2>
    {#snippet row(label: string, names: string[], picked: number, pick: (i: number) => void)}
      <div class="mt-1 flex flex-wrap items-center gap-2" role="group" aria-label={label}>
        <span class="w-14">{label}</span>
        {#each names as name, i (name)}
          <!-- Lets go of the button, or the driving keys would press it. -->
          <button class="button px-3 py-1 capitalize {picked === i ? 'bg-teal text-white' : ''}" aria-pressed={picked === i} onclick={e => { pick(i); e.currentTarget.blur() }}>{name}</button>
        {/each}
      </div>
    {/snippet}
    {@render row('Camera', Object.keys(CAMERAS), chosen(cameras), i => set(cameras[i]))}
    {@render row('Time', times, times.indexOf(time), i => setTime(times[i]))}
    {@render row('Car', CARS.map(c => c.name), car, swap)}
    {@render row('Feel', Object.keys(STYLES), chosen(styles), i => set(styles[i]))}
    {#if index && mode === 'drive' && !world!.route}
      <details class="mt-1" name="sliders">
        <summary class="w-fit cursor-pointer font-semibold">Jump to a place</summary>
        {@render row('Place', index.index.places.map(([name]) => name), -1, i => { const [, x, z] = index!.index.places[i]; ride!.jump(x, z) })}
        <p class="mt-1">Or click on the map, to go to the nearest road.</p>
        <div class="mt-1 flex h-80 gap-4"><Track index={index.index} roads={index.roads} go={(x, z) => ride!.jump(x, z)} /></div>
      </details>
    {/if}
    {#each Object.entries(SLIDERS) as [group, sliders] (group)}
      <!-- The shared name keeps only one open, so that the road stays in view. -->
      <details class="mt-1" name="sliders">
        <summary class="w-fit cursor-pointer font-semibold">{group}</summary>
        <div class="grid gap-x-6 sm:grid-cols-2">
          {#each Object.entries(sliders) as [key, [name, start, least, most]] (key)}
            <label class="flex items-center gap-2 {tune[key as Setting] === start ? '' : 'font-semibold'}"><span class="w-32">{name}</span>
              <input class="w-28 accent-teal" type="range" min={least} max={most} step="0.01" value={tune[key as Setting]} oninput={e => set({ [key]: e.currentTarget.valueAsNumber })} onchange={e => { if (BAKED.includes(key as Setting)) rebuild(); e.currentTarget.blur() }} /><span class="w-9 text-right tabular-nums">{tune[key as Setting].toFixed(2)}</span></label>
          {/each}
        </div>
      </details>
    {/each}
    <div class="mt-2 flex flex-wrap gap-2">
      <button class="button px-3 py-1" onclick={e => { set(START); rebuild(); e.currentTarget.blur() }}>Reset all sliders</button>
      <button class="button px-3 py-1" onclick={e => { navigator.clipboard.writeText(writeTune(tune)).catch(console.error); e.currentTarget.blur() }}>Copy what I changed</button>
    </div>
    {#if mode !== 'watch'}<button class="button mt-2 px-3 py-1" onclick={() => open(watch)} disabled={loading || !index}>Watch the road</button>{/if}
    {#if road && (mode !== 'drive' || world!.route)}
      <label class="mt-2 flex items-center gap-2">Place <input class="w-80 max-w-[50vw] accent-red" type="range" min="0" max={road.length} step="1" value={spot} oninput={e => jump(e.currentTarget.valueAsNumber)} /><span class="w-16 text-right whitespace-nowrap tabular-nums">{(spot / 1000).toFixed(2)} km</span></label>
    {/if}
  </section>
{/if}
