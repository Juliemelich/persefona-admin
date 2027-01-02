<script lang="ts">
  import { onMount } from 'svelte'
  import { resolve } from '$app/paths'
  import { RiAddLine, RiCheckLine, RiDeleteBinLine, RiEyeOffLine } from 'svelte-remixicon'
  import {
    delete_support_year,
    get_support_years,
    publish_support_year,
    unpublish_support_year,
  } from '$lib/api/support-years'
  import {
    HIDDEN_YEAR_WARNING,
    NO_PROJECTS_HINT,
    SUPPORT_YEAR_ACTION_DONE,
    SUPPORT_YEAR_ACTION_ERROR_TITLES,
    SUPPORT_YEAR_ACTION_LABELS,
    SUPPORT_YEAR_ACTION_PROGRESS,
    get_support_year_action_error_message,
    get_support_year_confirmation,
    is_hidden_on_web,
    type SupportYearAction,
  } from '$lib/support/support-year-form'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleStatusBadge from '$lib/components/ArticleStatusBadge.svelte'
  import Button from '$lib/components/Button.svelte'
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte'
  import EditLink from '$lib/components/EditLink.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import type { TableCellContext } from '$lib/components/table-columns'
  import Table from '$lib/components/Table.svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { toast } from '$lib/toast.svelte'
  import type { AdminSupportYear } from '../../types/support'

  const ACTION_REQUESTS: Record<SupportYearAction, (id: string) => Promise<unknown>> = {
    publish: publish_support_year,
    unpublish: unpublish_support_year,
    delete: delete_support_year,
  }

  const page_abort_controller = new AbortController()

  let years = $state<AdminSupportYear[]>([])
  let is_loading = $state(true)
  let has_loading_failed = $state(false)
  let pending_action = $state<SupportYearAction | null>(null)
  let action_error = $state<{ title: string; text: string } | null>(null)

  const confirmation = new Confirmation()

  let hidden_years = $derived(years.filter(is_hidden_on_web).map(({ year }) => year))

  async function fetch_years() {
    try {
      const { data } = await get_support_years(page_abort_controller.signal)
      years = data
      return true
    } catch (error) {
      if (!page_abort_controller.signal.aborted) {
        console.error(error)
      }
      return false
    }
  }

  // Every successful action reloads the list, so rows show the server's state.
  async function handle_action(action: SupportYearAction, year: AdminSupportYear) {
    if (pending_action !== null) {
      return
    }
    const request = get_support_year_confirmation(action, year.year)
    if (request !== null && !(await confirmation.ask(request))) {
      return
    }
    if (pending_action !== null) {
      return
    }

    action_error = null
    pending_action = action
    try {
      await ACTION_REQUESTS[action](year.id)
    } catch (error) {
      console.error(error)
      action_error = {
        title: SUPPORT_YEAR_ACTION_ERROR_TITLES[action],
        text: get_support_year_action_error_message(action, error, year.projects),
      }
      pending_action = null
      return
    }

    if (await fetch_years()) {
      toast.success(`${SUPPORT_YEAR_ACTION_DONE[action]}.`)
    } else {
      action_error = {
        title: 'Seznam není aktuální',
        text: `${SUPPORT_YEAR_ACTION_DONE[action]}, ale seznam roků se nepodařilo obnovit. Obnovte stránku.`,
      }
    }
    pending_action = null
  }

  onMount(() => {
    fetch_years().then((is_loaded) => {
      if (page_abort_controller.signal.aborted) {
        return
      }
      has_loading_failed = !is_loaded
      is_loading = false
    })
    return () => page_abort_controller.abort()
  })
</script>

