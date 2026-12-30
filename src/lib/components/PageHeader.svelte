<script lang="ts">
  import { resolve } from '$app/paths'
  import type { Pathname } from '$app/types'
  import type { Snippet } from 'svelte'
  import { RiArrowLeftLine } from 'svelte-remixicon'

  let {
    title,
    description,
    back,
    actions,
  }: {
    title: string
    description?: string
    // A link to the parent page, shown above the heading.
    back?: { href: Pathname; label: string }
    // Page-wide actions, shown to the right of the heading, or under it on narrow screens.
    actions?: Snippet
  } = $props()
</script>

<header class="grid gap-3">
  {#if back}
    <!-- The cast is explained in SidebarNavItem.svelte. -->
    <a
      href={resolve(back.href as '/')}
      class="inline-flex min-h-11 w-fit items-center gap-2 rounded-lg border border-admin-control-border bg-admin-surface px-4 py-2.5 leading-5 font-semibold text-admin-canvas-fg shadow-xs transition-colors hover:bg-admin-surface-hover"
    >
      <span aria-hidden="true"><RiArrowLeftLine class="size-5" /></span>
      {back.label}
    </a>
  {/if}

  <div class="flex flex-wrap items-start justify-between gap-5">
    <div class="grid min-w-0 gap-1">
      <h1 class="text-3xl leading-9.5 font-semibold wrap-anywhere">{title}</h1>
      {#if description}
        <p class="leading-6 wrap-break-word text-admin-canvas-muted">{description}</p>
      {/if}
    </div>

    {#if actions}
      <div class="flex flex-wrap items-center gap-3">
        {@render actions()}
      </div>
    {/if}
  </div>
</header>
