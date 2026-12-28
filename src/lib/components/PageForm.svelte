<script lang="ts">
  import { untrack } from 'svelte'
  import { post_page, put_page } from '$lib/api/pages'
  import { ApiValidationError } from '$lib/errors'
  import {
    MAX_PAGE_DATE,
    MIN_PAGE_DATE,
    PAGE_LIMITS,
    has_subheading_without_heading,
    is_page_form_dirty,
    to_page_request,
    validate_page_form,
    type PageFormData,
    type PageFormErrors,
  } from '$lib/pages/page-form'
  import { get_page_error_message, get_page_field_errors } from '$lib/pages/page-messages'
  import { create_article_editor } from '$lib/tiptap/article-editor'
  import type { AdminPage } from '../../types/page'
  import Alert from './Alert.svelte'
  import Button from './Button.svelte'
  import Card from './Card.svelte'
  import CardTitle from './CardTitle.svelte'
  import Input from './Input.svelte'
  import RichTextEditor from './RichTextEditor.svelte'
  import Spinner from './Spinner.svelte'
  import Textarea from './Textarea.svelte'

  let {
    page,
    disabled = false,
    ondirtychange,
    is_saving = $bindable(false),
    onsaved,
  }: {
    // Null for a new page. Its texts are read once; render the form inside a {#key} to switch pages.
    page: AdminPage | null
    disabled?: boolean
    // Tells the page whether there are unsaved changes, first when the form mounts.
    ondirtychange?: (is_dirty: boolean) => void
    is_saving?: boolean
    onsaved: (page: AdminPage) => void | Promise<void>
  } = $props()

  const FIELD_IDS: [keyof PageFormData, string][] = [
    ['title', 'page-title'],
    ['lead', 'page-lead'],
    ['content_html', 'page-content'],
    ['effective_on', 'page-effective-on'],
  ]

  // The stored text in the editor's own serialization, so a text nobody edited is not a change.
  function normalize_html(html: string) {
    const editor = create_article_editor({ element: null, content: html })
    const normalized = editor.getHTML()
    editor.destroy()
    return normalized
  }

  const initial: PageFormData = untrack(() => ({
    title: page?.title ?? '',
    lead: page?.lead ?? '',
    content_html: page?.content_html ? normalize_html(page.content_html) : '',
    effective_on: page?.effective_on ?? '',
  }))

  let form_data = $state<PageFormData>({ ...initial })
  // What the server holds, in the form's own words.
  let saved = $state<PageFormData>({ ...initial })
  let touched = $state<Partial<Record<keyof PageFormData, boolean>>>({})
  let server_errors = $state<PageFormErrors>({})
  let form_error = $state<{ title: string; text: string } | null>(null)
  let date_input = $state<HTMLInputElement | null>(null)

  let is_published = $derived(page?.status === 'published')
  let is_busy = $derived(disabled || is_saving)
  let has_changes = $derived(is_page_form_dirty(form_data, saved))
  let client_errors = $derived(validate_page_form(form_data, is_published))
  let errors = $derived.by(() => {
    const visible: PageFormErrors = {}
    for (const [field] of FIELD_IDS) {
      visible[field] = server_errors[field] ?? (touched[field] ? client_errors[field] : undefined)
    }
    return visible
  })

  $effect(() => {
    ondirtychange?.(has_changes)
  })

  function clear(field: keyof PageFormData) {
    server_errors = { ...server_errors, [field]: undefined }
  }

  function focus_first(failed: PageFormErrors) {
    const first = FIELD_IDS.find(([field]) => failed[field])
    if (first) {
      document.getElementById(first[1])?.focus()
    }
  }

  async function save(event: SubmitEvent) {
    event.preventDefault()
    if (is_busy || !has_changes) {
      return
    }
    touched = { title: true, lead: true, content_html: true, effective_on: true }
    server_errors = {}
    form_error = null
    // A half-typed date reads as empty, so it would be cleared without a word.
    if (date_input?.validity.badInput) {
      server_errors = { effective_on: 'Doplňte celé datum, nebo ho vymažte.' }
      focus_first(server_errors)
      return
    }
    if (Object.keys(client_errors).length > 0) {
      focus_first(client_errors)
      return
    }

    is_saving = true
    const sent = { ...form_data }
    try {
      const { data } =
        page === null
          ? await post_page(to_page_request(sent))
          : await put_page(page.id, to_page_request(sent))
      saved = sent
      touched = {}
      await onsaved(data)
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_errors = get_page_field_errors(error)
      }
      form_error = { title: 'Stránku se nepodařilo uložit', text: get_page_error_message(error) }
    }
    is_saving = false
    if (Object.keys(server_errors).length > 0) {
      focus_first(server_errors)
    }
  }
