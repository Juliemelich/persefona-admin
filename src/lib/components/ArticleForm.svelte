<script lang="ts">
  import { untrack } from 'svelte'
  import { RiCheckLine } from 'svelte-remixicon'
  import { post_article, put_article } from '$lib/api/articles'
  import {
    get_server_field_errors,
    is_article_form_valid,
    to_article_request,
    validate_article_form,
    type ArticleFormData,
    type ArticleFormErrors,
  } from '$lib/articles/article-form'
  import { create_reading_minutes_tracker } from '$lib/articles/reading-minutes'
  import { ApiError, ApiValidationError } from '$lib/errors'
  import type { AdminArticle } from '../../types/article'
  import Alert from './Alert.svelte'
  import ArticleStatusBadge from './ArticleStatusBadge.svelte'
  import Button from './Button.svelte'
  import Input from './Input.svelte'
  import RichTextEditor from './RichTextEditor.svelte'
  import Spinner from './Spinner.svelte'
  import Textarea from './Textarea.svelte'

  let {
    article,
    saved_message = '',
    oncreated,
  }: {
    // Null for a new article. Read once; render the form inside a {#key} to switch articles.
    article: AdminArticle | null
    saved_message?: string
    oncreated?: (article: AdminArticle) => void | Promise<void>
  } = $props()

  const NO_ERRORS: ArticleFormErrors = {
    title: '',
    perex: '',
    content_html: '',
    reading_minutes: '',
  }

  const initial_article = untrack(() => article)

  // Unsaved edits live only in this component's memory.
  let current_article = $state(initial_article)
  let tracker = create_reading_minutes_tracker(initial_article)
  let form_data = $state<ArticleFormData>({
    title: initial_article?.title ?? '',
    perex: initial_article?.perex ?? '',
    content_html: initial_article?.content_html ?? '',
    reading_minutes: String(tracker.initial_minutes),
  })
  let touched = $state({ title: false, perex: false, content_html: false, reading_minutes: false })
  let server_errors = $state<ArticleFormErrors>({ ...NO_ERRORS })

  let is_saving = $state(false)
  let save_error = $state('')
  let success_message = $state(untrack(() => saved_message))

  let errors = $derived(validate_article_form(form_data))
  let is_valid = $derived(is_article_form_valid(errors))
  let is_missing_required = $derived(
    form_data.title.trim() === '' || form_data.perex.trim() === '' || errors.content_html !== ''
  )

  function get_field_error(field: keyof ArticleFormData) {
    return server_errors[field] || (touched[field] ? errors[field] : '')
  }

  function handle_field_input(field: keyof ArticleFormData) {
    server_errors[field] = ''
    success_message = ''
  }

  function handle_content_update(html: string) {
    handle_field_input('content_html')
    const minutes = tracker.on_body_change(html)
    if (minutes !== null) {
      form_data.reading_minutes = String(minutes)
      server_errors.reading_minutes = ''
    }
  }

  function get_save_error_message(error: unknown) {
    if (error instanceof ApiValidationError) {
      return 'Server odmítl některé údaje. Opravte zvýrazněná pole a uložte znovu.'
    }
    if (error instanceof ApiError && error.status === 404) {
      return 'Článek už neexistuje. Mohl ho mezitím smazat někdo jiný.'
    }
    if (error instanceof ApiError && error.status === 409) {
      return 'Z názvu se nepodařilo vytvořit jedinečný slug. Zkuste článek uložit znovu.'
    }
    if (error instanceof ApiError && error.status === 401) {
      return 'Přihlášení vypršelo. Přihlaste se prosím znovu.'
    }
    if (error instanceof TypeError) {
      return 'Zkontrolujte připojení k internetu a zkuste to znovu.'
    }
    return 'Zkuste to prosím znovu. Pokud se chyba opakuje, kontaktujte správce.'
  }

  async function handle_submit(event: SubmitEvent) {
    event.preventDefault()

    if (is_saving) {
      return
    }

    touched = { title: true, perex: true, content_html: true, reading_minutes: true }
    if (!is_valid) {
      return
    }

    save_error = ''
    success_message = ''
    server_errors = { ...NO_ERRORS }

    try {
      is_saving = true

      const request = to_article_request(form_data)
      if (current_article === null) {
        const { data } = await post_article(request)
        await oncreated?.(data)
        return
      }

      const { data } = await put_article(current_article.id, request)
      current_article = data
      // The saved article is the new baseline: its reading time holds until the text changes again.
      tracker = create_reading_minutes_tracker(data)
      form_data.title = data.title
      form_data.perex = data.perex
      form_data.reading_minutes = String(data.reading_minutes)
      success_message = 'Změny byly uloženy.'
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_errors = get_server_field_errors(error)
      }
      save_error = get_save_error_message(error)
    } finally {
      is_saving = false
    }
  }
