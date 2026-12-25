<script lang="ts">
  import { Backdrop } from './backdrop'
  import { CARS } from './car/cars'
  import { TIMES, type Time } from './render/looks'
  import Track from './Track.svelte'
  import type { loadIndex } from './world/world'

  let { car = $bindable(), time, setTime, pictures, loaded, track, choose, loading, going, start, resume }: {
    car: number; time: Time; setTime: (time: Time) => void; pictures: string[]; /** Every road and track. */ loaded?: Awaited<ReturnType<typeof loadIndex>>
    /** The one that is picked. After the last comes driving freely. */
    track: number; choose: (track: number) => void; loading: boolean
    /** A drive is waiting to be carried on. */
    going: boolean; start: () => void; resume: () => void
  } = $props()
  const index = $derived(loaded?.index), roads = $derived(loaded?.roads)
  const chosen = $derived(CARS[car])
  const shown = CARS.filter(c => !c.dev)
  // The dev menu may have picked one that is not shown here, so it steps past those from any car.
  const turn = (by: number) => { do car = (car + by + CARS.length) % CARS.length; while (CARS[car].dev) }
  const count = $derived((index?.tracks.length ?? 0) + 1), picked = $derived(index?.tracks[track])
  const next = (by: number) => { if (index) choose((track + by + count) % count) }
  const times = Object.keys(TIMES) as Time[]

  let canvas: HTMLCanvasElement, backdrop = $state.raw<Backdrop>(), drawn = $state(false)
  $effect(() => {
    if (!loaded) return
    const made = backdrop = new Backdrop(canvas, loaded), size = new ResizeObserver(() => made.draw())
    size.observe(canvas)
    return () => { size.disconnect(); made.dispose() }
  })
  $effect(() => {
    const show = [picked, chosen, time] as const, on = backdrop
    // Waits a moment, so that going quickly through the tracks does not load each one. The menu works without the picture.
    const wait = setTimeout(() => on?.show(...show).then(done => { drawn ||= done }).catch(console.error), 120)
    return () => clearTimeout(wait)
  })
  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowLeft') turn(-1)
    else if (e.key === 'ArrowRight') turn(1)
    else if (e.key === 'ArrowUp') next(-1)
    else if (e.key === 'ArrowDown') next(1)
    else if (e.key.toLowerCase() === 't' && !e.metaKey && !e.ctrlKey) setTime(times[(times.indexOf(time) + 1) % times.length])
    else if (e.key === 'Escape' && going) resume()
    // On a button, Enter already presses it.
    else if (e.key === 'Enter' && !loading && !(e.target instanceof HTMLButtonElement)) (going ? resume : start)()
    else return
    e.preventDefault()
  }
</script>

<svelte:window onkeydown={key} />

<canvas bind:this={canvas} class="fixed inset-0 h-full w-full transition-opacity duration-500 {drawn ? '' : 'opacity-0'}" aria-hidden="true"></canvas>
<main class="fixed inset-0 flex flex-col overflow-y-auto bg-ink/10 p-4 pb-1 sm:p-6 sm:pb-1">
  <div class="mx-auto flex w-full max-w-5xl flex-1 shrink-0 flex-col justify-center gap-5">
    <h1 class="title text-6xl sm:text-7xl">Alcofra Rally</h1>
    <div class="grid gap-5 md:grid-cols-2">
      <section class="card flex flex-col p-4" aria-label="Car">
        <header class="flex items-center gap-2">
          <div class="mr-auto"><h2 class="text-2xl leading-tight font-bold">{chosen.name}</h2><p class="text-sm text-ink/70">{chosen.model}. {chosen.about}</p></div>
          <button class="button size-10 text-xl" onclick={() => turn(-1)} aria-label="Previous car">‹</button>
          <span class="w-9 text-center text-sm whitespace-nowrap tabular-nums" aria-live="polite">{shown.indexOf(chosen) + 1 || '–'} / {shown.length}</span>
          <button class="button size-10 text-xl" onclick={() => turn(1)} aria-label="Next car">›</button>
        </header>
        <div class="my-3 grid aspect-[52/33] place-items-center overflow-hidden rounded-lg border-2 border-ink bg-[#b4e0ea]">
          {#if pictures[car]}<img class="h-full w-full object-cover" src={pictures[car]} alt="{chosen.name} from the front corner" />{/if}
        </div>
        <dl class="grid grid-cols-2 gap-x-5 gap-y-1 text-sm">
          {#each Object.entries(chosen.facts) as [name, value]}<div class="flex justify-between gap-2"><dt class="text-ink/70">{name}</dt><dd class="text-right font-semibold">{value}</dd></div>{/each}
        </dl>
      </section>
      <section class="card flex flex-col p-4" aria-label="Track">
        <header class="flex items-center gap-2">
          <div class="mr-auto"><h2 class="text-2xl leading-tight font-bold">{!index ? '' : picked?.name ?? 'Open roads'}</h2><p class="text-sm text-ink/70">{!index ? '' : picked?.about ?? 'Every road round Alcofra and out to Cambra.'}</p></div>
          <button class="button size-10 text-xl" onclick={() => next(-1)} aria-label="Previous track">‹</button>
          <span class="w-9 text-center text-sm whitespace-nowrap tabular-nums" aria-live="polite">{track + 1} / {count}</span>
          <button class="button size-10 text-xl" onclick={() => next(1)} aria-label="Next track">›</button>
        </header>
        <div class="mt-3 flex h-88 gap-4">
          {#if index && roads}<Track {index} {roads} {picked} />{/if}
        </div>
      </section>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      {#if going}<button class="button bg-red px-9 py-3 text-2xl font-bold text-white" onclick={resume}>Continue</button>{/if}
      <button class="button px-9 py-3 text-2xl font-bold {going ? '' : 'bg-red text-white'}" onclick={start} disabled={loading || !index}>{loading ? 'Loading the road' : going ? 'Start again' : 'Drive'}</button>
      <div class="flex gap-2 sm:ml-auto" role="group" aria-label="Time of day">
        {#each times as name (name)}<button class="button px-4 py-3 text-lg font-semibold capitalize {time === name ? 'bg-teal text-white' : ''}" aria-pressed={time === name} onclick={() => setTime(name)}>{name}</button>{/each}
      </div>
    </div>
  </div>
  <p class="mx-auto mt-3 w-fit rounded bg-ink/60 px-1 text-center text-[9px] text-white">Map © <a class="underline" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors. More buildings: Microsoft, ODbL. Photos, land cover, contours: DGT, CC BY 4.0. Heights: GEDTM30 by OpenLandMap, CC BY 4.0, with modified Copernicus data.</p>
</main>
