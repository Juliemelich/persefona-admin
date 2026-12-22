<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'

  let {
    variant = 'primary',
    size = 'md',
    children,
    class: class_name,
    type = 'button',
    element = $bindable(null),
    ...props
  }: Omit<HTMLButtonAttributes, 'class' | 'size'> & {
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
    // `icon` is compact for table rows; `icon-touch` keeps the 44 px target of a standalone control.
    size?: 'sm' | 'md' | 'icon' | 'icon-touch'
    children: Snippet
    class?: string
    element?: HTMLButtonElement | null
  } = $props()
</script>

<button
  bind:this={element}
  {...props}
  {type}
  class={[
    'relative inline-flex cursor-pointer items-center gap-2 rounded-lg border leading-5 font-semibold transition-colors',
    size === 'sm' && 'min-h-10 px-4 py-2.5',
    size === 'md' && 'min-h-11 px-4 py-2.5',
    size === 'icon' && 'size-8 shrink-0',
    size === 'icon-touch' && 'size-11 shrink-0 justify-center',
    variant === 'primary' &&
      'border-admin-btn bg-admin-btn text-admin-btn-fg shadow-xs hover:border-admin-btn-hover hover:bg-admin-btn-hover hover:text-admin-btn-hover-fg',
    variant === 'secondary' &&
      'border-admin-control-border bg-admin-surface text-admin-canvas-fg shadow-xs hover:bg-admin-surface-hover',
    variant === 'ghost' &&
      'border-transparent bg-transparent text-admin-canvas-fg hover:bg-admin-surface-hover',
    variant === 'danger' &&
      'border-admin-error-border bg-admin-surface text-admin-error shadow-xs hover:bg-admin-error-surface',
    class_name,
  ]}
>
  {@render children()}
</button>
