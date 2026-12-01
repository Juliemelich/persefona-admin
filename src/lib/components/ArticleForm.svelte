<script lang="ts">
  import { untrack } from 'svelte'
  import { RiCheckLine } from 'svelte-remixicon'
  import {
    delete_article,
    post_article,
    publish_article,
    put_article,
    unpublish_article,
  } from '$lib/api/articles'
  import {
    ARTICLE_ACTION_DONE,
    ARTICLE_ACTION_ERROR_TITLES,
    ARTICLE_ACTION_LABELS,
    ARTICLE_ACTION_PROGRESS,
    get_action_confirmation,
    get_action_error_message,
    type ArticleAction,
  } from '$lib/articles/article-actions'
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
    ondeleted,
  }: {
    // Null for a new article. Read once; render the form inside a {#key} to switch articles.
    article: AdminArticle | null
    saved_message?: string
    // Called with the created article, already published when it was published from this form.
    oncreated?: (article: AdminArticle) => void | Promise<void>
    ondeleted?: () => void | Promise<void>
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

  // Set by any edit and cleared by a save, so publishing knows whether to save first.
  let has_unsaved_changes = $state(false)

  let pending_action = $state<'save' | ArticleAction | null>(null)
  let form_error = $state<{ title: string; text: string } | null>(null)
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
    has_unsaved_changes = true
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

  // Marks every field and clears earlier messages. Returns whether the form may be sent.
  function start_submission() {
    touched = { title: true, perex: true, content_html: true, reading_minutes: true }
    if (!is_valid) {
      return false
    }

    form_error = null
    success_message = ''
    server_errors = { ...NO_ERRORS }
    return true
  }

  // Creates or updates the article from the form. Resolves the saved article, or null after
  // showing why it was not saved; the form keeps its values either way.
  async function save_form() {
    try {
      const request = to_article_request(form_data)
      const { data } =
        current_article === null
          ? await post_article(request)
          : await put_article(current_article.id, request)

      current_article = data
      // The saved article is the new baseline: its reading time holds until the text changes again.
      tracker = create_reading_minutes_tracker(data)
      form_data.title = data.title
      form_data.perex = data.perex
      form_data.reading_minutes = String(data.reading_minutes)
      has_unsaved_changes = false
      return data
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_errors = get_server_field_errors(error)
      }
      form_error = { title: 'Článek se nepodařilo uložit', text: get_save_error_message(error) }
      return null
    }
  }

  async function handle_submit(event: SubmitEvent) {
    event.preventDefault()

    if (pending_action !== null || !start_submission()) {
      return
    }

    pending_action = 'save'
    const is_new = current_article === null
    const data = await save_form()

    if (data && is_new) {
      await oncreated?.(data)
    } else if (data) {
      success_message = 'Změny byly uloženy.'
    }
    pending_action = null
  }

  // Publishes what the form shows: a new article or unsaved edits are saved first, so stale
  // server content is never published. When the save succeeds and the publish fails, the form
  // stays on the saved draft with its values.
  async function handle_publish() {
    if (pending_action !== null || !start_submission()) {
      return
    }

    pending_action = 'publish'
    const is_new = current_article === null
    const needs_save = is_new || has_unsaved_changes

    if (needs_save && (await save_form()) === null) {
      pending_action = null
      return
    }

    try {
      const { data } = await publish_article(current_article!.id)
      current_article = data
      // An article created in this form opens for editing once published, also after a retry.
      if (initial_article === null) {
        await oncreated?.(data)
      } else {
        success_message = `${ARTICLE_ACTION_DONE.publish}.`
      }
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_errors = get_server_field_errors(error)
      }
      const saved_note = is_new ? 'Koncept byl uložen. ' : needs_save ? 'Změny byly uloženy. ' : ''
      form_error = {
        title: ARTICLE_ACTION_ERROR_TITLES.publish,
        text: saved_note + get_action_error_message('publish', error),
      }
    }
    pending_action = null
  }

  // Unsaved edits stay in the form after unpublishing; only the status follows the server.
  async function handle_lifecycle_action(action: 'unpublish' | 'delete') {
    if (pending_action !== null || current_article === null) {
      return
    }

    const confirmation = get_action_confirmation(action, current_article.title)
    if (confirmation !== null && !window.confirm(confirmation)) {
      return
    }

    form_error = null
    success_message = ''
    pending_action = action

    try {
      if (action === 'delete') {
        await delete_article(current_article.id)
      } else {
        const { data } = await unpublish_article(current_article.id)
        current_article = data
        success_message = `${ARTICLE_ACTION_DONE.unpublish}.`
      }
    } catch (error) {
      console.error(error)
      form_error = {
        title: ARTICLE_ACTION_ERROR_TITLES[action],
        text: get_action_error_message(action, error),
      }
      pending_action = null
      return
    }

    // A deleted article has nothing left to act on, so the form stays disabled while it leaves.
    if (action === 'delete') {
      await ondeleted?.()
      return
    }
    pending_action = null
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

  {#if form_error}
    <Alert title={form_error.title} text={form_error.text} />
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
      disabled={!is_valid || pending_action !== null}
      aria-busy={pending_action === 'save'}
      aria-describedby={is_valid ? undefined : 'article-save-hint'}
      class="disabled:cursor-not-allowed disabled:opacity-50"
    >
      {#if pending_action === 'save'}
        <Spinner class="size-4" />
      {/if}
      {current_article ? 'Uložit změny' : 'Uložit koncept'}
    </Button>

    {#if current_article?.status === 'published'}
      <Button
        variant="secondary"
        disabled={pending_action !== null}
        aria-busy={pending_action === 'unpublish'}
        class="disabled:cursor-not-allowed disabled:opacity-50"
        onclick={() => handle_lifecycle_action('unpublish')}
      >
        {#if pending_action === 'unpublish'}
          <Spinner class="size-4" />
        {/if}
        {ARTICLE_ACTION_LABELS.unpublish}
      </Button>
    {:else}
      <Button
        variant="secondary"
        disabled={!is_valid || pending_action !== null}
        aria-busy={pending_action === 'publish'}
        aria-describedby={is_valid ? 'article-publish-hint' : 'article-save-hint'}
        class="disabled:cursor-not-allowed disabled:opacity-50"
        onclick={handle_publish}
      >
        {#if pending_action === 'publish'}
          <Spinner class="size-4" />
        {/if}
        {ARTICLE_ACTION_LABELS.publish}
      </Button>
    {/if}

    <p role="status" class="flex items-center gap-2 leading-6 text-admin-canvas-muted">
      {#if pending_action === 'save'}
        Ukládání…
      {:else if pending_action}
        {ARTICLE_ACTION_PROGRESS[pending_action]}
      {:else if success_message}
        <span class="text-admin-status-published-fg" aria-hidden="true">
          <RiCheckLine class="size-5" />
        </span>
        {success_message}
      {/if}
    </p>

    {#if current_article}
      <Button
        variant="danger"
        disabled={pending_action !== null}
        aria-busy={pending_action === 'delete'}
        class="ms-auto disabled:cursor-not-allowed disabled:opacity-50"
        onclick={() => handle_lifecycle_action('delete')}
      >
        {#if pending_action === 'delete'}
          <Spinner class="size-4" />
        {/if}
        {ARTICLE_ACTION_LABELS.delete}
      </Button>
    {/if}
  </div>

  {#if !is_valid}
    <p id="article-save-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
      {is_missing_required
        ? 'Pro uložení vyplňte název, perex a obsah.'
        : 'Před uložením opravte chyby ve formuláři.'}
    </p>
  {:else if current_article?.status !== 'published'}
    <p id="article-publish-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
      {current_article && !has_unsaved_changes
        ? 'Článek se po publikování hned zobrazí na webu.'
        : 'Publikování nejdřív uloží formulář a pak článek zobrazí na webu.'}
    </p>
  {/if}
</form>
