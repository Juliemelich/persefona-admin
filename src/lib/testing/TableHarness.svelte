<script lang="ts">
  import type { TableCellContext } from '../components/table-columns'
  import Table from '../components/Table.svelte'

  type Item = { id: string; title: string; status: string; slug: string; place: string }

  // A list of the kind the pages have, for the tests of the table.
  let { rows }: { rows: Item[] } = $props()
</script>

{#snippet title_cell(item: Item)}
  <a href="#{item.id}">{item.title}</a>
{/snippet}
{#snippet slug_cell(item: Item)}{item.slug}{/snippet}
{#snippet status_cell(item: Item)}{item.status}{/snippet}
{#snippet place_cell(item: Item, { index }: TableCellContext)}{index + 1}. {item.place}{/snippet}
{#snippet actions_cell(item: Item, { is_card }: TableCellContext)}
  <button class={is_card ? 'size-11' : 'size-8'} aria-label="Smazat {item.title}">x</button>
{/snippet}

<h2 id="items-heading">Položky</h2>
<Table
  {rows}
  get_key={(item) => item.id}
  columns={[
    { label: 'Název', cell: title_cell, card: 'title' },
    { label: 'Slug', cell: slug_cell, card: 'hidden' },
    { label: 'Místo', cell: place_cell, card: 'field' },
    { label: 'Stav', cell: status_cell, card: 'status' },
    { label: 'Akce', cell: actions_cell, card: 'actions' },
  ]}
  empty_text="Nic tu není."
  aria-labelledby="items-heading"
/>
