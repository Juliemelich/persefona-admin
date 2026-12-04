<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte'
  import { RiCheckLine } from 'svelte-remixicon'
  import {
    delete_article,
    delete_article_cover,
    post_article,
    publish_article,
    put_article,
    put_article_cover,
    unpublish_article,
  } from '$lib/api/articles'
  import type { UploadProgress } from '$lib/api/fetch'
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
    ACCEPTED_COVER_TYPES,
    COVER_ACTION_DONE,
    COVER_ACTION_ERROR_TITLES,
    get_cover_confirmation,
    get_cover_error_message,
    type CoverAction,
  } from '$lib/articles/article-cover'
  import {
    get_cover_alt_error,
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
    cover_image_alt: '',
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
    cover_image_alt: initial_article?.cover_image_alt ?? '',
  })
  let touched = $state({
    title: false,
    perex: false,
    content_html: false,
    reading_minutes: false,
    cover_image_alt: false,
  })
  let server_errors = $state<ArticleFormErrors>({ ...NO_ERRORS })

  // Set by any edit and cleared by a save, so publishing knows whether to save first.
  let has_unsaved_changes = $state(false)

  let pending_action = $state<'save' | ArticleAction | null>(null)
  let form_error = $state<{ title: string; text: string } | null>(null)
  let success_message = $state(untrack(() => saved_message))

  // The cover is stored by its own requests, never by a save, so it has its own progress and
  // messages. Either kind of request blocks the other, so their responses cannot cross.
  let cover_action = $state<CoverAction | null>(null)
  let upload_progress = $state<UploadProgress | null>(null)
  let cover_error = $state<{ title: string; text: string } | null>(null)
  let cover_message = $state('')
  let cover_input = $state<HTMLInputElement | null>(null)
  let upload_abort_controller: AbortController | null = null
  // A picked file that could not be stored, kept so it can be sent again without picking it anew.
  let pending_cover_file = $state<File | null>(null)
  let is_destroyed = false

  let is_busy = $derived(pending_action !== null || cover_action !== null)
  // Once every byte is sent the API still resizes the image, which can take a while.
  let is_processing_upload = $derived(
    upload_progress !== null && upload_progress.loaded >= upload_progress.total
  )

  onDestroy(() => {
    is_destroyed = true
    upload_abort_controller?.abort()
  })

  let errors = $derived(validate_article_form(form_data))
  let is_valid = $derived(is_article_form_valid(errors))
  let is_missing_required = $derived(
    form_data.title.trim() === '' || form_data.perex.trim() === '' || errors.content_html !== ''
  )
  // Shown as soon as the cover lacks a description, so publishing is blocked before it is tried.
  // A draft still saves without it; a published article only with it, as saving shows it on the web.
  let cover_alt_error = $derived(
    get_cover_alt_error(form_data, Boolean(current_article?.cover_image_url))
  )
  let can_save = $derived(
    is_valid && !(current_article?.status === 'published' && cover_alt_error !== '')
  )
  let can_publish = $derived(is_valid && cover_alt_error === '')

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
    touched = {
      title: true,
      perex: true,
      content_html: true,
      reading_minutes: true,
      cover_image_alt: true,
    }
    if (!can_save) {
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

      if (is_destroyed) {
        return null
      }

      current_article = data
      // The saved article is the new baseline: its reading time holds until the text changes again.
      tracker = create_reading_minutes_tracker(data)
      form_data.title = data.title
      form_data.perex = data.perex
      form_data.reading_minutes = String(data.reading_minutes)
      form_data.cover_image_alt = data.cover_image_alt ?? ''
      has_unsaved_changes = false
      return data
    } catch (error) {
      if (is_destroyed) {
        return null
      }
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

    if (is_busy || !start_submission()) {
      return
    }

    pending_action = 'save'
    const is_new = current_article === null
    const data = await save_form()

    // Leaving would drop a picked cover still waiting for a retry, so the form then edits the draft.
    if (data && is_new && pending_cover_file === null) {
      await oncreated?.(data)
    } else if (data) {
      success_message = is_new ? 'Koncept byl vytvořen.' : 'Změny byly uloženy.'
    }
    pending_action = null
  }

  // Publishes what the form shows: a new article or unsaved edits are saved first, so stale
  // server content is never published. When the save succeeds and the publish fails, the form
  // stays on the saved draft with its values.
  async function handle_publish() {
    if (is_busy || !can_publish || !start_submission()) {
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
      // An article created in this form opens for editing once published, also after a retry,
      // unless a picked cover still waits for a retry.
      if (initial_article === null && pending_cover_file === null) {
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
    if (is_busy || current_article === null) {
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

  function handle_cover_change(event: Event & { currentTarget: HTMLInputElement }) {
    const file = event.currentTarget.files?.[0]
    // Cleared so that picking the same file again uploads it again.
    event.currentTarget.value = ''
    if (file) {
      upload_cover(file)
    }
  }

  // Creates the draft a cover picked on a new article belongs to. The API needs only a title for a
  // draft, so perex and content may still be empty. Resolves whether the article exists now; when
  // it does not, the reason is shown by the cover and every field keeps its value.
  async function create_draft_for_cover() {
    touched.title = true
    touched.reading_minutes = true
    if (errors.title !== '' || errors.reading_minutes !== '') {
      cover_error = {
        title: 'Obrázek zatím nejde nahrát',
        text:
          (errors.title !== '' ? 'Zadejte název' : 'Opravte dobu čtení') +
          ', aby se mohl uložit koncept, do kterého obrázek patří. Vybraný obrázek pak nahrajete znovu.',
      }
      return false
    }

    success_message = ''
    server_errors = { ...NO_ERRORS }
    pending_action = 'save'
    const data = await save_form()
    if (is_destroyed) {
      return false
    }
    pending_action = null

    // A failed save has just set form_error; its reason is shown by the cover instead.
    if (data === null) {
      cover_error = {
        title: 'Koncept se nepodařilo uložit',
        text: `${form_error?.text ?? ''} Obrázek se proto nenahrál.`.trim(),
      }
    }
    form_error = null
    return data !== null
  }

  // Uploads right after a file is picked; a new article is created from the form first. The
  // returned article is the stored one: it brings the cover, while every form field keeps what it
  // shows, saved or not. The preview is only the processed image the API returns, never the picked
  // file. After a failure the file stays ready for another try, which reuses the created article.
  async function upload_cover(file: File) {
    if (is_busy) {
      return
    }

    cover_error = null
    cover_message = ''
    pending_cover_file = null

    const draft_created = current_article !== null || (await create_draft_for_cover())
    if (is_destroyed) {
      return
    }
    if (!draft_created) {
      pending_cover_file = file
      return
    }

    upload_progress = null
    cover_action = 'upload'
    const abort_controller = new AbortController()
    upload_abort_controller = abort_controller

    try {
      const { data } = await put_article_cover(current_article!.id, file, {
        on_progress: (progress) => (upload_progress = progress),
        abort_signal: abort_controller.signal,
      })
      if (is_destroyed) {
        return
      }
      current_article = data
      cover_message = COVER_ACTION_DONE.upload
      // An article created in this form opens for editing only now, as leaving earlier would cancel
      // the upload. Edits made meanwhile are not saved yet, so the form stays to keep them.
      if (initial_article === null && !has_unsaved_changes) {
        await oncreated?.(data)
      }
    } catch (error) {
      // Aborted only when the form goes away, so there is nothing left to tell.
      if (abort_controller.signal.aborted) {
        return
      }
      console.error(error)
      pending_cover_file = file
      cover_error = {
        title: COVER_ACTION_ERROR_TITLES.upload,
        text:
          get_cover_error_message('upload', error) +
          (has_unsaved_changes ? ' Neuložené změny ve formuláři zůstaly zachované.' : ''),
      }
    }

    upload_abort_controller = null
    upload_progress = null
    cover_action = null
  }

  async function handle_cover_remove() {
    if (is_busy || current_article === null) {
      return
    }
    if (!window.confirm(get_cover_confirmation(current_article.title))) {
      return
    }

    cover_error = null
    cover_message = ''
    cover_action = 'remove'

    try {
      const { data } = await delete_article_cover(current_article.id)
      current_article = data
      cover_message = COVER_ACTION_DONE.remove
    } catch (error) {
      console.error(error)
      cover_error = {
        title: COVER_ACTION_ERROR_TITLES.remove,
        text: get_cover_error_message('remove', error),
      }
      cover_action = null
      return
    }

    cover_action = null
    // The remove button is gone with the cover, so focus moves to the control that adds one.
    await tick()
    cover_input?.focus()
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

  <fieldset class="grid gap-4 rounded-xl border border-admin-surface-border bg-admin-surface p-4">
    <legend class="px-1 font-semibold">Úvodní obrázek</legend>

    {#if current_article?.cover_image_url}
      <img
        src={current_article.cover_image_url}
        alt="Náhled úvodního obrázku"
        class="aspect-video w-full max-w-md rounded-lg border border-admin-surface-border object-cover"
      />
    {/if}

    <div class="grid gap-1.5">
      <div class="flex flex-wrap items-center gap-4">
        <label
          class="relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-admin-control-border bg-admin-surface px-4 py-2.5 leading-5 font-semibold text-admin-canvas-fg shadow-xs transition-colors hover:bg-admin-surface-hover has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-admin-focus has-disabled:cursor-not-allowed has-disabled:opacity-50"
        >
          {#if cover_action === 'upload'}
            <Spinner class="size-4" />
          {/if}
          {current_article?.cover_image_url ? 'Nahradit obrázek' : 'Nahrát obrázek'}
          <input
            bind:this={cover_input}
            type="file"
            class="sr-only"
            accept={ACCEPTED_COVER_TYPES.join(',')}
            aria-describedby="article-cover-file-hint"
            disabled={is_busy}
            onchange={handle_cover_change}
          />
        </label>

        {#if current_article?.cover_image_url}
          <Button
            variant="danger"
            disabled={is_busy}
            aria-busy={cover_action === 'remove'}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={handle_cover_remove}
          >
            {#if cover_action === 'remove'}
              <Spinner class="size-4" />
            {/if}
            Odstranit obrázek
          </Button>
        {/if}
      </div>
      <p id="article-cover-file-hint" class="text-sm leading-5 text-admin-canvas-muted">
        JPEG, PNG nebo WebP.
      </p>
    </div>

    {#if pending_cover_file && cover_action === null}
      <div class="flex flex-wrap items-center gap-4">
        <p class="leading-6 break-all">Vybraný soubor: {pending_cover_file.name}</p>
        <Button
          variant="secondary"
          disabled={is_busy}
          class="disabled:cursor-not-allowed disabled:opacity-50"
          onclick={() => pending_cover_file && upload_cover(pending_cover_file)}
        >
          Nahrát vybraný obrázek
        </Button>
      </div>
    {/if}

    {#if cover_action === 'upload'}
      {#if upload_progress && !is_processing_upload}
        <div class="flex max-w-md items-center gap-3">
          <progress
            aria-label="Průběh nahrávání obrázku"
            class="h-2 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-admin-accent [&::-webkit-progress-bar]:bg-admin-surface-hover [&::-webkit-progress-value]:bg-admin-accent"
            max={upload_progress.total}
            value={upload_progress.loaded}
          ></progress>
          <span class="text-sm leading-5 text-admin-canvas-muted tabular-nums">
            {Math.floor((upload_progress.loaded / upload_progress.total) * 100)} %
          </span>
        </div>
      {:else}
        <!-- No value: the browser shows it as indeterminate while the size or the end is unknown. -->
        <progress
          aria-label="Průběh nahrávání obrázku"
          class="h-2 w-full max-w-md overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-admin-surface-hover"
        ></progress>
      {/if}
    {/if}

    <!-- Announces each step once; the percentage is left to the progress bar, so it is not read
      out on every progress event. -->
    <p aria-live="polite" class="flex items-center gap-2 leading-6 text-admin-canvas-muted">
      {#if cover_action === 'upload' && is_processing_upload}
        Zpracování obrázku na serveru…
      {:else if cover_action === 'upload'}
        Nahrávání obrázku…
      {:else if cover_action === 'remove'}
        Odstraňování obrázku…
      {:else if cover_message}
        <span class="text-admin-status-published-fg" aria-hidden="true">
          <RiCheckLine class="size-5" />
        </span>
        {cover_message}
      {/if}
    </p>

    {#if cover_error}
      <Alert title={cover_error.title} text={cover_error.text} />
    {/if}

    <Input
      id="article-cover-alt"
      label="Popis obrázku"
      autocomplete="off"
      hint="Krátce popište, co je na obrázku. Čtečky obrazovky ho přečtou místo obrázku."
      bind:value={form_data.cover_image_alt}
      error={server_errors.cover_image_alt || cover_alt_error}
      oninput={() => handle_field_input('cover_image_alt')}
      onblur={() => (touched.cover_image_alt = true)}
    />
  </fieldset>

  <div class="flex flex-wrap items-center gap-4">
    <Button
      type="submit"
      disabled={!can_save || is_busy}
      aria-busy={pending_action === 'save'}
      aria-describedby={can_save ? undefined : 'article-save-hint'}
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
        disabled={is_busy}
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
        disabled={!can_publish || is_busy}
        aria-busy={pending_action === 'publish'}
        aria-describedby={can_save ? 'article-publish-hint' : 'article-save-hint'}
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
        disabled={is_busy}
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

  {#if !can_save}
    <p id="article-save-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
      {!is_valid && is_missing_required
        ? 'Pro uložení vyplňte název, perex a obsah.'
        : !is_valid
          ? 'Před uložením opravte chyby ve formuláři.'
          : 'Publikovaný článek s obrázkem jde uložit jen s popisem obrázku.'}
    </p>
  {:else if current_article?.status !== 'published'}
    <p id="article-publish-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
      {cover_alt_error
        ? 'Pro publikování doplňte popis obrázku.'
        : current_article && !has_unsaved_changes
          ? 'Článek se po publikování hned zobrazí na webu.'
          : 'Publikování nejdřív uloží formulář a pak článek zobrazí na webu.'}
    </p>
  {/if}
</form>
