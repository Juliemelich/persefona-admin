<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements'
  import { untrack } from 'svelte'
  import { on } from 'svelte/events'
  import { RiEyeCloseLine, RiEyeLine } from 'svelte-remixicon'
  import Label from './Label.svelte'

  let {
    label,
    id,
    value = $bindable(),
    element = $bindable(null),
    is_incomplete = $bindable(false),
    class: class_name,
    type = 'text',
    hint,
    error = '',
    hide_label = false,
    max_length,
    ...props
  }: Omit<HTMLInputAttributes, 'id' | 'type'> & {
    id: string
    label: string
    // With `number`, a bound value is a number, or null while the field is empty or not a number.
    // With `date`, it is `YYYY-MM-DD`, or '' while the field is empty or incomplete.
    // With `time`, it is `HH:MM`, or '' while the field is empty or incomplete.
    type?: 'text' | 'email' | 'password' | 'number' | 'date' | 'time'
    element?: HTMLInputElement | null
    // True while a date or time is typed only in part, or a number is not a number, such as „2025e“.
    // The value is the same as for an empty field then.
    is_incomplete?: boolean
    hint?: string
    error?: string
    // Keeps the label for assistive technology only, where the surroundings already name the field.
    hide_label?: boolean
    // Shows a character counter under the field. The browser does not cut the text at the limit,
    // so a pasted text stays whole and the error says what to shorten.
    max_length?: number
  } = $props()

  let is_password_visible = $state(false)

  // The browser fires no `input` while the value stays empty, so what is being typed is checked after
  // every key too. Listening here keeps the handlers a form passes in.
  $effect(() => {
    if (!element || !['date', 'time', 'number'].includes(type)) {
      return
    }
    const input = element
    const check = () => {
      if (untrack(() => is_incomplete) !== input.validity.badInput) {
        is_incomplete = input.validity.badInput
      }
    }
    check()
    const stop = (['input', 'keyup', 'blur'] as const).map((name) =>
      on(input, name, check, { capture: true })
    )
    return () => {
      stop.forEach((off) => off())
      is_incomplete = false
    }
  })

  let input_type = $derived(type === 'password' && is_password_visible ? 'text' : type)
  let message_id = $derived(error || hint ? `${id}-message` : undefined)
  let counter_id = $derived(max_length === undefined ? undefined : `${id}-counter`)
  let described_by = $derived([message_id, counter_id].filter(Boolean).join(' ') || undefined)
  // Counted like the API, by characters rather than UTF-16 code units.
  let length = $derived([...String(value ?? '')].length)
</script>

<div class="grid gap-1.5 text-start {class_name}">
  <Label for={id} class={hide_label ? 'sr-only' : undefined}>{label}</Label>

  <div class="relative">
    <input
      bind:this={element}
      bind:value
      {...props}
      {id}
      type={input_type}
      aria-invalid={error ? 'true' : undefined}
      aria-describedby={described_by}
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
