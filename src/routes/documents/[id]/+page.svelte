<script lang="ts">
  import { onDestroy, tick } from 'svelte'
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { RiExternalLinkLine } from 'svelte-remixicon'
  import { open_file_in_new_tab } from '$lib/annual-reports/annual-report-actions'
  import {
    ACCEPTED_PDF_LABEL,
    ACCEPTED_PDF_TYPES,
    MAX_PDF_BYTES,
    format_file_size,
  } from '$lib/annual-reports/annual-report-form'
  import {
    delete_document,
    get_document,
    get_document_file_url,
    publish_document,
    put_document,
    put_document_file,
    unpublish_document,
  } from '$lib/api/documents'
  import type { UploadProgress } from '$lib/api/fetch'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleStatusBadge from '$lib/components/ArticleStatusBadge.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte'
  import DocumentFields from '$lib/components/DocumentFields.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import UploadArea from '$lib/components/UploadArea.svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiError, ApiValidationError } from '$lib/errors'
  import {
    DOCUMENT_ACTION_DONE,
    DOCUMENT_ACTION_ERROR_TITLES,
    DOCUMENT_ACTION_LABELS,
    get_document_confirmation,
    get_document_publish_block,
    is_document_used,
    to_document_request,
    validate_document_form,
    type DocumentAction,
    type DocumentFormData,
    type DocumentFormErrors,
  } from '$lib/pages/document-form'
  import {
    get_document_upload_error,
    get_page_action_error,
    get_page_error_message,
    get_page_field_errors,
  } from '$lib/pages/page-messages'
  import { PLACEMENT_TEXTS } from '$lib/pages/placements'
  import { toast } from '$lib/toast.svelte'
  import type { AdminDocument } from '../../../types/page'
  import type { PageProps } from './$types'

  let { params }: PageProps = $props()

  const ACTION_REQUESTS: Record<
    DocumentAction,
    (id: string) => Promise<{ data: AdminDocument } | void>
  > = {
    publish: publish_document,
    unpublish: unpublish_document,
    delete: delete_document,
  }

  // Not named `document`, which is the browser's.
  let stored = $state<AdminDocument | null>(null)
  let is_loading = $state(true)
  let loading_error = $state('')

  let form_data = $state<DocumentFormData>({ title: '', language: 'cs' })
  let is_touched = $state(false)
  let is_saving = $state(false)
  let server_errors = $state<DocumentFormErrors>({})
  let form_error = $state('')
  let title_input = $state<HTMLInputElement | null>(null)

  let is_uploading = $state(false)
  let upload_progress = $state<UploadProgress | null>(null)
  let upload_error = $state('')
  // A picked file that could not be stored, kept so it can be sent again without picking it anew.
  let pending_file = $state<File | null>(null)
  let upload_abort_controller: AbortController | null = null

  let pending_action = $state<DocumentAction | null>(null)
  let action_error = $state<{ title: string; text: string } | null>(null)
  let publish_button = $state<HTMLButtonElement | null>(null)
  let unpublish_button = $state<HTMLButtonElement | null>(null)

  const confirmation = new Confirmation()

  let is_published = $derived(stored?.status === 'published')
  let is_used = $derived(stored !== null && is_document_used(stored))
  let has_file = $derived(stored?.file_size_bytes != null)
  let file_url = $derived(stored ? get_document_file_url(stored.id) : '')
  let is_busy = $derived(is_saving || is_uploading || pending_action !== null)
  let is_dirty = $derived(
    stored !== null &&
      (form_data.title.trim() !== stored.title || form_data.language !== stored.language)
  )
  let client_errors = $derived(validate_document_form(form_data, is_published))
  let errors = $derived({ ...(is_touched ? client_errors : {}), ...server_errors })
  let publish_block = $derived.by(() => {
    if (stored === null || is_published) {
      return ''
    }
    return is_dirty
      ? 'Publikovat půjde, až uložíte změny názvu a jazyka.'
      : get_document_publish_block(stored)
  })

  $effect(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    stored = null
    is_loading = true
    loading_error = ''
    get_document(params.id, signal).then(
      ({ data }) => {
        stored = data
        form_data = { title: data.title, language: data.language }
        is_loading = false
      },
      (error) => {
        if (signal.aborted) {
          return
        }
        console.error(error)
        // 400 is an id that is not a number, which cannot be a document either.
        loading_error =
          error instanceof ApiError && (error.status === 404 || error.status === 400)
            ? 'Dokument nebyl nalezen. Mohl být smazán, nebo je odkaz chybný.'
            : 'Dokument se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce.'
        is_loading = false
      }
    )
    return () => abort_controller.abort()
  })

  onDestroy(() => {
    upload_abort_controller?.abort()
  })

  async function save(event: SubmitEvent) {
    event.preventDefault()
    if (is_busy || !is_dirty || stored === null) {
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
      const { data } = await put_document(stored.id, to_document_request(form_data))
      stored = data
      form_data = { title: data.title, language: data.language }
      is_touched = false
      toast.success(
        data.status === 'published'
          ? 'Dokument byl uložen. Na webu je změna vidět hned.'
          : 'Dokument byl uložen.'
      )
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_errors = get_page_field_errors(error)
      }
      form_error = get_page_error_message(error)
    }
    is_saving = false
  }

  // The file is stored as soon as it is picked; on a published document the website shows it at once.
  async function upload_file(file: File) {
    if (is_busy || stored === null) {
      return
    }
    upload_error = ''
    pending_file = null
    upload_progress = null
    is_uploading = true
    const abort_controller = new AbortController()
    upload_abort_controller = abort_controller

    try {
      const was_replaced = has_file
      const { data } = await put_document_file(stored.id, file, {
        on_progress: (progress) => (upload_progress = progress),
        abort_signal: abort_controller.signal,
      })
      // Unsaved edits stay in the form; only the saved copy follows the server.
      stored = data
      action_error = null
      toast.success(
        data.status === 'published'
          ? 'Soubor byl nahrán. Na webu je nový soubor vidět hned.'
          : was_replaced
            ? 'Soubor byl nahrazen.'
            : 'Soubor byl nahrán.'
      )
    } catch (error) {
      // Aborted only when the page goes away, so there is nothing left to tell.
      if (abort_controller.signal.aborted) {
        return
      }
      console.error(error)
      pending_file = file
      upload_error = get_document_upload_error(error)
    }

    upload_abort_controller = null
    upload_progress = null
    is_uploading = false
  }

  async function handle_action(action: DocumentAction) {
    if (is_busy || stored === null) {
      return
    }
    const request = get_document_confirmation(action, stored)
    if (request !== null && !(await confirmation.ask(request))) {
      return
    }
    // Another action may have started while the question was open.
    if (is_busy || stored === null) {
      return
    }

    action_error = null
    pending_action = action
    let result: { data: AdminDocument } | void
    try {
      result = await ACTION_REQUESTS[action](stored.id)
    } catch (error) {
      console.error(error)
      action_error = {
        title: DOCUMENT_ACTION_ERROR_TITLES[action],
        text: get_page_action_error(error),
      }
      pending_action = null
      return
    }

    toast.success(`${DOCUMENT_ACTION_DONE[action]}.`)
    if (action === 'delete' || !result) {
      await goto(resolve('/documents'))
      return
    }
    stored = result.data
    pending_action = null
    // The button that was pressed is replaced by its opposite; focus follows it.
    await tick()
    ;(action === 'publish' ? unpublish_button : publish_button)?.focus()
  }
