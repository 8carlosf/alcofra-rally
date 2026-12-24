<script lang="ts">
  let { close }: { close: () => void } = $props()
  const KEYS = [
    ['↑ ↓', 'RT LT', 'Gas, brake and reverse'], ['← →', 'Left stick', 'Steer'], ['Space', 'A', 'Handbrake. Standing still, add gas to spin the wheels'],
    ['E Q', 'RB LB', 'Force a gear up or down'], ['C', 'X', 'Clutch'],
    ['Right click', 'Right stick', 'Look round. Hold and drag the mouse'], ['R', 'Y', 'Back on the road'], ['L', 'D-pad ↑', 'Lights'],
    ['M', '', 'Sound on or off'], ['F', '', 'Full screen on or off'], ['Esc', 'Start', 'Main menu'], ['T', 'Y', 'In the menu: day, dusk or night'], ['?', 'Back', 'These controls'],
  ]
</script>

<div class="fixed inset-0 z-10 grid place-items-center overflow-y-auto bg-ink/40 p-4">
  <div class="card w-full max-w-xl p-5" role="dialog" aria-modal="true" aria-labelledby="controls">
    <h2 id="controls" class="text-2xl font-bold">Controls</h2>
    <table class="my-3 w-full border-separate border-spacing-y-1.5 text-left">
      <thead class="text-sm text-ink/70"><tr><th class="font-normal">Keys</th><th class="font-normal">Gamepad</th><th class="font-normal">What it does</th></tr></thead>
      <tbody>
        {#each KEYS as [key, pad, does] (key)}
          <tr>{#each [key, pad] as name}<td class="pr-4">{#if name}<kbd class="button inline-block px-2 py-0.5 font-sans font-semibold whitespace-nowrap">{name}</kbd>{/if}</td>{/each}<td>{does}</td></tr>
        {/each}
      </tbody>
    </table>
    <!-- svelte-ignore a11y_autofocus -->
    <button class="button bg-red px-6 py-2 text-lg font-bold text-white" onclick={close} autofocus>Close</button>
  </div>
</div>
