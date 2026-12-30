<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte'
  import { RiExternalLinkLine } from 'svelte-remixicon'
  import { env } from '$env/dynamic/public'
  import {
    ACCEPTED_PHOTO_LABEL,
    ACCEPTED_PHOTO_TYPES,
    MAX_PHOTO_BYTES,
    PHOTO_ACTION_DONE,
    PHOTO_ACTION_ERROR_TITLES,
    RECOMMENDED_PHOTO,
    get_photo_error_message,
    get_photo_warnings,
    read_photo_size,
    type PhotoAction,
    type PhotoWarning,
  } from '$lib/about/about-photo'
  import {
    delete_education_photo,
    get_education_page,
    patch_education_page,
    publish_education_page,
    put_education_photo,
    unpublish_education_page,
  } from '$lib/api/education'
  import type { UploadProgress } from '$lib/api/fetch'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte'
  import Input from '$lib/components/Input.svelte'
  import LeaveGuard from '$lib/components/LeaveGuard.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import RecordActions from '$lib/components/RecordActions.svelte'
  import RepeatableGroup from '$lib/components/RepeatableGroup.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import Textarea from '$lib/components/Textarea.svelte'
  import UploadArea from '$lib/components/UploadArea.svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import {
    EDUCATION_LIMITS,
    UNPUBLISH_CONFIRMATION,
    get_education_error_message,
    get_education_field_errors,
    get_photo_alt_error,
    get_photo_removal_confirmation,
    to_education_form,
    to_education_patch,
    validate_education_form,
    type EducationFormData,
    type EducationFormErrors,
  } from '$lib/education/education-form'
  import { ApiValidationError } from '$lib/errors'
  import type { RecordAction } from '$lib/pages/record-actions'
  import { next_key } from '$lib/repeatable/repeatable'
  import { toast } from '$lib/toast.svelte'
  import type { AdminEducationPage } from '../../types/education'

  type Failure = { title: string; text: string }

  // The link to the website is left out when its origin is not configured.
  const WEB_ORIGIN = env.PUBLIC_WEB_BASE_URL?.replace(/\/+$/, '')

  let page = $state.raw<AdminEducationPage | null>(null)
  let form_data = $state<EducationFormData>({ steps: [], photo_alt: '' })
  let has_loading_failed = $state(false)

  let errors = $state<EducationFormErrors>({})
  let failure = $state<Failure | null>(null)
  let pending = $state<RecordAction | null>(null)

  let photo_action = $state<PhotoAction | null>(null)
  let upload_progress = $state<UploadProgress | null>(null)
  let photo_error = $state<Failure | null>(null)
  let photo_warnings = $state<PhotoWarning[]>([])
  // A picked photo that could not be stored, kept so it can be sent again without picking it anew.
  let pending_photo_file = $state.raw<File | null>(null)
  let upload_input = $state<HTMLInputElement | null>(null)
  let alt_input = $state<HTMLInputElement | null>(null)
  let upload_abort_controller: AbortController | null = null

  const confirmation = new Confirmation()

  let has_photo = $derived(page !== null && page.photo_url !== null)
  let is_published = $derived(page?.status === 'published')
  // Every request returns the whole page, so only one runs at a time.
  let is_busy = $derived(pending !== null || photo_action !== null)
  let is_dirty = $derived(
    page !== null && Object.keys(to_education_patch(form_data, page)).length > 0
  )
  // A description typed for a photo that is not uploaded yet would be lost too.
  let has_unsaved = $derived(
    is_dirty ||
      (!has_photo && form_data.photo_alt.trim() !== '') ||
      pending_photo_file !== null ||
      photo_action === 'upload'
  )

  onMount(() => {
    const abort_controller = new AbortController()
    get_education_page(abort_controller.signal).then(
      ({ data }) => {
        page = data
        form_data = to_education_form(data)
      },
      (error) => {
        if (abort_controller.signal.aborted) {
          return
        }
        console.error(error)
        has_loading_failed = true
      }
    )
    return () => abort_controller.abort()
  })

  onDestroy(() => upload_abort_controller?.abort())

  // `steps` clears the messages of its rows too: they may have moved.
  function clear(field: keyof EducationFormData) {
    errors = Object.fromEntries(
      Object.entries(errors).filter(([name]) => name.replace(/\[.*$/, '') !== field)
    )
  }

  async function focus_first_error() {
    await tick()
    const row = form_data.steps.findIndex(
      (_, index) => errors[`steps[${index}].title`] || errors[`steps[${index}].text`]
    )
    const target = errors.photo_alt
      ? 'education-photo-alt'
      : row >= 0
        ? `education-steps-${form_data.steps[row].key}-${errors[`steps[${row}].title`] ? 'title' : 'text'}`
        : errors.steps
          ? 'education-steps-add'
          : null
    if (target) {
      document.getElementById(target)?.focus()
    }
  }

  async function save(saved: AdminEducationPage, publish: boolean) {
    const was_published = is_published
    errors = validate_education_form(form_data, {
      has_photo,
      is_public: publish || was_published,
      is_published: was_published,
    })
    if (Object.keys(errors).length > 0) {
      await focus_first_error()
      return false
    }

    pending = publish ? 'publish' : 'save'
    let is_stored = false
    try {
      if (is_dirty) {
        page = (await patch_education_page(to_education_patch(form_data, saved))).data
        // The stored texts replace the typed ones, trimmed as the API keeps them.
        const typed_alt = form_data.photo_alt
        form_data = to_education_form(page)
        if (page.photo_url === null) {
          form_data.photo_alt = typed_alt
        }
        is_stored = true
      }
      if (publish) {
        page = (await publish_education_page()).data
      }
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        errors = get_education_field_errors(error)
      }
      failure = {
        title: publish ? 'Stránku se nepodařilo zveřejnit' : 'Změny se nepodařilo uložit',
        text: `${get_education_error_message(error)}${is_stored ? ' Texty jsou uložené jako koncept.' : ''}`,
      }
      pending = null
      await focus_first_error()
      return false
    }
    toast.success(
      publish
        ? 'Stránka je zveřejněná.'
        : was_published
          ? 'Změny jsou uložené a na webu.'
          : 'Koncept je uložený. Na webu není vidět.'
    )
    pending = null
    return true
  }

  async function handle_action(action: RecordAction) {
    if (is_busy || page === null) {
      return false
    }
    failure = null
    if (action === 'save' || action === 'publish') {
      return save(page, action === 'publish')
    }
    if (action !== 'unpublish' || !(await confirmation.ask(UNPUBLISH_CONFIRMATION)) || is_busy) {
      return false
    }

    pending = action
    let is_done = false
    try {
      // Unsaved edits stay in the form.
      page = (await unpublish_education_page()).data
      toast.success('Stránka byla stažena z webu.')
      is_done = true
    } catch (error) {
      console.error(error)
      failure = {
        title: 'Stránku se nepodařilo stáhnout z webu',
        text: get_education_error_message(error),
      }
    }
    pending = null
    return is_done
  }

  // The photo is stored as soon as it is picked, together with the description the form shows. The
  // API refuses a photo without one, so it is asked for first and the photo waits for a retry.
  async function upload_photo(file: File) {
    if (is_busy) {
      return
    }
    photo_error = null
    pending_photo_file = null
    const size = await read_photo_size(file)
    photo_warnings = size ? get_photo_warnings(size) : []

    const alt_error = get_photo_alt_error(form_data.photo_alt, is_published)
    if (alt_error) {
      pending_photo_file = file
      errors = { ...errors, photo_alt: alt_error }
      photo_error = {
        title: 'Fotku zatím nejde nahrát',
        text: 'Nejdřív opravte popis fotky. Pak fotku nahrajte tlačítkem „Nahrát vybranou fotku“.',
      }
      await tick()
      alt_input?.focus()
      return
    }

    upload_progress = null
    photo_action = 'upload'
    const abort_controller = new AbortController()
    upload_abort_controller = abort_controller
    try {
      const { data } = await put_education_photo(file, form_data.photo_alt.trim(), {
        on_progress: (progress) => (upload_progress = progress),
        abort_signal: abort_controller.signal,
      })
      // Unsaved edits of the items stay in the form.
      page = data
      form_data.photo_alt = data.photo_alt
      clear('photo_alt')
      clear('steps')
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
    if (is_busy || !(await confirmation.ask(get_photo_removal_confirmation(is_published)))) {
      return
    }
    if (is_busy) {
      return
    }
    photo_error = null
    photo_action = 'remove'
    try {
      page = (await delete_education_photo()).data
      form_data.photo_alt = ''
      photo_warnings = []
      pending_photo_file = null
      clear('photo_alt')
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
  <title>Texty stránky Vzdělávání | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Texty stránky Vzdělávání"
    description="Fotka z kurzu a část Jak kurzy probíhají. Úvod a ostatní texty stránky jsou v kódu webu."
  >
    {#snippet actions()}
      {#if WEB_ORIGIN && is_published}
        <!-- The public website is another origin, which resolve() does not cover. -->
        <!-- eslint-disable svelte/no-navigation-without-resolve -->
        <a
          href="{WEB_ORIGIN}/vzdelavani"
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

  {#if has_loading_failed}
    <Alert
      title="Chyba"
      text="Stránku se nepodařilo načíst. Zkuste ji obnovit. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else if page === null}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání stránky…</p>
      <Skeleton type="card" class="h-96" />
      <Skeleton type="card" class="h-96" />
    </div>
  {:else}
    <div class="grid grid-cols-1 gap-6">
      <Card element="section" class="grid gap-5" aria-labelledby="education-photo-heading">
        <CardTitle id="education-photo-heading">Fotka z kurzu</CardTitle>

        <p class="leading-6 text-admin-canvas-muted">
          Fotka se uloží hned po výběru{is_published ? ' a hned je i na webu' : ''}.
          <strong class="font-semibold text-admin-canvas-fg">
            Účastníci kurzu na ní nesmí být poznat, nebo jen s jejich souhlasem.
          </strong>
          Polohu a další údaje uložené v souboru fotky systém odstraní.
        </p>

        {#if page.photo_url}
          <img
            src={page.photo_url}
            alt="Náhled fotky z kurzu"
            class="h-auto max-h-120 w-auto max-w-full rounded-lg border border-admin-surface-border"
          />
        {/if}

        <Input
          id="education-photo-alt"
          label="Popis fotky pro čtečky"
          required
          autocomplete="off"
          hint="Krátce popište, co je na fotce, např. Prázdná učebna s židlemi do kruhu. Vyplňte ho před nahráním; když fotku měníte, upravte nejdřív popis."
          max_length={EDUCATION_LIMITS.photo_alt}
          bind:value={form_data.photo_alt}
          bind:element={alt_input}
          disabled={is_busy}
          error={errors.photo_alt}
          oninput={() => clear('photo_alt')}
        />

        <UploadArea
          id="education-photo-file"
          label={has_photo ? 'Nahradit fotku' : 'Nahrát fotku'}
          button_label={has_photo ? 'Vybrat jinou fotku' : 'Vybrat fotku'}
          accept={ACCEPTED_PHOTO_TYPES}
          accept_label={ACCEPTED_PHOTO_LABEL}
          max_bytes={MAX_PHOTO_BYTES}
          hint="Nejvýše 8000 × 8000 px. Fotku z iPhonu ve formátu HEIC nejdřív uložte jako JPEG. Doporučujeme fotku na šířku, aspoň {RECOMMENDED_PHOTO.width} × {RECOMMENDED_PHOTO.height} px, s důležitým uprostřed: web okraje ořízne."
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

      <Card element="section" class="grid gap-5" aria-labelledby="education-steps-heading">
        <CardTitle id="education-steps-heading">Jak kurzy probíhají</CardTitle>

        <RepeatableGroup
          id="education-steps"
          field="steps"
          label="Položky"
          hint="Odpovědi na to, na co se zájemci o kurz nejčastěji ptají. Uvádějte jen podmínky, které platí. Bez položek se tato část na webu neukáže."
          item_name="Položka"
          item_accusative="položku"
          bind:items={form_data.steps}
          create_item={() => ({ key: next_key(), title: '', text: '' })}
          max_items={EDUCATION_LIMITS.steps}
          add_label="Přidat položku"
          {errors}
          disabled={is_busy}
          onchange={() => clear('steps')}
        >
          {#snippet fields(step, index)}
            <Input
              id="education-steps-{step.key}-title"
              label="Název"
              required
              autocomplete="off"
              max_length={EDUCATION_LIMITS.title}
              bind:value={step.title}
              disabled={is_busy}
              error={errors[`steps[${index}].title`]}
              oninput={() => clear('steps')}
            />
            <Textarea
              id="education-steps-{step.key}-text"
              label="Text"
              required
              rows={4}
              max_length={EDUCATION_LIMITS.text}
              bind:value={step.text}
              disabled={is_busy}
              error={errors[`steps[${index}].text`]}
              oninput={() => clear('steps')}
            />
          {/snippet}
        </RepeatableGroup>
      </Card>

      {#if failure}
        <Alert title={failure.title} text={failure.text} />
      {/if}

      <div inert={photo_action !== null}>
        <RecordActions
          id="education"
          status={page.status}
          is_new={false}
          {is_dirty}
          {pending}
          can_delete={false}
          onaction={handle_action}
        />
      </div>
    </div>
  {/if}
</div>

<LeaveGuard is_dirty={has_unsaved} />
<ConfirmDialog {confirmation} />
