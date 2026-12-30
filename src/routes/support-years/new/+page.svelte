<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { post_support_year } from '$lib/api/support-years'
  import { MIN_SUPPORT_YEAR, get_max_support_year } from '$lib/support/support-messages'
  import {
    SUPPORT_YEAR_LIMITS,
    get_support_year_error_message,
    get_support_year_field_errors,
    to_support_year_form_data,
    validate_support_year_form,
    type SupportYearFormErrors,
  } from '$lib/support/support-year-form'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import Input from '$lib/components/Input.svelte'
  import LeaveGuard from '$lib/components/LeaveGuard.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import Textarea from '$lib/components/Textarea.svelte'
  import { ApiValidationError } from '$lib/errors'
  import { toast } from '$lib/toast.svelte'

  const MAX_YEAR = get_max_support_year()

  let form_data = $state(to_support_year_form_data(null))
  let touched = $state<Record<string, boolean>>({})
  let is_submitted = $state(false)
  let server_errors = $state<SupportYearFormErrors>({})
  let is_saving = $state(false)
  let form_error = $state<{ title: string; text: string } | null>(null)
  let guard = $state<LeaveGuard | null>(null)

  let client_errors = $derived(validate_support_year_form(form_data, MAX_YEAR))
  let visible_errors = $derived.by(() => {
    const errors: SupportYearFormErrors = {}
    for (const [name, message] of Object.entries(client_errors)) {
      if (is_submitted || touched[name]) {
        errors[name as keyof SupportYearFormErrors] = message
      }
    }
    return { ...errors, ...server_errors }
  })

  function focus_first(errors: SupportYearFormErrors) {
    document.getElementById(errors.year ? 'support-year-year' : 'support-year-intro')?.focus()
  }

  async function handle_submit(event: SubmitEvent) {
    event.preventDefault()
    if (is_saving) {
      return
    }
    is_submitted = true
    server_errors = {}
    if (Object.keys(client_errors).length > 0 || form_data.year === null) {
      focus_first(client_errors)
      return
    }

    form_error = null
    is_saving = true
    try {
      const { data } = await post_support_year({
        year: form_data.year,
        intro: form_data.intro.trim(),
      })
      toast.success('Koncept roku byl vytvořen. Teď do něj přidejte projekty.')
      // The new year opens for editing in place of this page, so going back does not create another.
      guard?.allow()
      await goto(resolve('/support-years/[id]', { id: data.id }), { replaceState: true })
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_errors = get_support_year_field_errors(error, MAX_YEAR)
        focus_first(server_errors)
      } else {
        form_error = {
          title: 'Rok se nepodařilo vytvořit',
          text: get_support_year_error_message(error),
        }
      }
      is_saving = false
    }
  }
</script>

<svelte:head>
  <title>Nový rok podpory | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Nový rok podpory"
    description="Rok se uloží jako koncept. Potom do něj přidáte projekty a publikujete ho."
    back={{ href: '/support-years', label: 'Zpět na roky podpory' }}
  />

  <form class="grid gap-6" novalidate onsubmit={handle_submit}>
    <Card element="section" class="grid gap-5" aria-labelledby="support-year-heading">
      <CardTitle id="support-year-heading">Rok</CardTitle>

      <Input
        id="support-year-year"
        label="Rok"
        type="number"
        inputmode="numeric"
        min={MIN_SUPPORT_YEAR}
        max={MAX_YEAR}
        step="1"
        required
        class="max-w-md"
        hint="Na webu je popiskem záložky. Příští rok můžete připravit dopředu jako koncept."
        bind:value={form_data.year}
        disabled={is_saving}
        error={visible_errors.year}
        oninput={() => (server_errors = { ...server_errors, year: undefined })}
        onblur={() => (touched.year = true)}
      />

      <Textarea
        id="support-year-intro"
        label="Úvod (nepovinné)"
        rows={4}
        hint="Prostý text nad projekty roku. Může zůstat prázdný."
        max_length={SUPPORT_YEAR_LIMITS.intro}
        bind:value={form_data.intro}
        disabled={is_saving}
        error={visible_errors.intro}
        oninput={() => (server_errors = { ...server_errors, intro: undefined })}
        onblur={() => (touched.intro = true)}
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

<LeaveGuard bind:this={guard} is_dirty={form_data.year !== null || form_data.intro.trim() !== ''} />
