<script lang="ts">
  import { tick } from 'svelte'
  import { RiAddLine, RiArrowDownLine, RiArrowUpLine, RiDeleteBinLine } from 'svelte-remixicon'
  import {
    describe_place,
    focus_element,
    get_focus_index_after_remove,
    move_item,
    next_key,
    remove_item,
  } from '$lib/repeatable/repeatable'
  import Button from './Button.svelte'
  import Input from './Input.svelte'

  type Item = { key: number; value: string }

  // A list of short texts. Each row is one field with buttons to move it up or down and to remove
  // it; the buttons work by keyboard, with no drag and drop.
  let {
    id,
    field,
    label,
    hint,
    lang,
    items = $bindable(),
    max_items,
    add_label = 'Přidat položku',
    errors = {},
    disabled = false,
    onchange,
    onblur,
  }: {
    id: string
    // The API's name of the list: a row's error is `errors[`${field}[${index}]`]` and the list's own
    // error `errors[field]`.
    field: string
    label: string
    hint?: string
    // Language of the edited texts when it is not Czech, for spell checking and screen readers.
    lang?: string
    items: Item[]
    max_items: number
    add_label?: string
    errors?: Record<string, string>
    disabled?: boolean
    // Called after every edit: typing, adding, moving or removing a row.
    onchange?: () => void
    // Called with the error key of the row that lost the focus.
    onblur?: (name: string) => void
  } = $props()

  // Read out once after a row moves or goes, as the focus alone does not tell where it went.
  let announcement = $state('')

  let list_error = $derived(errors[field] ?? '')
  let is_full = $derived(items.length >= max_items)
  let described_by = $derived(
    [hint && `${id}-hint`, list_error && `${id}-error`].filter(Boolean).join(' ') || undefined
  )

  const row_id = (key: number) => `${id}-${key}`

  async function add() {
    if (disabled || is_full) {
      return
    }
    const key = next_key()
    items = [...items, { key, value: '' }]
    announcement = ''
    onchange?.()
    await tick()
    focus_element(row_id(key))
  }

  async function move(index: number, to: number, direction: 'up' | 'down') {
    if (disabled || to < 0 || to >= items.length) {
      return
    }
    const item = items[index]
    items = move_item(items, index, to)
    announcement = `Položka ${item.value.trim() ? `„${item.value.trim()}“` : 'bez textu'} je ${describe_place(to, items.length)}.`
    onchange?.()
    await tick()
    // The pressed button stays focused, or the other one once its row reached the end of the list.
    const has_reached_end = direction === 'up' ? to === 0 : to === items.length - 1
    focus_element(
      `${row_id(item.key)}-${has_reached_end ? (direction === 'up' ? 'down' : 'up') : direction}`
    )
  }

  async function remove(index: number) {
    if (disabled) {
      return
    }
    items = remove_item(items, index)
    announcement = `Položka ${index + 1} byla odebrána.`
    onchange?.()
    await tick()
    const focus_index = get_focus_index_after_remove(index, items.length)
    focus_element(focus_index === null ? `${id}-add` : row_id(items[focus_index].key))
  }
</script>

<fieldset class="grid min-w-0 gap-3" aria-describedby={described_by}>
  <legend class="label mb-1.5">{label}</legend>
  {#if hint}
    <p id="{id}-hint" class="-mt-1.5 text-sm leading-5 text-admin-canvas-muted">{hint}</p>
  {/if}

  {#if items.length > 0}
    <ol class="grid gap-3">
      {#each items as item, index (item.key)}
        <li class="grid gap-2 sm:flex sm:items-start">
          <Input
            id={row_id(item.key)}
            label="{label}, položka {index + 1}"
            hide_label
            autocomplete="off"
            {lang}
            class="min-w-0 sm:flex-1"
            bind:value={item.value}
            {disabled}
            error={errors[`${field}[${index}]`] ?? ''}
            oninput={() => onchange?.()}
            onblur={() => onblur?.(`${field}[${index}]`)}
          />
          <div class="flex shrink-0 justify-end gap-1">
            <Button
              id="{row_id(item.key)}-up"
              variant="ghost"
              size="icon-touch"
              aria-label="Posunout položku {index + 1} nahoru"
              title="Posunout nahoru"
              aria-disabled={disabled || index === 0}
              class="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              onclick={() => move(index, index - 1, 'up')}
            >
              <RiArrowUpLine class="size-5" aria-hidden="true" />
            </Button>
            <Button
              id="{row_id(item.key)}-down"
              variant="ghost"
              size="icon-touch"
              aria-label="Posunout položku {index + 1} dolů"
              title="Posunout dolů"
              aria-disabled={disabled || index === items.length - 1}
              class="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              onclick={() => move(index, index + 1, 'down')}
            >
              <RiArrowDownLine class="size-5" aria-hidden="true" />
            </Button>
            <Button
              variant="danger"
              size="icon-touch"
              aria-label="Odebrat položku {index + 1}"
              title="Odebrat"
              aria-disabled={disabled}
              class="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              onclick={() => remove(index)}
            >
              <RiDeleteBinLine class="size-5" aria-hidden="true" />
            </Button>
          </div>
        </li>
      {/each}
    </ol>
  {/if}

  {#if list_error}
    <p id="{id}-error" class="text-sm leading-5 text-admin-error">{list_error}</p>
  {/if}

  <div class="flex flex-wrap items-center gap-3">
    <Button
      id="{id}-add"
      variant="secondary"
      disabled={disabled || is_full}
      aria-describedby={is_full ? `${id}-full` : undefined}
      class="disabled:cursor-not-allowed disabled:opacity-50"
      onclick={add}
    >
      <RiAddLine class="size-5" aria-hidden="true" />
      {add_label}
    </Button>
    {#if is_full}
      <p id="{id}-full" class="text-sm leading-5 text-admin-canvas-muted">
        Víc položek přidat nejde, nejvýše {max_items}.
      </p>
    {/if}
  </div>

  <p role="status" class="sr-only">{announcement}</p>
</fieldset>
