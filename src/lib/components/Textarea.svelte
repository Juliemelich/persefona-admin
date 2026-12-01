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
    ...props
  }: Omit<HTMLTextareaAttributes, 'id'> & {
    id: string
    label: string
    hint?: string
    error?: string
  } = $props()

  let message_id = $derived(error || hint ? `${id}-message` : undefined)
</script>

<div class="grid gap-1.5 text-start {class_name}">
  <Label for={id}>{label}</Label>

  <textarea
    bind:value
    {...props}
    {id}
    aria-invalid={error ? 'true' : undefined}
    aria-describedby={message_id}
    class={[
      'block w-full rounded-lg border bg-admin-surface px-3.5 py-2.5 leading-6 text-admin-canvas-fg shadow-xs focus:ring-0',
      error
        ? 'border-admin-error-border focus:border-admin-error-border'
        : 'border-admin-control-border focus:border-admin-control-border',
    ]}></textarea>

  {#if error}
    <p id={message_id} class="text-sm leading-5 text-admin-error">{error}</p>
  {:else if hint}
    <p id={message_id} class="text-sm leading-5 text-admin-canvas-muted">{hint}</p>
  {/if}
</div>
