<script lang="ts">
  import { onDestroy, tick } from 'svelte'
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { RiExternalLinkLine } from 'svelte-remixicon'
  import type { UploadProgress } from '$lib/api/fetch'
  import {
    delete_annual_report,
    get_annual_report,
    get_annual_report_file_url,
    patch_annual_report,
    publish_annual_report,
    put_annual_report_file,
    unpublish_annual_report,
  } from '$lib/api/annual-reports'
  import {
    ANNUAL_REPORT_ACTION_DONE,
    ANNUAL_REPORT_ACTION_ERROR_TITLES,
    ANNUAL_REPORT_ACTION_LABELS,
    NO_FILE_HINT,
    get_annual_report_action_error_message,
    get_annual_report_confirmation,
    open_file_in_new_tab,
    type AnnualReportAction,
  } from '$lib/annual-reports/annual-report-actions'
  import {
    ACCEPTED_PDF_LABEL,
    ACCEPTED_PDF_TYPES,
    MAX_PDF_BYTES,
    MIN_YEAR,
    format_file_size,
    get_common_error_message,
    get_current_year,
    get_server_field_errors,
    get_upload_error_message,
    validate_year,
  } from '$lib/annual-reports/annual-report-form'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleStatusBadge from '$lib/components/ArticleStatusBadge.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte'
  import Input from '$lib/components/Input.svelte'
  import LeaveGuard from '$lib/components/LeaveGuard.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import UploadArea from '$lib/components/UploadArea.svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiError, ApiValidationError } from '$lib/errors'
  import { toast } from '$lib/toast.svelte'
  import type { AdminAnnualReport } from '../../../types/annual-report'
  import type { PageProps } from './$types'

  let { params }: PageProps = $props()

  const CURRENT_YEAR = get_current_year()
  const ACTION_REQUESTS: Record<AnnualReportAction, (id: string) => Promise<unknown>> = {
    publish: publish_annual_report,
    unpublish: unpublish_annual_report,
    delete: delete_annual_report,
  }

  let report = $state<AdminAnnualReport | null>(null)
  let is_loading = $state(true)
  let loading_error = $state('')

  // The year as the form shows it; the saved one is `report.year`.
  let year = $state<number | null>(null)
  let is_year_touched = $state(false)
  let is_saving = $state(false)
  let year_server_error = $state('')
  let year_form_error = $state<{ title: string; text: string } | null>(null)
  let year_input = $state<HTMLInputElement | null>(null)

  let is_uploading = $state(false)
  let upload_progress = $state<UploadProgress | null>(null)
  let upload_error = $state<{ title: string; text: string } | null>(null)
  // A picked file that could not be stored, kept so it can be sent again without picking it anew.
  let pending_file = $state<File | null>(null)
  let upload_abort_controller: AbortController | null = null

  let pending_action = $state<AnnualReportAction | null>(null)
  let action_error = $state<{ title: string; text: string } | null>(null)
  let publish_button = $state<HTMLButtonElement | null>(null)
  let unpublish_button = $state<HTMLButtonElement | null>(null)

  const confirmation = new Confirmation()
  let guard = $state<LeaveGuard | null>(null)

  let has_file = $derived(report?.file_size_bytes != null)
  let file_url = $derived(report ? get_annual_report_file_url(report.id) : '')
  let is_busy = $derived(is_saving || is_uploading || pending_action !== null)
  let is_year_dirty = $derived(report !== null && year !== report.year)
  let year_client_error = $derived(validate_year(year, CURRENT_YEAR))
  let year_error = $derived(year_server_error || (is_year_touched ? year_client_error : ''))

  async function fetch_report(id: string, abort_controller: AbortController) {
    report = null
    is_loading = true
    loading_error = ''

    try {
      const { data } = await get_annual_report(id, abort_controller.signal)
      report = data
      year = data.year
    } catch (error) {
      if (abort_controller.signal.aborted) {
        return
      }
      console.error(error)
      // 400 is an id that is not a number, which cannot be a report either.
      loading_error =
        error instanceof ApiError && (error.status === 404 || error.status === 400)
          ? 'Zpráva nebyla nalezena. Mohla být smazána, nebo je odkaz chybný.'
          : 'Zprávu se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce.'
    }

    is_loading = false
  }

  $effect(() => {
    const abort_controller = new AbortController()
    fetch_report(params.id, abort_controller)
    return () => abort_controller.abort()
  })

  onDestroy(() => {
    upload_abort_controller?.abort()
  })

  async function save_year(event: SubmitEvent) {
    event.preventDefault()
    if (is_busy || !is_year_dirty || report === null) {
      return
    }

    is_year_touched = true
    year_server_error = ''
    if (year_client_error || year === null) {
      year_input?.focus()
      return
    }

    year_form_error = null
    is_saving = true

    try {
      const { data } = await patch_annual_report(report.id, { year })
      report = data
      year = data.year
      is_year_touched = false
      toast.success(
        data.status === 'published' ? 'Rok byl uložen. Na webu je vidět hned.' : 'Rok byl uložen.'
      )
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        year_server_error = get_server_field_errors(error, CURRENT_YEAR).year ?? ''
        year_input?.focus()
      } else {
        year_form_error = {
          title: 'Rok se nepodařilo uložit',
          text: get_common_error_message(error),
        }
      }
    }
    is_saving = false
  }

  // The file is stored as soon as it is picked; on a published report the website shows it at once.
  async function upload_file(file: File) {
    if (is_busy || report === null) {
      return
    }

    upload_error = null
    pending_file = null
    upload_progress = null
    is_uploading = true
    const abort_controller = new AbortController()
    upload_abort_controller = abort_controller

    try {
      const { data } = await put_annual_report_file(report.id, file, {
        on_progress: (progress) => (upload_progress = progress),
        abort_signal: abort_controller.signal,
      })
      // An unsaved year stays in the form; only the saved copy follows the server.
      const was_replaced = has_file
      report = data
      action_error = null
      toast.success(
        data.status === 'published'
          ? 'Soubor byl nahrán. Na webu je nový soubor vidět hned.'
          : was_replaced
            ? 'Soubor byl nahrazen.'
            : 'Soubor byl nahrán. Zprávu teď můžete publikovat.'
      )
    } catch (error) {
      // Aborted only when the page goes away, so there is nothing left to tell.
      if (abort_controller.signal.aborted) {
        return
      }
      console.error(error)
      pending_file = file
      upload_error = {
        title: 'Soubor se nepodařilo nahrát',
        text: get_upload_error_message(error, CURRENT_YEAR),
      }
    }

    upload_abort_controller = null
    upload_progress = null
    is_uploading = false
  }

  async function handle_action(action: AnnualReportAction) {
    if (is_busy || report === null) {
      return
    }

    const request = get_annual_report_confirmation(action, report.year)
    if (request !== null && !(await confirmation.ask(request))) {
      return
    }
    // Another action may have started while the question was open.
    if (is_busy || report === null) {
      return
    }

    action_error = null
    pending_action = action

    let result: unknown
    try {
      result = await ACTION_REQUESTS[action](report.id)
    } catch (error) {
      console.error(error)
      action_error = {
        title: ANNUAL_REPORT_ACTION_ERROR_TITLES[action],
        text: get_annual_report_action_error_message(action, error),
      }
      pending_action = null
      return
    }

    toast.success(`${ANNUAL_REPORT_ACTION_DONE[action]}.`)
    if (action === 'delete') {
      // The list loads the reports afresh when it opens, so the deleted one is gone from it.
      guard?.allow()
      await goto(resolve('/annual-reports'))
      return
    }

    report = (result as { data: AdminAnnualReport }).data
    pending_action = null
    // The button that was pressed is replaced by its opposite; focus follows it.
    await tick()
    ;(action === 'publish' ? unpublish_button : publish_button)?.focus()
  }
