<script lang="ts">
  import type { Confirmation, ConfirmationRequest } from '$lib/confirmation.svelte'
  import Dialog from './Dialog.svelte'

  // Asks before a step that cannot be undone, so its confirm button is the danger variant and the
  // first focus is on cancel.
  let { confirmation }: { confirmation: Confirmation } = $props()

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
</Dialog>
