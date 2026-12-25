<script lang="ts">
  import { FOUR } from './car/drive'
  import type { Road } from './road'
  import type { Way } from './world/map'

  let { kmh, revs, gear, s, route, engine = FOUR, ways, name, x, z, heading }: {
    kmh: number; revs: number; /** 0 is reverse. */ gear: number; s: number; engine?: { red: number }
    /** The road of the track. Without one every road is open. */
    route?: Road; ways: Way[]; name: string; x: number; z: number; heading: number
  } = $props()
  /** How far the small map reaches, in metres. */
  const ROUND = 420
  const line = (road: Road) => `M${Array.from({ length: Math.ceil(road.length / 12) + 1 }, (_, i) => { const p = road.at(i * 12); return `${p.x.toFixed(0)} ${p.z.toFixed(0)}` }).join('L')}`
  const roads = $derived(ways.map(({ road }) => line(road)).join('')), track = $derived(route && line(route))
  const FROM = -130, TO = 130
  /** Where the rev counter ends: 7,000, or further for an engine that revs higher. */
  const most = $derived(Math.max(Math.ceil((engine.red + 250) / 1000) * 1000, 7000))
  const angle = (revs: number) => FROM + (TO - FROM) * Math.min(revs / most, 1)
  const at = (degrees: number, r: number) => `${(100 + r * Math.sin(degrees * Math.PI / 180)).toFixed(2)} ${(100 - r * Math.cos(degrees * Math.PI / 180)).toFixed(2)}`
  const arc = (from: number, to: number, r: number) => `M${at(angle(from), r)}A${r} ${r} 0 ${angle(to) - angle(from) > 180 ? 1 : 0} 1 ${at(angle(to), r)}`
</script>

<div class="pointer-events-none fixed bottom-(--bottom) left-(--left) flex flex-col items-start gap-2">
  {#if s < 150}<p class="card px-3 py-1 text-sm">Press <b>?</b> for the controls</p>{/if}
  <!-- The way ahead is up, and the track is in teal. -->
  <svg viewBox="{-ROUND} {-ROUND} {ROUND * 2} {ROUND * 2}" class="size-44 rounded-full border-2 border-ink bg-[#a9c47f]" role="img" aria-label="Map of the roads near the car">
    <g transform="rotate({180 + heading * 180 / Math.PI}) translate({-x} {-z})" class="fill-none" stroke-linejoin="round">
      <path d={roads} class="stroke-ink" stroke-width="22" /><path d={roads} class="stroke-white" stroke-width="12" />
      {#if track}<path d={track} class="stroke-ink" stroke-width="32" /><path d={track} class="stroke-teal" stroke-width="20" />{/if}
    </g>
    <path d="M0 -42L28 32L0 16L-28 32Z" class="fill-red stroke-ink" stroke-width="7" stroke-linejoin="round" />
  </svg>
  {#if route}
    <div class="card w-56 px-3 py-2">
      <p class="flex justify-between text-sm font-semibold tabular-nums"><span>{(s / 1000).toFixed(1)} km</span><span class="text-ink/70">{(route.length / 1000).toFixed(1)} km</span></p>
      <div class="mt-1 h-2 overflow-hidden rounded-full border border-ink"><div class="h-full bg-teal" style:width="{s / route.length * 100}%"></div></div>
    </div>
  {:else if name}<p class="card px-3 py-1 text-sm font-semibold">{name}</p>{/if}
</div>

<svg viewBox="0 0 200 200" class="pointer-events-none fixed right-(--right) bottom-(--bottom) size-52" role="img" aria-label="Rev counter and speedometer">
  <circle cx="100" cy="100" r="97" class="fill-paper stroke-ink" stroke-width="4" />
  <path d={arc(engine.red, most, 84)} class="fill-none stroke-red" stroke-width="10" />
  {#each Array.from({ length: most / 500 + 1 }, (_, i) => i * 500) as mark (mark)}
    <path d="M{at(angle(mark), 89)}L{at(angle(mark), mark % 1000 === 0 ? 77 : 82)}" class="stroke-ink" stroke-width={mark % 1000 === 0 ? 3 : 1.5} />
    {#if mark % 1000 === 0}<text transform="translate({at(angle(mark), 66)})" text-anchor="middle" dominant-baseline="central" class="fill-ink font-semibold" font-size="14">{mark / 1000}</text>{/if}
  {/each}
  <text x="100" y="153" text-anchor="middle" class="fill-ink font-bold tabular-nums" font-size="38">{kmh}</text>
  <text x="100" y="169" text-anchor="middle" class="fill-ink" font-size="13">km/h</text>
  <g transform="rotate({angle(revs)} 100 100)"><path d="M97 112L99 24h2L103 112Z" class="fill-red stroke-ink" stroke-width="1" /></g>
  <circle cx="100" cy="100" r="17" class="fill-ink" />
  <text x="100" y="101" text-anchor="middle" dominant-baseline="central" class="fill-paper font-bold" font-size="22">{gear || 'R'}</text>
</svg>
