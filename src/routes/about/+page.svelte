<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte'
  import { RiExternalLinkLine } from 'svelte-remixicon'
  import { env } from '$env/dynamic/public'
  import type { UploadProgress } from '$lib/api/fetch'
  import {
    delete_about_page_photo,
    get_about_page,
    patch_about_page,
    put_about_page_photo,
  } from '$lib/api/about-page'
  import {
    ABOUT_LIMITS,
    get_last_year,
    get_server_field_errors,
    is_about_form_dirty,
    to_about_form_data,
    to_about_patch,
    validate_about_form,
    without_field_errors,
    type AboutFormData,
    type AboutFormErrors,
    type StatItem,
  } from '$lib/about/about-form'
  import {
    ACCEPTED_PHOTO_LABEL,
    ACCEPTED_PHOTO_TYPES,
    MAX_PHOTO_BYTES,
    PHOTO_ACTION_DONE,
    PHOTO_ACTION_ERROR_TITLES,
    PHOTO_CONFIRMATION,
    RECOMMENDED_PHOTO,
    get_photo_error_message,
    get_photo_warnings,
    read_photo_size,
    type PhotoAction,
    type PhotoWarning,
  } from '$lib/about/about-photo'
  import AboutTranslationForm from '$lib/components/AboutTranslationForm.svelte'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte'
  import Input from '$lib/components/Input.svelte'
  import LanguageTabs from '$lib/components/LanguageTabs.svelte'
  import LeaveGuard from '$lib/components/LeaveGuard.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import RepeatableGroup from '$lib/components/RepeatableGroup.svelte'
  import RichTextEditor from '$lib/components/RichTextEditor.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import UploadArea from '$lib/components/UploadArea.svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiValidationError } from '$lib/errors'
  import { INCOMPLETE_YEAR_MESSAGE } from '$lib/incomplete-input'
  import { next_key } from '$lib/repeatable/repeatable'
  import { create_about_editor } from '$lib/tiptap/about-editor'
  import { toast } from '$lib/toast.svelte'
  import type { AdminAboutPage } from '../../types/about-page'

  const LAST_YEAR = get_last_year()
  // The public pages, when the website's origin is configured; the links are left out otherwise.
  const WEB_ORIGIN = env.PUBLIC_WEB_BASE_URL?.replace(/\/+$/, '')
  const WEB_URL = WEB_ORIGIN ? `${WEB_ORIGIN}/kdo-jsme` : null
  const ENGLISH_WEB_URL = WEB_ORIGIN ? `${WEB_ORIGIN}/en/about-us` : null

  // The stored text in the editor's own serialization, so a text nobody edited is not a change.
  function normalize_html(html: string) {
    const editor = create_about_editor({ element: null, content: html })
    const normalized = editor.getHTML()
    editor.destroy()
    return normalized
  }

  let page = $state<AdminAboutPage | null>(null)
  let is_loading = $state(true)
  let loading_error = $state('')

  // The saved page as the form shows it, and the unsaved edits next to it.
  let saved_form = $state<AboutFormData | null>(null)
  let form_data = $state<AboutFormData | null>(null)
  // The editor reads its text once; a new key remounts it with the text the API stored.
  let editor_key = $state(0)

  // Something is typed in the year that is not a number, so the form holds no year.
  let is_year_incomplete = $state(false)
  let touched = $state<Record<string, boolean>>({})
  let is_submitted = $state(false)
  let server_errors = $state<AboutFormErrors>({})
  let is_saving = $state(false)
  let form_error = $state<{ title: string; text: string } | null>(null)

  let photo_action = $state<PhotoAction | null>(null)
  let upload_progress = $state<UploadProgress | null>(null)
  let photo_error = $state<{ title: string; text: string } | null>(null)
  let photo_warnings = $state<PhotoWarning[]>([])
  // A picked photo that could not be stored, kept so it can be sent again without picking it anew.
  let pending_photo_file = $state<File | null>(null)
  let upload_input = $state<HTMLInputElement | null>(null)
  let alt_input = $state<HTMLInputElement | null>(null)
  let upload_abort_controller: AbortController | null = null

  const confirmation = new Confirmation()

  let has_photo = $derived(page?.photo_url != null)
  // Every request of either language returns the whole page, so only one runs at a time.
  let is_translation_busy = $state(false)
  let is_translation_dirty = $state(false)
  let is_czech_busy = $derived(is_saving || photo_action !== null)
  let is_busy = $derived(is_czech_busy || is_translation_busy)
  let is_dirty = $derived(
    form_data !== null &&
      saved_form !== null &&
      (is_year_incomplete || is_about_form_dirty(form_data, saved_form))
  )
  let client_errors = $derived<AboutFormErrors>({
    ...(form_data ? validate_about_form(form_data, has_photo, LAST_YEAR) : {}),
    ...(is_year_incomplete ? { stats_year: INCOMPLETE_YEAR_MESSAGE } : {}),
  })
  let visible_errors = $derived.by(() => {
    const errors: AboutFormErrors = {}
    for (const [name, message] of Object.entries(client_errors)) {
      if (is_submitted || touched[name]) {
        errors[name] = message
      }
    }
    return { ...errors, ...server_errors }
  })

  function show_page(data: AdminAboutPage) {
    page = data
    saved_form = to_about_form_data(data, normalize_html)
  }

  async function fetch_page(abort_signal: AbortSignal) {
    try {
      const { data } = await get_about_page(abort_signal)
      show_page(data)
      form_data = to_about_form_data(data, normalize_html)
    } catch (error) {
      if (abort_signal.aborted) {
        return
      }
      console.error(error)
      loading_error =
        'Stránku Kdo jsme se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce.'
    }
    is_loading = false
  }

  onMount(() => {
    const abort_controller = new AbortController()
    fetch_page(abort_controller.signal)
    return () => abort_controller.abort()
  })

  onDestroy(() => {
    upload_abort_controller?.abort()
  })

  function touch(name: string) {
    touched[name] = true
  }

  // Any edit of a field drops the server's message for it, and for its items: they may have moved.
  function handle_change(field: keyof AboutFormData) {
    server_errors = without_field_errors(server_errors, field)
  }

  function create_stat(): StatItem {
    return { key: next_key(), value: '', label: '' }
  }

  async function handle_submit(event: SubmitEvent) {
    event.preventDefault()
    if (is_busy || !is_dirty || form_data === null || saved_form === null) {
      return
    }

    is_submitted = true
    server_errors = {}
    if (Object.keys(client_errors).length > 0) {
      form_error = {
        title: 'Změny se nepodařilo uložit',
        text: 'Opravte zvýrazněná pole a uložte znovu.',
      }
      return
    }

    form_error = null
    is_saving = true
    const request = to_about_patch(form_data, saved_form)

    try {
      const { data } = await patch_about_page(request)
      show_page(data)
      form_data = to_about_form_data(data, normalize_html)
      if (request.text_html !== undefined) {
        editor_key += 1
      }
      touched = {}
      is_submitted = false
      toast.success('Změny byly uloženy. Na webu jsou hned vidět.')
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_errors = get_server_field_errors(error)
      }
      form_error = {
        title: 'Změny se nepodařilo uložit',
        text:
          error instanceof ApiValidationError
            ? 'Opravte zvýrazněná pole a uložte znovu.'
            : 'Zkuste to prosím znovu. Pokud se chyba opakuje, kontaktujte správce. Neuložené změny ve formuláři zůstaly zachované.',
      }
    }
    is_saving = false
  }

  // The photo is stored as soon as it is picked, with the alt the form shows. The API refuses a
  // photo without an alt, so an empty one is asked for first and the photo waits for a retry.
  async function upload_photo(file: File) {
    if (is_busy || form_data === null) {
      return
    }

    photo_error = null
    pending_photo_file = null
    const size = await read_photo_size(file)
    photo_warnings = size ? get_photo_warnings(size) : []

    const alt = form_data.photo_alt.trim()
    const alt_error = validate_about_form(
      { ...form_data, photo_alt: alt },
      true,
      LAST_YEAR
    ).photo_alt
    if (alt_error) {
      pending_photo_file = file
      touch('photo_alt')
      photo_error = {
        title: 'Fotku zatím nejde nahrát',
        text: 'Nejdřív opravte popis fotky pro čtečky. Pak fotku nahrajte tlačítkem „Nahrát vybranou fotku“.',
      }
      alt_input?.focus()
      return
    }

    upload_progress = null
    photo_action = 'upload'
    const abort_controller = new AbortController()
    upload_abort_controller = abort_controller

    try {
      const { data } = await put_about_page_photo(file, alt, {
        on_progress: (progress) => (upload_progress = progress),
        abort_signal: abort_controller.signal,
      })
      // Every other unsaved edit stays in the form; only the saved copy follows the server.
      show_page(data)
      server_errors = without_field_errors(server_errors, 'photo_alt')
      toast.success(PHOTO_ACTION_DONE.upload)
    } catch (error) {
      // Aborted only when the page goes away, so there is nothing left to tell.
      if (abort_controller.signal.aborted) {
        return
      }
      console.error(error)
      pending_photo_file = file
      photo_error = {
        title: PHOTO_ACTION_ERROR_TITLES.upload,
        text: get_photo_error_message('upload', error),
      }
    }

    upload_abort_controller = null
    upload_progress = null
    photo_action = null
  }

  async function remove_photo() {
    if (is_busy || !has_photo) {
      return
    }
    if (!(await confirmation.ask(PHOTO_CONFIRMATION))) {
      return
    }
    if (is_busy || !has_photo) {
      return
    }

    photo_error = null
    photo_action = 'remove'

    try {
      const { data } = await delete_about_page_photo()
      show_page(data)
      photo_warnings = []
      // Without a photo an empty alt is no longer a mistake.
      server_errors = without_field_errors(server_errors, 'photo_alt')
      toast.success(PHOTO_ACTION_DONE.remove)
    } catch (error) {
      console.error(error)
      photo_error = {
        title: PHOTO_ACTION_ERROR_TITLES.remove,
        text: get_photo_error_message('remove', error),
      }
      photo_action = null
      return
    }

    photo_action = null
    // The remove button is gone with the photo, so focus moves to the control that adds one.
    await tick()
    upload_input?.focus()
  }
