<script lang="ts">
  import { onMount } from 'svelte'
  import { resolve } from '$app/paths'
  import { RiAddLine } from 'svelte-remixicon'
  import {
    delete_annual_report,
    get_annual_reports,
    publish_annual_report,
    unpublish_annual_report,
  } from '$lib/api/annual-reports'
  import {
    ANNUAL_REPORT_ACTION_DONE,
    ANNUAL_REPORT_ACTION_ERROR_TITLES,
    ANNUAL_REPORT_ACTION_PROGRESS,
    get_annual_report_action_error_message,
    get_annual_report_confirmation,
    type AnnualReportAction,
  } from '$lib/annual-reports/annual-report-actions'
  import Alert from '$lib/components/Alert.svelte'
  import AnnualReportTable from '$lib/components/AnnualReportTable.svelte'
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { toast } from '$lib/toast.svelte'
  import type { AdminAnnualReport } from '../../types/annual-report'

  const ACTION_REQUESTS: Record<AnnualReportAction, (id: string) => Promise<unknown>> = {
    publish: publish_annual_report,
    unpublish: unpublish_annual_report,
    delete: delete_annual_report,
  }

  const page_abort_controller = new AbortController()

  let reports = $state<AdminAnnualReport[]>([])
  let is_loading = $state(true)
  let has_loading_failed = $state(false)

  let pending_action = $state<AnnualReportAction | null>(null)
  let action_error = $state<{ title: string; text: string } | null>(null)

  const confirmation = new Confirmation()

  // Resolves whether the list was replaced.
  async function fetch_reports() {
    try {
      const { data } = await get_annual_reports(page_abort_controller.signal)
      reports = data
      return true
    } catch (error) {
      if (!page_abort_controller.signal.aborted) {
        console.error(error)
      }
      return false
    }
  }

  // Every successful action reloads the list, so rows show the server's state rather than a local
  // guess.
  async function handle_action(action: AnnualReportAction, report: AdminAnnualReport) {
    if (pending_action !== null) {
      return
    }

    const request = get_annual_report_confirmation(action, report.year)
    if (request !== null && !(await confirmation.ask(request))) {
      return
    }
    // Another action may have started while the question was open.
    if (pending_action !== null) {
      return
    }

    action_error = null
    pending_action = action

    try {
      await ACTION_REQUESTS[action](report.id)
    } catch (error) {
      console.error(error)
      action_error = {
        title: ANNUAL_REPORT_ACTION_ERROR_TITLES[action],
        text: get_annual_report_action_error_message(action, error),
      }
      pending_action = null
      return
    }

    if (await fetch_reports()) {
      toast.success(`${ANNUAL_REPORT_ACTION_DONE[action]}.`)
    } else {
      action_error = {
        title: 'Seznam není aktuální',
        text: `${ANNUAL_REPORT_ACTION_DONE[action]}, ale seznam zpráv se nepodařilo obnovit. Obnovte stránku.`,
      }
    }
    pending_action = null
  }

  onMount(() => {
    fetch_reports().then((is_loaded) => {
      if (page_abort_controller.signal.aborted) {
        return
      }
      has_loading_failed = !is_loaded
      is_loading = false
    })

    return () => {
      page_abort_controller.abort()
    }
  })
</script>

<svelte:head>
  <title>Výroční zprávy | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-7xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Výroční zprávy"
    description="Zprávy na stránce Kdo jsme. Web je řadí od nejnovějšího roku a ukazuje jen publikované."
  >
    {#snippet actions()}
      <a
        href={resolve('/annual-reports/new')}
        class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-btn bg-admin-btn px-4 py-2.5 leading-5 font-semibold text-admin-btn-fg shadow-xs transition-colors hover:border-admin-btn-hover hover:bg-admin-btn-hover hover:text-admin-btn-hover-fg"
      >
        <span aria-hidden="true"><RiAddLine class="size-5" /></span>
        Přidat zprávu
      </a>
    {/snippet}
  </PageHeader>

  {#if is_loading}
    <div class="grid gap-3">
      <p role="status" class="sr-only">Načítání výročních zpráv…</p>
      <Skeleton class="h-7 w-40" />
      <Skeleton type="card" class="h-64" />
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Výroční zprávy se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    {#if action_error}
      <Alert title={action_error.title} text={action_error.text} />
    {/if}

    {#if pending_action}
      <p role="status" class="flex items-center gap-3 text-admin-canvas-muted">
        <Spinner class="size-5" />
        {ANNUAL_REPORT_ACTION_PROGRESS[pending_action]}
      </p>
    {/if}

    <section class="grid gap-3" aria-labelledby="annual-reports-heading">
      <h2 id="annual-reports-heading" class="text-xl leading-7.5 font-semibold">
        Všechny zprávy <span class="font-normal text-admin-canvas-muted">({reports.length})</span>
      </h2>
      <AnnualReportTable
        {reports}
        is_busy={pending_action !== null}
        onaction={handle_action}
        aria-labelledby="annual-reports-heading"
      />
    </section>
  {/if}
</div>

<ConfirmDialog {confirmation} />
