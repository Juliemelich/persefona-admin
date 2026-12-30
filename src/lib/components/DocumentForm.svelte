<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte'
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
  import { delete_document, get_document_file_url, unpublish_document } from '$lib/api/documents'
  import type { UploadProgress } from '$lib/api/fetch'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiValidationError } from '$lib/errors'
  import {
    DOCUMENT_LANGUAGES,
    MAX_DOCUMENT_TITLE,
    MISSING_PDF_MESSAGE,
    get_document_confirmation,
    get_document_delete_block,
    validate_document_form,
    type DocumentFormData,
  } from '$lib/pages/document-form'
  import {
    get_page_error_message,
    get_page_field_errors,
    get_placements_error,
  } from '$lib/pages/page-messages'
  import { has_same_placements, sort_placements } from '$lib/pages/placements'
  import type { RecordAction } from '$lib/pages/record-actions'
  import { save_document } from '$lib/pages/save-document'
  import { toast } from '$lib/toast.svelte'
  import type { AdminDocument, PlacementName } from '../../types/page'
  import Alert from './Alert.svelte'
  import Button from './Button.svelte'
  import Card from './Card.svelte'
  import LeaveGuard from './LeaveGuard.svelte'
  import ConfirmDialog from './ConfirmDialog.svelte'
  import Input from './Input.svelte'
  import Label from './Label.svelte'
  import MoreOptions from './MoreOptions.svelte'
  import PdfChecklist from './PdfChecklist.svelte'
  import PlacementFields from './PlacementFields.svelte'
  import RecordActions from './RecordActions.svelte'
  import UploadArea from './UploadArea.svelte'

  // Everything about one PDF in one form: the file, its title and where the website links to it.
  let {
    document: initial,
    onsaved,
  }: {
    // Null for a new document. Read once; render the form inside a {#key} to switch documents.
    document: AdminDocument | null
    // After the whole form was stored, or the document was taken off the website.
    onsaved: (document: AdminDocument) => void | Promise<void>
  } = $props()

  // Not named `document`, which is the browser's.
  let stored = $state<AdminDocument | null>(untrack(() => initial))
  let form_data = $state<DocumentFormData>(
    untrack(() => ({ title: initial?.title ?? '', language: initial?.language ?? 'cs' }))
  )
  let placements = $state<PlacementName[]>(untrack(() => [...(initial?.used_in.placements ?? [])]))
  // Picked but not sent yet: the website keeps the old file until the form is saved.
  let file = $state<File | null>(null)

  let errors = $state<{ title?: string; file?: string; language?: string; placements?: string }>({})
  let failure = $state<{ title: string; text: string } | null>(null)
  let is_more_open = $state(false)
  let pending = $state<RecordAction | null>(null)
  let progress = $state<UploadProgress | null>(null)
  let file_input = $state<HTMLInputElement | null>(null)

  const abort_controller = new AbortController()
  const confirmation = new Confirmation()
  let guard = $state<LeaveGuard | null>(null)

  let is_published = $derived(stored?.status === 'published')
  let has_stored_file = $derived(stored?.file_size_bytes != null)
  let file_url = $derived(stored ? get_document_file_url(stored.id) : '')
  let is_dirty = $derived(
    file !== null ||
      form_data.title.trim() !== (stored?.title ?? '') ||
      form_data.language !== (stored?.language ?? 'cs') ||
      !has_same_placements(placements, stored?.used_in.placements ?? [])
  )

  onDestroy(() => abort_controller.abort())

  async function focus_first_error() {
    is_more_open ||= errors.language !== undefined
    await tick()
    const id = errors.file
      ? 'document-file'
      : errors.title
        ? 'document-title'
        : errors.placements
          ? 'document-places-legal'
          : errors.language
            ? 'document-language'
            : null
    if (id) {
      window.document.getElementById(id)?.focus()
    }
  }

  async function save(publish: boolean) {
    errors = {
      ...validate_document_form(form_data, publish || is_published),
      ...(publish && file === null && !has_stored_file ? { file: MISSING_PDF_MESSAGE } : {}),
    }
    if (Object.keys(errors).length > 0) {
      await focus_first_error()
      return false
    }

    pending = publish ? 'publish' : 'save'
    const was_published = is_published
    const sent_placements = sort_placements(placements)
    let saved: AdminDocument
    try {
      saved = await save_document(
        stored,
        { form: { ...form_data }, placements: sent_placements, file, publish },
        {
          onstored: (document) => (stored = document),
          onfilestored: () => {
            file = null
            progress = null
          },
          on_progress: (value) => (progress = value),
          abort_signal: abort_controller.signal,
        }
      )
    } catch (error) {
      // Aborted only when the page goes away, so there is nothing left to tell.
      if (abort_controller.signal.aborted) {
        return false
      }
      console.error(error)
      if (error instanceof ApiValidationError) {
        const { title, file: file_error, language } = get_page_field_errors(error)
        errors = {
          title,
          file: file_error,
          language,
          placements: get_placements_error(error, sent_placements) || undefined,
        }
      }
      failure = {
        title: publish ? 'Dokument se nepodařilo zveřejnit' : 'Dokument se nepodařilo uložit',
        text: `${get_page_error_message(error)}${describe_state(was_published)}`,
      }
      pending = null
      progress = null
      await focus_first_error()
      return false
    }

    toast.success(
      publish
        ? 'Dokument je na webu.'
        : was_published
          ? 'Změny jsou uložené a na webu.'
          : 'Koncept je uložený. Na webu není vidět.'
    )
    await onsaved(saved)
    pending = null
    return true
  }

  // What a failed save left behind, so nobody starts again from an empty form.
  function describe_state(was_published: boolean) {
    if (was_published) {
      return ' Část změn se mohla uložit, zbytek zůstal ve formuláři.'
    }
    return stored === null
      ? ''
      : ' Dokument na webu není. Zůstal uložený jako koncept a můžete pokračovat tady.'
  }

  async function handle_action(action: RecordAction) {
    if (pending !== null) {
      return false
    }
    failure = null
    if (action === 'save' || action === 'publish') {
      return save(action === 'publish')
    }
    const request = stored && get_document_confirmation(action, stored)
    if (!request || !(await confirmation.ask(request)) || pending !== null || stored === null) {
      return false
    }

    pending = action
    try {
      if (action === 'delete') {
        await delete_document(stored.id)
        toast.success('Dokument byl smazán.')
        guard?.allow()
        await goto(resolve('/documents'))
        return true
      }
      stored = (await unpublish_document(stored.id)).data
      toast.success('Dokument byl stažen z webu.')
      await onsaved(stored)
    } catch (error) {
      console.error(error)
      failure = {
        title:
          action === 'delete'
            ? 'Dokument se nepodařilo smazat'
            : 'Dokument se nepodařilo stáhnout z webu',
        text: get_page_error_message(error),
      }
      pending = null
      return false
    }
    pending = null
    return true
  }
