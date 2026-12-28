<script lang="ts">
  import { onMount } from 'svelte'
  import { get_documents } from '$lib/api/documents'
  import { get_pages } from '$lib/api/pages'
  import { get_placement, put_placement } from '$lib/api/placements'
  import Alert from '$lib/components/Alert.svelte'
  import LinkedItemsEditor from '$lib/components/LinkedItemsEditor.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import {
    MAX_PLACEMENT_ITEMS,
    PLACEMENTS,
    PLACEMENT_TEXTS,
    to_linked_item,
    type LinkedItem,
  } from '$lib/pages/placements'
  import { toast } from '$lib/toast.svelte'
  import type { AdminPlacementItem, PlacementName } from '../../types/page'

  const EMPTY: Record<PlacementName, LinkedItem[]> = { legal: [], help: [], education: [] }

  let saved = $state<Record<PlacementName, LinkedItem[]>>({ ...EMPTY })
  let is_loading = $state(true)
  let has_loading_failed = $state(false)
  let options = $state<LinkedItem[]>([])
  let options_state = $state<'loading' | 'ok' | 'error'>('loading')

  const to_items = (items: AdminPlacementItem[]) =>
    items.map((item) => to_linked_item(item.kind, item))

  onMount(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    Promise.all(PLACEMENTS.map((placement) => get_placement(placement, signal))).then(
      (responses) => {
        for (const { data } of responses) {
          saved[data.placement] = to_items(data.items)
        }
        is_loading = false
      },
      (error) => {
        if (signal.aborted) {
          return
        }
        console.error(error)
        has_loading_failed = true
        is_loading = false
      }
    )
    Promise.all([get_pages(signal), get_documents(signal)]).then(
      ([pages, documents]) => {
        options = [
          ...pages.data.map((page) => to_linked_item('page', page)),
          ...documents.data.map((document) => to_linked_item('document', document)),
        ]
        options_state = 'ok'
      },
      (error) => {
        if (!signal.aborted) {
          console.error(error)
          options_state = 'error'
        }
      }
    )
    return () => abort_controller.abort()
  })

  async function save(placement: PlacementName, items: LinkedItem[]) {
    const { data } = await put_placement(placement, {
      items: items.map(({ kind, record_id }) => ({ kind, id: record_id })),
    })
    saved[placement] = to_items(data.items)
    toast.success(`Seznam ${PLACEMENT_TEXTS[placement].title} byl uložen. Na webu je vidět hned.`)
    return saved[placement]
  }
</script>

<svelte:head>
  <title>Umístění | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Umístění"
    description="Místa webu, kde jsou odkazy na stránky a dokumenty. Každý seznam se ukládá zvlášť. Stejný odkaz může být na více místech."
  />

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání umístění…</p>
      {#each PLACEMENTS as placement (placement)}
        <Skeleton type="card" class="h-64" />
      {/each}
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Umístění se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    {#each PLACEMENTS as placement (placement)}
      <LinkedItemsEditor
        id="placement-{placement}"
        title={PLACEMENT_TEXTS[placement].title}
        description={PLACEMENT_TEXTS[placement].description}
        saved={saved[placement]}
        {options}
        {options_state}
        max_items={MAX_PLACEMENT_ITEMS}
        add_label="Přidat stránku nebo dokument"
        empty_text="Seznam je zatím prázdný."
        onsave={(items) => save(placement, items)}
      />
    {/each}
  {/if}
</div>
