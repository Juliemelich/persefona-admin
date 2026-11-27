<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements'
  import { RiEyeCloseLine, RiEyeLine } from 'svelte-remixicon'
  import Label from './Label.svelte'

  let {
    label,
    id,
    value = $bindable(),
    element = $bindable(null),
    class: class_name,
    type = 'text',
    hint,
    error = '',
    ...props
  }: Omit<HTMLInputAttributes, 'id' | 'type'> & {
    id: string
    label: string
    type?: 'text' | 'email' | 'password'
    element?: HTMLInputElement | null
    hint?: string
    error?: string
  } = $props()

  let is_password_visible = $state(false)

  let input_type = $derived(type === 'password' && is_password_visible ? 'text' : type)
  let message_id = $derived(error || hint ? `${id}-message` : undefined)
</script>

<div class="grid gap-1.5 text-start {class_name}">
  <Label for={id}>{label}</Label>

  <div class="relative">
    <input
      bind:this={element}
      bind:value
      {...props}
      {id}
      type={input_type}
      aria-invalid={error ? 'true' : undefined}
      aria-describedby={message_id}
      class={[
        'block w-full rounded-lg border bg-admin-surface py-2.5 ps-3.5 leading-6 text-admin-canvas-fg shadow-xs focus:ring-0',
        type === 'password' ? 'pe-12' : 'pe-3.5',
        error
          ? 'border-admin-error-border focus:border-admin-error-border'
          : 'border-admin-control-border focus:border-admin-control-border',
      ]}
    />

    {#if type === 'password'}
      <button
        type="button"
        class="absolute inset-y-0 end-0 flex w-11 cursor-pointer items-center justify-center rounded-e-lg text-admin-canvas-muted transition-colors hover:text-admin-canvas-fg"
        aria-controls={id}
        aria-pressed={is_password_visible}
        title="Zobrazit heslo"
        onclick={() => (is_password_visible = !is_password_visible)}
      >
        <span aria-hidden="true">
          {#if is_password_visible}
            <RiEyeLine class="size-5" />
          {:else}
            <RiEyeCloseLine class="size-5" />
          {/if}
        </span>
        <span class="sr-only">Zobrazit heslo</span>
      </button>
    {/if}
  </div>

  {#if error}
    <p id={message_id} class="text-sm leading-5 text-admin-error">{error}</p>
  {:else if hint}
    <p id={message_id} class="text-sm leading-5 text-admin-canvas-muted">{hint}</p>
  {/if}
</div>
