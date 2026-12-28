<script lang="ts">
  import { PLACEMENTS, PLACEMENT_TEXTS } from '$lib/pages/placements'
  import type { PlacementName } from '../../types/page'

  // Where the website links to a page or a document. One record may be in any number of places.
  let {
    id,
    placements = $bindable(),
    error = '',
    no_place_text = '',
    onchange,
  }: {
    id: string
    placements: PlacementName[]
    error?: string
    // Shown while nothing is ticked: publishing is allowed then, but no link leads to the record.
    no_place_text?: string
    onchange?: () => void
  } = $props()
</script>

<fieldset
  class="grid min-w-0 gap-1"
  aria-describedby={[`${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')}
>
  <legend class="label">Kde se odkaz ukáže</legend>
  <p id="{id}-hint" class="text-sm leading-5 text-admin-canvas-muted">
    Můžete zaškrtnout víc míst. Nový odkaz se zařadí na konec seznamu.
  </p>
  {#each PLACEMENTS as placement (placement)}
    <label class="flex min-h-11 cursor-pointer items-start gap-3 py-2">
      <input
        id="{id}-{placement}"
        type="checkbox"
        value={placement}
        bind:group={placements}
        aria-describedby="{id}-{placement}-description"
        class="mt-0.5 size-5 shrink-0 cursor-pointer rounded-sm border-admin-control-border text-admin-accent focus:ring-0 focus:ring-offset-0"
        {onchange}
      />
      <span class="grid min-w-0 gap-0.5">
        <span class="leading-6 font-medium">{PLACEMENT_TEXTS[placement].title}</span>
        <span
          id="{id}-{placement}-description"
          class="text-sm leading-5 text-admin-canvas-muted"
          aria-hidden="true"
        >
          {PLACEMENT_TEXTS[placement].description}
        </span>
      </span>
    </label>
  {/each}

  {#if error}
    <p id="{id}-error" class="text-sm leading-5 text-admin-error">{error}</p>
  {/if}

  <!-- Present from the start, so unticking the last place is announced. -->
  <div role="status">
    {#if placements.length === 0 && no_place_text}
      <p
        class="mt-1 rounded-lg border border-admin-warning-border bg-admin-warning-surface px-4 py-3 leading-6"
      >
        {no_place_text}
      </p>
    {/if}
  </div>
</fieldset>
