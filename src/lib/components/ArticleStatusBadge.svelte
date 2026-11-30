<script lang="ts">
  import { RiCheckboxCircleLine, RiDraftLine } from 'svelte-remixicon'
  import { ARTICLE_STATUS_LABELS, type ArticleStatus } from '../../types/article'

  let { status }: { status: ArticleStatus } = $props()
</script>

<span
  class={[
    'inline-flex items-center gap-1 rounded-2xl border px-2 py-1 text-xs leading-4.5 font-medium text-nowrap',
    status === 'draft' &&
      'border-admin-status-draft-border bg-admin-status-draft text-admin-status-draft-fg',
    status === 'published' &&
      'border-admin-status-published-border bg-admin-status-published text-admin-status-published-fg',
  ]}
>
  <span class="shrink-0" aria-hidden="true">
    {#if status === 'draft'}
      <RiDraftLine class="size-4" />
    {:else}
      <RiCheckboxCircleLine class="size-4" />
    {/if}
  </span>
  {ARTICLE_STATUS_LABELS[status]}
</span>
