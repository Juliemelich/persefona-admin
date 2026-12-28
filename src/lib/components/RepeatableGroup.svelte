<script lang="ts" generics="T extends { key: number }">
  import { tick, type Snippet } from 'svelte'
  import { RiAddLine, RiArrowDownLine, RiArrowUpLine, RiDeleteBinLine } from 'svelte-remixicon'
  import {
    describe_place,
    focus_element,
    get_focus_index_after_remove,
    move_item,
    remove_item,
  } from '$lib/repeatable/repeatable'
  import Button from './Button.svelte'

  const FIRST_FIELD = 'input, select, textarea'

  // A list of items with several fields each, such as the blocks of a course program. Each item is
  // a fieldset named „Blok 2“, with the same buttons as RepeatableList to move or remove it.
  let {
    id,
    field,
    label,
    hint,
    item_name,
    item_accusative,
    items = $bindable(),
    create_item,
    max_items,
    add_label,
    errors = {},
    disabled = false,
    can_move = true,
    fields,
    onchange,
  }: {
    id: string
    // The API's name of the list; the list's own error is `errors[field]`. Errors of an item's
    // fields belong to the `fields` snippet.
    field: string
    label: string
    hint?: string
    // „Blok“ names the item in its legend, „blok“ in the buttons: „Odebrat blok 2“.
    item_name: string
    item_accusative: string
    items: T[]
    create_item: () => T
    max_items: number
    add_label: string
    errors?: Record<string, string>
    disabled?: boolean
    // False for a list the API sorts by itself, where an order set by hand would not last.
    can_move?: boolean
    // The fields of one item. Their ids should start with `${id}-${item.key}`.
    fields: Snippet<[T, number]>
    onchange?: () => void
  } = $props()

  let announcement = $state('')

  let list_error = $derived(errors[field] ?? '')
  let is_full = $derived(items.length >= max_items)
  let described_by = $derived(
    [hint && `${id}-hint`, list_error && `${id}-error`].filter(Boolean).join(' ') || undefined
  )

  const item_id = (key: number) => `${id}-${key}`

  async function add() {
    if (disabled || is_full) {
      return
    }
    const item = create_item()
    items = [...items, item]
    announcement = ''
    onchange?.()
    await tick()
    focus_element(item_id(item.key), FIRST_FIELD)
  }

  async function move(index: number, to: number, direction: 'up' | 'down') {
    if (disabled || to < 0 || to >= items.length) {
      return
    }
    const item = items[index]
    items = move_item(items, index, to)
    announcement = `${item_name} je ${describe_place(to, items.length)}.`
    onchange?.()
    await tick()
    const has_reached_end = direction === 'up' ? to === 0 : to === items.length - 1
    focus_element(
      `${item_id(item.key)}-${has_reached_end ? (direction === 'up' ? 'down' : 'up') : direction}`
    )
  }

  async function remove(index: number) {
    if (disabled) {
      return
    }
    items = remove_item(items, index)
    announcement = `Odebráno: ${item_name} ${index + 1}.`
    onchange?.()
    await tick()
    const focus_index = get_focus_index_after_remove(index, items.length)
    if (focus_index === null) {
      focus_element(`${id}-add`)
    } else {
      focus_element(item_id(items[focus_index].key), FIRST_FIELD)
    }
  }
</script>

<div
  class="grid min-w-0 gap-4"
  role="group"
  aria-labelledby="{id}-label"
  aria-describedby={described_by}
>
  <div class="grid gap-1.5">
    <p id="{id}-label" class="label">{label}</p>
    {#if hint}
      <p id="{id}-hint" class="text-sm leading-5 text-admin-canvas-muted">{hint}</p>
    {/if}
  </div>

  {#each items as item, index (item.key)}
    <fieldset
      id={item_id(item.key)}
      class="grid min-w-0 gap-4 rounded-lg border border-admin-surface-border p-4"
    >
      <legend class="px-1 font-semibold">{item_name} {index + 1}</legend>

      {@render fields(item, index)}

      <div class="flex flex-wrap justify-end gap-1">
        {#if can_move}
          <Button
            id="{item_id(item.key)}-up"
            variant="ghost"
            size="icon-touch"
            aria-label="Posunout {item_accusative} {index + 1} nahoru"
            title="Posunout nahoru"
            aria-disabled={disabled || index === 0}
            class="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            onclick={() => move(index, index - 1, 'up')}
          >
            <RiArrowUpLine class="size-5" aria-hidden="true" />
          </Button>
          <Button
            id="{item_id(item.key)}-down"
            variant="ghost"
            size="icon-touch"
            aria-label="Posunout {item_accusative} {index + 1} dolů"
            title="Posunout dolů"
            aria-disabled={disabled || index === items.length - 1}
            class="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            onclick={() => move(index, index + 1, 'down')}
          >
            <RiArrowDownLine class="size-5" aria-hidden="true" />
          </Button>
        {/if}
        <Button
          variant="danger"
          size="icon-touch"
          aria-label="Odebrat {item_accusative} {index + 1}"
          title="Odebrat"
          aria-disabled={disabled}
          class="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
          onclick={() => remove(index)}
        >
          <RiDeleteBinLine class="size-5" aria-hidden="true" />
        </Button>
      </div>
    </fieldset>
  {/each}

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
        Víc přidat nejde, nejvýše {max_items}.
      </p>
    {/if}
  </div>

  <p role="status" class="sr-only">{announcement}</p>
</div>
