<script lang="ts">
  import {
    RiCheckboxCircleLine,
    RiDraftLine,
    RiErrorWarningLine,
    RiTranslate2,
  } from 'svelte-remixicon'
  import { get_translation_look } from '$lib/translation/translation'
  import type { TranslationState } from '../../types/translation'

  // The look of ArticleStatusBadge for the state of a translation. Never colour alone: every state
  // has its own icon and label.
  let { state }: { state: Pick<TranslationState, 'status' | 'is_outdated'> } = $props()

  let shown = $derived(get_translation_look(state))
</script>

<span
  class={[
    'inline-flex items-center gap-1 rounded-2xl border px-2 py-1 text-xs leading-4.5 font-medium text-nowrap',
    (shown.look === 'draft' || shown.look === 'missing') &&
      'border-admin-status-draft-border bg-admin-status-draft text-admin-status-draft-fg',
    shown.look === 'published' &&
      'border-admin-status-published-border bg-admin-status-published text-admin-status-published-fg',
    shown.look === 'outdated' &&
      'border-admin-warning-border bg-admin-warning-surface text-admin-canvas-fg',
  ]}
>
  <span class="shrink-0" aria-hidden="true">
    {#if shown.look === 'missing'}
      <RiTranslate2 class="size-4" />
    {:else if shown.look === 'draft'}
      <RiDraftLine class="size-4" />
    {:else if shown.look === 'published'}
      <RiCheckboxCircleLine class="size-4" />
    {:else}
      <RiErrorWarningLine class="size-4" />
    {/if}
  </span>
  {shown.label}
</span>