</script>

<Card element="section" class="grid gap-6" aria-label="Dokument">
  <div class="grid gap-6" inert={pending !== null}>
    <div class="grid gap-4">
      {#if stored && stored.file_size_bytes !== null}
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
          <p class="leading-6">Uložený soubor: PDF, {format_file_size(stored.file_size_bytes)}</p>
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

      <PdfChecklist />

      <UploadArea
        id="document-file"
        label={has_stored_file ? 'Nahradit soubor PDF' : 'Soubor PDF'}
        button_label={has_stored_file || file ? 'Vybrat jiné PDF' : 'Vybrat PDF'}
        accept={ACCEPTED_PDF_TYPES}
        accept_label={ACCEPTED_PDF_LABEL}
        max_bytes={MAX_PDF_BYTES}
        hint={is_published
          ? 'PDF bez hesla. Na webu zůstane původní soubor, dokud změny neuložíte.'
          : 'PDF bez hesla. Na webu se otevře v prohlížeči.'}
        bind:input={file_input}
        onselect={(selected) => {
          file = selected
          errors = { ...errors, file: undefined }
        }}
      />
      <div role="status" class="contents">
        {#if file}
          <p class="-mt-2 leading-6 wrap-anywhere">
            Vybraný soubor: <strong>{file.name}</strong> ({format_file_size(file.size)})
          </p>
        {/if}
      </div>
      {#if file}
        <Button
          variant="secondary"
          class="w-fit"
          onclick={() => {
            file = null
            file_input?.focus()
          }}
        >
          Zrušit výběr
        </Button>
      {/if}
      {#if errors.file}
        <p class="text-sm leading-5 text-admin-error" role="alert">{errors.file}</p>
      {/if}
    </div>

    <Input
      id="document-title"
      label="Název"
      required
      autocomplete="off"
      hint="Text odkazu na webu. Podle něj se jmenuje i stažený soubor."
      max_length={MAX_DOCUMENT_TITLE}
      bind:value={form_data.title}
      error={errors.title}
      oninput={() => (errors = { ...errors, title: undefined })}
    />

    <PlacementFields
      id="document-places"
      bind:placements
      error={errors.placements}
      no_place_text={stored?.used_in.pages.length
        ? ''
        : 'Není zaškrtnuté žádné místo, takže na dokument nepovede žádný odkaz. Zveřejnit ho můžete, třeba když má být jen přílohou stránky.'}
      onchange={() => (errors = { ...errors, placements: undefined })}
    />

    {#if stored?.used_in.pages.length}
      <div class="grid gap-1">
        <p class="font-medium">Je také přílohou stránek</p>
        <ul class="grid list-disc gap-1 ps-5 leading-6 wrap-anywhere">
          {#each stored.used_in.pages as page (page.id)}
            <li>
              <a
                href={resolve('/documents/pages/[id]', { id: page.id })}
                class="font-semibold text-admin-accent underline-offset-2 hover:underline"
                >{page.title}</a
              >{page.status === 'draft' ? ' (koncept)' : ''}
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    <MoreOptions bind:is_open={is_more_open}>
      <div class="grid gap-1.5">
        <Label for="document-language">Jazyk dokumentu</Label>
        <select
          id="document-language"
          bind:value={form_data.language}
          aria-invalid={errors.language ? 'true' : undefined}
          aria-describedby="document-language-message"
          class="block w-full max-w-md min-w-0 rounded-lg border border-admin-control-border bg-admin-surface py-2.5 ps-3.5 pe-10 leading-6 text-admin-canvas-fg shadow-xs focus:border-admin-control-border focus:ring-0"
        >
          {#each DOCUMENT_LANGUAGES as { value, label } (value)}
            <option {value}>{label}</option>
          {/each}
        </select>
        <p
          id="document-language-message"
          class={[
            'text-sm leading-5',
            errors.language ? 'text-admin-error' : 'text-admin-canvas-muted',
          ]}
        >
          {errors.language ?? 'Jazyk textu v PDF. U anglického dokumentu ho web uvede v odkazu.'}
        </p>
      </div>
    </MoreOptions>
  </div>

  {#if failure}
    <Alert title={failure.title} text={failure.text} />
  {/if}

  <RecordActions
    id="document"
    status={stored?.status ?? 'draft'}
    is_new={stored === null}
    {is_dirty}
    {pending}
    {progress}
    delete_block={stored ? get_document_delete_block(stored) : ''}
    onaction={handle_action}
  />
</Card>

<ConfirmDialog {confirmation} />
<LeaveGuard bind:this={guard} {is_dirty} />
