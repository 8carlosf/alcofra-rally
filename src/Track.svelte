<script lang="ts">
  import type { Road } from './road'
  import type { Index } from './world/map'

  let { index, roads, picked, go }: { index: Index; /** The lines of all roads and then of the tracks. */ roads: Road[]; /** None is every road. */ picked?: Index['tracks'][number]; /** Called with the place that is clicked. */ go?: (x: number, z: number) => void } = $props()
  function click(e: MouseEvent & { currentTarget: SVGSVGElement }) {
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
    go?.(x, y)
  }
  const EDGE = 350, PROFILE = { width: 260, height: 64 }
  const line = (points: number[][]) => `M${points.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}`
  const along = (road: Road, step: number) => { const count = Math.max(Math.ceil(road.length / step), 1); return Array.from({ length: count + 1 }, (_, i) => road.at(road.length * i / count)) }
  const lines = $derived(index.roads.map((_, i) => along(roads[i], 30))), all = $derived(lines.map(places => line(places.map(p => [p.x, p.z]))).join(''))
  const map = $derived.by(() => {
    const route = picked && roads[picked.road], places = route ? along(route, 25) : lines.flat(), xs = places.map(p => p.x), zs = places.map(p => p.z), ys = places.map(p => p.y)
    const left = Math.min(...xs) - EDGE, top = Math.min(...zs) - EDGE, wide = Math.max(...xs) + EDGE - left, high = Math.max(...zs) + EDGE - top, low = Math.min(...ys), most = Math.max(...ys)
    // No wider than the card allows, no taller than it is.
    const least = Math.max(wide, high * 0.6)
    return {
      box: [left - (least - wide) / 2, top, least, high], size: high / 4400, low, most, length: route?.length ?? index.roads.reduce((sum, r) => sum + r.length, 0),
      road: route ? line(places.map(p => [p.x, p.z])) : all,
      ends: (route ? [{ ...places[0], fill: 'fill-teal', name: picked!.from }, { ...places.at(-1)!, fill: 'fill-red', name: picked!.to }] : index.places.map(([name, x, z]) => ({ name, x, z, fill: 'fill-teal' }))).map(end => ({ ...end, right: end.x < left - (least - wide) / 2 + least * 0.6 })),
      hill: route && line(places.map((p, i) => [i / (places.length - 1) * PROFILE.width, 4 + (1 - (p.y - low) / (most - low)) * (PROFILE.height - 8)])),
    }
  })
</script>

<!-- North is up. Where a click does something, buttons beside the map do the same for the keyboard. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<svg viewBox={map.box.join(' ')} style:aspect-ratio="{map.box[2]} / {map.box[3]}" onclick={click} class="{go ? 'cursor-crosshair' : ''} h-full min-w-0 shrink rounded-lg border-2 border-ink bg-[#a9c47f]" role="img" aria-label={picked ? `Map of the track from ${picked.from} to ${picked.to}` : 'Map of all roads'}>
  <path d={all} class="fill-none stroke-[#e9dcb8]" stroke-width={26 * map.size} />
  <path d={map.road} class="fill-none stroke-ink" stroke-width={(picked ? 110 : 62) * map.size} stroke-linejoin="round" stroke-linecap="round" />
  <path d={map.road} class="fill-none stroke-white" stroke-width={(picked ? 58 : 30) * map.size} stroke-linejoin="round" stroke-linecap="round" />
  {#each map.ends as { name, x, z, fill, right } (name)}
    <circle cx={x} cy={z} r={(picked ? 115 : 70) * map.size} class="{fill} stroke-ink" stroke-width={45 * map.size} />
    <text x={x + (right ? 210 : -210) * map.size} y={z + 70 * map.size} text-anchor={right ? 'start' : 'end'} class="fill-ink stroke-paper font-semibold" stroke-width={60 * map.size} paint-order="stroke" font-size={230 * map.size}>{name}</text>
  {/each}
</svg>
<div class="flex min-w-0 flex-1 flex-col justify-between gap-2">
  <dl class="grid grid-cols-[auto_1fr] gap-x-3 text-sm">
    <dt class="text-ink/70">Length</dt><dd class="font-semibold tabular-nums">{(map.length / 1000).toFixed(1)} km</dd>
    <dt class="text-ink/70">Height</dt><dd class="font-semibold whitespace-nowrap tabular-nums">{map.low.toFixed(0)} to {map.most.toFixed(0)} m</dd>
    <dt class="text-ink/70">Surface</dt><dd class="font-semibold">{picked ? 'Tarmac' : 'Tarmac and stone'}</dd>
  </dl>
  {#if map.hill}
    <svg viewBox="0 0 {PROFILE.width} {PROFILE.height}" preserveAspectRatio="none" class="h-14 w-full" role="img" aria-label="How the road climbs and falls from start to end">
      <path d="{map.hill}L{PROFILE.width} {PROFILE.height}L0 {PROFILE.height}Z" class="fill-teal/25" />
      <path d={map.hill} class="fill-none stroke-teal" stroke-width="2.5" vector-effect="non-scaling-stroke" />
    </svg>
  {/if}
</div>
