<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { post_funder } from '$lib/api/funders'
  import {
    FUNDER_LIMITS,
    get_funder_error_message,
    get_funder_field_errors,
    is_funder_form_dirty,
    to_funder_form_data,
    to_funder_request,
    validate_funder_form,
    type FunderFormErrors,
  } from '$lib/support/funder-form'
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

  let form_data = $state(to_funder_form_data(null))
  let touched = $state<Record<string, boolean>>({})
  let is_submitted = $state(false)
  let server_errors = $state<FunderFormErrors>({})
  let is_saving = $state(false)
  let form_error = $state<{ title: string; text: string } | null>(null)
  let guard = $state<LeaveGuard | null>(null)
  let name_input = $state<HTMLInputElement | null>(null)

  let client_errors = $derived(validate_funder_form(form_data))
  let visible_errors = $derived.by(() => {
    const errors: FunderFormErrors = {}
    for (const [name, message] of Object.entries(client_errors)) {
      if (is_submitted || touched[name]) {
        errors[name as keyof FunderFormErrors] = message
      }
    }
    return { ...errors, ...server_errors }
  })

  async function handle_submit(event: SubmitEvent) {
    event.preventDefault()
    if (is_saving) {
      return
    }
    is_submitted = true
    server_errors = {}
    if (Object.keys(client_errors).length > 0) {
      document.getElementById(`funder-${Object.keys(client_errors)[0].replace('_', '-')}`)?.focus()
      return
    }

    form_error = null
    is_saving = true
    try {
      const { data } = await post_funder(to_funder_request(form_data))
      toast.success('Poskytovatel byl vytvořen. Teď můžete nahrát logo.')
      // The new funder opens for editing in place of this page, so going back does not create
      // another.
      guard?.allow()
      await goto(resolve('/funders/[id]', { id: data.id }), { replaceState: true })
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_errors = get_funder_field_errors(error)
        name_input?.focus()
      } else {
        form_error = {
          title: 'Poskytovatele se nepodařilo vytvořit',
          text: get_funder_error_message(error),
        }
      }
      is_saving = false
    }
  }
</script>

<svelte:head>
  <title>Nový poskytovatel | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Nový poskytovatel"
    description="Nejdřív zadejte jméno. Logo nahrajete hned po uložení."
    back={{ href: '/funders', label: 'Zpět na poskytovatele' }}
  />

  <form class="grid gap-6" novalidate onsubmit={handle_submit}>
    <Card element="section" class="grid gap-5" aria-labelledby="funder-heading">
      <CardTitle id="funder-heading">Poskytovatel</CardTitle>

      <Input
        id="funder-name"
        label="Jméno"
        required
        autocomplete="off"
        hint="Celý název instituce, jak ho chce mít uvedený, např. Ministerstvo práce a sociálních věcí."
        max_length={FUNDER_LIMITS.name}
        bind:value={form_data.name}
        bind:element={name_input}
        disabled={is_saving}
        error={visible_errors.name}
        oninput={() => (server_errors = { ...server_errors, name: undefined })}
        onblur={() => (touched.name = true)}
      />

      <Input
        id="funder-logo-alt"
        label="Alternativní text loga (nepovinné)"
        autocomplete="off"
        hint="Jen když logo říká víc než jméno, např. Evropská unie – Evropský sociální fond plus. Jinak čtečky přečtou jméno."
        max_length={FUNDER_LIMITS.logo_alt}
        bind:value={form_data.logo_alt}
        disabled={is_saving}
        error={visible_errors.logo_alt}
        oninput={() => (server_errors = { ...server_errors, logo_alt: undefined })}
        onblur={() => (touched.logo_alt = true)}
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
        Vytvořit poskytovatele
      </Button>
      <p role="status" class="leading-6 text-admin-canvas-muted">
        {#if is_saving}Ukládání…{/if}
      </p>
    </div>
  </form>
</div>

<LeaveGuard bind:this={guard} is_dirty={is_funder_form_dirty(form_data, null)} />
