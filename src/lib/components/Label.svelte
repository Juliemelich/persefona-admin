<script lang="ts">
  import type { Snippet } from 'svelte'

  let {
    children,
    class: class_name,
    for: for_id,
  }: { children: Snippet; class?: string; for: string } = $props()
</script>

<label class="label {class_name}" for={for_id}>
  {@render children?.()}
</label>
