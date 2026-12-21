<script lang="ts">
  import type { Snippet } from 'svelte'

  let { children, id }: { children: Snippet; id?: string } = $props()
</script>

<h2 {id} class="text-lg leading-7 font-semibold text-admin-canvas-fg">{@render children()}</h2>