{#snippet title_cell(year: AdminSupportYear)}
  <a
    href={resolve('/support-years/[id]', { id: year.id })}
    class="rounded-md font-medium text-admin-canvas-fg tabular-nums underline-offset-4 hover:text-admin-accent hover:underline"
  >
    {year.year}
  </a>
{/snippet}

{#snippet status_cell(year: AdminSupportYear)}
  <div class="flex flex-wrap items-center gap-2">
    <ArticleStatusBadge status={year.status} />
    {#if is_hidden_on_web(year)}
      <span class="text-sm leading-5 font-semibold">Na webu není vidět</span>
    {/if}
  </div>
{/snippet}

{#snippet projects_cell(year: AdminSupportYear)}
  {#if year.projects.length > 0}
    {year.projects.length}
  {:else}
    <span id="support-year-{year.id}-empty">Žádný projekt</span>
  {/if}
{/snippet}

{#snippet actions_cell(year: AdminSupportYear, { is_card }: TableCellContext)}
  {@const is_blocked = year.status === 'draft' && year.projects.length === 0}
  {@const action = year.status === 'published' ? 'unpublish' : 'publish'}
  <EditLink
    href={resolve('/support-years/[id]', { id: year.id })}
    label="Upravit rok {year.year}"
    is_touch={is_card}
    is_disabled={pending_action !== null}
  />
  <Button
    variant="ghost"
    size={is_card ? 'icon-touch' : 'icon'}
    disabled={pending_action !== null || is_blocked}
    class="justify-center disabled:cursor-not-allowed disabled:opacity-50"
    title={is_blocked ? NO_PROJECTS_HINT : SUPPORT_YEAR_ACTION_LABELS[action]}
    aria-label="{SUPPORT_YEAR_ACTION_LABELS[action]} rok {year.year}"
    aria-describedby={is_blocked ? `support-year-${year.id}-empty` : undefined}
    onclick={() => handle_action(action, year)}
  >
    {#if action === 'unpublish'}
      <RiEyeOffLine class="size-5" aria-hidden="true" />
    {:else}
      <RiCheckLine class="size-5" aria-hidden="true" />
    {/if}
  </Button>
  <Button
    variant="danger"
    size={is_card ? 'icon-touch' : 'icon'}
    disabled={pending_action !== null}
    class="justify-center disabled:cursor-not-allowed disabled:opacity-50"
    title={SUPPORT_YEAR_ACTION_LABELS.delete}
    aria-label="{SUPPORT_YEAR_ACTION_LABELS.delete} rok {year.year}"
    onclick={() => handle_action('delete', year)}
  >
    <RiDeleteBinLine class="size-5" aria-hidden="true" />
  </Button>
{/snippet}

<svelte:head>
  <title>Roky podpory | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-7xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Roky podpory"
    description="Záložky sekce Podporují nás na stránce Kdo jsme. Web je řadí od nejnovějšího roku a ukazuje jen zveřejněné roky s aspoň jedním projektem."
  >
    {#snippet actions()}
      <a
        href={resolve('/support-years/new')}
        class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-btn bg-admin-btn px-4 py-2.5 leading-5 font-semibold text-admin-btn-fg shadow-xs transition-colors hover:border-admin-btn-hover hover:bg-admin-btn-hover hover:text-admin-btn-hover-fg"
      >
        <span aria-hidden="true"><RiAddLine class="size-5" /></span>
        Přidat rok
      </a>
    {/snippet}
  </PageHeader>

  {#if is_loading}
    <div class="grid gap-3">
      <p role="status" class="sr-only">Načítání roků podpory…</p>
      <Skeleton class="h-7 w-40" />
      <Skeleton type="card" class="h-64" />
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Roky podpory se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    {#if hidden_years.length > 0}
      <Alert
        variant="warning"
        title={HIDDEN_YEAR_WARNING.title}
        text={`${hidden_years.length === 1 ? 'Rok' : 'Roky'} ${hidden_years.join(', ')}: ${HIDDEN_YEAR_WARNING.text}`}
      />
    {/if}

    {#if action_error}
      <Alert title={action_error.title} text={action_error.text} />
    {/if}

    {#if pending_action}
      <p role="status" class="flex items-center gap-3 text-admin-canvas-muted">
        <Spinner class="size-5" />
        {SUPPORT_YEAR_ACTION_PROGRESS[pending_action]}
      </p>
    {/if}

    <section class="grid gap-3" aria-labelledby="support-years-heading">
      <h2 id="support-years-heading" class="text-xl leading-7.5 font-semibold">
        Všechny roky <span class="font-normal text-admin-canvas-muted">({years.length})</span>
      </h2>
      <Table
        rows={years}
        get_key={(year) => year.id}
        columns={[
          { label: 'Rok', cell: title_cell, card: 'title' },
          { label: 'Stav', cell: status_cell, card: 'status' },
          { label: 'Projekty', cell: projects_cell, card: 'field', class: 'tabular-nums' },
          { label: 'Akce', cell: actions_cell, card: 'actions' },
        ]}
        empty_text="Zatím tu není žádný rok podpory."
        aria-labelledby="support-years-heading"
      />
    </section>
  {/if}
</div>

<ConfirmDialog {confirmation} />
