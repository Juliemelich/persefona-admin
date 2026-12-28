<script lang="ts">
  import { untrack } from 'svelte'
  import { RiExternalLinkLine } from 'svelte-remixicon'
  import {
    delete_contacts_page_translation,
    publish_contacts_page_translation,
    put_contacts_page_translation,
    unpublish_contacts_page_translation,
  } from '$lib/api/contacts-page'
  import { without_field_errors } from '$lib/about/about-form'
  import { CONTACTS_LIMITS, type ContactsFormErrors } from '$lib/contacts/contacts-form'
  import {
    follow_saved_translation,
    get_contacts_translation_error,
    get_translation_field_errors,
    has_translation_text,
    NO_TEXT_MESSAGE,
    is_contacts_translation_dirty,
    to_contacts_translation_form,
    to_contacts_translation_request,
    validate_contacts_translation,
    type ContactsTranslationFormData,
  } from '$lib/contacts/contacts-translation-form'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiValidationError } from '$lib/errors'
  import { toast } from '$lib/toast.svelte'
  import {
    TRANSLATION_ACTION_DONE,
    TRANSLATION_ACTION_ERROR_TITLES,
    TRANSLATION_ACTION_LABELS,
    TRANSLATION_ACTION_PROGRESS,
    WORKING_DRAFT_MARKER,
    get_translation_confirmation,
    type TranslationAction,
  } from '$lib/translation/translation'
  import type { AdminContactsPage } from '../../types/contacts-page'
  import Alert from './Alert.svelte'
  import Button from './Button.svelte'
  import Card from './Card.svelte'
  import CardTitle from './CardTitle.svelte'
  import ConfirmDialog from './ConfirmDialog.svelte'
  import RichTextEditor from './RichTextEditor.svelte'
  import SourceText from './SourceText.svelte'
  import Spinner from './Spinner.svelte'
  import Textarea from './Textarea.svelte'
  import TranslationStatusBadge from './TranslationStatusBadge.svelte'

  let {
    page,
    normalize_html,
    web_url,
    is_czech_dirty,
    disabled,
    is_busy = $bindable(false),
    is_dirty = $bindable(false),
    onpage,
  }: {
    page: AdminContactsPage
    normalize_html: (html: string) => string
    // The English public page, when the website's origin is configured.
    web_url: string | null
    // The originals here are the saved Czech texts, so unsaved Czech edits are worth a note.
    is_czech_dirty: boolean
    // While the Czech form is saving: both would return the whole page.
    disabled: boolean
    is_busy?: boolean
    is_dirty?: boolean
    // Every request returns the whole page, Czech fields included.
    onpage: (page: AdminContactsPage) => void
  } = $props()

  const ACTION_REQUESTS: Record<TranslationAction, () => Promise<{ data: AdminContactsPage }>> = {
    publish: publish_contacts_page_translation,
    unpublish: unpublish_contacts_page_translation,
    delete: delete_contacts_page_translation,
  }

  let saved_form = $derived(to_contacts_translation_form(page, normalize_html))
  let form_data = $state<ContactsTranslationFormData>(
    untrack(() => to_contacts_translation_form(page, normalize_html))
  )
  // The editors read their texts once; a new key remounts them with other texts.
  let editor_key = $state(0)

  let touched = $state<Record<string, boolean>>({})
  // After a refused save or publish every mistake shows; publishing checks more than saving a draft.
  let checked_as = $state<'draft' | 'public' | null>(null)
  let server_errors = $state<ContactsFormErrors>({})
  let is_saving = $state(false)
  let pending_action = $state<TranslationAction | null>(null)
  let form_error = $state<{ title: string; text: string } | null>(null)
  let status_heading = $state<HTMLElement | null>(null)

  const confirmation = new Confirmation()

  let translation = $derived(page.translations.en)
  let is_published = $derived(translation.status === 'published')
  let is_disabled = $derived(disabled || is_busy)
  // Saving an unchanged translation confirms that it still fits the changed Czech text.
  let can_save = $derived(is_dirty || translation.is_outdated)
  let client_errors = $derived(
    validate_contacts_translation(form_data, is_published || checked_as === 'public')
  )
  let visible_errors = $derived.by(() => {
    const errors: ContactsFormErrors = {}
    for (const [name, message] of Object.entries(client_errors)) {
      if (checked_as !== null || touched[name]) {
        errors[name] = message
      }
    }
    return { ...errors, ...server_errors }
  })

  $effect.pre(() => {
    is_dirty = is_contacts_translation_dirty(form_data, saved_form)
  })
  $effect.pre(() => {
    is_busy = is_saving || pending_action !== null
  })

  function set_form(next: ContactsTranslationFormData) {
    if (
      next.directions_html !== form_data.directions_html ||
      next.outreach_html !== form_data.outreach_html
    ) {
      editor_key += 1
    }
    form_data = next
  }

  // A page returned for a change in the Czech tab brings the stored translation again.
  let previous_form = untrack(() => saved_form)
  $effect.pre(() => {
    const next = saved_form
    untrack(() => {
      if (next !== previous_form) {
        set_form(follow_saved_translation(form_data, previous_form, next))
        previous_form = next
      }
    })
  })

  function show_saved(data: AdminContactsPage) {
    set_form(to_contacts_translation_form(data, normalize_html))
    touched = {}
    checked_as = null
    server_errors = {}
    onpage(data)
  }

  function touch(name: string) {
    touched[name] = true
  }

  function handle_change(field: keyof ContactsTranslationFormData) {
    server_errors = without_field_errors(server_errors, field)
  }

  function show_failure(title: string, error: unknown) {
    console.error(error)
    if (error instanceof ApiValidationError) {
      server_errors = get_translation_field_errors(error)
    }
    form_error = { title, text: get_contacts_translation_error(error) }
  }

  async function handle_submit(event: SubmitEvent) {
    event.preventDefault()
    if (is_disabled || !can_save) {
      return
    }

    server_errors = {}
    form_error = null
    checked_as = 'draft'
    if (Object.keys(client_errors).length > 0) {
      form_error = {
        title: 'Překlad se nepodařilo uložit',
        text: 'Opravte zvýrazněná pole a uložte znovu.',
      }
      return
    }
    if (is_published && !has_translation_text(form_data)) {
      form_error = { title: 'Překlad se nepodařilo uložit', text: NO_TEXT_MESSAGE }
      return
    }

    is_saving = true
    try {
      const { data } = await put_contacts_page_translation(
        to_contacts_translation_request(form_data)
      )
      show_saved(data)
      toast.success(
        data.translations.en.status === 'published'
          ? 'Anglický překlad byl uložen. Na webu je hned vidět.'
          : 'Anglický překlad byl uložen jako koncept.'
      )
    } catch (error) {
      show_failure('Překlad se nepodařilo uložit', error)
    }
    is_saving = false
  }

  async function run_action(action: TranslationAction) {
    if (is_disabled) {
      return
    }
    server_errors = {}
    form_error = null

    if (action === 'publish') {
      checked_as = 'public'
      if (Object.keys(client_errors).length > 0) {
        form_error = {
          title: TRANSLATION_ACTION_ERROR_TITLES.publish,
          text: 'Opravte zvýrazněná pole, překlad uložte a pak ho publikujte.',
        }
        return
      }
      if (!has_translation_text(form_data)) {
        form_error = { title: TRANSLATION_ACTION_ERROR_TITLES.publish, text: NO_TEXT_MESSAGE }
        return
      }
    }
    const question = get_translation_confirmation(action)
    if (question && (!(await confirmation.ask(question)) || is_disabled)) {
      return
    }

    pending_action = action
    try {
      const { data } = await ACTION_REQUESTS[action]()
      if (action === 'delete') {
        show_saved(data)
      } else {
        checked_as = null
        onpage(data)
      }
      toast.success(TRANSLATION_ACTION_DONE[action])
      // The button just used is gone, so focus goes to the heading of the changed state.
      status_heading?.focus()
    } catch (error) {
      show_failure(TRANSLATION_ACTION_ERROR_TITLES[action], error)
    }
    pending_action = null
  }
