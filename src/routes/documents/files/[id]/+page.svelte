<script lang="ts">
  import { get_document } from '$lib/api/documents'
  import Alert from '$lib/components/Alert.svelte'
  import DocumentForm from '$lib/components/DocumentForm.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import { ApiError } from '$lib/errors'
  import type { AdminDocument } from '../../../../types/page'
  import type { PageProps } from './$types'

  let { params }: PageProps = $props()

  // Not named `document`, which is the browser's.
  let stored = $state<AdminDocument | null>(null)
  let is_loading = $state(true)
  let loading_error = $state('')

  $effect(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    stored = null
    is_loading = true
    loading_error = ''
    get_document(params.id, signal).then(
      ({ data }) => {
        stored = data
        is_loading = false
      },
      (error) => {
        if (signal.aborted) {
          return
        }
        console.error(error)
        // 400 is an id that is not a number, which cannot be a document either.
        loading_error =
          error instanceof ApiError && (error.status === 404 || error.status === 400)
            ? 'Dokument nebyl nalezen. Mohl být smazán, nebo je odkaz chybný.'
            : 'Dokument se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce.'
        is_loading = false
      }
    )
    return () => abort_controller.abort()
  })
</script>

<svelte:head>
  <title>{stored ? stored.title : 'Upravit dokument'} | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title={stored ? stored.title : 'Upravit dokument'}
    back={{ href: '/documents', label: 'Zpět na stránky a dokumenty' }}
  />

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání dokumentu…</p>
      <Skeleton type="card" class="h-96" />
    </div>
  {:else if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if stored}
    {#key stored.id}
      <DocumentForm document={stored} onsaved={(saved) => void (stored = saved)} />
    {/key}
  {/if}
</div>