</script>

<form class="contents" novalidate onsubmit={save}>
  <Card element="section" class="grid gap-5" aria-labelledby="page-text-heading">
    <CardTitle id="page-text-heading">Text stránky</CardTitle>

    {#if is_published}
      <p class="leading-6 text-admin-canvas-muted">
        Stránka je publikovaná. Uložené změny jsou na webu vidět hned.
      </p>
    {/if}

    <Input
      id="page-title"
      label="Název"
      required
      autocomplete="off"
      hint="Hlavní nadpis stránky a text odkazu na ni."
      max_length={PAGE_LIMITS.title}
      bind:value={form_data.title}
      readonly={is_busy}
      error={errors.title}
      oninput={() => clear('title')}
      onblur={() => (touched.title = true)}
    />

    <Textarea
      id="page-lead"
      label="Perex"
      rows={3}
      hint="Jedna nebo dvě věty pod nadpisem. Ukazují je i vyhledávače. Bez perexu stránka nejde publikovat."
      max_length={PAGE_LIMITS.lead}
      bind:value={form_data.lead}
      readonly={is_busy}
      error={errors.lead}
      oninput={() => clear('lead')}
      onblur={() => (touched.lead = true)}
    />

    <RichTextEditor
      id="page-content"
      label="Text"
      hint="Delší text rozdělte nadpisy. Co se má přečíst, patří sem; PDF jen k tisku, vyplnění nebo podpisu."
      bind:value={form_data.content_html}
      error={errors.content_html}
      onupdate={() => clear('content_html')}
      onblur={() => (touched.content_html = true)}
    />

    {#if has_subheading_without_heading(form_data.content_html)}
      <Alert
        variant="warning"
        title="Podnadpis je dřív než nadpis"
        text="Text začíná menším nadpisem (H3), kterému chybí větší (H2). Lidé se čtečkou se v textu orientují podle nadpisů. Změňte první nadpis na H2."
      />
    {/if}

    <Input
      id="page-effective-on"
      label="Platí od (nepovinné)"
      type="date"
      min={MIN_PAGE_DATE}
      max={MAX_PAGE_DATE}
      class="max-w-md"
      hint="U podmínek a zásad. Web datum ukáže pod perexem. Stránku samo nezveřejní."
      bind:value={form_data.effective_on}
      bind:element={date_input}
      readonly={is_busy}
      error={errors.effective_on}
      oninput={() => clear('effective_on')}
      onblur={() => (touched.effective_on = true)}
    />

    {#if form_error}
      <Alert title={form_error.title} text={form_error.text} />
    {/if}

    <div class="flex flex-wrap items-center gap-4">
      <Button
        type="submit"
        disabled={!has_changes || is_busy}
        aria-busy={is_saving}
        aria-describedby={has_changes ? undefined : 'page-save-hint'}
        class="disabled:cursor-not-allowed disabled:opacity-50"
      >
        {#if is_saving}
          <Spinner class="size-4" />
        {/if}
        {page === null ? 'Vytvořit koncept' : 'Uložit'}
      </Button>
      <p role="status" class="leading-6 text-admin-canvas-muted">
        {#if is_saving}Ukládání…{/if}
      </p>
    </div>
    {#if !has_changes}
      <p id="page-save-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
        {page === null
          ? 'Začněte názvem, ostatní můžete doplnit později.'
          : 'Žádné neuložené změny.'}
      </p>
    {/if}
  </Card>
</form>