</script>

<form class="grid gap-6" novalidate onsubmit={handle_submit}>
  <Card element="section" class="grid gap-4" aria-labelledby="contacts-en-status-heading">
    <div class="flex flex-wrap items-center gap-3">
      <div bind:this={status_heading} tabindex="-1">
        <CardTitle id="contacts-en-status-heading">Stav překladu</CardTitle>
      </div>
      <TranslationStatusBadge state={translation} />
    </div>

    {#if translation.is_outdated}
      <Alert
        variant="warning"
        title="Český text se změnil, zkontrolujte překlad."
        text="Upravte, co už neplatí. Když překlad sedí, uložte ho beze změny a upozornění zmizí."
      />
    {/if}
    {#if is_czech_dirty}
      <p class="leading-6 text-admin-canvas-muted">
        V záložce Česky máte neuložené změny. Český originál tady ukazuje poslední uložený text.
      </p>
    {/if}

    <p class="leading-6 text-admin-canvas-muted">
      {#if is_published}
        Překlad je publikovaný. Uložené změny se na anglické stránce ukážou hned. Dokud je
        angličtina na webu vypnutá, stránku nikdo neuvidí.
      {:else}
        Překlad na webu vidět není. Značka {WORKING_DRAFT_MARKER} označuje pracovní text: před publikací
        ho zkontrolujte a značku smažte.
      {/if}
    </p>

    {#if is_published && web_url}
      <!-- The public website is another origin, which resolve() does not cover. -->
      <!-- eslint-disable svelte/no-navigation-without-resolve -->
      <a
        href={web_url}
        target="_blank"
        rel="noopener"
        class="inline-flex min-h-11 w-fit items-center gap-2 rounded-lg px-1 leading-5 font-semibold text-admin-accent underline-offset-2 hover:underline"
      >
        Zobrazit anglickou stránku
        <span aria-hidden="true"><RiExternalLinkLine class="size-4" /></span>
        <span class="sr-only">(otevře se v novém panelu)</span>
      </a>
      <!-- eslint-enable svelte/no-navigation-without-resolve -->
    {/if}
  </Card>

  <Card element="section" class="grid gap-5" aria-labelledby="contacts-en-hours-heading">
    <CardTitle id="contacts-en-hours-heading">Poznámka k úředním hodinám</CardTitle>
    <p class="leading-6 text-admin-canvas-muted">
      Hodiny jsou společné a web je zapíše anglicky sám. Dokud překlad poznámky chybí, není
      publikovaný nebo zastaral, ukáže anglická stránka poznámku česky, aby nikdo nepřehlédl, že je
      zavřeno.
    </p>
    <div class="grid items-start gap-3 xl:grid-cols-2 xl:gap-5">
      <SourceText name="Poznámka" text={page.office_note} />
      <Textarea
        id="contacts-en-note"
        label="Anglická poznámka"
        lang="en"
        rows={3}
        max_length={CONTACTS_LIMITS.office_note}
        bind:value={form_data.office_note}
        disabled={is_disabled}
        error={visible_errors.office_note}
        oninput={() => handle_change('office_note')}
        onblur={() => touch('office_note')}
      />
    </div>
  </Card>

  {@render formatted_text({
    field: 'directions_html',
    id: 'contacts-en-directions',
    heading: 'Jak se k nám dostat',
    label: 'Anglický popis cesty',
  })}
  {@render formatted_text({
    field: 'outreach_html',
    id: 'contacts-en-outreach',
    heading: 'Terénní služby',
    label: 'Anglický text o terénních službách',
    warning: 'Nepište konkrétní místa a časy, kde se scházíte s klienty.',
  })}

  {#if form_error}
    <Alert title={form_error.title} text={form_error.text} />
  {/if}

  <div class="grid gap-3">
    <div class="flex flex-wrap items-center gap-4">
      <Button
        type="submit"
        disabled={!can_save || is_disabled}
        aria-busy={is_saving}
        aria-describedby="contacts-en-save-hint"
        class="disabled:cursor-not-allowed disabled:opacity-50"
      >
        {#if is_saving}
          <Spinner class="size-4" />
        {/if}
        Uložit překlad
      </Button>
      {#if translation.status === 'draft'}
        {@render action_button('publish', 'secondary', is_dirty)}
      {/if}
      {#if is_published}
        {@render action_button('unpublish', 'secondary')}
      {/if}
      {#if translation.status !== 'missing'}
        {@render action_button('delete', 'danger')}
      {/if}
      <p role="status" class="leading-6 text-admin-canvas-muted">
        {#if is_saving}
          Ukládání překladu…
        {:else if pending_action}
          {TRANSLATION_ACTION_PROGRESS[pending_action]}
        {/if}
      </p>
    </div>
    <p id="contacts-en-save-hint" class="text-sm leading-5 text-admin-canvas-muted">
      {#if !is_dirty}
        Žádné neuložené změny překladu.
      {:else if translation.status === 'draft'}
        Publikovat jde až po uložení změn.
      {:else}
        Ukládá se jen anglický překlad, česká verze se nezmění.
      {/if}
    </p>
  </div>
</form>

{#snippet formatted_text({
  field,
  id,
  heading,
  label,
  warning,
}: {
  field: 'directions_html' | 'outreach_html'
  id: string
  heading: string
  label: string
  warning?: string
})}
  <Card element="section" class="grid gap-5" aria-labelledby="{id}-heading">
    <CardTitle id="{id}-heading">{heading}</CardTitle>
    {#if warning}
      <p class="leading-6 font-semibold">{warning}</p>
    {/if}
    <div class="grid items-start gap-5 xl:grid-cols-2">
      <SourceText name={heading} html={page[field]} profile="list" />
      <div class="min-w-0">
        {#key editor_key}
          <RichTextEditor
            {id}
            {label}
            lang="en"
            profile="list"
            hint="Bez překladu se tato část na anglické stránce neukáže."
            bind:value={form_data[field]}
            error={visible_errors[field]}
            onupdate={() => handle_change(field)}
            onblur={() => touch(field)}
          />
        {/key}
      </div>
    </div>
  </Card>
{/snippet}

{#snippet action_button(
  action: TranslationAction,
  variant: 'secondary' | 'danger',
  is_blocked = false
)}
  <Button
    {variant}
    disabled={is_disabled || is_blocked}
    aria-busy={pending_action === action}
    aria-describedby={is_blocked ? 'contacts-en-save-hint' : undefined}
    class="disabled:cursor-not-allowed disabled:opacity-50"
    onclick={() => run_action(action)}
  >
    {#if pending_action === action}
      <Spinner class="size-4" />
    {/if}
    {TRANSLATION_ACTION_LABELS[action]}
  </Button>
{/snippet}

<ConfirmDialog {confirmation} />
