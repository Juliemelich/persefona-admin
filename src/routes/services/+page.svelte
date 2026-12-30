<script lang="ts">
  import { onMount } from 'svelte'
  import { resolve } from '$app/paths'
  import { RiAddLine, RiSortAsc } from 'svelte-remixicon'
  import { get_services } from '$lib/api/services'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleStatusBadge from '$lib/components/ArticleStatusBadge.svelte'
  import Datetime from '$lib/components/Datetime.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Table from '$lib/components/Table.svelte'
  import TranslationStatusBadge from '$lib/components/TranslationStatusBadge.svelte'
  import { SERVICE_GROUPS } from '$lib/services/service-form'
  import type { AdminService } from '../../types/service'

  let services = $state.raw<AdminService[]>([])
  let is_loading = $state(true)
  let has_loading_failed = $state(false)

  // In the order of the website, which is the order of the API.
  let groups = $derived(
    SERVICE_GROUPS.map(({ value, label }) => ({
      value,
      label,
      services: services.filter(({ group }) => group === value),
    }))
  )

  onMount(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    get_services(signal).then(
      ({ data }) => {
        services = data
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

{#snippet title_cell(service: AdminService)}
  <a
    href={resolve('/services/[id]', { id: service.id })}
    class="rounded-md font-medium wrap-anywhere text-admin-canvas-fg underline-offset-4 hover:text-admin-accent hover:underline"
  >
    {service.title}
  </a>
{/snippet}

{#snippet status_cell(service: AdminService)}
  <ArticleStatusBadge status={service.status} />
{/snippet}

{#snippet english_cell(service: AdminService)}
  <TranslationStatusBadge state={service.translations.en} />
{/snippet}

{#snippet date_cell(service: AdminService)}
  <Datetime datetime={service.updated_at} />
{/snippet}

<svelte:head>
  <title>Služby | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Služby"
    description="Karty na stránce Jak pomáháme, v pořadí jako na webu. Texty kolem nich a telefony jsou v kódu webu."
  >
    {#snippet actions()}
      <a
        href={resolve('/services/order')}
        class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-control-border bg-admin-surface px-4 py-2.5 leading-5 font-semibold text-admin-canvas-fg shadow-xs transition-colors hover:bg-admin-surface-hover"
      >
        <span aria-hidden="true"><RiSortAsc class="size-5" /></span>
        Změnit pořadí
      </a>
      <a
        href={resolve('/services/new')}
        class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-btn bg-admin-btn px-4 py-2.5 leading-5 font-semibold text-admin-btn-fg shadow-xs transition-colors hover:border-admin-btn-hover hover:bg-admin-btn-hover hover:text-admin-btn-hover-fg"
      >
        <span aria-hidden="true"><RiAddLine class="size-5" /></span>
        Přidat službu
      </a>
    {/snippet}
  </PageHeader>

  {#if is_loading}
    <div class="grid gap-3">
      <p role="status" class="sr-only">Načítání služeb…</p>
      <Skeleton class="h-7 w-40" />
      <Skeleton type="card" class="h-64" />
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Služby se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    {#each groups as group (group.value)}
      <section class="grid grid-cols-1 gap-3" aria-labelledby="services-{group.value}-heading">
        <h2 id="services-{group.value}-heading" class="text-xl leading-7.5 font-semibold">
          {group.label}
          <span class="font-normal text-admin-canvas-muted">({group.services.length})</span>
        </h2>
        <Table
          rows={group.services}
          get_key={(service) => service.id}
          columns={[
            { label: 'Název', cell: title_cell, card: 'title', class: 'w-full min-w-60' },
            { label: 'Stav', cell: status_cell, card: 'status' },
            { label: 'Angličtina', cell: english_cell, card: 'field' },
            {
              label: 'Naposledy upraveno',
              cell: date_cell,
              card: 'field',
              head_class: 'text-nowrap',
            },
          ]}
          empty_text="Zatím tu žádná služba není."
          aria-labelledby="services-{group.value}-heading"
        />
      </section>
    {/each}
  {/if}
</div>
