<script lang="ts">
  import { tick, untrack } from 'svelte'
  import { RiAddLine } from 'svelte-remixicon'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiValidationError } from '$lib/errors'
  import { get_page_error_message, get_page_field_errors } from '$lib/pages/page-messages'
  import { ITEM_KIND_LABELS, type LinkedItem } from '$lib/pages/placements'
  import ArticleStatusBadge from './ArticleStatusBadge.svelte'
  import Alert from './Alert.svelte'
  import Button from './Button.svelte'
  import Card from './Card.svelte'
  import CardTitle from './CardTitle.svelte'
  import ConfirmDialog from './ConfirmDialog.svelte'
  import Label from './Label.svelte'
  import OrderList from './OrderList.svelte'
  import Spinner from './Spinner.svelte'

  // An ordered list of links to pages and documents: the attachments of a page, or one placement.
  // Adding, removing and moving stays in this card until it is saved, all of it with one request.
  let {
    id,
    title,
    description,
    saved,
    options,
    options_state,
    max_items,
    add_label,
    empty_text,
    is_public = true,
    disabled = false,
    is_saving = $bindable(false),
    onsave,
  }: {
    id: string
    title: string
    description: string
    // The stored list, as the API returned it last.
    saved: LinkedItem[]
    // Everything that can be added, in the order offered.
    options: LinkedItem[]
    options_state: 'loading' | 'ok' | 'error'
    max_items: number
    add_label: string
    empty_text: string
    // Whether the list itself is on the website, so removing a link shows there once saved.
    is_public?: boolean
    disabled?: boolean
    is_saving?: boolean
    // Stores the list, updates `saved` and resolves the stored items. Rejects with the API error.
    onsave: (items: LinkedItem[]) => Promise<LinkedItem[]>
  } = $props()

  let items = $state<LinkedItem[]>(untrack(() => [...saved]))
  let selected_id = $state('')
  let announcement = $state('')
  let save_error = $state('')
  let add_select = $state<HTMLSelectElement | null>(null)

  const confirmation = new Confirmation()

  let is_busy = $derived(disabled || is_saving)
  let is_dirty = $derived(
    items.length !== saved.length || items.some((item, index) => item.id !== saved[index].id)
  )
  let is_full = $derived(items.length >= max_items)
  let has_draft = $derived(items.some(({ status }) => status === 'draft'))
  let available = $derived(options.filter((option) => !items.some((item) => item.id === option.id)))
  let groups = $derived(
    (['page', 'document'] as const)
      .map((kind) => ({
        kind,
        label: kind === 'page' ? 'Stránky' : 'Dokumenty PDF',
        options: available.filter((option) => option.kind === kind),
      }))
      .filter((group) => group.options.length > 0)
  )

  const option_label = ({ title: option_title, status }: LinkedItem) =>
    status === 'draft' ? `${option_title} (koncept)` : option_title

  async function add_item() {
    const item = available.find((option) => option.id === selected_id)
    if (is_busy || is_full || !item) {
      return
    }
    items = [...items, item]
    selected_id = ''
    save_error = ''
    announcement = `${item.title}: přidáno na ${items.length}. místo. Změnu uložte tlačítkem Uložit seznam.`
    // Focus stays on the picker, ready for the next one.
    await tick()
    add_select?.focus()
  }

  async function remove_item(item: LinkedItem) {
    if (is_busy) {
      return
    }
    const is_on_web =
      is_public &&
      item.status === 'published' &&
      saved.some(({ id: saved_id }) => saved_id === item.id)
    const is_confirmed = await confirmation.ask({
      title: 'Odebrat ze seznamu',
      text: `Odebrat „${item.title}“ ze seznamu ${title}? ${is_on_web ? 'Po uložení odkaz z tohoto místa na webu zmizí. ' : ''}${item.kind === 'page' ? 'Stránka sama zůstane.' : 'Dokument sám zůstane.'}`,
      confirm_label: 'Odebrat',
    })
    const index = items.findIndex((other) => other.id === item.id)
    if (!is_confirmed || index === -1 || is_busy) {
      return
    }
    items = items.filter((other) => other.id !== item.id)
    save_error = ''
    announcement = `${item.title}: odebráno. Změnu uložte tlačítkem Uložit seznam.`
    await tick()
    // Focus moves to the neighbouring row, or to the picker when the list is empty.
    const next = items[Math.min(index, items.length - 1)]
    const target = next ? document.getElementById(`${id}-remove-${next.id}`) : add_select
    target?.focus()
  }

  async function save() {
    if (is_busy || !is_dirty) {
      return
    }
    const sent = items
    save_error = ''
    is_saving = true
    try {
      items = [...(await onsave(sent))]
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        // `items[3]` points at a row; name the link rather than the position.
        save_error = Object.entries(get_page_field_errors(error))
          .map(([field, message]) => {
            const index = /\[(\d+)\]/.exec(field)?.[1]
            const row = index === undefined ? undefined : sent[Number(index)]
            return row ? `${row.title}: ${message}` : message
          })
          .join(' ')
      } else {
        save_error = get_page_error_message(error)
      }
    }
    is_saving = false
  }
