<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  let {
    children,
    element = 'div',
    class: class_name,
    ...props
  }: Omit<HTMLAttributes<HTMLElement>, 'class'> & {
    children: Snippet
    // A section when the card carries its own heading, a fieldset when it groups form controls.
    element?: 'div' | 'section' | 'fieldset'
    class?: string
  } = $props()
</script>

<svelte:element
  this={element}
  {...props}
  class="min-w-0 rounded-xl border border-admin-surface-border bg-admin-surface p-4 shadow-xs md:p-6 {class_name}"
>
  {@render children()}
</svelte:element>
