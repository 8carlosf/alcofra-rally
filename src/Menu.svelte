<script lang="ts">
  import { CARS } from './car/cars'
  import type { Road } from './road'
  import Track from './Track.svelte'
  import type { SideRoads } from './world/tarmac'
  import type { Things } from './world/things'

  let { car = $bindable(), pictures, road, world, going, start, resume, watch }: {
    car: number; pictures: string[]; road?: Road; world?: Things & SideRoads
    /** A drive is waiting to be carried on. */
    going: boolean; start: () => void; resume: () => void; watch: () => void
  } = $props()
  const chosen = $derived(CARS[car])
  const turn = (by: number) => { car = (car + by + CARS.length) % CARS.length }
  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowLeft') turn(-1)
    else if (e.key === 'ArrowRight') turn(1)
    else if (e.key === 'Escape' && going) resume()
    // On a button, Enter already presses it.
    else if (e.key === 'Enter' && road && !(e.target instanceof HTMLButtonElement)) (going ? resume : start)()
    else return
    e.preventDefault()
  }
</script>

<svelte:window onkeydown={key} />

<main class="fixed inset-0 overflow-y-auto bg-ink/25 p-4 sm:p-6">
  <div class="mx-auto flex min-h-full max-w-5xl flex-col justify-center gap-5">
    <h1 class="title text-6xl sm:text-7xl">Alcofra Rally</h1>
    <div class="grid gap-5 md:grid-cols-2">
      <section class="card flex flex-col p-4" aria-label="Car">
        <header class="flex items-center gap-2">
          <div class="mr-auto"><h2 class="text-2xl leading-tight font-bold">{chosen.name}</h2><p class="text-sm text-ink/70">{chosen.model}. {chosen.about}</p></div>
          <button class="button size-10 text-xl" onclick={() => turn(-1)} aria-label="Previous car">‹</button>
          <span class="w-9 text-center text-sm whitespace-nowrap tabular-nums" aria-live="polite">{car + 1} / {CARS.length}</span>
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
        <header><h2 class="text-2xl leading-tight font-bold">Alcofra to Varzielas</h2><p class="text-sm text-ink/70">Mountain road, Portugal. More roads to come.</p></header>
        <div class="mt-3 flex h-88 gap-4">
          {#if road && world}<Track {road} {world} />{/if}
        </div>
      </section>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      {#if going}<button class="button bg-red px-9 py-3 text-2xl font-bold text-white" onclick={resume}>Continue</button>{/if}
      <button class="button px-9 py-3 text-2xl font-bold {going ? '' : 'bg-red text-white'}" onclick={start} disabled={!road}>{!road ? 'Loading the road' : going ? 'Start again' : 'Drive'}</button>
      <button class="button px-5 py-3 text-lg font-semibold" onclick={watch} disabled={!road}>Watch the road</button>
    </div>
    <p class="card w-fit px-3 py-1 text-xs">Road © <a class="underline" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors. Aerial photos, land cover and contours: DGT, CC BY 4.0. Heights: contains modified Copernicus data.</p>
  </div>
</main>
