<script lang="ts" generics="T extends { id: string; title: string }">
  import { tick, type Snippet } from 'svelte'
  import { RiArrowDownLine, RiArrowUpLine } from 'svelte-remixicon'
  import { describe_place, focus_element, move_item } from '$lib/repeatable/repeatable'
  import Button from './Button.svelte'

  // A list put in order with buttons rather than drag and drop, so it works by keyboard without
  // another library. Moving only changes `items`; the page saves the order.
  let {
    id,
    items = $bindable(),
    item_noun,
    disabled = false,
    details,
    'aria-labelledby': labelled_by,
  }: {
    id: string
    items: T[]
    // „Kurz“ opens the announcement „Kurz Právo v praxi je na 3. místě ze 6.“; the buttons say
    // „Posunout nahoru: Právo v praxi“.
    item_noun: string
    disabled?: boolean
    // Shown under the title, such as the status of a course.
    details?: Snippet<[T]>
    'aria-labelledby'?: string
  } = $props()

  let announcement = $state('')

  async function move(index: number, to: number, direction: 'up' | 'down') {
    if (disabled || to < 0 || to >= items.length) {
      return
    }
    const item = items[index]
    items = move_item(items, index, to)
    announcement = `${item_noun} ${item.title} je ${describe_place(to, items.length)}.`
    await tick()
    // The pressed button stays focused, or the other one once its row reached the end of the list.
    const has_reached_end = direction === 'up' ? to === 0 : to === items.length - 1
    const focus_direction = has_reached_end ? (direction === 'up' ? 'down' : 'up') : direction
    focus_element(`${id}-${item.id}-${focus_direction}`)
  }
</script>

<ol class="grid gap-2" aria-labelledby={labelled_by}>
  {#each items as item, index (item.id)}
    <li
      class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-admin-surface-border bg-admin-surface px-3 py-2"
    >
      <span class="w-6 shrink-0 text-end font-semibold text-admin-canvas-muted tabular-nums">
        {index + 1}.
      </span>
      <!-- Narrower than 10rem the title would break inside words, so the buttons wrap below it. -->
      <div class="grid min-w-0 grow basis-40 grid-cols-1 gap-1">
        <span class="leading-6 font-medium wrap-break-word text-admin-canvas-fg">{item.title}</span>
        {@render details?.(item)}
      </div>
      <div class="ms-auto flex shrink-0 gap-1">
        <Button
          id="{id}-{item.id}-up"
          variant="ghost"
          size="icon-touch"
          aria-label="Posunout nahoru: {item.title}"
          title="Posunout nahoru"
          aria-disabled={disabled || index === 0}
          class="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
          onclick={() => move(index, index - 1, 'up')}
        >
          <RiArrowUpLine class="size-5" aria-hidden="true" />
        </Button>
        <Button
          id="{id}-{item.id}-down"
          variant="ghost"
          size="icon-touch"
          aria-label="Posunout dolů: {item.title}"
          title="Posunout dolů"
          aria-disabled={disabled || index === items.length - 1}
          class="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
          onclick={() => move(index, index + 1, 'down')}
        >
          <RiArrowDownLine class="size-5" aria-hidden="true" />
        </Button>
      </div>
    </li>
  {/each}
</ol>

<p role="status" class="sr-only">{announcement}</p>
