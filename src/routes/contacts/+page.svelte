<script lang="ts">
  import { onMount } from 'svelte'
  import { RiExternalLinkLine } from 'svelte-remixicon'
  import { env } from '$env/dynamic/public'
  import { without_field_errors } from '$lib/about/about-form'
  import { get_contacts_page, patch_contacts_page } from '$lib/api/contacts-page'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import ContactsTranslationForm from '$lib/components/ContactsTranslationForm.svelte'
  import Input from '$lib/components/Input.svelte'
  import Label from '$lib/components/Label.svelte'
  import LanguageTabs from '$lib/components/LanguageTabs.svelte'
  import LeaveGuard from '$lib/components/LeaveGuard.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import RepeatableGroup from '$lib/components/RepeatableGroup.svelte'
  import RichTextEditor from '$lib/components/RichTextEditor.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import Textarea from '$lib/components/Textarea.svelte'
  import {
    CONTACTS_LIMITS,
    DAYS,
    create_office_hours,
    get_server_field_errors,
    is_contacts_form_dirty,
    to_contacts_form_data,
    to_contacts_patch,
    validate_contacts_form,
    type ContactsFormData,
    type ContactsFormErrors,
  } from '$lib/contacts/contacts-form'
  import { ApiValidationError } from '$lib/errors'
  import { INCOMPLETE_TIME_MESSAGE } from '$lib/incomplete-input'
  import { create_list_editor } from '$lib/tiptap/list-editor'
  import { toast } from '$lib/toast.svelte'
  import type { AdminContactsPage } from '../../types/contacts-page'

  // The public pages, when the website's origin is configured; the links are left out otherwise.
  const WEB_ORIGIN = env.PUBLIC_WEB_BASE_URL?.replace(/\/+$/, '')
  const WEB_URL = WEB_ORIGIN ? `${WEB_ORIGIN}/kontakty` : null
  const ENGLISH_WEB_URL = WEB_ORIGIN ? `${WEB_ORIGIN}/en/contacts` : null

  // The stored text in the editor's own serialization, so a text nobody edited is not a change.
  function normalize_html(html: string) {
    const editor = create_list_editor({ element: null, content: html })
    const normalized = editor.getHTML()
    editor.destroy()
    return normalized
  }

  let page = $state<AdminContactsPage | null>(null)
  let is_loading = $state(true)
  let loading_error = $state('')

  // The saved page as the form shows it, and the unsaved edits next to it.
  let saved_form = $state<ContactsFormData | null>(null)
  let form_data = $state<ContactsFormData | null>(null)
  // The editors read their texts once; a new key remounts them with the texts the API stored.
  let editor_key = $state(0)

  let touched = $state<Record<string, boolean>>({})
  let is_submitted = $state(false)
  let server_errors = $state<ContactsFormErrors>({})
  let is_saving = $state(false)
  let form_error = $state<{ title: string; text: string } | null>(null)

  // Every request of either language returns the whole page, so only one runs at a time.
  let is_translation_busy = $state(false)
  let is_translation_dirty = $state(false)
  let is_busy = $derived(is_saving || is_translation_busy)
  // Half-typed times by row key, which the form data hold as empty ones.
  let incomplete_times = $state<Record<string, boolean>>({})
  let time_errors = $derived(
    Object.fromEntries(
      (form_data?.office_hours ?? []).flatMap(({ key }, index) =>
        (['opens_at', 'closes_at'] as const)
          .filter((field) => incomplete_times[`${key}.${field}`])
          .map((field) => [`office_hours[${index}].${field}`, INCOMPLETE_TIME_MESSAGE])
      )
    )
  )
  let is_dirty = $derived(
    form_data !== null &&
      saved_form !== null &&
      (is_contacts_form_dirty(form_data, saved_form) || Object.keys(time_errors).length > 0)
  )
  let client_errors = $derived(
    form_data ? { ...validate_contacts_form(form_data), ...time_errors } : {}
  )
  let visible_errors = $derived.by(() => {
    const errors: ContactsFormErrors = {}
    for (const [name, message] of Object.entries(client_errors)) {
      if (is_submitted || touched[name]) {
        errors[name] = message
      }
    }
    return { ...errors, ...server_errors }
  })

  function show_page(data: AdminContactsPage) {
    page = data
    saved_form = to_contacts_form_data(data, normalize_html)
  }

  async function fetch_page(abort_signal: AbortSignal) {
    try {
      const { data } = await get_contacts_page(abort_signal)
      show_page(data)
      form_data = to_contacts_form_data(data, normalize_html)
    } catch (error) {
      if (abort_signal.aborted) {
        return
      }
      console.error(error)
      loading_error =
        'Stránku Kontakty se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce.'
    }
    is_loading = false
  }

  onMount(() => {
    const abort_controller = new AbortController()
    fetch_page(abort_controller.signal)
    return () => abort_controller.abort()
  })

  function touch(name: string) {
    touched[name] = true
  }

  // Any edit of a field drops the server's message for it, and for its rows: they may have moved.
  function handle_change(field: keyof ContactsFormData) {
    server_errors = without_field_errors(server_errors, field)
  }

  // Adding or removing a row shifts the indexes, so what was touched no longer says which row it was.
  function handle_rows_change() {
    handle_change('office_hours')
    for (const name of Object.keys(touched)) {
      if (name.startsWith('office_hours[')) {
        delete touched[name]
      }
    }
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
    const request = to_contacts_patch(form_data, saved_form)

    try {
      const { data } = await patch_contacts_page(request)
      show_page(data)
      form_data = to_contacts_form_data(data, normalize_html)
      if (request.directions_html !== undefined || request.outreach_html !== undefined) {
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
</script>

<svelte:head>
  <title>Kontakty | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Kontakty"
    description="Úřední hodiny, cesta k nám a terénní služby. Telefony, e-maily, adresa a účet pro dary se tady nemění, upravuje je správce webu."
  >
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
      <p role="status" class="sr-only">Načítání stránky Kontakty…</p>
      <Skeleton type="card" class="h-96" />
      <Skeleton type="card" class="h-96" />
      <Skeleton type="card" class="h-96" />
    </div>
  {:else if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if page && form_data}
    <LanguageTabs
      id="contacts"
      translation={page.translations.en}
      is_czech_dirty={is_dirty}
      is_english_dirty={is_translation_dirty}
    >
      {#snippet czech()}
        <form class="grid gap-6" novalidate onsubmit={handle_submit}>
          <Card element="section" class="grid gap-5" aria-labelledby="contacts-hours-heading">
            <CardTitle id="contacts-hours-heading">Úřední hodiny</CardTitle>

            <p class="leading-6 text-admin-canvas-muted">
              Kdy je možné přijít osobně. <strong class="font-semibold text-admin-canvas-fg"
                >Doba linky pomoci se tady nemění.</strong
              >
            </p>

            <RepeatableGroup
              id="contacts-hours"
              field="office_hours"
              label="Dny a časy"
              hint="Polední pauza jsou dva řádky se stejným dnem. Řádky se po uložení seřadí samy a dny se stejnými hodinami web spojí, např. po–čt 9:00–17:00. Bez řádků se hodiny na webu neukážou."
              item_name="Řádek"
              item_accusative="řádek"
              bind:items={form_data!.office_hours}
              create_item={() => create_office_hours(form_data!.office_hours)}
              max_items={CONTACTS_LIMITS.office_hours}
              add_label="Přidat hodiny"
              can_move={false}
              errors={visible_errors}
              disabled={is_busy}
              onchange={handle_rows_change}
            >
              {#snippet fields(item, index)}
                {@const name = `office_hours[${index}]`}
                {@const id = `contacts-hours-${item.key}`}
                {@const day_error = visible_errors[`${name}.day`]}
                <div class="grid items-start gap-4 sm:grid-cols-3">
                  <div class="grid gap-1.5">
                    <Label for="{id}-day">Den</Label>
                    <select
                      id="{id}-day"
                      bind:value={item.day}
                      disabled={is_busy}
                      aria-invalid={day_error ? 'true' : undefined}
                      aria-describedby={day_error ? `${id}-day-error` : undefined}
                      class={[
                        'block w-full rounded-lg border bg-admin-surface py-2.5 ps-3.5 pe-10 leading-6 text-admin-canvas-fg shadow-xs focus:ring-0',
                        day_error
                          ? 'border-admin-error-border focus:border-admin-error-border'
                          : 'border-admin-control-border focus:border-admin-control-border',
                      ]}
                      onchange={() => handle_change('office_hours')}
                      onblur={() => touch(`${name}.day`)}
                    >
                      {#each DAYS as { value, label } (value)}
                        <option {value}>{label}</option>
                      {/each}
                    </select>
                    {#if day_error}
                      <p id="{id}-day-error" class="text-sm leading-5 text-admin-error">
                        {day_error}
                      </p>
                    {/if}
                  </div>
                  <Input
                    id="{id}-opens"
                    label="Od"
                    type="time"
                    bind:value={item.opens_at}
                    bind:is_incomplete={
                      () => incomplete_times[`${item.key}.opens_at`] ?? false,
                      (value) => (incomplete_times[`${item.key}.opens_at`] = value)
                    }
                    disabled={is_busy}
                    error={visible_errors[`${name}.opens_at`]}
                    oninput={() => handle_change('office_hours')}
                    onblur={() => touch(`${name}.opens_at`)}
                  />
                  <Input
                    id="{id}-closes"
                    label="Do"
                    type="time"
                    bind:value={item.closes_at}
                    bind:is_incomplete={
                      () => incomplete_times[`${item.key}.closes_at`] ?? false,
                      (value) => (incomplete_times[`${item.key}.closes_at`] = value)
                    }
                    disabled={is_busy}
                    error={visible_errors[`${name}.closes_at`]}
                    oninput={() => handle_change('office_hours')}
                    onblur={() => touch(`${name}.closes_at`)}
                  />
                </div>
              {/snippet}
            </RepeatableGroup>

            <Textarea
              id="contacts-note"
              label="Poznámka k hodinám"
              rows={3}
              hint="Nepovinné, např. kdy bude výjimečně zavřeno. Až přestane platit, smažte ji."
              max_length={CONTACTS_LIMITS.office_note}
              bind:value={form_data!.office_note}
              disabled={is_busy}
              error={visible_errors.office_note}
              oninput={() => handle_change('office_note')}
              onblur={() => touch('office_note')}
            />
          </Card>

          <Card element="section" class="grid gap-5" aria-labelledby="contacts-directions-heading">
            <CardTitle id="contacts-directions-heading">Jak se k nám dostat</CardTitle>

            <p class="leading-6 text-admin-canvas-muted">
              Adresu a odkaz na mapu web ukáže sám. Prázdný text se na webu neukáže.
            </p>

            {#key editor_key}
              <RichTextEditor
                id="contacts-directions"
                label="Popis cesty"
                profile="list"
                hint="Např. zastávka, vchod, zvonek a bezbariérový přístup."
                bind:value={form_data!.directions_html}
                error={visible_errors.directions_html}
                onupdate={() => handle_change('directions_html')}
                onblur={() => touch('directions_html')}
              />
            {/key}
          </Card>

          <Card element="section" class="grid gap-5" aria-labelledby="contacts-outreach-heading">
            <CardTitle id="contacts-outreach-heading">Terénní služby</CardTitle>

            <p class="leading-6 text-admin-canvas-muted">
              <strong class="font-semibold text-admin-canvas-fg"
                >Nepište konkrétní místa a časy, kde se scházíte s klienty.</strong
              > Mohlo by je to ohrozit. Prázdný text se na webu neukáže.
            </p>

            {#key editor_key}
              <RichTextEditor
                id="contacts-outreach"
                label="Text o terénních službách"
                profile="list"
                hint="Stačí oblast, kam jezdíte, a jak se domluvit."
                bind:value={form_data!.outreach_html}
                error={visible_errors.outreach_html}
                onupdate={() => handle_change('outreach_html')}
                onblur={() => touch('outreach_html')}
              />
            {/key}
          </Card>

          {#if form_error}
            <Alert title={form_error.title} text={form_error.text} />
          {/if}

          <div class="flex flex-wrap items-center gap-4">
            <Button
              type="submit"
              disabled={!is_dirty || is_busy}
              aria-busy={is_saving}
              aria-describedby={is_dirty ? undefined : 'contacts-save-hint'}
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
              <p id="contacts-save-hint">Žádné neuložené změny.</p>
            {/if}
            <p>Uložené změny se na webu ukážou hned.</p>
          </div>
        </form>
      {/snippet}
      {#snippet english()}
        <ContactsTranslationForm
          page={page!}
          {normalize_html}
          web_url={ENGLISH_WEB_URL}
          is_czech_dirty={is_dirty}
          disabled={is_saving}
          bind:is_busy={is_translation_busy}
          bind:is_dirty={is_translation_dirty}
          onpage={show_page}
        />
      {/snippet}
    </LanguageTabs>
  {/if}
</div>

<LeaveGuard is_dirty={is_dirty || is_translation_dirty} />
