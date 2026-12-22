<script lang="ts">
  import type { HTMLTextareaAttributes } from 'svelte/elements'
  import Label from './Label.svelte'

  let {
    label,
    id,
    value = $bindable(),
    class: class_name,
    hint,
    error = '',
    hide_label = false,
    max_length,
    ...props
  }: Omit<HTMLTextareaAttributes, 'id'> & {
    id: string
    label: string
    hint?: string
    error?: string
    // Keeps the label for assistive technology only, where the surroundings already name the field.
    hide_label?: boolean
    // Shows a character counter under the field. The browser does not cut the text at the limit,
    // so a pasted text stays whole and the error says what to shorten.
    max_length?: number
  } = $props()

  let message_id = $derived(error || hint ? `${id}-message` : undefined)
  let counter_id = $derived(max_length === undefined ? undefined : `${id}-counter`)
  let described_by = $derived([message_id, counter_id].filter(Boolean).join(' ') || undefined)
  // Counted like the API, by characters rather than UTF-16 code units.
  let length = $derived([...String(value ?? '')].length)
</script>

<div class="grid gap-1.5 text-start {class_name}">
  <Label for={id} class={hide_label ? 'sr-only' : undefined}>{label}</Label>

  <textarea
    bind:value
    {...props}
    {id}
    aria-invalid={error ? 'true' : undefined}
    aria-describedby={described_by}
    class={[
      'block w-full rounded-lg border bg-admin-surface px-3.5 py-2.5 leading-6 text-admin-canvas-fg shadow-xs focus:ring-0',
      error
        ? 'border-admin-error-border focus:border-admin-error-border'
        : 'border-admin-control-border focus:border-admin-control-border',
    ]}></textarea>

  {#if max_length === undefined}
    {@render message()}
  {:else}
    <div class="flex items-start justify-between gap-3">
      {@render message()}
      <p
        id={counter_id}
        class={[
          'ms-auto shrink-0 text-sm leading-5 tabular-nums',
          length > max_length ? 'font-semibold text-admin-error' : 'text-admin-canvas-muted',
        ]}
      >
        {length} / {max_length} znaků
      </p>
    </div>
  {/if}
</div>

{#snippet message()}
  {#if error}
    <p id={message_id} class="text-sm leading-5 text-admin-error">{error}</p>
  {:else if hint}
    <p id={message_id} class="text-sm leading-5 text-admin-canvas-muted">{hint}</p>
  {/if}
{/snippet}
