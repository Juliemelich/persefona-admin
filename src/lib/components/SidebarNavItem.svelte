<script lang="ts">
  import { resolve } from '$app/paths'
  import { page } from '$app/state'
  import type { Pathname } from '$app/types'
  import type { Snippet } from 'svelte'

  // The children are an icon hidden from assistive technology, then the label.
  let { href, children }: { href: Pathname; children: Snippet } = $props()

  // The item stays current on the pages below it, such as an article under the article list.
  let is_current = $derived.by(() => {
    const resolved_href = resolve(href)
    return page.url.pathname === resolved_href || page.url.pathname.startsWith(`${resolved_href}/`)
  })
</script>

<a
  href={resolve(href)}
  aria-current={is_current ? 'page' : undefined}
  class={[
    'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 font-semibold transition-colors',
    is_current
      ? 'bg-admin-surface-hover text-admin-accent'
      : 'text-admin-canvas-fg hover:bg-admin-surface-hover hover:text-admin-accent',
  ]}
>
  {@render children()}
</a>
