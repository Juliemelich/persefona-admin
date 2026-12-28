<script lang="ts">
  import { onMount } from 'svelte'
  import { get_services, put_service_order } from '$lib/api/services'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import LeaveGuard from '$lib/components/LeaveGuard.svelte'
  import OrderList from '$lib/components/OrderList.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import { merge_order } from '$lib/pages/placements'
  import { SERVICE_GROUPS } from '$lib/services/service-form'
  import { get_service_order_error } from '$lib/services/service-messages'
  import { toast } from '$lib/toast.svelte'
  import type { AdminService, ServiceGroup } from '../../../types/service'

  type Lists = Record<ServiceGroup, AdminService[]>

  let lists = $state<Lists>({ violence: [], anger: [] })
  let saved = $state<Lists>({ violence: [], anger: [] })
  let is_loading = $state(true)
  let has_loading_failed = $state(false)
  let is_saving = $state(false)
  let save_error = $state('')

  const ids = (items: AdminService[]) => items.map(({ id }) => id)
  const of_group = (services: AdminService[], group: ServiceGroup) =>
    services.filter((service) => service.group === group)

  function show(group: ServiceGroup, services: AdminService[]) {
    saved[group] = services
    lists[group] = services
  }

  let changed = $derived(
    SERVICE_GROUPS.map(({ value }) => value).filter(
      (group) => ids(lists[group]).join() !== ids(saved[group]).join()
    )
  )

  onMount(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    get_services(signal).then(
      ({ data }) => {
        for (const { value } of SERVICE_GROUPS) {
          show(value, of_group(data, value))
        }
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

  async function save() {
    if (is_saving || changed.length === 0) {
      return
    }
    is_saving = true
    save_error = ''
    try {
      // The API wants every service of the tab. Only the order is taken from this screen, so a
      // service added, moved or deleted meanwhile stays that way.
      const current = (await get_services()).data
      for (const group of changed) {
        const merged = merge_order(lists[group], of_group(current, group))
        show(group, (await put_service_order({ group, ids: ids(merged) })).data)
      }
      toast.success('Pořadí je uložené a na webu.')
    } catch (error) {
      console.error(error)
      save_error = get_service_order_error(error)
    }
    is_saving = false
  }
</script>

<svelte:head>
  <title>Změnit pořadí služeb | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-3xl grid-cols-1 gap-6 px-4 py-8 md:px-8">
  <PageHeader
    title="Změnit pořadí služeb"
    description="V tomto pořadí jsou karty na webu. Posouvejte je šipkami a nakonec pořadí uložte."
    back={{ href: '/services', label: 'Zpět na služby' }}
  />

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání pořadí…</p>
      {#each SERVICE_GROUPS as { value } (value)}
        <Skeleton type="card" class="h-32" />
      {/each}
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Pořadí se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    {#each SERVICE_GROUPS as { value, label } (value)}
      <Card element="section" class="grid gap-4" aria-labelledby="{value}-heading">
        <CardTitle id="{value}-heading">{label}</CardTitle>
        {#if lists[value].length === 0}
          <p class="leading-6 text-admin-canvas-muted">Zatím tu žádná služba není.</p>
        {:else}
          <OrderList
            id={value}
            bind:items={lists[value]}
            item_noun="Služba"
            disabled={is_saving}
            aria-labelledby="{value}-heading"
          >
            {#snippet details({ status }: AdminService)}
              {#if status === 'draft'}
                <span class="text-sm leading-5 text-admin-canvas-muted">
                  Koncept (na webu není vidět)
                </span>
              {/if}
            {/snippet}
          </OrderList>
        {/if}
      </Card>
    {/each}

    {#if save_error}
      <Alert title="Pořadí se nepodařilo uložit" text={save_error} />
    {/if}

    <div class="flex flex-wrap items-center gap-4">
      <Button
        disabled={changed.length === 0 || is_saving}
        aria-busy={is_saving}
        aria-describedby={changed.length === 0 ? 'order-save-hint' : undefined}
        class="disabled:cursor-not-allowed disabled:opacity-50"
        onclick={save}
      >
        {#if is_saving}
          <Spinner class="size-4" />
        {/if}
        Uložit pořadí
      </Button>
      <p role="status" class="leading-6 text-admin-canvas-muted">
        {#if is_saving}Ukládání pořadí…{/if}
      </p>
    </div>
    {#if changed.length === 0}
      <p id="order-save-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
        Žádné neuložené změny.
      </p>
    {/if}
  {/if}
</div>

<LeaveGuard is_dirty={changed.length > 0} />