</script>

<svelte:head>
  <title>{stored ? stored.title : 'Upravit dokument'} | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title={stored ? stored.title : 'Upravit dokument'}
    back={{ href: '/documents', label: 'Zpět na dokumenty' }}
  />

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání dokumentu…</p>
      <Skeleton type="card" class="h-64" />
      <Skeleton type="card" class="h-96" />
      <Skeleton type="card" class="h-40" />
    </div>
  {:else if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if stored}
    <form class="contents" novalidate onsubmit={save}>
      <Card element="section" class="grid gap-5" aria-labelledby="document-heading">
        <CardTitle id="document-heading">Dokument</CardTitle>

        <DocumentFields
          bind:form_data
          bind:title_input
          {errors}
          disabled={is_busy}
          onchange={() => (server_errors = {})}
          onblur={() => (is_touched = true)}
        />

        {#if form_error}
          <Alert title="Dokument se nepodařilo uložit" text={form_error} />
        {/if}

        <div class="flex flex-wrap items-center gap-4">
          <Button
            type="submit"
            disabled={!is_dirty || is_busy}
            aria-busy={is_saving}
            aria-describedby={is_dirty ? undefined : 'document-save-hint'}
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
        {#if !is_dirty}
          <p id="document-save-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
            Žádné neuložené změny.
          </p>
        {/if}
      </Card>
    </form>

    <Card element="section" class="grid gap-5" aria-labelledby="document-file-heading">
      <CardTitle id="document-file-heading">Soubor PDF</CardTitle>

      <p class="leading-6 text-admin-canvas-muted">
        Soubor se uloží hned po výběru, bez tlačítka Uložit.
        {#if is_published}
          Dokument je publikovaný, takže nový soubor bude na webu vidět hned.
        {/if}
      </p>

      {#if stored.file_size_bytes !== null}
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p class="leading-6">Nahraný soubor: PDF, {format_file_size(stored.file_size_bytes)}</p>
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

      <div class="grid gap-2 rounded-lg border border-admin-surface-border bg-admin-canvas p-4">
        <p class="leading-6 font-semibold">Před nahráním zkontrolujte</p>
        <ul class="grid list-disc gap-1 ps-5 leading-6">
          <li>PDF je hotové a schválené. Server obsah souboru nečte, pracovní verzi nepozná.</li>
          <li>PDF neobsahuje osobní údaje klientů.</li>
          <li>
            Ve vlastnostech souboru (autor, název) není nic interního. Server je neodstraňuje.
          </li>
        </ul>
      </div>

      <UploadArea
        id="document-file"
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
        <Alert title="Soubor se nepodařilo nahrát" text={upload_error} />
      {/if}
    </Card>

    <Card element="section" class="grid gap-4" aria-labelledby="document-usage-heading">
      <CardTitle id="document-usage-heading">Kde se používá</CardTitle>
      {#if is_used}
        <ul class="grid list-disc gap-1 ps-5 leading-6 wrap-anywhere">
          {#each stored.used_in.placements as placement (placement)}
            <li>
              <a
                href={resolve('/placements')}
                class="font-semibold text-admin-accent underline-offset-2 hover:underline"
              >
                {PLACEMENT_TEXTS[placement].title}
              </a>
              (umístění)
            </li>
          {/each}
          {#each stored.used_in.pages as page (page.id)}
            <li>
              <a
                href={resolve('/pages/[id]', { id: page.id })}
                class="font-semibold text-admin-accent underline-offset-2 hover:underline"
              >
                {page.title}
              </a>
              (příloha stránky{page.status === 'draft' ? ', koncept' : ''})
            </li>
          {/each}
        </ul>
      {:else}
        <p class="leading-6 text-admin-canvas-muted">
          Zatím nikde. Přidáte ho v části Umístění, nebo jako přílohu stránky.
        </p>
      {/if}
    </Card>

    <Card element="section" class="grid gap-5" aria-labelledby="document-publish-heading">
      <CardTitle id="document-publish-heading">Zveřejnění</CardTitle>

      <div class="flex flex-wrap items-center gap-3">
        <ArticleStatusBadge status={stored.status} />
        <p class="leading-6 text-admin-canvas-muted">
          {#if !is_published}
            Koncept. Na webu není vidět, ani když je v seznamu nebo v přílohách.
          {:else if is_used}
            Dokument je veřejný.
          {:else}
            Dokument je veřejný, ale žádné místo na webu na něj neodkazuje.
          {/if}
        </p>
      </div>

      {#if action_error}
        <Alert title={action_error.title} text={action_error.text} />
      {/if}

      <div class="flex flex-wrap items-center gap-4">
        {#if is_published}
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
            {DOCUMENT_ACTION_LABELS.unpublish}
          </Button>
        {:else}
          <Button
            bind:element={publish_button}
            disabled={is_busy || publish_block !== ''}
            aria-busy={pending_action === 'publish'}
            aria-describedby={publish_block ? 'document-publish-block' : undefined}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={() => handle_action('publish')}
          >
            {#if pending_action === 'publish'}
              <Spinner class="size-4" />
            {/if}
            {DOCUMENT_ACTION_LABELS.publish}
          </Button>
        {/if}

        <Button
          variant="danger"
          disabled={is_busy || is_used}
          aria-busy={pending_action === 'delete'}
          aria-describedby={is_used ? 'document-delete-block' : undefined}
          class="disabled:cursor-not-allowed disabled:opacity-50"
          onclick={() => handle_action('delete')}
        >
          {#if pending_action === 'delete'}
            <Spinner class="size-4" />
          {/if}
          {DOCUMENT_ACTION_LABELS.delete}
        </Button>
      </div>

      {#if publish_block || is_used}
        <div class="-mt-2 grid gap-1 text-sm leading-5 text-admin-canvas-muted">
          {#if publish_block}
            <p id="document-publish-block">{publish_block}</p>
          {/if}
          {#if is_used}
            <p id="document-delete-block">
              Smazat půjde, až dokument odeberete ze všech míst, kde se používá.
            </p>
          {/if}
        </div>
      {/if}
    </Card>
  {/if}
</div>

<ConfirmDialog {confirmation} />
