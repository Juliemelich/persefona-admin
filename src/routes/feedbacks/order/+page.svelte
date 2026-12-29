<script lang="ts">
  import { onMount } from 'svelte'
  import { get_feedbacks, put_feedback_order } from '$lib/api/feedbacks'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import LeaveGuard from '$lib/components/LeaveGuard.svelte'
  import OrderList from '$lib/components/OrderList.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import {
    MAX_ON_WEBSITE,
    PLACE_LABELS,
    get_feedback_order_error,
    get_feedback_places,
    shorten_quote,
  } from '$lib/feedbacks/feedback-form'
  import { merge_order } from '$lib/pages/placements'
  import { toast } from '$lib/toast.svelte'
  import type { AdminCourseFeedback } from '../../../types/education'

  type Row = AdminCourseFeedback & { title: string }

  let rows = $state<Row[]>([])
  let saved_ids = $state('')
  let is_loading = $state(true)
  let has_loading_failed = $state(false)
  let is_saving = $state(false)
  let save_error = $state('')

  const ids = (feedbacks: { id: string }[]) => feedbacks.map(({ id }) => id)

  let is_changed = $derived(ids(rows).join() !== saved_ids)
  // Follows the arrows, so staff see at once what moves on and off the website.
  let places = $derived(get_feedback_places(rows))

  function show(feedbacks: AdminCourseFeedback[]) {
    rows = feedbacks.map((feedback) => ({ ...feedback, title: shorten_quote(feedback.quote) }))
    saved_ids = ids(feedbacks).join()
  }

  onMount(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    get_feedbacks(signal).then(
      ({ data }) => {
        show(data)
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
    if (is_saving || !is_changed) {
      return
    }
    is_saving = true
    save_error = ''
    try {
      // The API wants every feedback. Only the order is taken from this screen, so one added or
      // deleted meanwhile stays that way.
      const merged = merge_order<AdminCourseFeedback>(rows, (await get_feedbacks()).data)
      show((await put_feedback_order(ids(merged))).data)
      toast.success('Pořadí je uložené a na webu.')
    } catch (error) {
      console.error(error)
      save_error = get_feedback_order_error(error)
    }
    is_saving = false
  }
</script>

<svelte:head>
  <title>Změnit pořadí zpětných vazeb | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-3xl grid-cols-1 gap-6 px-4 py-8 md:px-8">
  <PageHeader
    title="Změnit pořadí zpětných vazeb"
    description="Web ukáže prvních {MAX_ON_WEBSITE} zveřejněných. Posouvejte je šipkami a nakonec pořadí uložte."
    back={{ href: '/feedbacks', label: 'Zpět na zpětné vazby' }}
  />

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání pořadí…</p>
      <Skeleton type="card" class="h-64" />
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Pořadí se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    <Card element="section" class="grid gap-4" aria-labelledby="feedback-order-heading">
      <CardTitle id="feedback-order-heading">Pořadí</CardTitle>
      {#if rows.length === 0}
        <p class="leading-6 text-admin-canvas-muted">Zatím tu žádná zpětná vazba není.</p>
      {:else}
        <OrderList
          id="feedback"
          bind:items={rows}
          item_noun="Zpětná vazba"
          disabled={is_saving}
          aria-labelledby="feedback-order-heading"
        >
          {#snippet details({ id, signature }: Row)}
            <span class="text-sm leading-5 wrap-anywhere text-admin-canvas-muted">
              {signature ? `${signature} · ` : ''}{PLACE_LABELS[places.get(id) ?? 'draft']}
            </span>
          {/snippet}
        </OrderList>
      {/if}
    </Card>

    {#if save_error}
      <Alert title="Pořadí se nepodařilo uložit" text={save_error} />
    {/if}

    <div class="flex flex-wrap items-center gap-4">
      <Button
        disabled={!is_changed || is_saving}
        aria-busy={is_saving}
        aria-describedby={is_changed ? undefined : 'order-save-hint'}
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
    {#if !is_changed}
      <p id="order-save-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
        Žádné neuložené změny.
      </p>
    {/if}
  {/if}
</div>

<LeaveGuard is_dirty={is_changed} />
