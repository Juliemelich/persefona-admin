<script lang="ts">
  import { RiExternalLinkLine } from 'svelte-remixicon'
  import { env } from '$env/dynamic/public'
  import { get_media_item } from '$lib/api/media'
  import Alert from '$lib/components/Alert.svelte'
  import MediaForm from '$lib/components/MediaForm.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import { ApiError } from '$lib/errors'
  import type { AdminMediaItem } from '../../../types/media'
  import type { PageProps } from './$types'

  let { params }: PageProps = $props()

  // The link to the website is left out when its origin is not configured.
  const WEB_ORIGIN = env.PUBLIC_WEB_BASE_URL?.replace(/\/+$/, '')

  let item = $state.raw<AdminMediaItem | null>(null)
  let loading_error = $state('')

  // The saved title, so it does not change while somebody types.
  let title = $derived(item?.title ?? 'Mediální výstup')

  $effect(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    item = null
    loading_error = ''
    get_media_item(params.id, signal).then(
      ({ data }) => (item = data),
      (error) => {
        if (signal.aborted) {
          return
        }
        console.error(error)
        // 400 is an id that is not a number, which cannot be an item either.
        loading_error =
          error instanceof ApiError && (error.status === 404 || error.status === 400)
            ? 'Mediální výstup nebyl nalezen. Mohl být smazán, nebo je odkaz chybný.'
            : 'Mediální výstup se nepodařilo načíst. Zkuste to znovu. Pokud se chyba opakuje, kontaktujte správce.'
      }
    )
    return () => abort_controller.abort()
  })
</script>

<svelte:head>
  <title>{title} | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader {title} back={{ href: '/media', label: 'Zpět na mediální výstupy' }}>
    {#snippet actions()}
      {#if WEB_ORIGIN && item?.status === 'published'}
        <!-- The public website is another origin, which resolve() does not cover. -->
        <!-- eslint-disable svelte/no-navigation-without-resolve -->
        <a
          href="{WEB_ORIGIN}/aktuality"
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

  {#if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if item}
    {#key item.id}
      <MediaForm {item} onitem={(saved) => (item = saved)} />
    {/key}
  {:else}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání mediálního výstupu…</p>
      <Skeleton type="card" class="h-96" />
    </div>
  {/if}
</div>
