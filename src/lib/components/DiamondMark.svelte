<script lang="ts">
  let {
    variant = 'solid',
    class: class_name = 'size-5',
  }: { variant?: 'solid' | 'outline'; class?: string } = $props()
</script>

<span
  class="block rotate-45 rounded-[3px] {variant === 'solid'
    ? 'bg-admin-surface-accent'
    : 'border-[3px] border-admin-surface-accent'} {class_name}"
  aria-hidden="true"
></span>
