<script lang="ts">
  import type { Road } from './road'
  import type { SideRoads } from './world/tarmac'
  import type { Things } from './world/things'

  let { road, world }: { road: Road; world: Things & SideRoads } = $props()
  const EDGE = 350, PROFILE = { width: 260, height: 64 }
  const map = $derived.by(() => {
    const places = Array.from({ length: 401 }, (_, i) => road.at(road.length * i / 400)), xs = places.map(p => p.x), zs = places.map(p => p.z), ys = places.map(p => p.y)
    const left = Math.min(...xs) - EDGE, top = Math.min(...zs) - EDGE, low = Math.min(...ys), high = Math.max(...ys)
    const line = (points: number[][]) => `M${points.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}`
    return {
      box: [left, top, Math.max(...xs) + EDGE - left, Math.max(...zs) + EDGE - top],
      road: line(places.map(p => [p.x, p.z])),
      sides: world.ways.map(way => line(way.points.map(([x, z]) => [x, z]))).join(''),
      houses: world.houses.map(([x, z]) => `M${x - 14} ${z - 14}h28v28h-28z`).join(''),
      low, high, start: places[0], end: places[400],
      hill: line(places.map((p, i) => [i / 400 * PROFILE.width, 4 + (1 - (p.y - low) / (high - low)) * (PROFILE.height - 8)])),
    }
  })
</script>

<!-- North is up. -->
<svg viewBox={map.box.join(' ')} style:aspect-ratio="{map.box[2]} / {map.box[3]}" class="h-full shrink-0 rounded-lg border-2 border-ink bg-[#a9c47f]" role="img" aria-label="Map of the road, from Alcofra in the north to Varzielas in the south">
  <path d={map.sides} class="fill-none stroke-[#e9dcb8]" stroke-width="22" />
  <path d={map.houses} class="fill-red" />
  <path d={map.road} class="fill-none stroke-ink" stroke-width="110" stroke-linejoin="round" stroke-linecap="round" />
  <path d={map.road} class="fill-none stroke-white" stroke-width="58" stroke-linejoin="round" stroke-linecap="round" />
  {#each [[map.start, 'fill-teal', 'Alcofra'], [map.end, 'fill-red', 'Varzielas']] as const as [at, fill, name]}
    <circle cx={at.x} cy={at.z} r="115" class="{fill} stroke-ink" stroke-width="45" />
    <text x={at.x + (name === 'Alcofra' ? 220 : -220)} y={at.z + 80} text-anchor={name === 'Alcofra' ? 'start' : 'end'} class="fill-ink stroke-paper font-semibold" stroke-width="60" paint-order="stroke" font-size="290">{name}</text>
  {/each}
</svg>
<div class="flex min-w-0 flex-1 flex-col justify-between gap-2">
  <dl class="grid grid-cols-[auto_1fr] gap-x-3 text-sm">
    <dt class="text-ink/70">Length</dt><dd class="font-semibold tabular-nums">{(road.length / 1000).toFixed(1)} km</dd>
    <dt class="text-ink/70">Height</dt><dd class="font-semibold whitespace-nowrap tabular-nums">{map.low.toFixed(0)} to {map.high.toFixed(0)} m</dd>
    <dt class="text-ink/70">Surface</dt><dd class="font-semibold">Tarmac</dd>
  </dl>
  <svg viewBox="0 0 {PROFILE.width} {PROFILE.height}" preserveAspectRatio="none" class="h-14 w-full" role="img" aria-label="The road climbs from start to end">
    <path d="{map.hill}L{PROFILE.width} {PROFILE.height}L0 {PROFILE.height}Z" class="fill-teal/25" />
    <path d={map.hill} class="fill-none stroke-teal" stroke-width="2.5" vector-effect="non-scaling-stroke" />
  </svg>
</div>
