<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from 'svelte'
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { get_documents } from '$lib/api/documents'
  import type { UploadProgress } from '$lib/api/fetch'
  import { delete_page, unpublish_page } from '$lib/api/pages'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiValidationError } from '$lib/errors'
  import { INCOMPLETE_OPTIONAL_DATE_MESSAGE } from '$lib/incomplete-input'
  import {
    MAX_PAGE_DATE,
    MIN_PAGE_DATE,
    PAGE_LIMITS,
    get_page_confirmation,
    get_page_delete_block,
    has_subheading_without_heading,
    is_page_form_dirty,
    validate_page_form,
    type PageFormData,
    type PageFormErrors,
  } from '$lib/pages/page-form'
  import {
    get_page_action_error,
    get_page_error_message,
    get_page_field_errors,
    get_placements_error,
  } from '$lib/pages/page-messages'
  import { has_same_placements, sort_placements, split_attachments } from '$lib/pages/placements'
  import type { RecordAction } from '$lib/pages/record-actions'
  import {
    AttachmentError,
    has_attachment_changes,
    save_page,
    to_attachment,
    validate_attachments,
    type Attachment,
  } from '$lib/pages/save-page'
  import {
    describe_left_attachments,
    unpublish_attachments,
  } from '$lib/pages/unpublish-attachments'
  import { create_article_editor } from '$lib/tiptap/article-editor'
  import { toast } from '$lib/toast.svelte'
  import type { AdminDocument, AdminPage, PlacementName, PublishStatus } from '../../types/page'
  import Alert from './Alert.svelte'
  import AttachmentsEditor from './AttachmentsEditor.svelte'
  import Card from './Card.svelte'
  import ConfirmDialog from './ConfirmDialog.svelte'
  import Input from './Input.svelte'
  import LeaveGuard from './LeaveGuard.svelte'
  import MoreOptions from './MoreOptions.svelte'
  import PlacementFields from './PlacementFields.svelte'
  import RecordActions from './RecordActions.svelte'
  import RichTextEditor from './RichTextEditor.svelte'
  import Textarea from './Textarea.svelte'

  // Everything about one page in one form: its texts, attachments and where the website links to it.
  let {
    page: initial,
    onsaved,
  }: {
    // Null for a new page. Read once; render the form inside a {#key} to switch pages.
    page: AdminPage | null
    // After the whole form was stored, or the page was taken off the website.
    onsaved: (page: AdminPage) => void | Promise<void>
  } = $props()

  const FIELD_IDS: [keyof PageFormData, string][] = [
    ['title', 'page-title'],
    ['lead', 'page-lead'],
    ['content_html', 'page-content'],
  ]

  // The stored text in the editor's own serialization, so a text nobody edited is not a change.
  function normalize_html(html: string) {
    const editor = create_article_editor({ element: null, content: html })
    const normalized = editor.getHTML()
    editor.destroy()
    return normalized
  }

  const initial_form: PageFormData = untrack(() => ({
    title: initial?.title ?? '',
    lead: initial?.lead ?? '',
    content_html: initial?.content_html ? normalize_html(initial.content_html) : '',
    effective_on: initial?.effective_on ?? '',
  }))

  let stored = $state<AdminPage | null>(untrack(() => initial))
  let form_data = $state<PageFormData>({ ...initial_form })
  // What the server holds, in the form's own words.
  let saved_form = $state<PageFormData>({ ...initial_form })
  let attachments = $state<Attachment[]>(untrack(() => initial?.documents.map(to_attachment) ?? []))
  let placements = $state<PlacementName[]>(untrack(() => [...(initial?.placements ?? [])]))

  let library = $state<AdminDocument[]>([])
  let library_state = $state<'loading' | 'ok' | 'error'>('loading')

  let errors = $state<PageFormErrors>({})
  let attachment_errors = $state<Record<string, string>>({})
  let placements_error = $state('')
  let failure = $state<{ title: string; text: string } | null>(null)
  let is_more_open = $state(initial_form.effective_on !== '')
  let pending = $state<RecordAction | null>(null)
  let progress = $state<UploadProgress | null>(null)
  // A half-typed date, which the form data hold as an empty one.
  let is_date_incomplete = $state(false)

  const abort_controller = new AbortController()
  const confirmation = new Confirmation()
  let guard = $state<LeaveGuard | null>(null)

  let is_published = $derived(stored?.status === 'published')
  let are_texts_changed = $derived(is_page_form_dirty(form_data, saved_form))
  let is_dirty = $derived(
    are_texts_changed ||
      is_date_incomplete ||
      has_attachment_changes(attachments, stored?.documents ?? []) ||
      !has_same_placements(placements, stored?.placements ?? [])
  )

  function load_library() {
    return get_documents(abort_controller.signal).then(
      ({ data }) => {
        library = data
        library_state = 'ok'
      },
      (error) => {
        if (!abort_controller.signal.aborted) {
          console.error(error)
          library_state = 'error'
        }
      }
    )
  }

  onMount(() => {
    load_library()
  })
  onDestroy(() => abort_controller.abort())

  function clear(field: keyof PageFormData) {
    errors = { ...errors, [field]: undefined }
  }

  // The first field with an error, in the order of the form.
  async function focus_first_error() {
    is_more_open ||= errors.effective_on !== undefined
    await tick()
    const field = FIELD_IDS.find(([name]) => errors[name])
    const row = attachments.find(({ id }) => attachment_errors[id])
    const id = field
      ? field[1]
      : row
        ? row.added
          ? `attachment-title-${row.id}`
          : `attachment-remove-${row.id}`
        : placements_error
          ? 'page-places-legal'
          : errors.effective_on
            ? 'page-effective-on'
            : null
    if (id) {
      document.getElementById(id)?.focus()
    }
  }

  async function save(publish: boolean) {
    const is_public = publish || is_published
    errors = validate_page_form(form_data, is_public)
    if (is_date_incomplete) {
      errors.effective_on = INCOMPLETE_OPTIONAL_DATE_MESSAGE
    }
    attachment_errors = validate_attachments(attachments, library, { is_public, publish })
    placements_error = ''
    if (Object.keys(errors).length > 0 || Object.keys(attachment_errors).length > 0) {
      await focus_first_error()
      return false
    }

    pending = publish ? 'publish' : 'save'
    const was_published = is_published
    const sent_form = { ...form_data }
    const sent_placements = sort_placements(placements)
    let saved: AdminPage
    try {
      saved = await save_page(
        stored,
        {
          form: sent_form,
          are_texts_changed,
          attachments: $state.snapshot(attachments) as Attachment[],
          placements: sent_placements,
          publish,
        },
        {
          onstored: (page) => {
            stored = page
            // The texts are always the first step.
            saved_form = sent_form
          },
          onattachment: (changed) => {
            attachments = attachments.map((item) => (item.id === changed.id ? changed : item))
            if (changed.added?.file === null) {
              progress = null
            }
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
      show_error(error, sent_placements)
      failure = {
        title: publish ? 'Stránku se nepodařilo zveřejnit' : 'Stránku se nepodařilo uložit',
        text: `${get_page_error_message(error instanceof AttachmentError ? error.cause : error)}${describe_state(was_published)}`,
      }
      pending = null
      progress = null
      await focus_first_error()
      return false
    }

    stored = saved
    attachments = saved.documents.map(to_attachment)
    toast.success(
      publish
        ? 'Stránka je na webu.'
        : was_published
          ? 'Změny jsou uložené a na webu.'
          : 'Koncept je uložený. Na webu není vidět.'
    )
    await onsaved(saved)
    pending = null
    // The PDFs added now belong to the library too.
    load_library()
    return true
  }

  function show_error(error: unknown, sent_placements: PlacementName[]) {
    if (error instanceof AttachmentError) {
      attachment_errors = { [error.attachment_id]: get_page_action_error(error.cause) }
    } else if (error instanceof ApiValidationError) {
      const { title, lead, content_html, effective_on } = get_page_field_errors(error)
      errors = { title, lead, content_html, effective_on }
      placements_error = get_placements_error(error, sent_placements)
    }
  }

  // What a failed save left behind, so nobody starts again from an empty form.
  function describe_state(was_published: boolean) {
    if (was_published) {
      return ' Část změn se mohla uložit, zbytek zůstal ve formuláři.'
    }
    return stored === null
      ? ''
      : ' Stránka na webu není. Zůstala uložená jako koncept a můžete pokračovat tady.'
  }

  // Only after the page itself is down, so a failure never leaves a page without its attachments.
  async function take_down(page: AdminPage, agreed: AdminDocument[]) {
    const result = await unpublish_attachments(page, agreed)
    const to_draft = <T extends { status: PublishStatus }>(item: T, id: string | null): T =>
      id !== null && result.unpublished.includes(id) ? { ...item, status: 'draft' } : item
    stored = { ...page, documents: page.documents.map((item) => to_draft(item, item.id)) }
    // Publishing the page again publishes its drafts, so the rows must know they are drafts now.
    attachments = attachments.map((item) => to_draft(item, item.document_id))
    load_library()
    if (result.error) {
      console.error(result.error)
    }
    failure = describe_left_attachments(result, 'Stránka už na webu není.')
    return failure === null
  }

  // The form of a deleted page is gone, so the list says what is left on the website.
  async function finish_delete(page: AdminPage, agreed: AdminDocument[]) {
    const result = agreed.length > 0 ? await unpublish_attachments(page, agreed) : null
    if (result?.error) {
      console.error(result.error)
    }
    const notice = result && describe_left_attachments(result, 'Stránka je smazaná.')
    toast.success(
      result && !notice
        ? 'Stránka byla smazána a její přílohy staženy z webu.'
        : 'Stránka byla smazána.'
    )
    guard?.allow()
    await (notice
      ? goto(resolve('/documents'), { state: { notice } })
      : goto(resolve('/documents')))
  }

  async function handle_action(action: RecordAction) {
    if (pending !== null) {
      return false
    }
    failure = null
    if (action === 'save' || action === 'publish') {
      return save(action === 'publish')
    }
    if (is_published && stored?.documents.length && library_state !== 'ok') {
      await load_library()
    }
    const known_library = library_state === 'ok' ? library : null
    const request = stored && get_page_confirmation(action, stored, known_library)
    if (!request || !(await confirmation.ask(request)) || pending !== null || stored === null) {
      return false
    }

    pending = action
    try {
      // The attachments named in the dialog, unless their checkbox was unticked.
      const agreed =
        request.option && confirmation.is_option_checked && known_library
          ? split_attachments(stored, known_library).removable
          : []
      if (action === 'delete') {
        await delete_page(stored.id)
        await finish_delete(stored, agreed)
        return true
      }
      stored = (await unpublish_page(stored.id)).data
      const are_all_down = agreed.length === 0 || (await take_down(stored, agreed))
      toast.success(
        agreed.length > 0 && are_all_down
          ? 'Stránka i její přílohy byly staženy z webu.'
          : 'Stránka byla stažena z webu.'
      )
      await onsaved(stored)
    } catch (error) {
      console.error(error)
      failure = {
        title:
          action === 'delete'
            ? 'Stránku se nepodařilo smazat'
            : 'Stránku se nepodařilo stáhnout z webu',
        text: get_page_error_message(error),
      }
      pending = null
      return false
    }
    pending = null
    return true
  }
</script>

<Card element="section" class="grid gap-6" aria-label="Stránka">
  <div class="grid min-w-0 gap-6" inert={pending !== null}>
    <Input
      id="page-title"
      label="Název"
      required
      autocomplete="off"
      hint="Hlavní nadpis stránky a text odkazu na ni."
      max_length={PAGE_LIMITS.title}
      bind:value={form_data.title}
      error={errors.title}
      oninput={() => clear('title')}
    />

    <Textarea
      id="page-lead"
      label="Perex"
      rows={3}
      hint="Jedna nebo dvě věty pod nadpisem. Ukazují je i vyhledávače."
      max_length={PAGE_LIMITS.lead}
      bind:value={form_data.lead}
      error={errors.lead}
      oninput={() => clear('lead')}
    />

    <RichTextEditor
      id="page-content"
      label="Text"
      hint="Delší text rozdělte nadpisy. Co se má přečíst, patří sem; PDF jen k tisku, vyplnění nebo podpisu."
      bind:value={form_data.content_html}
      error={errors.content_html}
      onupdate={() => clear('content_html')}
    />

    {#if has_subheading_without_heading(form_data.content_html)}
      <Alert
        variant="warning"
        title="Podnadpis je dřív než nadpis"
        text="Text začíná menším nadpisem (H3), kterému chybí větší (H2). Lidé se čtečkou se v textu orientují podle nadpisů. Změňte první nadpis na H2."
      />
    {/if}

    <AttachmentsEditor
      bind:attachments
      {library}
      {library_state}
      is_page_published={is_published}
      errors={attachment_errors}
      onchange={(id) => {
        attachment_errors = Object.fromEntries(
          Object.entries(attachment_errors).filter(([row_id]) => row_id !== id)
        )
      }}
    />

    <PlacementFields
      id="page-places"
      bind:placements
      error={placements_error}
      no_place_text="Není zaškrtnuté žádné místo, takže na stránku nepovede žádný odkaz. Zveřejnit ji můžete, otevře se ale jen přes svou adresu."
      onchange={() => (placements_error = '')}
    />

    <MoreOptions bind:is_open={is_more_open}>
      <Input
        id="page-effective-on"
        label="Platí od"
        type="date"
        min={MIN_PAGE_DATE}
        max={MAX_PAGE_DATE}
        class="max-w-md"
        hint="U podmínek a zásad. Web datum ukáže pod perexem. Stránku samo nezveřejní."
        bind:value={form_data.effective_on}
        bind:is_incomplete={is_date_incomplete}
        error={errors.effective_on}
        oninput={() => clear('effective_on')}
      />
    </MoreOptions>
  </div>

  {#if failure}
    <Alert title={failure.title} text={failure.text} />
  {/if}

  <RecordActions
    id="page"
    status={stored?.status ?? 'draft'}
    is_new={stored === null}
    {is_dirty}
    {pending}
    {progress}
    delete_block={stored ? get_page_delete_block(stored) : ''}
    onaction={handle_action}
  />
</Card>

<ConfirmDialog {confirmation} />
<LeaveGuard bind:this={guard} {is_dirty} />