</script>

<form class="grid gap-6" novalidate onsubmit={handle_submit}>
  {#if current_article}
    <dl
      class="grid gap-x-6 gap-y-3 rounded-xl border border-admin-surface-border bg-admin-surface p-4 text-sm leading-5 sm:grid-cols-[auto_1fr]"
    >
      <dt class="font-medium">Stav</dt>
      <dd><ArticleStatusBadge status={current_article.status} /></dd>
      <dt class="font-medium">Slug</dt>
      <dd class="grid gap-1">
        <code class="font-mono text-xs break-all">{current_article.slug}</code>
        <span class="text-admin-canvas-muted">
          Slug vytváří API z názvu. Po prvním publikování se už nemění.
        </span>
      </dd>
    </dl>

    {#if current_article.status === 'published'}
      <p class="leading-6 text-admin-canvas-muted">
        Článek je publikovaný. Uložené změny se na webu projeví hned.
      </p>
    {/if}
  {/if}

  {#if save_error}
    <Alert title="Článek se nepodařilo uložit" text={save_error} />
  {/if}

  <Input
    id="article-title"
    label="Název"
    required
    autocomplete="off"
    hint={current_article ? undefined : 'Slug vytvoří API z názvu při uložení.'}
    bind:value={form_data.title}
    error={get_field_error('title')}
    oninput={() => handle_field_input('title')}
    onblur={() => (touched.title = true)}
  />

  <Textarea
    id="article-perex"
    label="Perex"
    required
    rows={3}
    bind:value={form_data.perex}
    error={get_field_error('perex')}
    oninput={() => handle_field_input('perex')}
    onblur={() => (touched.perex = true)}
  />

  <RichTextEditor
    id="article-content"
    label="Obsah"
    bind:value={form_data.content_html}
    error={get_field_error('content_html')}
    onupdate={handle_content_update}
    onblur={() => (touched.content_html = true)}
  />

  <Input
    id="article-reading-minutes"
    label="Doba čtení (min)"
    class="max-w-xs"
    required
    inputmode="numeric"
    autocomplete="off"
    hint="Odhad podle délky textu (200 slov za minutu). Můžete ho přepsat, další úprava textu ho ale přepočítá."
    bind:value={form_data.reading_minutes}
    error={get_field_error('reading_minutes')}
    oninput={() => handle_field_input('reading_minutes')}
    onblur={() => (touched.reading_minutes = true)}
  />

  <div class="flex flex-wrap items-center gap-4">
    <Button
      type="submit"
      disabled={!is_valid || is_saving}
      aria-busy={is_saving}
      aria-describedby={is_valid ? undefined : 'article-save-hint'}
      class="disabled:cursor-not-allowed disabled:opacity-50"
    >
      {#if is_saving}
        <Spinner class="size-4" />
      {/if}
      {current_article ? 'Uložit změny' : 'Uložit koncept'}
    </Button>

    <p role="status" class="flex items-center gap-2 leading-6 text-admin-canvas-muted">
      {#if is_saving}
        Ukládání…
      {:else if success_message}
        <span class="text-admin-status-published-fg" aria-hidden="true">
          <RiCheckLine class="size-5" />
        </span>
        {success_message}
      {/if}
    </p>
  </div>

  {#if !is_valid}
    <p id="article-save-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
      {is_missing_required
        ? 'Pro uložení vyplňte název, perex a obsah.'
        : 'Před uložením opravte chyby ve formuláři.'}
    </p>
  {/if}
</form>
