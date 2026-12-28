<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { post_document } from '$lib/api/documents'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import DocumentFields from '$lib/components/DocumentFields.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import { ApiValidationError } from '$lib/errors'
  import {
    to_document_request,
    validate_document_form,
    type DocumentFormData,
    type DocumentFormErrors,
  } from '$lib/pages/document-form'
  import { get_page_error_message, get_page_field_errors } from '$lib/pages/page-messages'
  import { toast } from '$lib/toast.svelte'

  let form_data = $state<DocumentFormData>({ title: '', language: 'cs' })
  let is_touched = $state(false)
  let is_saving = $state(false)
  let server_errors = $state<DocumentFormErrors>({})
  let form_error = $state('')
  let title_input = $state<HTMLInputElement | null>(null)

  let client_errors = $derived(validate_document_form(form_data, false))
  let errors = $derived({ ...(is_touched ? client_errors : {}), ...server_errors })

  async function handle_submit(event: SubmitEvent) {
    event.preventDefault()
    if (is_saving) {
      return
    }
    is_touched = true
    server_errors = {}
    form_error = ''
    if (client_errors.title) {
      title_input?.focus()
      return
    }

    is_saving = true
    try {
      const { data } = await post_document(to_document_request(form_data))
      toast.success('Koncept dokumentu byl vytvořen. Teď nahrajte soubor PDF.')
      // The new document opens for editing in place of this page, so going back does not create
      // another.
      await goto(resolve('/documents/[id]', { id: data.id }), { replaceState: true })
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_errors = get_page_field_errors(error)
      }
      form_error = get_page_error_message(error)
      is_saving = false
    }
  }
</script>

<svelte:head>
  <title>Nový dokument | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Nový dokument"
    description="Nejdřív zadejte název. Dokument se uloží jako koncept a potom k němu nahrajete PDF."
    back={{ href: '/documents', label: 'Zpět na dokumenty' }}
  />

  <form class="grid grid-cols-1 gap-6" novalidate onsubmit={handle_submit}>
    <Card element="section" class="grid gap-5" aria-labelledby="document-heading">
      <CardTitle id="document-heading">Dokument</CardTitle>
      <DocumentFields
        bind:form_data
        bind:title_input
        {errors}
        disabled={is_saving}
        onchange={() => (server_errors = {})}
        onblur={() => (is_touched = true)}
      />
    </Card>

    {#if form_error}
      <Alert title="Dokument se nepodařilo vytvořit" text={form_error} />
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
