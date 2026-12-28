<script lang="ts">
  import { env } from '$env/dynamic/public'
  import { RiExternalLinkLine } from 'svelte-remixicon'
  import { get_page } from '$lib/api/pages'
  import Alert from '$lib/components/Alert.svelte'
  import PageForm from '$lib/components/PageForm.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import { ApiError } from '$lib/errors'
  import { SYSTEM_PAGE_NOTES, get_page_path, is_hidden_page } from '$lib/pages/page-form'
  import type { AdminPage } from '../../../../types/page'
  import type { PageProps } from './$types'

  let { params }: PageProps = $props()

  // The links to the website are left out when its origin is not configured.
  const WEB_ORIGIN = env.PUBLIC_WEB_BASE_URL?.replace(/\/+$/, '')
  const NOT_FOUND = 'Stránka nebyla nalezena. Mohla být smazána, nebo je odkaz chybný.'

  let page = $state<AdminPage | null>(null)
  let is_loading = $state(true)
  let loading_error = $state('')

  let path = $derived(page ? get_page_path(page) : '')

  $effect(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    page = null
    is_loading = true
    loading_error = ''
    get_page(params.id, signal).then(
      ({ data }) => {
        if (is_hidden_page(data)) {
          loading_error = NOT_FOUND
        } else {
          page = data
        }
        is_loading = false
      },
      (error) => {
        if (signal.aborted) {
          return
        }
        console.error(error)
        // 400 is an id that is not a number, which cannot be a page either.
        loading_error =
          error instanceof ApiError && (error.status === 404 || error.status === 400)
            ? NOT_FOUND
            : 'Stránku se nepodařilo načíst. Zkuste to znovu. Pokud se chyba opakuje, kontaktujte správce.'
        is_loading = false
      }
    )
    return () => abort_controller.abort()
  })
</script>

<svelte:head>
  <title>{page ? page.title : 'Upravit stránku'} | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title={page ? page.title : 'Upravit stránku'}
    back={{ href: '/documents', label: 'Zpět na stránky a dokumenty' }}
  >
    {#snippet actions()}
      {#if WEB_ORIGIN && page?.status === 'published'}
        <!-- The public website is another origin, which resolve() does not cover. -->
        <!-- eslint-disable svelte/no-navigation-without-resolve -->
        <a
          href="{WEB_ORIGIN}{path}"
          target="_blank"
          rel="noopener"
          class="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 leading-5 font-semibold text-admin-accent underline-offset-2 hover:underline"
        >
          Zobrazit na webu
          <span aria-hidden="true"><RiExternalLinkLine class="size-4" /></span>
          <span class="sr-only">(otevře se v novém panelu)</span>
        </a>
        <!-- eslint-enable svelte/no-navigation-without-resolve -->
      {/if}
    {/snippet}
  </PageHeader>

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání stránky…</p>
      <Skeleton type="card" class="h-96" />
    </div>
  {:else if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if page}
    <p class="-mt-4 text-sm leading-5 text-admin-canvas-muted">
      Adresa na webu: <code class="font-mono text-xs break-all">{path}</code>.
      {page.system_key
        ? SYSTEM_PAGE_NOTES[page.system_key]
        : 'Vzniká z názvu a po prvním zveřejnění se už nemění.'}
    </p>

    {#key page.id}
      <PageForm {page} onsaved={(saved) => void (page = saved)} />
    {/key}
  {/if}
</div>
