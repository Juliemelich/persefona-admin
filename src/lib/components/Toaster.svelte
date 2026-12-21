<script lang="ts">
  import { tick } from 'svelte'
  import { prefersReducedMotion } from 'svelte/motion'
  import { fly } from 'svelte/transition'
  import { RiCheckLine, RiCloseLine } from 'svelte-remixicon'
  import { toast } from '$lib/toast.svelte'

  let list = $state<HTMLElement | null>(null)
  let is_pointer_inside = false
  let is_focus_inside = false

  function update_pause() {
    if (is_pointer_inside || is_focus_inside) {
      toast.pause()
    } else {
      toast.resume()
    }
  }

  function handle_focusout(event: FocusEvent) {
    is_focus_inside = list?.contains(event.relatedTarget as Node | null) ?? false
    update_pause()
  }

  // Closing a toast from the keyboard would drop the focus to the page's start, so it moves to the
  // next toast, or to the main content once none is left.
  async function close(id: number) {
    const index = toast.items.findIndex((item) => item.id === id)
    toast.dismiss(id)
    await tick()
    // A closed toast stays in the DOM while it fades out, so the next one is found by its id.
    const next_item = toast.items[Math.min(index, toast.items.length - 1)]
    const next = next_item
      ? list?.querySelector<HTMLButtonElement>(`button[data-toast-id="${next_item.id}"]`)
      : null
    if (next) {
      next.focus()
    } else {
      is_focus_inside = false
      update_pause()
      document.getElementById('main-content')?.focus()
    }
  }
</script>

<!-- Present from the first render, so screen readers announce every toast added to it later. -->
<div
  bind:this={list}
  role="status"
  aria-live="polite"
  aria-relevant="additions"
  aria-label="Oznámení"
  class="pointer-events-none fixed inset-x-4 bottom-4 z-50 grid grid-cols-1 justify-items-center gap-2 sm:inset-x-auto sm:end-4 sm:w-96 sm:justify-items-end"
  onmouseenter={() => {
    is_pointer_inside = true
    update_pause()
  }}
  onmouseleave={() => {
    is_pointer_inside = false
    update_pause()
  }}
  onfocusin={() => {
    is_focus_inside = true
    update_pause()
  }}
  onfocusout={handle_focusout}
>
  {#each toast.items as item (item.id)}
    <div
      class="pointer-events-auto flex w-full items-start gap-3 rounded-xl border border-admin-surface-border bg-admin-surface py-2 ps-4 pe-2 text-admin-canvas-fg shadow-lg"
      transition:fly={{ y: 16, duration: prefersReducedMotion.current ? 0 : 200 }}
    >
      <span class="shrink-0 pt-2.5 text-admin-status-published-fg" aria-hidden="true">
        <RiCheckLine class="size-5" />
      </span>
      <p class="min-w-0 flex-1 py-2 leading-6 wrap-break-word">{item.text}</p>
      <button
        type="button"
        class="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-admin-canvas-muted transition-colors hover:bg-admin-surface-hover hover:text-admin-canvas-fg"
        title="Zavřít oznámení"
        data-toast-id={item.id}
        onclick={() => close(item.id)}
      >
        <RiCloseLine class="size-5" aria-hidden="true" />
        <span class="sr-only">Zavřít oznámení</span>
      </button>
    </div>
  {/each}
</div>
