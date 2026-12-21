<script lang="ts">
  // A placeholder for content still loading. It is hidden from assistive technology, so the page
  // announces the loading itself, with a status text next to it.
  let {
    type = 'text',
    class: class_name,
    label = '',
  }: {
    type?: 'text' | 'input' | 'card'
    class?: string
    // Shown above an input placeholder, so the form keeps its shape while it loads.
    label?: string
  } = $props()
</script>

{#if type === 'input'}
  <div class="grid gap-1.5 text-start {class_name}" aria-hidden="true">
    {#if label}
      <p class="text-sm leading-5 font-medium text-admin-canvas-fg">{label}</p>
    {/if}
    <div
      class="block h-11.5 w-full cursor-wait rounded-lg bg-admin-skeleton shadow-xs motion-safe:animate-pulse"
    ></div>
  </div>
{:else if type === 'card'}
  <div
    class="cursor-wait rounded-xl bg-admin-skeleton motion-safe:animate-pulse {class_name}"
    aria-hidden="true"
  ></div>
{:else}
  <div
    class="cursor-wait rounded-full bg-admin-skeleton motion-safe:animate-pulse {class_name}"
    aria-hidden="true"
  ></div>
{/if}
