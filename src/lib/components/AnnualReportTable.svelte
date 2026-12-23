<script lang="ts">
  import { resolve } from '$app/paths'
  import {
    RiCheckLine,
    RiDeleteBinLine,
    RiEditBoxLine,
    RiExternalLinkLine,
    RiEyeOffLine,
  } from 'svelte-remixicon'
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
  variant: 'ghost' | 'danger'
)}
  {@const is_blocked = action === 'publish' && report.file_size_bytes === null}
  <Button
    {variant}
    size="icon"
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

<Table aria-labelledby={labelled_by}>
  {#snippet head()}
    <th scope="col">Rok</th>
    <th scope="col">Stav</th>
    <th scope="col">Soubor</th>
    <th scope="col" class="text-nowrap">Naposledy upraveno</th>
    <th scope="col" class="w-1 text-end!">Akce</th>
  {/snippet}

  {#each reports as report (report.id)}
    {@const file_url = get_annual_report_file_url(report.id)}
    <tr>
      <td>
        <a
          href={resolve('/annual-reports/[id]', { id: report.id })}
          class="rounded-md font-medium text-admin-canvas-fg tabular-nums underline-offset-4 hover:text-admin-accent hover:underline"
        >
          {report.title}
        </a>
      </td>
      <td><ArticleStatusBadge status={report.status} /></td>
      <td class="min-w-36">
        {#if report.file_size_bytes !== null}
          <div class="grid gap-1">
            <span>PDF, {format_file_size(report.file_size_bytes)}</span>
            <!-- The staff file route is on the API's origin, which resolve() does not cover. -->
            <!-- eslint-disable svelte/no-navigation-without-resolve -->
            <a
              href={file_url}
              target="_blank"
              rel="noopener"
              class="inline-flex w-fit items-center gap-1 rounded-md font-semibold text-admin-accent underline-offset-2 hover:underline"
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
      </td>
      <td><Datetime datetime={report.updated_at} /></td>
      <td class="text-end">
        <div class="flex flex-nowrap items-center justify-end gap-1">
          <a
            href={is_busy ? undefined : resolve('/annual-reports/[id]', { id: report.id })}
            aria-disabled={is_busy}
            role={is_busy ? 'link' : undefined}
            tabindex={is_busy ? -1 : undefined}
            class={[
              'relative inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors',
              'border-transparent bg-transparent text-admin-canvas-fg hover:bg-admin-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-accent',
              is_busy && 'cursor-not-allowed opacity-50',
            ]}
            title="Upravit"
            aria-label={`Upravit zprávu ${report.year}`}
          >
            <RiEditBoxLine class="size-5" aria-hidden="true" />
          </a>
          {@render action_button(
            report.status === 'published' ? 'unpublish' : 'publish',
            report,
            'ghost'
          )}
          {@render action_button('delete', report, 'danger')}
        </div>
      </td>
    </tr>
  {:else}
    <tr>
      <td colspan={5} class="text-center">Zatím tu není žádná výroční zpráva.</td>
    </tr>
  {/each}
</Table>
