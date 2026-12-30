<script lang="ts">
  import { onMount } from 'svelte'
  import { resolve } from '$app/paths'
  import { RiAddLine } from 'svelte-remixicon'
  import { get_media_items } from '$lib/api/media'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleStatusBadge from '$lib/components/ArticleStatusBadge.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Table from '$lib/components/Table.svelte'
  import { format_date } from '$lib/support/support-messages'
  import type { AdminMediaItem } from '../../types/media'

  let items = $state.raw<AdminMediaItem[]>([])
  let is_loading = $state(true)
  let has_loading_failed = $state(false)

  onMount(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    get_media_items(signal).then(
      ({ data }) => {
        items = data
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

{#snippet title_cell(item: AdminMediaItem)}
  <a
    href={resolve('/media/[id]', { id: item.id })}
    class="rounded-md font-medium wrap-anywhere text-admin-canvas-fg underline-offset-4 hover:text-admin-accent hover:underline"
  >
    {item.title}
  </a>
{/snippet}

{#snippet outlet_cell(item: AdminMediaItem)}
  {item.outlet}
{/snippet}

{#snippet date_cell(item: AdminMediaItem)}
  <time datetime={item.date}>{format_date(item.date)}</time>
{/snippet}

{#snippet status_cell(item: AdminMediaItem)}
  <ArticleStatusBadge status={item.status} />
{/snippet}

<svelte:head>
  <title>Mediální výstupy | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Mediální výstupy"
    description="Odkazy na stránce Aktuality v části „Mluvíme o tom i jinde“. Řadí se samy, nejnovější je první. Bez zveřejněného výstupu se tato část neukáže."
  >
    {#snippet actions()}
      <a
        href={resolve('/media/new')}
        class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-btn bg-admin-btn px-4 py-2.5 leading-5 font-semibold text-admin-btn-fg shadow-xs transition-colors hover:border-admin-btn-hover hover:bg-admin-btn-hover hover:text-admin-btn-hover-fg"
      >
        <span aria-hidden="true"><RiAddLine class="size-5" /></span>
        Přidat výstup
      </a>
    {/snippet}
  </PageHeader>

  {#if is_loading}
    <div class="grid gap-3">
      <p role="status" class="sr-only">Načítání mediálních výstupů…</p>
      <Skeleton type="card" class="h-64" />
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Mediální výstupy se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    <h2 id="media-heading" class="sr-only">Seznam mediálních výstupů</h2>
    <Table
      rows={items}
      get_key={(item) => item.id}
      columns={[
        { label: 'Titulek', cell: title_cell, card: 'title', class: 'w-full min-w-60' },
        { label: 'Médium', cell: outlet_cell, card: 'field', class: 'min-w-40 wrap-anywhere' },
        { label: 'Datum', cell: date_cell, card: 'field', class: 'text-nowrap tabular-nums' },
        { label: 'Stav', cell: status_cell, card: 'status' },
      ]}
      empty_text="Zatím tu žádný mediální výstup není."
      aria-labelledby="media-heading"
    />
  {/if}
</div>
