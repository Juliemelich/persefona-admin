<script lang="ts">
  import type { Snippet } from 'svelte'
  import { RiCloseLine } from 'svelte-remixicon'
  import Button from './Button.svelte'
  import Spinner from './Spinner.svelte'

  // A modal on the native <dialog>: the browser traps focus inside it, closes it on Escape and
  // returns focus to the control that opened it.
  let {
    is_open = $bindable(false),
    title,
    confirm_label = 'Potvrdit',
    cancel_label = 'Zrušit',
    confirm_variant = 'primary',
    confirm_disabled = false,
    // Puts the first focus on the cancel button, so a stray Enter never confirms a destructive step.
    focus_cancel = false,
    busy = false,
    children,
    footer,
    onconfirm,
    onclose,
  }: {
    is_open: boolean
    title: string
    confirm_label?: string
    cancel_label?: string
    confirm_variant?: 'primary' | 'secondary' | 'danger'
    confirm_disabled?: boolean
    focus_cancel?: boolean
    // While true the dialog cannot be closed or confirmed again.
    busy?: boolean
    children: Snippet
    footer?: Snippet
    onconfirm?: () => void
    // Called whenever the dialog closes without being confirmed: the cancel or close button, or Escape.
    onclose?: () => void
  } = $props()

  const id = $props.id()

  let dialog: HTMLDialogElement

  function close() {
    if (busy) {
      return
    }
    is_open = false
  }

  // Escape fires `cancel` before `close`; while busy it must not close the dialog.
  function handle_cancel(event: Event) {
    if (busy) {
      event.preventDefault()
    }
  }

  function handle_close() {
    if (is_open) {
      is_open = false
    }
    onclose?.()
  }

  function handle_confirm() {
    if (busy || confirm_disabled) {
      return
    }
    onconfirm?.()
  }

  $effect(() => {
    if (is_open && !dialog.open) {
      dialog.showModal()
    } else if (!is_open && dialog.open) {
      dialog.close()
    }
  })
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="{id}-title"
  aria-describedby="{id}-body"
  oncancel={handle_cancel}
  onclose={handle_close}
  class="m-auto w-[calc(100%-2rem)] max-w-xl rounded-xl border border-admin-surface-border bg-admin-surface p-4 text-admin-canvas-fg shadow-xl md:p-6"
>
  <header class="flex items-start justify-between gap-4">
    <h2 id="{id}-title" class="min-w-0 flex-1 pt-2 text-lg leading-7 font-semibold wrap-break-word">
      {title}
    </h2>
    <button
      type="button"
      class="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-admin-canvas-fg transition-colors hover:bg-admin-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
      title="Zavřít dialog"
      disabled={busy}
      onclick={close}
    >
      <RiCloseLine class="size-5" aria-hidden="true" />
      <span class="sr-only">Zavřít dialog</span>
    </button>
  </header>

  <div id="{id}-body" class="py-4 leading-6 wrap-break-word md:py-6">
    {@render children()}
  </div>

  {#if footer}
    {@render footer()}
  {:else}
    <footer class="flex flex-wrap items-center justify-end gap-3">
      <Button variant="secondary" disabled={busy} autofocus={focus_cancel} onclick={close}>
        {cancel_label}
      </Button>
      <Button
        variant={confirm_variant}
        disabled={busy || confirm_disabled}
        aria-busy={busy}
        onclick={handle_confirm}
      >
        {#if busy}
          <Spinner class="size-4" />
        {/if}
        {confirm_label}
      </Button>
    </footer>
  {/if}
</dialog>

<style>
  dialog::backdrop {
    background-color: var(--color-admin-backdrop);
  }

  @media (prefers-reduced-motion: no-preference) {
    dialog {
      opacity: 0;
      transform: scale(0.95);
      transition:
        opacity 0.2s ease-out,
        transform 0.2s ease-out,
        overlay 0.2s ease-out allow-discrete,
        display 0.2s ease-out allow-discrete;
    }

    dialog[open] {
      opacity: 1;
      transform: scale(1);
    }

    @starting-style {
      dialog[open] {
        opacity: 0;
        transform: scale(0.95);
      }
    }

    dialog::backdrop {
      opacity: 0;
      transition:
        opacity 0.2s,
        overlay 0.2s allow-discrete,
        display 0.2s allow-discrete;
    }

    dialog[open]::backdrop {
      opacity: 1;
    }

    @starting-style {
      dialog[open]::backdrop {
        opacity: 0;
      }
    }
  }
</style>
