<script lang="ts">
  import { onMount } from 'svelte'
  import { resolve } from '$app/paths'
  import { RiAddLine } from 'svelte-remixicon'
  import { get_pages } from '$lib/api/pages'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleStatusBadge from '$lib/components/ArticleStatusBadge.svelte'
  import Datetime from '$lib/components/Datetime.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Table from '$lib/components/Table.svelte'
  import { get_page_path } from '$lib/pages/page-form'
  import { format_placements } from '$lib/pages/placements'
  import type { AdminPageMinimal } from '../../types/page'

  let pages = $state<AdminPageMinimal[]>([])
  let is_loading = $state(true)
  let has_loading_failed = $state(false)

  onMount(() => {
    const abort_controller = new AbortController()
    get_pages(abort_controller.signal).then(
      ({ data }) => {
        pages = data
        is_loading = false
      },
      (error) => {
        if (abort_controller.signal.aborted) {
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

<svelte:head>
  <title>Stránky | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-7xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Stránky"
    description="Textové stránky webu, například zásady, podmínky a stížnosti. Odkazy na ně přidáte v části Umístění."
  >
    {#snippet actions()}
      <a
        href={resolve('/pages/new')}
        class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-btn bg-admin-btn px-4 py-2.5 leading-5 font-semibold text-admin-btn-fg shadow-xs transition-colors hover:border-admin-btn-hover hover:bg-admin-btn-hover hover:text-admin-btn-hover-fg"
      >
        <span aria-hidden="true"><RiAddLine class="size-5" /></span>
        Přidat stránku
      </a>
    {/snippet}
  </PageHeader>

  {#if is_loading}
    <div class="grid gap-3">
      <p role="status" class="sr-only">Načítání stránek…</p>
      <Skeleton class="h-7 w-40" />
      <Skeleton type="card" class="h-64" />
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Stránky se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    <section class="grid gap-3" aria-labelledby="pages-heading">
      <h2 id="pages-heading" class="text-xl leading-7.5 font-semibold">
        Všechny stránky <span class="font-normal text-admin-canvas-muted">({pages.length})</span>
      </h2>
      <Table aria-labelledby="pages-heading">
        {#snippet head()}
          <th scope="col">Název</th>
          <th scope="col">Stav</th>
          <th scope="col">Umístění</th>
          <th scope="col" class="text-nowrap">Naposledy upraveno</th>
        {/snippet}

        {#each pages as page (page.id)}
          <tr>
            <td class="min-w-60">
              <div class="grid gap-1">
                <a
                  href={resolve('/pages/[id]', { id: page.id })}
                  class="w-fit rounded-md font-medium wrap-anywhere text-admin-canvas-fg underline-offset-4 hover:text-admin-accent hover:underline"
                >
                  {page.title}
                </a>
                <code class="font-mono text-xs break-all">{get_page_path(page)}</code>
              </div>
            </td>
            <td><ArticleStatusBadge status={page.status} /></td>
            <td class="min-w-40">
              {page.placements.length > 0 ? format_placements(page.placements) : 'Nikde'}
            </td>
            <td><Datetime datetime={page.updated_at} /></td>
          </tr>
        {:else}
          <tr>
            <td colspan={4} class="text-center">Zatím tu není žádná stránka.</td>
          </tr>
        {/each}
      </Table>
    </section>
  {/if}
</div>
