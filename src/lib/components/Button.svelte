<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'

  let {
    variant = 'primary',
    children,
    class: class_name,
    type = 'button',
    ...props
  }: Omit<HTMLButtonAttributes, 'class'> & {
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
    children: Snippet
    class?: string
  } = $props()
</script>

<button
  {...props}
  {type}
  class={[
    'relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 py-2.5 leading-5 font-semibold transition-colors',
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
