<script lang="ts">
  import DiamondMark from './DiamondMark.svelte'

  let {
    class: class_name = '',
  }: {
    class?: string
  } = $props()
</script>

<span class="inline-flex items-center gap-3 {class_name}">
  <DiamondMark variant="outline" class="size-6" />
  <span class="font-display text-2xl leading-6 font-semibold tracking-tight text-admin-canvas-fg">
    Persefona
  </span>
</span>
