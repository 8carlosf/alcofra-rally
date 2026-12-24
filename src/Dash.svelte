<script lang="ts">
  import { FOUR } from './car/drive'

  let { kmh, revs, gear, s, length, engine = FOUR }: { kmh: number; revs: number; /** 0 is reverse. */ gear: number; s: number; length: number; engine?: { red: number } } = $props()
  const MOST = 7000, FROM = -130, TO = 130
  const angle = (revs: number) => FROM + (TO - FROM) * Math.min(revs / MOST, 1)
  const at = (degrees: number, r: number) => `${(100 + r * Math.sin(degrees * Math.PI / 180)).toFixed(2)} ${(100 - r * Math.cos(degrees * Math.PI / 180)).toFixed(2)}`
  const arc = (from: number, to: number, r: number) => `M${at(angle(from), r)}A${r} ${r} 0 ${angle(to) - angle(from) > 180 ? 1 : 0} 1 ${at(angle(to), r)}`
</script>

<div class="pointer-events-none fixed bottom-(--bottom) left-(--left) flex flex-col items-start gap-2">
  {#if s < 150}<p class="card px-3 py-1 text-sm">Press <b>?</b> for the controls</p>{/if}
  <div class="card w-56 px-3 py-2">
    <p class="flex justify-between text-sm font-semibold tabular-nums"><span>{(s / 1000).toFixed(1)} km</span><span class="text-ink/70">{(length / 1000).toFixed(1)} km</span></p>
    <div class="mt-1 h-2 overflow-hidden rounded-full border border-ink"><div class="h-full bg-teal" style:width="{s / length * 100}%"></div></div>
  </div>
</div>

<svg viewBox="0 0 200 200" class="pointer-events-none fixed right-(--right) bottom-(--bottom) size-52" role="img" aria-label="Rev counter and speedometer">
  <circle cx="100" cy="100" r="97" class="fill-paper stroke-ink" stroke-width="4" />
  <path d={arc(engine.red, MOST, 84)} class="fill-none stroke-red" stroke-width="10" />
  {#each Array.from({ length: 15 }, (_, i) => i * 500) as mark (mark)}
    <path d="M{at(angle(mark), 89)}L{at(angle(mark), mark % 1000 === 0 ? 77 : 82)}" class="stroke-ink" stroke-width={mark % 1000 === 0 ? 3 : 1.5} />
    {#if mark % 1000 === 0}<text transform="translate({at(angle(mark), 66)})" text-anchor="middle" dominant-baseline="central" class="fill-ink font-semibold" font-size="14">{mark / 1000}</text>{/if}
  {/each}
  <text x="100" y="153" text-anchor="middle" class="fill-ink font-bold tabular-nums" font-size="38">{kmh}</text>
  <text x="100" y="169" text-anchor="middle" class="fill-ink" font-size="13">km/h</text>
  <g transform="rotate({angle(revs)} 100 100)"><path d="M97 112L99 24h2L103 112Z" class="fill-red stroke-ink" stroke-width="1" /></g>
  <circle cx="100" cy="100" r="17" class="fill-ink" />
  <text x="100" y="101" text-anchor="middle" dominant-baseline="central" class="fill-paper font-bold" font-size="22">{gear || 'R'}</text>
</svg>
