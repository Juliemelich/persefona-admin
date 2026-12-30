<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { post_annual_report } from '$lib/api/annual-reports'
  import {
    MIN_YEAR,
    get_common_error_message,
    get_current_year,
    get_server_field_errors,
    validate_year,
  } from '$lib/annual-reports/annual-report-form'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import Input from '$lib/components/Input.svelte'
  import LeaveGuard from '$lib/components/LeaveGuard.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import { ApiValidationError } from '$lib/errors'
  import { toast } from '$lib/toast.svelte'

  const CURRENT_YEAR = get_current_year()

  let year = $state<number | null>(null)
  let is_touched = $state(false)
  let is_saving = $state(false)
  let server_error = $state('')
  let form_error = $state<{ title: string; text: string } | null>(null)
  let guard = $state<LeaveGuard | null>(null)
  let year_input = $state<HTMLInputElement | null>(null)

  let client_error = $derived(validate_year(year, CURRENT_YEAR))
  let visible_error = $derived(server_error || (is_touched ? client_error : ''))

  async function handle_submit(event: SubmitEvent) {
    event.preventDefault()
    if (is_saving) {
      return
    }

    is_touched = true
    server_error = ''
    if (client_error || year === null) {
      year_input?.focus()
      return
    }

    form_error = null
    is_saving = true

    try {
      const { data } = await post_annual_report({ year })
      toast.success('Koncept zprávy byl vytvořen. Teď nahrajte soubor PDF.')
      // The new report opens for editing in place of this page, so going back does not create
      // another.
      guard?.allow()
      await goto(resolve('/annual-reports/[id]', { id: data.id }), { replaceState: true })
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_error = get_server_field_errors(error, CURRENT_YEAR).year ?? ''
        year_input?.focus()
      } else {
        form_error = {
          title: 'Zprávu se nepodařilo vytvořit',
          text: get_common_error_message(error),
        }
      }
      is_saving = false
    }
  }
</script>

<svelte:head>
  <title>Nová výroční zpráva | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Nová výroční zpráva"
    description="Nejdřív zadejte rok. Zpráva se uloží jako koncept a potom k ní nahrajete PDF."
    back={{ href: '/annual-reports', label: 'Zpět na výroční zprávy' }}
  />

  <form class="grid gap-6" novalidate onsubmit={handle_submit}>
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
        hint="Rok, za který zpráva je. Na webu bude nadpis karty."
        bind:value={year}
        bind:element={year_input}
        disabled={is_saving}
        error={visible_error}
        oninput={() => (server_error = '')}
        onblur={() => (is_touched = true)}
      />
    </Card>

    {#if form_error}
      <Alert title={form_error.title} text={form_error.text} />
    {/if}

    <div class="flex flex-wrap items-center gap-4">
      <Button
        type="submit"
        disabled={is_saving}
        aria-busy={is_saving}
        class="disabled:cursor-not-allowed disabled:opacity-50"
      >
        {#if is_saving}
          <Spinner class="size-4" />
        {/if}
        Vytvořit koncept
      </Button>
      <p role="status" class="leading-6 text-admin-canvas-muted">
        {#if is_saving}Ukládání…{/if}
      </p>
    </div>
  </form>
</div>

<LeaveGuard bind:this={guard} is_dirty={year !== null} />
