<script lang="ts">
  import { resolve } from '$app/paths'
  import { page } from '$app/state'
  import type { Pathname } from '$app/types'
  import type { Snippet } from 'svelte'

  // The children are an icon hidden from assistive technology, then the label.
  let { href, children }: { href: Pathname; children: Snippet } = $props()

  // TypeScript matches a union against the overloads of `resolve` only up to 25 members and the
  // admin has more paths. Any `Pathname` is a full path without parameters, like '/'.
  let plain_href = $derived(href as '/')

  // The item stays current on the pages below it, such as an article under the article list.
  let is_current = $derived.by(() => {
    const resolved_href = resolve(plain_href)
    return page.url.pathname === resolved_href || page.url.pathname.startsWith(`${resolved_href}/`)
  })
</script>

<!--
  Hover changes only the background, so it never looks like the current page. Contrast, WCAG 2.x from
  the oklch tokens in sRGB, text on the gray-100 hover/current background:
  - hover: ink-900 on gray-100 15.42:1 (17.01:1 on the white sidebar without hover);
  - current: brand-700 on gray-100 5.13:1 (AA 4.5:1). It differs from the other items by its colour
    (brand-700 against ink-900 3.01:1), by the background (gray-100 on white 1.1:1, decorative)
    and by aria-current for assistive technology.
-->
<a
  href={resolve(plain_href)}
  aria-current={is_current ? 'page' : undefined}
  class={[
    'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 font-semibold transition-colors',
    is_current
      ? 'bg-admin-surface-hover text-admin-accent'
      : 'text-admin-canvas-fg hover:bg-admin-surface-hover',
  ]}
>
  {@render children()}
</a>
