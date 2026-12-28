<script lang="ts">
  import type { Snippet } from 'svelte'

  // Fields hardly anybody needs. Closed, so a form shows only what has to be filled in.
  let { is_open = $bindable(false), children }: { is_open?: boolean; children: Snippet } = $props()
</script>

<details bind:open={is_open} class="rounded-lg border border-admin-surface-border px-4">
  <summary class="min-h-11 cursor-pointer py-2.5 leading-6 font-semibold">Další možnosti</summary>
  <div class="grid gap-5 pt-1 pb-4">
    {@render children()}
  </div>
</details>
