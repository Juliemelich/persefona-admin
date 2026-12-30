<script lang="ts" generics="Row">
  import { CARDS_BELOW_WIDTH, type TableColumn } from './table-columns'

  let {
    rows,
    get_key,
    columns,
    empty_text,
    'aria-labelledby': labelled_by,
  }: {
    rows: Row[]
    get_key: (row: Row) => string | number
    columns: TableColumn<Row>[]
    empty_text: string
    'aria-labelledby'?: string
  } = $props()

  // Only one of the two is ever in the page, so ids and names in the cells stay unique.
  let has_cards = $state(false)

  function watch_width(element: HTMLElement) {
    const measure = () => {
      has_cards = element.clientWidth < CARDS_BELOW_WIDTH
    }
    measure()
    // The change waits for the next frame: made at once, it would change the height of the observed
    // element and the browser would report a ResizeObserver loop.
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    })
    observer.observe(element)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }

  let titles = $derived(columns.filter(({ card }) => card === 'title'))
  let statuses = $derived(columns.filter(({ card }) => card === 'status'))
  let fields = $derived(columns.filter(({ card }) => card === 'field'))
  let actions = $derived(columns.filter(({ card }) => card === 'actions'))
</script>

<div class="w-full min-w-0" {@attach watch_width}>
  {#if has_cards}
    {#if rows.length > 0}
      <!-- The role is explicit because Safari drops it from lists without bullets. -->
      <ul role="list" class="grid grid-cols-1 gap-3" aria-labelledby={labelled_by}>
        {#each rows as row, index (get_key(row))}
          {@const context = { is_card: true, index }}
          <li
            class="grid grid-cols-1 gap-3 rounded-xl border border-admin-surface-border bg-admin-surface p-4 text-sm leading-5 text-admin-canvas-muted shadow-sm"
          >
            <div class="grid grid-cols-1 gap-2">
              {#each titles as column (column.label)}
                <!-- The padding makes the link a 44 px target without moving anything around it. -->
                <div
                  class="-my-2.5 text-base leading-6 wrap-anywhere [&_a]:inline-block [&_a]:py-2.5"
                >
                  {@render column.cell(row, context)}
                </div>
              {/each}
              {#each statuses as column (column.label)}
                <div>{@render column.cell(row, context)}</div>
              {/each}
            </div>
            {#if fields.length > 0}
              <dl class="grid grid-cols-1 gap-2">
                {#each fields as column (column.label)}
                  <div class="flex flex-wrap gap-x-2 gap-y-1">
                    <dt class="font-medium text-admin-canvas-fg">{column.label}:</dt>
                    <dd class="min-w-0 wrap-anywhere">{@render column.cell(row, context)}</dd>
                  </div>
                {/each}
              </dl>
            {/if}
            {#each actions as column (column.label)}
              <div class="flex flex-wrap items-center gap-2">
                {@render column.cell(row, context)}
              </div>
            {/each}
          </li>
        {/each}
      </ul>
    {:else}
      <p
        class="rounded-xl border border-admin-surface-border bg-admin-surface p-4 text-center text-sm leading-5 text-admin-canvas-muted shadow-sm"
      >
        {empty_text}
      </p>
    {/if}
  {:else}
    <div class="w-full overflow-hidden rounded-xl border border-admin-surface-border shadow-sm">
      <div class="w-full overflow-x-auto">
        <table class="w-full" aria-labelledby={labelled_by}>
          <thead
            class="[&_th]:bg-admin-canvas [&_th]:px-4 [&_th]:py-3 [&_th]:text-start [&_th]:text-xs [&_th]:leading-4.5 [&_th]:font-medium [&_th]:text-admin-canvas-muted"
          >
            <tr>
              {#each columns as column (column.label)}
                <th
                  scope="col"
                  class={[column.card === 'actions' && 'w-1 text-end!', column.head_class]}
                >
                  {column.label}
                </th>
              {/each}
            </tr>
          </thead>
          <tbody
            class="bg-admin-surface [&_td]:border-t [&_td]:border-admin-surface-border [&_td]:px-4 [&_td]:py-4 [&_td]:align-top [&_td]:text-sm [&_td]:leading-5 [&_td]:text-admin-canvas-muted"
          >
            {#each rows as row, index (get_key(row))}
              {@const context = { is_card: false, index }}
              <tr>
                {#each columns as column (column.label)}
                  <td class={[column.card === 'actions' && 'text-end', column.class]}>
                    {#if column.card === 'actions'}
                      <div class="flex flex-nowrap items-center justify-end gap-1">
                        {@render column.cell(row, context)}
                      </div>
                    {:else}
                      {@render column.cell(row, context)}
                    {/if}
                  </td>
                {/each}
              </tr>
            {:else}
              <tr>
                <td colspan={columns.length} class="text-center">{empty_text}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  {/if}
</div>
