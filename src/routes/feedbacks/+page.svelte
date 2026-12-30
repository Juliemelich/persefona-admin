<script lang="ts">
  import { onMount } from 'svelte'
  import { resolve } from '$app/paths'
  import { RiAddLine, RiSortAsc } from 'svelte-remixicon'
  import { get_feedbacks } from '$lib/api/feedbacks'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleStatusBadge from '$lib/components/ArticleStatusBadge.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Table from '$lib/components/Table.svelte'
  import { MAX_ON_WEBSITE, PLACE_LABELS, shorten_quote } from '$lib/feedbacks/feedback-form'
  import type { AdminCourseFeedback } from '../../types/education'

  let feedbacks = $state.raw<AdminCourseFeedback[]>([])
  let is_loading = $state(true)
  let has_loading_failed = $state(false)

  onMount(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    get_feedbacks(signal).then(
      ({ data }) => {
        feedbacks = data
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
</script>

{#snippet title_cell(feedback: AdminCourseFeedback)}
  <a
    href={resolve('/feedbacks/[id]', { id: feedback.id })}
    class="rounded-md font-medium wrap-anywhere text-admin-canvas-fg underline-offset-4 hover:text-admin-accent hover:underline"
  >
    {shorten_quote(feedback.quote)}
  </a>
{/snippet}

{#snippet signature_cell(feedback: AdminCourseFeedback)}
  {feedback.signature || 'Bez podpisu'}
  <span class="block text-sm leading-5 text-admin-canvas-muted">
    {feedback.course || 'Bez kurzu'}
  </span>
{/snippet}

{#snippet status_cell(feedback: AdminCourseFeedback)}
  <ArticleStatusBadge status={feedback.status} />
  {#if feedback.status === 'published' && !feedback.is_on_website}
    <span class="mt-1 block text-sm leading-5 text-nowrap text-admin-canvas-muted">
      {PLACE_LABELS.does_not_fit}
    </span>
  {/if}
{/snippet}

{#snippet number_cell(feedback: AdminCourseFeedback)}
  {feedback.id}
{/snippet}

<svelte:head>
  <title>Zpětné vazby | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Zpětné vazby"
    description="Citace účastníků na stránce Vzdělávání, v pořadí jako na webu. Web ukáže prvních {MAX_ON_WEBSITE} zveřejněných; bez nich se tato část neukáže."
  >
    {#snippet actions()}
      {#if feedbacks.length > 1}
        <a
          href={resolve('/feedbacks/order')}
          class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-control-border bg-admin-surface px-4 py-2.5 leading-5 font-semibold text-admin-canvas-fg shadow-xs transition-colors hover:bg-admin-surface-hover"
        >
          <span aria-hidden="true"><RiSortAsc class="size-5" /></span>
          Změnit pořadí
        </a>
      {/if}
      <a
        href={resolve('/feedbacks/new')}
        class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-btn bg-admin-btn px-4 py-2.5 leading-5 font-semibold text-admin-btn-fg shadow-xs transition-colors hover:border-admin-btn-hover hover:bg-admin-btn-hover hover:text-admin-btn-hover-fg"
      >
        <span aria-hidden="true"><RiAddLine class="size-5" /></span>
        Přidat zpětnou vazbu
      </a>
    {/snippet}
  </PageHeader>

  {#if is_loading}
    <div class="grid gap-3">
      <p role="status" class="sr-only">Načítání zpětných vazeb…</p>
      <Skeleton type="card" class="h-64" />
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Zpětné vazby se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    <h2 id="feedbacks-heading" class="sr-only">Seznam zpětných vazeb</h2>
    <Table
      rows={feedbacks}
      get_key={(feedback) => feedback.id}
      columns={[
        { label: 'Citace', cell: title_cell, card: 'title', class: 'w-full min-w-60' },
        {
          label: 'Podpis a kurz',
          cell: signature_cell,
          card: 'field',
          class: 'min-w-48 wrap-anywhere',
        },
        { label: 'Stav', cell: status_cell, card: 'status' },
        { label: 'Číslo', cell: number_cell, card: 'field', class: 'tabular-nums' },
      ]}
      empty_text="Zatím tu žádná zpětná vazba není."
      aria-labelledby="feedbacks-heading"
    />
  {/if}
</div>
