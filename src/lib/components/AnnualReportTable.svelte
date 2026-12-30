<script lang="ts">
  import { resolve } from '$app/paths'
  import { RiCheckLine, RiDeleteBinLine, RiExternalLinkLine, RiEyeOffLine } from 'svelte-remixicon'
  import { get_annual_report_file_url } from '$lib/api/annual-reports'
  import {
    ANNUAL_REPORT_ACTION_LABELS,
    NO_FILE_HINT,
    open_file_in_new_tab,
    type AnnualReportAction,
  } from '$lib/annual-reports/annual-report-actions'
  import { format_file_size } from '$lib/annual-reports/annual-report-form'
  import type { AdminAnnualReport } from '../../types/annual-report'
  import ArticleStatusBadge from './ArticleStatusBadge.svelte'
  import Button from './Button.svelte'
  import Datetime from './Datetime.svelte'
  import EditLink from './EditLink.svelte'
  import type { TableCellContext } from './table-columns'
  import Table from './Table.svelte'

  let {
    reports,
    is_busy = false,
    onaction,
    'aria-labelledby': labelled_by,
  }: {
    // Newest year first, as the API sends them.
    reports: AdminAnnualReport[]
    // Disables every action while one is running.
    is_busy?: boolean
    onaction: (action: AnnualReportAction, report: AdminAnnualReport) => void
    'aria-labelledby'?: string
  } = $props()
</script>

{#snippet action_button(
  action: AnnualReportAction,
  report: AdminAnnualReport,
  variant: 'ghost' | 'danger',
  is_card: boolean
)}
  {@const is_blocked = action === 'publish' && report.file_size_bytes === null}
  <Button
    {variant}
    size={is_card ? 'icon-touch' : 'icon'}
    disabled={is_busy || is_blocked}
    class="justify-center disabled:cursor-not-allowed disabled:opacity-50"
    title={is_blocked ? NO_FILE_HINT : ANNUAL_REPORT_ACTION_LABELS[action]}
    aria-label={`${ANNUAL_REPORT_ACTION_LABELS[action]} zprávu ${report.year}`}
    aria-describedby={is_blocked ? `annual-report-${report.id}-no-file` : undefined}
    onclick={() => onaction(action, report)}
  >
    {#if action === 'delete'}
      <RiDeleteBinLine class="size-5" aria-hidden="true" />
    {:else if action === 'unpublish'}
      <RiEyeOffLine class="size-5" aria-hidden="true" />
    {:else}
      <RiCheckLine class="size-5" aria-hidden="true" />
    {/if}
  </Button>
{/snippet}

{#snippet title_cell(report: AdminAnnualReport)}
  <a
    href={resolve('/annual-reports/[id]', { id: report.id })}
    class="rounded-md font-medium wrap-anywhere text-admin-canvas-fg tabular-nums underline-offset-4 hover:text-admin-accent hover:underline"
  >
    {report.title}
  </a>
{/snippet}

{#snippet status_cell(report: AdminAnnualReport)}
  <ArticleStatusBadge status={report.status} />
{/snippet}

{#snippet file_cell(report: AdminAnnualReport, { is_card }: TableCellContext)}
  {@const file_url = get_annual_report_file_url(report.id)}
  {#if report.file_size_bytes !== null}
    <div class="grid gap-1">
      <span>PDF, {format_file_size(report.file_size_bytes)}</span>
      <!-- The staff file route is on the API's origin, which resolve() does not cover. -->
      <!-- eslint-disable svelte/no-navigation-without-resolve -->
      <a
        href={file_url}
        target="_blank"
        rel="noopener"
        class={[
          'inline-flex w-fit items-center gap-1 rounded-md font-semibold text-admin-accent underline-offset-2 hover:underline',
          is_card && 'min-h-11',
        ]}
        onclick={(event) => open_file_in_new_tab(event, file_url)}
      >
        Otevřít PDF
        <span aria-hidden="true"><RiExternalLinkLine class="size-4" /></span>
        <span class="sr-only">zprávy {report.year} (otevře se v novém panelu)</span>
      </a>
      <!-- eslint-enable svelte/no-navigation-without-resolve -->
    </div>
  {:else}
    <span id="annual-report-{report.id}-no-file">Chybí PDF</span>
  {/if}
{/snippet}

{#snippet date_cell(report: AdminAnnualReport)}
  <Datetime datetime={report.updated_at} />
{/snippet}

{#snippet actions_cell(report: AdminAnnualReport, { is_card }: TableCellContext)}
  <EditLink
    href={resolve('/annual-reports/[id]', { id: report.id })}
    label={`Upravit zprávu ${report.year}`}
    is_touch={is_card}
    is_disabled={is_busy}
  />
  {@render action_button(
    report.status === 'published' ? 'unpublish' : 'publish',
    report,
    'ghost',
    is_card
  )}
  {@render action_button('delete', report, 'danger', is_card)}
{/snippet}

<Table
  rows={reports}
  get_key={(report) => report.id}
  columns={[
    { label: 'Rok', cell: title_cell, card: 'title' },
    { label: 'Stav', cell: status_cell, card: 'status' },
    { label: 'Soubor', cell: file_cell, card: 'field', class: 'min-w-36' },
    { label: 'Naposledy upraveno', cell: date_cell, card: 'field', head_class: 'text-nowrap' },
    { label: 'Akce', cell: actions_cell, card: 'actions' },
  ]}
  empty_text="Zatím tu není žádná výroční zpráva."
  aria-labelledby={labelled_by}
/>
