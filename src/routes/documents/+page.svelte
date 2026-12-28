<script lang="ts">
  import { onMount } from 'svelte'
  import { resolve } from '$app/paths'
  import { RiAddLine } from 'svelte-remixicon'
  import { format_file_size } from '$lib/annual-reports/annual-report-form'
  import { get_documents } from '$lib/api/documents'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleStatusBadge from '$lib/components/ArticleStatusBadge.svelte'
  import Datetime from '$lib/components/Datetime.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Table from '$lib/components/Table.svelte'
  import { is_document_used } from '$lib/pages/document-form'
  import { PLACEMENT_TEXTS } from '$lib/pages/placements'
  import type { AdminDocument } from '../../types/page'

  let documents = $state<AdminDocument[]>([])
  let is_loading = $state(true)
  let has_loading_failed = $state(false)

  onMount(() => {
    const abort_controller = new AbortController()
    get_documents(abort_controller.signal).then(
      ({ data }) => {
        documents = data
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
  <title>Dokumenty | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-7xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Dokumenty"
    description="Soubory PDF k tisku, vyplnění nebo podpisu. Jeden dokument může být na více místech webu a nový soubor se projeví na všech."
  >
    {#snippet actions()}
      <a
        href={resolve('/documents/new')}
        class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-btn bg-admin-btn px-4 py-2.5 leading-5 font-semibold text-admin-btn-fg shadow-xs transition-colors hover:border-admin-btn-hover hover:bg-admin-btn-hover hover:text-admin-btn-hover-fg"
      >
        <span aria-hidden="true"><RiAddLine class="size-5" /></span>
        Přidat dokument
      </a>
    {/snippet}
  </PageHeader>

  {#if is_loading}
    <div class="grid gap-3">
      <p role="status" class="sr-only">Načítání dokumentů…</p>
      <Skeleton class="h-7 w-40" />
      <Skeleton type="card" class="h-64" />
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Dokumenty se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    <section class="grid gap-3" aria-labelledby="documents-heading">
      <h2 id="documents-heading" class="text-xl leading-7.5 font-semibold">
        Všechny dokumenty
        <span class="font-normal text-admin-canvas-muted">({documents.length})</span>
      </h2>
      <Table aria-labelledby="documents-heading">
        {#snippet head()}
          <th scope="col">Název</th>
          <th scope="col">Stav</th>
          <th scope="col">Soubor</th>
          <th scope="col">Kde se používá</th>
          <th scope="col" class="text-nowrap">Naposledy upraveno</th>
        {/snippet}

        {#each documents as document (document.id)}
          <tr>
            <td class="min-w-60">
              <a
                href={resolve('/documents/[id]', { id: document.id })}
                class="rounded-md font-medium wrap-anywhere text-admin-canvas-fg underline-offset-4 hover:text-admin-accent hover:underline"
              >
                {document.title}
              </a>
              {#if document.language === 'en'}
                <span class="text-nowrap">(anglicky)</span>
              {/if}
            </td>
            <td><ArticleStatusBadge status={document.status} /></td>
            <td class="text-nowrap">
              {document.file_size_bytes === null
                ? 'Chybí PDF'
                : `PDF, ${format_file_size(document.file_size_bytes)}`}
            </td>
            <td class="min-w-48 wrap-anywhere">
              {#if is_document_used(document)}
                <ul class="grid gap-1">
                  {#each document.used_in.placements as placement (placement)}
                    <li>{PLACEMENT_TEXTS[placement].title}</li>
                  {/each}
                  {#each document.used_in.pages as page (page.id)}
                    <li>Stránka {page.title}</li>
                  {/each}
                </ul>
              {:else}
                Nikde
              {/if}
            </td>
            <td><Datetime datetime={document.updated_at} /></td>
          </tr>
        {:else}
          <tr>
            <td colspan={5} class="text-center">Zatím tu není žádný dokument.</td>
          </tr>
        {/each}
      </Table>
    </section>
  {/if}
</div>