</script>

<svelte:head>
  <title>{report ? report.title : 'Upravit výroční zprávu'} | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title={report ? report.title : 'Upravit výroční zprávu'}
    back={{ href: '/annual-reports', label: 'Zpět na výroční zprávy' }}
  />

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání zprávy…</p>
      <Skeleton type="card" class="h-40" />
      <Skeleton type="card" class="h-96" />
      <Skeleton type="card" class="h-40" />
    </div>
  {:else if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if report}
    <form class="contents" novalidate onsubmit={save_year}>
      <Card element="section" class="grid gap-5" aria-labelledby="annual-report-heading">
        <CardTitle id="annual-report-heading">Zpráva</CardTitle>

        <Input
          id="annual-report-year"
          label="Rok"
          type="number"
          inputmode="numeric"
          min={MIN_YEAR}
          max={CURRENT_YEAR}
          step="1"
          required
          class="max-w-md"
          hint="Rok, za který zpráva je. Na webu je nadpisem karty."
          bind:value={year}
          bind:element={year_input}
          disabled={is_busy}
          error={year_error}
          oninput={() => (year_server_error = '')}
          onblur={() => (is_year_touched = true)}
        />

        {#if year_form_error}
          <Alert title={year_form_error.title} text={year_form_error.text} />
        {/if}

        <div class="flex flex-wrap items-center gap-4">
          <Button
            type="submit"
            disabled={!is_year_dirty || is_busy}
            aria-busy={is_saving}
            aria-describedby={is_year_dirty ? undefined : 'annual-report-save-hint'}
            class="disabled:cursor-not-allowed disabled:opacity-50"
          >
            {#if is_saving}
              <Spinner class="size-4" />
            {/if}
            Uložit
          </Button>
          <p role="status" class="leading-6 text-admin-canvas-muted">
            {#if is_saving}Ukládání…{/if}
          </p>
        </div>
        {#if !is_year_dirty}
          <p id="annual-report-save-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
            Žádné neuložené změny.
          </p>
        {/if}
      </Card>
    </form>

    <Card element="section" class="grid gap-5" aria-labelledby="annual-report-file-heading">
      <CardTitle id="annual-report-file-heading">Soubor PDF</CardTitle>

      <p class="leading-6 text-admin-canvas-muted">
        Soubor se uloží hned po výběru, bez tlačítka Uložit.
        {#if report.status === 'published'}
          Zpráva je publikovaná, takže nový soubor bude na webu vidět hned.
        {/if}
      </p>

      {#if has_file && report.file_size_bytes !== null}
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p class="leading-6">Nahraný soubor: PDF, {format_file_size(report.file_size_bytes)}</p>
          <!-- The staff file route is on the API's origin, which resolve() does not cover. -->
          <!-- eslint-disable svelte/no-navigation-without-resolve -->
          <a
            href={file_url}
            target="_blank"
            rel="noopener"
            class="inline-flex min-h-11 items-center gap-1 rounded-md font-semibold text-admin-accent underline-offset-2 hover:underline"
            onclick={(event) => open_file_in_new_tab(event, file_url)}
          >
            Otevřít PDF
            <span aria-hidden="true"><RiExternalLinkLine class="size-4" /></span>
            <span class="sr-only">(otevře se v novém panelu)</span>
          </a>
          <!-- eslint-enable svelte/no-navigation-without-resolve -->
        </div>
      {/if}

      <div
        class="grid gap-2 rounded-lg border border-admin-surface-border bg-admin-canvas p-4"
        id="annual-report-checklist"
      >
        <p class="leading-6 font-semibold">Před nahráním zkontrolujte</p>
        <ul class="grid list-disc gap-1 ps-5 leading-6">
          <li>PDF neobsahuje osobní údaje klientů.</li>
          <li>
            Ve vlastnostech souboru (autor, název) není nic interního. Server je neodstraňuje.
          </li>
        </ul>
      </div>

      <UploadArea
        id="annual-report-file"
        label={has_file ? 'Nahradit soubor' : 'Nahrát soubor'}
        button_label={has_file ? 'Vybrat jiné PDF' : 'Vybrat PDF'}
        accept={ACCEPTED_PDF_TYPES}
        accept_label={ACCEPTED_PDF_LABEL}
        max_bytes={MAX_PDF_BYTES}
        hint="PDF bez hesla. Na webu se otevře v prohlížeči."
        disabled={is_busy}
        {is_uploading}
        progress={upload_progress}
        onselect={upload_file}
      />

      {#if pending_file && !is_uploading}
        <div class="flex flex-wrap items-center gap-4">
          <p class="leading-6 wrap-anywhere">Vybraný soubor: {pending_file.name}</p>
          <Button
            variant="secondary"
            disabled={is_busy}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={() => pending_file && upload_file(pending_file)}
          >
            Nahrát vybraný soubor znovu
          </Button>
        </div>
      {/if}

      {#if upload_error}
        <Alert title={upload_error.title} text={upload_error.text} />
      {/if}
    </Card>

    <Card element="section" class="grid gap-5" aria-labelledby="annual-report-publish-heading">
      <CardTitle id="annual-report-publish-heading">Zveřejnění</CardTitle>

      <div class="flex flex-wrap items-center gap-3">
        <ArticleStatusBadge status={report.status} />
        <p class="leading-6 text-admin-canvas-muted">
          {report.status === 'published'
            ? 'Zpráva je na webu na stránce Kdo jsme.'
            : 'Koncept. Na webu není vidět.'}
        </p>
      </div>

      {#if action_error}
        <Alert title={action_error.title} text={action_error.text} />
      {/if}

      <div class="flex flex-wrap items-center gap-4">
        {#if report.status === 'published'}
          <Button
            bind:element={unpublish_button}
            variant="secondary"
            disabled={is_busy}
            aria-busy={pending_action === 'unpublish'}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={() => handle_action('unpublish')}
          >
            {#if pending_action === 'unpublish'}
              <Spinner class="size-4" />
            {/if}
            {ANNUAL_REPORT_ACTION_LABELS.unpublish}
          </Button>
        {:else}
          <Button
            bind:element={publish_button}
            disabled={is_busy || !has_file}
            aria-busy={pending_action === 'publish'}
            aria-describedby={has_file ? undefined : 'annual-report-no-file'}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={() => handle_action('publish')}
          >
            {#if pending_action === 'publish'}
              <Spinner class="size-4" />
            {/if}
            {ANNUAL_REPORT_ACTION_LABELS.publish}
          </Button>
        {/if}

        <Button
          variant="danger"
          disabled={is_busy}
          aria-busy={pending_action === 'delete'}
          class="disabled:cursor-not-allowed disabled:opacity-50"
          onclick={() => handle_action('delete')}
        >
          {#if pending_action === 'delete'}
            <Spinner class="size-4" />
          {/if}
          {ANNUAL_REPORT_ACTION_LABELS.delete}
        </Button>

        {#if !has_file && report.status === 'draft'}
          <p id="annual-report-no-file" class="leading-6 text-admin-canvas-muted">
            {NO_FILE_HINT}
          </p>
        {/if}
      </div>
    </Card>
  {/if}
</div>

<ConfirmDialog {confirmation} />
<LeaveGuard bind:this={guard} is_dirty={is_year_dirty || pending_file !== null || is_uploading} />
