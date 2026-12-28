<script lang="ts">
  import { onMount } from 'svelte'
  import { resolve } from '$app/paths'
  import { page } from '$app/state'
  import { RiAddLine, RiSortAsc } from 'svelte-remixicon'
  import { format_file_size } from '$lib/annual-reports/annual-report-form'
  import { get_documents } from '$lib/api/documents'
  import { get_pages } from '$lib/api/pages'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleStatusBadge from '$lib/components/ArticleStatusBadge.svelte'
  import Datetime from '$lib/components/Datetime.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Table from '$lib/components/Table.svelte'
  import { is_hidden_page } from '$lib/pages/page-form'
  import { PLACEMENT_TEXTS, sort_placements } from '$lib/pages/placements'
  import type { AdminDocument, AdminPageMinimal, PublishStatus } from '../../types/page'

  type Row = {
    key: string
    href: string
    title: string
    kind: string
    status: PublishStatus
    places: string[]
    updated_at: string
  }

  let rows = $state<Row[]>([])
  let is_loading = $state(true)
  let has_loading_failed = $state(false)

  function to_rows(pages: AdminPageMinimal[], documents: AdminDocument[]): Row[] {
    return [
      ...pages
        .filter((text_page) => !is_hidden_page(text_page))
        .map((text_page) => ({
          key: `page-${text_page.id}`,
          href: resolve('/documents/pages/[id]', { id: text_page.id }),
          title: text_page.title,
          kind: 'Stránka',
          status: text_page.status,
          places: sort_placements(text_page.placements).map((name) => PLACEMENT_TEXTS[name].title),
          updated_at: text_page.updated_at,
        })),
      ...documents.map((document) => ({
        key: `document-${document.id}`,
        href: resolve('/documents/files/[id]', { id: document.id }),
        title: document.title,
        kind:
          document.file_size_bytes === null
            ? 'PDF (chybí soubor)'
            : `PDF, ${document.language === 'en' ? 'anglicky, ' : ''}${format_file_size(document.file_size_bytes)}`,
        status: document.status,
        places: [
          ...sort_placements(document.used_in.placements).map(
            (name) => PLACEMENT_TEXTS[name].title
          ),
          ...document.used_in.pages.map(({ title }) => `Příloha stránky ${title}`),
        ],
        updated_at: document.updated_at,
      })),
    ].sort((a, b) => a.title.localeCompare(b.title, 'cs'))
  }

  onMount(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    Promise.all([get_pages(signal), get_documents(signal)]).then(
      ([pages, documents]) => {
        rows = to_rows(pages.data, documents.data)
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

<svelte:head>
  <title>Stránky a dokumenty | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Stránky a dokumenty"
    description="Textové stránky webu a soubory PDF. Co se má přečíst, dejte na stránku; PDF jen k tisku, vyplnění nebo podpisu."
  >
    {#snippet actions()}
      <a
        href={resolve('/documents/files/new')}
        class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-btn bg-admin-btn px-4 py-2.5 leading-5 font-semibold text-admin-btn-fg shadow-xs transition-colors hover:border-admin-btn-hover hover:bg-admin-btn-hover hover:text-admin-btn-hover-fg"
      >
        <span aria-hidden="true"><RiAddLine class="size-5" /></span>
        Přidat dokument (PDF)
      </a>
      <a
        href={resolve('/documents/pages/new')}
        class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-btn bg-admin-btn px-4 py-2.5 leading-5 font-semibold text-admin-btn-fg shadow-xs transition-colors hover:border-admin-btn-hover hover:bg-admin-btn-hover hover:text-admin-btn-hover-fg"
      >
        <span aria-hidden="true"><RiAddLine class="size-5" /></span>
        Přidat stránku
      </a>
    {/snippet}
  </PageHeader>

  {#if page.state.notice}
    <Alert title={page.state.notice.title} text={page.state.notice.text} />
  {/if}

  {#if is_loading}
    <div class="grid gap-3">
      <p role="status" class="sr-only">Načítání stránek a dokumentů…</p>
      <Skeleton class="h-7 w-40" />
      <Skeleton type="card" class="h-64" />
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Stránky a dokumenty se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    <section class="grid grid-cols-1 gap-3" aria-labelledby="documents-heading">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 id="documents-heading" class="text-xl leading-7.5 font-semibold">
          Všechno <span class="font-normal text-admin-canvas-muted">({rows.length})</span>
        </h2>
        <a
          href={resolve('/documents/order')}
          class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-control-border bg-admin-surface px-4 py-2.5 leading-5 font-semibold text-admin-canvas-fg shadow-xs transition-colors hover:bg-admin-surface-hover"
        >
          <span aria-hidden="true"><RiSortAsc class="size-5" /></span>
          Změnit pořadí na webu
        </a>
      </div>
      <Table aria-labelledby="documents-heading">
        {#snippet head()}
          <th scope="col">Název</th>
          <th scope="col">Druh</th>
          <th scope="col">Stav</th>
          <th scope="col">Kde se ukáže</th>
          <th scope="col" class="text-nowrap">Naposledy upraveno</th>
        {/snippet}

        {#each rows as row (row.key)}
          <tr>
            <td class="min-w-60">
              <!-- eslint-disable svelte/no-navigation-without-resolve -- resolved in to_rows -->
              <a
                href={row.href}
                class="rounded-md font-medium wrap-anywhere text-admin-canvas-fg underline-offset-4 hover:text-admin-accent hover:underline"
              >
                {row.title}
              </a>
              <!-- eslint-enable svelte/no-navigation-without-resolve -->
            </td>
            <td class="text-nowrap">{row.kind}</td>
            <td><ArticleStatusBadge status={row.status} /></td>
            <td class="min-w-60 wrap-anywhere">
              {#if row.places.length > 0}
                <ul class="grid gap-1">
                  {#each row.places as place, index (index)}
                    <li>{place}</li>
                  {/each}
                </ul>
              {:else}
                Nikde
              {/if}
            </td>
            <td><Datetime datetime={row.updated_at} /></td>
          </tr>
        {:else}
          <tr>
            <td colspan={5} class="text-center">Zatím tu nic není.</td>
          </tr>
        {/each}
      </Table>
    </section>
  {/if}
</div>
