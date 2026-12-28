<script lang="ts">
  import { env } from '$env/dynamic/public'
  import { RiExternalLinkLine } from 'svelte-remixicon'
  import { get_service } from '$lib/api/services'
  import Alert from '$lib/components/Alert.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import ServiceEditor from '$lib/components/ServiceEditor.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import { ApiError } from '$lib/errors'
  import { get_service_path } from '$lib/services/service-form'
  import type { AdminService } from '../../../types/service'
  import type { PageProps } from './$types'

  let { params }: PageProps = $props()

  // The link to the website is left out when its origin is not configured.
  const WEB_ORIGIN = env.PUBLIC_WEB_BASE_URL?.replace(/\/+$/, '')

  let service = $state.raw<AdminService | null>(null)
  let is_loading = $state(true)
  let loading_error = $state('')

  $effect(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    service = null
    is_loading = true
    loading_error = ''
    get_service(params.id, signal).then(
      ({ data }) => {
        service = data
        is_loading = false
      },
      (error) => {
        if (signal.aborted) {
          return
        }
        console.error(error)
        // 400 is an id that is not a number, which cannot be a service either.
        loading_error =
          error instanceof ApiError && (error.status === 404 || error.status === 400)
            ? 'Služba nebyla nalezena. Mohla být smazána, nebo je odkaz chybný.'
            : 'Službu se nepodařilo načíst. Zkuste to znovu. Pokud se chyba opakuje, kontaktujte správce.'
        is_loading = false
      }
    )
    return () => abort_controller.abort()
  })
</script>

<svelte:head>
  <title>{service ? service.title : 'Upravit službu'} | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title={service ? service.title : 'Upravit službu'}
    back={{ href: '/services', label: 'Zpět na služby' }}
  >
    {#snippet actions()}
      {#if WEB_ORIGIN && service?.status === 'published'}
        <!-- The public website is another origin, which resolve() does not cover. -->
        <!-- eslint-disable svelte/no-navigation-without-resolve -->
        <a
          href="{WEB_ORIGIN}{get_service_path(service.group, 'cs')}"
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
      <p role="status" class="sr-only">Načítání služby…</p>
      <Skeleton type="card" class="h-96" />
    </div>
  {:else if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if service}
    {#key service.id}
      <ServiceEditor {service} onservice={(saved) => (service = saved)} />
    {/key}
  {/if}
</div>
