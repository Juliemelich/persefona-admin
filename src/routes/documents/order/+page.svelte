<script lang="ts">
  import { onMount } from 'svelte'
  import { get_placement, put_placement } from '$lib/api/placements'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import LeaveGuard from '$lib/components/LeaveGuard.svelte'
  import OrderList from '$lib/components/OrderList.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import { get_page_action_error } from '$lib/pages/page-messages'
  import {
    ITEM_KIND_LABELS,
    PLACEMENTS,
    PLACEMENT_TEXTS,
    merge_order,
    to_linked_item,
    type LinkedItem,
  } from '$lib/pages/placements'
  import { toast } from '$lib/toast.svelte'
  import type { AdminPlacementItem, PlacementName } from '../../../types/page'

  type Lists = Record<PlacementName, LinkedItem[]>
  const EMPTY: Lists = { legal: [], help_violence: [], help_anger: [], education: [] }

  let lists = $state<Lists>({ ...EMPTY })
  let saved = $state<Lists>({ ...EMPTY })
  let is_loading = $state(true)
  let has_loading_failed = $state(false)
  let is_saving = $state(false)
  let save_error = $state('')

  const to_items = (items: AdminPlacementItem[]) =>
    items.map((item) => to_linked_item(item.kind, item))
  const ids = (items: LinkedItem[]) => items.map(({ id }) => id).join()

  function show(placement: PlacementName, items: AdminPlacementItem[]) {
    saved[placement] = to_items(items)
    lists[placement] = to_items(items)
  }

  let changed = $derived(
    PLACEMENTS.filter((placement) => ids(lists[placement]) !== ids(saved[placement]))
  )

  onMount(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    Promise.all(PLACEMENTS.map((placement) => get_placement(placement, signal))).then(
      (responses) => {
        for (const { data } of responses) {
          show(data.placement, data.items)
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
    return () => abort_controller.abort()
  })

  async function save() {
    if (is_saving || changed.length === 0) {
      return
    }
    is_saving = true
    save_error = ''
    try {
      for (const placement of changed) {
        // The API stores whole lists. Only the order is taken from this screen, so a link added or
        // removed meanwhile in a form stays that way.
        const current = to_items((await get_placement(placement)).data.items)
        const { data } = await put_placement(placement, {
          items: merge_order(lists[placement], current).map(({ kind, record_id }) => ({
            kind,
            id: record_id,
          })),
        })
        show(placement, data.items)
      }
      toast.success('Pořadí je uložené a na webu.')
    } catch (error) {
      console.error(error)
      save_error = get_page_action_error(error)
    }
    is_saving = false
  }
</script>

<svelte:head>
  <title>Změnit pořadí | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-3xl grid-cols-1 gap-6 px-4 py-8 md:px-8">
  <PageHeader
    title="Změnit pořadí"
    description="V tomto pořadí jsou odkazy na webu. Posouvejte je šipkami a nakonec pořadí uložte."
    back={{ href: '/documents', label: 'Zpět na stránky a dokumenty' }}
  />

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání pořadí…</p>
      {#each PLACEMENTS as placement (placement)}
        <Skeleton type="card" class="h-32" />
      {/each}
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Pořadí se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    {#each PLACEMENTS as placement (placement)}
      <Card element="section" class="grid gap-4" aria-labelledby="{placement}-heading">
        <CardTitle id="{placement}-heading">{PLACEMENT_TEXTS[placement].title}</CardTitle>
        {#if lists[placement].length === 0}
          <p class="leading-6 text-admin-canvas-muted">Zatím tu není žádný odkaz.</p>
        {:else}
          <OrderList
            id={placement}
            bind:items={lists[placement]}
            item_noun="Odkaz"
            disabled={is_saving}
            aria-labelledby="{placement}-heading"
          >
            {#snippet details({ kind, status }: LinkedItem)}
              <span class="text-sm leading-5 text-admin-canvas-muted">
                {ITEM_KIND_LABELS[kind]}{status === 'draft' ? ', koncept (na webu není vidět)' : ''}
              </span>
            {/snippet}
          </OrderList>
        {/if}
      </Card>
    {/each}

    {#if save_error}
      <Alert title="Pořadí se nepodařilo uložit" text={save_error} />
    {/if}

    <div class="flex flex-wrap items-center gap-4">
      <Button
        disabled={changed.length === 0 || is_saving}
        aria-busy={is_saving}
        aria-describedby={changed.length === 0 ? 'order-save-hint' : undefined}
        class="disabled:cursor-not-allowed disabled:opacity-50"
        onclick={save}
      >
        {#if is_saving}
          <Spinner class="size-4" />
        {/if}
        Uložit pořadí
      </Button>
      <p role="status" class="leading-6 text-admin-canvas-muted">
        {#if is_saving}Ukládání pořadí…{/if}
      </p>
    </div>
    {#if changed.length === 0}
      <p id="order-save-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
        Žádné neuložené změny.
      </p>
    {/if}
  {/if}
</div>

<LeaveGuard is_dirty={changed.length > 0} />