</script>

<Card element="section" class="grid gap-5" aria-labelledby="{id}-heading">
  <CardTitle id="{id}-heading">{title}</CardTitle>

  <p class="leading-6 text-admin-canvas-muted">{description}</p>

  {#if items.length > 0}
    <OrderList
      id="{id}-order"
      bind:items
      item_noun="Odkaz"
      disabled={is_busy}
      aria-labelledby="{id}-heading"
    >
      {#snippet details(item)}
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span class="text-sm leading-5 text-admin-canvas-muted"
            >{ITEM_KIND_LABELS[item.kind]}</span
          >
          <ArticleStatusBadge status={item.status} />
          {#if item.status === 'draft'}
            <span class="text-sm leading-5 font-semibold">Na webu není vidět</span>
          {/if}
        </div>
        <Button
          id="{id}-remove-{item.id}"
          variant="secondary"
          size="sm"
          disabled={is_busy}
          class="w-fit disabled:cursor-not-allowed disabled:opacity-50"
          aria-label="Odebrat ze seznamu: {item.title}"
          onclick={() => remove_item(item)}
        >
          Odebrat
        </Button>
      {/snippet}
    </OrderList>
    {#if has_draft}
      <p class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
        Koncepty web vynechá. Ukážou se samy, jakmile je publikujete.
      </p>
    {/if}
  {:else}
    <p class="leading-6">{empty_text}</p>
  {/if}

  <p role="status" class="sr-only">{announcement}</p>

  <div class="grid gap-1.5">
    <Label for="{id}-add">{add_label}</Label>
    <div class="flex flex-wrap items-center gap-3">
      <select
        id="{id}-add"
        bind:this={add_select}
        bind:value={selected_id}
        disabled={is_busy || is_full || options_state !== 'ok'}
        aria-describedby="{id}-add-hint"
        class="block w-full max-w-md min-w-0 rounded-lg border border-admin-control-border bg-admin-surface py-2.5 ps-3.5 pe-10 leading-6 text-admin-canvas-fg shadow-xs focus:border-admin-control-border focus:ring-0 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <option value="">Vyberte ze seznamu</option>
        {#each groups as group (group.kind)}
          <optgroup label={group.label}>
            {#each group.options as option (option.id)}
              <option value={option.id}>{option_label(option)}</option>
            {/each}
          </optgroup>
        {/each}
      </select>
      <Button
        variant="secondary"
        disabled={is_busy || is_full || selected_id === ''}
        class="disabled:cursor-not-allowed disabled:opacity-50"
        aria-label="Přidat do seznamu {title}"
        onclick={add_item}
      >
        <span aria-hidden="true"><RiAddLine class="size-5" /></span>
        Přidat
      </Button>
    </div>
    <p id="{id}-add-hint" class="text-sm leading-5 text-admin-canvas-muted">
      {#if options_state === 'error'}
        Nabídku se nepodařilo načíst. Obnovte stránku.
      {:else if is_full}
        Seznam může mít nejvýše {max_items} položek.
      {:else if options_state === 'ok' && options.length === 0}
        Zatím není co přidat.
      {:else if options_state === 'ok' && available.length === 0}
        Všechno už v seznamu je.
      {:else}
        Nabízí jen to, co v seznamu ještě není.
      {/if}
    </p>
  </div>

  {#if save_error}
    <Alert title="Seznam se nepodařilo uložit" text={save_error} />
  {/if}

  <div class="flex flex-wrap items-center gap-4">
    <Button
      disabled={!is_dirty || is_busy}
      aria-busy={is_saving}
      aria-label="Uložit seznam {title}"
      aria-describedby={is_dirty ? undefined : `${id}-save-hint`}
      class="disabled:cursor-not-allowed disabled:opacity-50"
      onclick={save}
    >
      {#if is_saving}
        <Spinner class="size-4" />
      {/if}
      Uložit seznam
    </Button>
    <p role="status" class="leading-6 text-admin-canvas-muted">
      {#if is_saving}Ukládání seznamu…{/if}
    </p>
  </div>
  {#if !is_dirty}
    <p id="{id}-save-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
      Žádné neuložené změny.
    </p>
  {/if}
</Card>

<ConfirmDialog {confirmation} />
