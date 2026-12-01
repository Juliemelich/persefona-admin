<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'

  let {
    label,
    active,
    children,
    class: class_name,
    ...props
  }: Omit<HTMLButtonAttributes, 'class' | 'type' | 'aria-pressed'> & {
    label: string
    // Leave undefined for a button that runs an action rather than toggling a format.
    active?: boolean
    children: Snippet
    class?: string
  } = $props()
</script>

<button
  {...props}
  type="button"
  title={label}
  aria-pressed={active}
  class={[
    'flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    active
      ? 'bg-admin-canvas-fg text-admin-surface'
      : 'text-admin-canvas-fg enabled:hover:bg-admin-surface-hover',
    class_name,
  ]}
>
  <span aria-hidden="true">{@render children()}</span>
  <span class="sr-only">{label}</span>
</button>