</script>

<svelte:head>
  <title>Kdo jsme | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:px-8">
  <PageHeader title="Kdo jsme" description="Text, čísla a fotka na stránce Kdo jsme.">
    {#snippet actions()}
      {#if WEB_URL}
        <!-- The public website is another origin, which resolve() does not cover. -->
        <!-- eslint-disable svelte/no-navigation-without-resolve -->
        <a
          href={WEB_URL}
          target="_blank"
          rel="noopener"
          class="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 leading-5 font-semibold text-admin-accent underline-offset-2 hover:underline"
        >
          Zobrazit na webu
          <span aria-hidden="true"><RiExternalLinkLine class="size-4" /></span>
          <span class="sr-only">(otevře se v novém panelu)</span>
        </a>
        <!-- eslint-enable svelte/no-navigation-without-resolve -->
      {/if}
    {/snippet}
  </PageHeader>

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání stránky Kdo jsme…</p>
      <Skeleton type="card" class="h-96" />
      <Skeleton type="card" class="h-96" />
      <Skeleton type="card" class="h-64" />
    </div>
  {:else if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if page && form_data}
    <LanguageTabs
      id="about"
      translation={page.translations.en}
      is_czech_dirty={is_dirty}
      is_english_dirty={is_translation_dirty}
    >
      {#snippet czech()}
        <form class="grid gap-6" novalidate onsubmit={handle_submit}>
          <Card element="section" class="grid gap-5" aria-labelledby="about-photo-heading">
            <CardTitle id="about-photo-heading">Fotka poradny</CardTitle>

            <p class="leading-6 text-admin-canvas-muted">
              Fotka se uloží a na webu ukáže hned po výběru, bez tlačítka Uložit. <strong
                class="font-semibold text-admin-canvas-fg"
                >Na fotce nesmí být poznat klienti ani návštěvníci poradny.</strong
              >
            </p>

            {#if page!.photo_url}
              <img
                src={page!.photo_url}
                alt="Náhled fotky poradny"
                class="h-auto w-full max-w-2xl rounded-lg border border-admin-surface-border"
              />
            {/if}

            <Input
              id="about-photo-alt"
              label="Popis fotky pro čtečky"
              required
              autocomplete="off"
              hint="Krátce popište, co je na fotce, např. Poradenská místnost s křesly. Čtečky obrazovky ho přečtou místo fotky. Změnu popisu uložte tlačítkem Uložit."
              max_length={ABOUT_LIMITS.photo_alt}
              bind:value={form_data!.photo_alt}
              bind:element={alt_input}
              disabled={is_busy}
              error={visible_errors.photo_alt}
              oninput={() => handle_change('photo_alt')}
              onblur={() => touch('photo_alt')}
            />

            <UploadArea
              id="about-photo-file"
              label={has_photo ? 'Nahradit fotku' : 'Nahrát fotku'}
              button_label={has_photo ? 'Vybrat jinou fotku' : 'Vybrat fotku'}
              accept={ACCEPTED_PHOTO_TYPES}
              accept_label={ACCEPTED_PHOTO_LABEL}
              max_bytes={MAX_PHOTO_BYTES}
              hint="Doporučujeme fotku na šířku, aspoň {RECOMMENDED_PHOTO.width} × {RECOMMENDED_PHOTO.height} px. Web ji ukáže přes celou šířku v pevné výšce, takže na mobilu se okraje oříznou. Důležité věci mějte uprostřed."
              disabled={is_busy}
              is_uploading={photo_action === 'upload'}
              progress={upload_progress}
              bind:input={upload_input}
              onselect={upload_photo}
            />

            {#if pending_photo_file && photo_action === null}
              <div class="flex flex-wrap items-center gap-4">
                <p class="leading-6 wrap-anywhere">Vybraný soubor: {pending_photo_file.name}</p>
                <Button
                  variant="secondary"
                  disabled={is_busy}
                  class="disabled:cursor-not-allowed disabled:opacity-50"
                  onclick={() => pending_photo_file && upload_photo(pending_photo_file)}
                >
                  Nahrát vybranou fotku
                </Button>
              </div>
            {/if}

            {#if photo_error}
              <Alert title={photo_error.title} text={photo_error.text} />
            {/if}

            {#each photo_warnings as warning (warning.title)}
              <Alert variant="warning" title={warning.title} text={warning.text} />
            {/each}

            {#if has_photo}
              <div>
                <Button
                  variant="danger"
                  disabled={is_busy}
                  aria-busy={photo_action === 'remove'}
                  class="disabled:cursor-not-allowed disabled:opacity-50"
                  onclick={remove_photo}
                >
                  {#if photo_action === 'remove'}
                    <Spinner class="size-4" />
                  {/if}
                  Odstranit fotku
                </Button>
              </div>
            {/if}

            <p aria-live="polite" class="sr-only">
              {#if photo_action === 'remove'}Odstraňování fotky…{/if}
            </p>
          </Card>

          <Card element="section" class="grid gap-5" aria-labelledby="about-text-heading">
            <CardTitle id="about-text-heading">Text o organizaci</CardTitle>

            <p class="leading-6 text-admin-canvas-muted">
              Pod text web sám doplní větu „Co jsme za jednotlivé roky udělali, najdete ve výročních
              zprávách.“ s odkazem na zprávy níž na stránce, pokud je zveřejněná aspoň jedna. Do
              textu ji nepište.
            </p>

            {#key editor_key}
              <RichTextEditor
                id="about-text"
                label="Text"
                profile="about"
                hint="Pište kratší odstavce. Na počítači se text skládá do dvou sloupců a odstavec se nedělí."
                bind:value={form_data!.text_html}
                error={visible_errors.text_html}
                onupdate={() => handle_change('text_html')}
                onblur={() => touch('text_html')}
              />
            {/key}
          </Card>

          <Card element="section" class="grid gap-5" aria-labelledby="about-stats-heading">
            <CardTitle id="about-stats-heading">Čísla</CardTitle>

            <Input
              id="about-stats-year"
              label="Rok"
              type="number"
              inputmode="numeric"
              min={ABOUT_LIMITS.first_year}
              max={LAST_YEAR}
              step="1"
              class="max-w-md"
              hint="Na webu je nadpis „Data za rok …“."
              bind:value={form_data!.stats_year}
              bind:is_incomplete={is_year_incomplete}
              disabled={is_busy}
              error={visible_errors.stats_year}
              oninput={() => handle_change('stats_year')}
              onblur={() => touch('stats_year')}
            />

            <RepeatableGroup
              id="about-stats"
              field="stats"
              label="Údaje"
              hint="Čísla musí odpovídat výroční zprávě za uvedený rok. Bez údajů se sekce na webu nezobrazí."
              item_name="Údaj"
              item_accusative="údaj"
              bind:items={form_data!.stats}
              create_item={create_stat}
              max_items={ABOUT_LIMITS.stats_items}
              add_label="Přidat údaj"
              errors={visible_errors}
              disabled={is_busy}
              onchange={() => handle_change('stats')}
            >
              {#snippet fields(stat, index)}
                <Input
                  id="about-stats-{stat.key}-value"
                  label="Číslo"
                  autocomplete="off"
                  hint="Např. 2 859. Jen číslice, mezery a znaky , . % + –."
                  class="max-w-md"
                  max_length={ABOUT_LIMITS.stat_value}
                  bind:value={stat.value}
                  disabled={is_busy}
                  error={visible_errors[`stats[${index}].value`]}
                  oninput={() => handle_change('stats')}
                  onblur={() => touch(`stats[${index}].value`)}
                />
                <Input
                  id="about-stats-{stat.key}-label"
                  label="Popisek"
                  autocomplete="off"
                  hint="Např. konzultací osobně, telefonem, e-mailem i chatem."
                  max_length={ABOUT_LIMITS.stat_label}
                  bind:value={stat.label}
                  disabled={is_busy}
                  error={visible_errors[`stats[${index}].label`]}
                  oninput={() => handle_change('stats')}
                  onblur={() => touch(`stats[${index}].label`)}
                />
              {/snippet}
            </RepeatableGroup>
          </Card>

          {#if form_error}
            <Alert title={form_error.title} text={form_error.text} />
          {/if}

          <div class="flex flex-wrap items-center gap-4">
            <Button
              type="submit"
              disabled={!is_dirty || is_busy}
              aria-busy={is_saving}
              aria-describedby={is_dirty ? undefined : 'about-save-hint'}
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

          <div class="-mt-3 grid gap-1 text-sm leading-5 text-admin-canvas-muted">
            {#if !is_dirty}
              <p id="about-save-hint">Žádné neuložené změny.</p>
            {/if}
            <p>Uložené změny textu, čísel a popisu fotky se na webu ukážou hned.</p>
          </div>
        </form>
      {/snippet}
      {#snippet english()}
        <AboutTranslationForm
          page={page!}
          {normalize_html}
          web_url={ENGLISH_WEB_URL}
          is_czech_dirty={is_dirty}
          disabled={is_czech_busy}
          bind:is_busy={is_translation_busy}
          bind:is_dirty={is_translation_dirty}
          onpage={show_page}
        />
      {/snippet}
    </LanguageTabs>
  {/if}
</div>

<ConfirmDialog {confirmation} />
<LeaveGuard
  is_dirty={is_dirty ||
    is_translation_dirty ||
    pending_photo_file !== null ||
    photo_action === 'upload'}
/>
