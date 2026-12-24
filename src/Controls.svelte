<script lang="ts">
  let { close }: { close: () => void } = $props()
  const KEYS = [
    ['↑ ↓', 'Gas, brake and reverse'], ['← →', 'Steer'], ['Space', 'Handbrake'], ['Right click', 'Hold and drag to look round'],
    ['R', 'Back on the road'], ['L', 'Lights'], ['M', 'Sound on or off'], ['Esc', 'Main menu'], ['?', 'These controls'],
  ]
</script>

<div class="fixed inset-0 z-10 grid place-items-center overflow-y-auto bg-ink/40 p-4">
  <div class="card w-full max-w-md p-5" role="dialog" aria-modal="true" aria-labelledby="controls">
    <h2 id="controls" class="text-2xl font-bold">Controls</h2>
    <dl class="my-4 grid grid-cols-[auto_1fr] items-center gap-x-5 gap-y-2">
      {#each KEYS as [key, does] (key)}<dt><kbd class="button inline-block px-2 py-0.5 font-sans font-semibold whitespace-nowrap">{key}</kbd></dt><dd>{does}</dd>{/each}
    </dl>
    <!-- svelte-ignore a11y_autofocus -->
    <button class="button bg-red px-6 py-2 text-lg font-bold text-white" onclick={close} autofocus>Close</button>
  </div>
</div>
