<script lang="ts">
  import { tick } from 'svelte'
  import type { UploadProgress } from '$lib/api/fetch'
  import { RECORD_ACTION_LABELS, type RecordAction } from '$lib/pages/record-actions'
  import type { PublishStatus } from '../../types/page'
  import ArticleStatusBadge from './ArticleStatusBadge.svelte'
  import Button from './Button.svelte'
  import Spinner from './Spinner.svelte'

  // The buttons under the form of a page or a document. A draft can be published or kept as a draft,
  // a published record saved or taken off the website; both store the whole form. A translation uses
  // them too, with labels and a note of its own.
  let {
    id,
    status,
    is_new,
    is_dirty,
    can_save = is_new || is_dirty,
    labels = RECORD_ACTION_LABELS,
    note,
    pending,
    progress = null,
    delete_block = '',
    can_delete = true,
    onaction,
  }: {
    id: string
    status: PublishStatus
    is_new: boolean
    is_dirty: boolean
    can_save?: boolean
    labels?: Record<keyof typeof RECORD_ACTION_LABELS, string>
    // Where the record can be seen now, next to its status.
    note?: string
    pending: RecordAction | null
    // Of the PDF being sent.
    progress?: UploadProgress | null
    // Why the record cannot be deleted, or ''.
    delete_block?: string
    // False for a page that always exists: it has no delete button at all.
    can_delete?: boolean
    // Resolves true when the action was carried out.
    onaction: (action: RecordAction) => Promise<boolean>
  } = $props()

  let publish_button = $state<HTMLButtonElement | null>(null)
  let unpublish_button = $state<HTMLButtonElement | null>(null)

  let is_busy = $derived(pending !== null)
  let is_published = $derived(status === 'published')
  let pending_text = $derived(
    pending === null
      ? ''
      : progress && progress.loaded < progress.total
        ? 'Nahrávání PDF…'
        : pending === 'delete'
          ? 'Mazání…'
          : pending === 'unpublish'
            ? 'Stahování z webu…'
            : 'Ukládání…'
  )

  async function run(action: RecordAction) {
    const was_published = is_published
    if (!(await onaction(action))) {
      return
    }
    // A button that was pressed may be gone; focus follows it to its opposite.
    await tick()
    if (was_published !== is_published) {
      ;(is_published ? unpublish_button : publish_button)?.focus()
    }
  }
</script>

{#snippet action_button(
  action: RecordAction,
  label: string,
  variant: 'primary' | 'secondary' | 'danger',
  is_disabled: boolean,
  described_by?: string
)}
  <Button
    {variant}
    disabled={is_busy || is_disabled}
    aria-busy={pending === action}
    aria-describedby={described_by}
    class="disabled:cursor-not-allowed disabled:opacity-50"
    onclick={() => run(action)}
  >
    {#if pending === action}
      <Spinner class="size-4" />
    {/if}
    {label}
  </Button>
{/snippet}

<div class="grid gap-4 border-t border-admin-surface-border pt-5">
  <div class="flex flex-wrap items-center gap-3">
    <ArticleStatusBadge {status} />
    <p class="leading-6 text-admin-canvas-muted">
      {note ??
        (is_published ? 'Na webu. Změny se tam ukážou, až je uložíte.' : 'Na webu není vidět.')}
    </p>
  </div>

  <div class="flex flex-wrap items-center gap-3">
    {#if is_published}
      {@render action_button(
        'save',
        labels.save_published,
        'primary',
        !can_save,
        can_save ? undefined : `${id}-save-hint`
      )}
      <Button
        bind:element={unpublish_button}
        variant="secondary"
        disabled={is_busy}
        aria-busy={pending === 'unpublish'}
        class="disabled:cursor-not-allowed disabled:opacity-50"
        onclick={() => run('unpublish')}
      >
        {#if pending === 'unpublish'}
          <Spinner class="size-4" />
        {/if}
        {labels.unpublish}
      </Button>
    {:else}
      <Button
        bind:element={publish_button}
        disabled={is_busy}
        aria-busy={pending === 'publish'}
        class="disabled:cursor-not-allowed disabled:opacity-50"
        onclick={() => run('publish')}
      >
        {#if pending === 'publish'}
          <Spinner class="size-4" />
        {/if}
        {labels.publish}
      </Button>
      {@render action_button(
        'save',
        labels.save_draft,
        'secondary',
        !can_save,
        can_save ? undefined : `${id}-save-hint`
      )}
    {/if}

    {#if !is_new && can_delete}
      {@render action_button(
        'delete',
        labels.delete,
        'danger',
        delete_block !== '',
        delete_block ? `${id}-delete-block` : undefined
      )}
    {/if}
  </div>

  {#if !can_save}
    <p id="{id}-save-hint" class="-mt-2 text-sm leading-5 text-admin-canvas-muted">
      Žádné neuložené změny.
    </p>
  {/if}
  {#if !is_new && can_delete && delete_block}
    <p id="{id}-delete-block" class="-mt-2 text-sm leading-5 wrap-anywhere text-admin-canvas-muted">
      {delete_block}
    </p>
  {/if}

  <p role="status" class={pending_text ? 'leading-6 text-admin-canvas-muted' : 'sr-only'}>
    {pending_text}
  </p>
  {#if pending !== null && progress}
    <progress
      aria-label="Průběh nahrávání"
      class="-mt-2 h-2 w-full max-w-md overflow-hidden rounded-full [&::-moz-progress-bar]:bg-admin-accent [&::-webkit-progress-bar]:bg-admin-surface-hover [&::-webkit-progress-value]:bg-admin-accent"
      max={progress.total}
      value={progress.loaded}
    ></progress>
  {/if}
</div>
