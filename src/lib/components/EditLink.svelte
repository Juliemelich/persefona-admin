<script lang="ts">
  import { RiEditBoxLine } from 'svelte-remixicon'

  let {
    href,
    label,
    is_touch = false,
    is_disabled = false,
  }: {
    // Already resolved.
    href: string
    // Names the row, for example „Upravit kurz Základy“.
    label: string
    // The 44 px target of a card, instead of the compact one of a table row.
    is_touch?: boolean
    is_disabled?: boolean
  } = $props()
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved by the list -->
<a
  href={is_disabled ? undefined : href}
  aria-disabled={is_disabled}
  role={is_disabled ? 'link' : undefined}
  tabindex={is_disabled ? -1 : undefined}
  class={[
    'relative inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-transparent text-admin-canvas-fg transition-colors hover:bg-admin-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-accent',
    is_touch ? 'size-11' : 'size-8',
    is_disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
  ]}
  title="Upravit"
  aria-label={label}
>
  <RiEditBoxLine class="size-5" aria-hidden="true" />
</a>
<!-- eslint-enable svelte/no-navigation-without-resolve -->
