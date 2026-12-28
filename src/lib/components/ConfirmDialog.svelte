<script lang="ts">
  import type { Confirmation, ConfirmationRequest } from '$lib/confirmation.svelte'
  import Dialog from './Dialog.svelte'

  // Asks before a step that cannot be undone, so its confirm button is the danger variant and the
  // first focus is on cancel.
  let { confirmation }: { confirmation: Confirmation } = $props()

  const id = $props.id()

  let is_open = $derived(confirmation.request !== null)

  // The last question stays shown while the dialog fades out after it was answered.
  let last_request: ConfirmationRequest | null = null
  let shown = $derived.by(() => {
    if (confirmation.request) {
      last_request = confirmation.request
    }
    return last_request
  })
</script>

{#snippet item_list(items: string[])}
  <ul class="grid list-disc gap-1 pl-5 text-sm leading-5 wrap-anywhere text-admin-canvas-muted">
    {#each items as item, index (index)}
      <li>{item}</li>
    {/each}
  </ul>
{/snippet}

<Dialog
  bind:is_open={
    () => is_open,
    (value) => {
      if (!value) {
        confirmation.answer(false)
      }
    }
  }
  title={shown?.title ?? ''}
  confirm_label={shown?.confirm_label}
  confirm_variant="danger"
  focus_cancel
  onconfirm={() => confirmation.answer(true)}
>
  <p>{shown?.text}</p>
  {#if shown?.option}
    <div class="mt-4 grid gap-1">
      <label class="flex min-h-11 cursor-pointer items-start gap-3 py-2">
        <input
          type="checkbox"
          bind:checked={confirmation.is_option_checked}
          aria-describedby="{id}-option"
          class="mt-0.5 size-5 shrink-0 cursor-pointer rounded-sm border-admin-control-border text-admin-accent focus:ring-0 focus:ring-offset-0"
        />
        <span class="leading-6 font-medium">{shown.option.label}</span>
      </label>
      <div id="{id}-option" class="pl-8">
        {@render item_list(shown.option.items)}
      </div>
    </div>
  {/if}
  {#if shown?.note}
    <div class="mt-4 grid gap-1">
      <p>{shown.note.text}</p>
      {@render item_list(shown.note.items)}
    </div>
  {/if}
</Dialog>
