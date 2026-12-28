<script lang="ts">
  import { untrack } from 'svelte'
  import { RiExternalLinkLine } from 'svelte-remixicon'
  import {
    delete_about_page_translation,
    publish_about_page_translation,
    put_about_page_translation,
    unpublish_about_page_translation,
  } from '$lib/api/about-page'
  import { ABOUT_LIMITS, without_field_errors, type AboutFormErrors } from '$lib/about/about-form'
  import {
    follow_saved_translation,
    get_orphaned_labels,
    get_translation_field_errors,
    is_about_translation_dirty,
    to_about_translation_form,
    to_about_translation_request,
    validate_about_translation,
    type AboutTranslationFormData,
  } from '$lib/about/about-translation-form'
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
    get_translation_error_message,
    type TranslationAction,
  } from '$lib/translation/translation'
  import type { AdminAboutPage } from '../../types/about-page'
  import Alert from './Alert.svelte'
  import Button from './Button.svelte'
  import Card from './Card.svelte'
  import CardTitle from './CardTitle.svelte'
  import ConfirmDialog from './ConfirmDialog.svelte'
  import Input from './Input.svelte'
  import RichTextEditor from './RichTextEditor.svelte'
  import SourceText from './SourceText.svelte'
  import Spinner from './Spinner.svelte'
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
    page: AdminAboutPage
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
    onpage: (page: AdminAboutPage) => void
  } = $props()

  const ACTION_REQUESTS: Record<TranslationAction, () => Promise<{ data: AdminAboutPage }>> = {
    publish: publish_about_page_translation,
    unpublish: unpublish_about_page_translation,
    delete: delete_about_page_translation,
  }

  let saved_form = $derived(to_about_translation_form(page, normalize_html))
  let form_data = $state<AboutTranslationFormData>(
    untrack(() => to_about_translation_form(page, normalize_html))
  )
  // The editor reads its text once; a new key remounts it with another text.
  let editor_key = $state(0)

  let touched = $state<Record<string, boolean>>({})
  // After a refused save or publish every mistake shows; publishing checks more than saving a draft.
  let checked_as = $state<'draft' | 'public' | null>(null)
  let server_errors = $state<AboutFormErrors>({})
  let is_saving = $state(false)
  let pending_action = $state<TranslationAction | null>(null)
  let form_error = $state<{ title: string; text: string } | null>(null)
  let status_heading = $state<HTMLElement | null>(null)

  const confirmation = new Confirmation()

  let translation = $derived(page.translations.en)
  let is_published = $derived(translation.status === 'published')
  let orphaned_labels = $derived(get_orphaned_labels(page))
  let is_disabled = $derived(disabled || is_busy)
  // Saving an unchanged translation confirms that it still fits the changed Czech text.
  let can_save = $derived(is_dirty || translation.is_outdated)
  let client_errors = $derived(
    validate_about_translation(form_data, is_published || checked_as === 'public')
  )
  let visible_errors = $derived.by(() => {
    const errors: AboutFormErrors = {}
    for (const [name, message] of Object.entries(client_errors)) {
      if (checked_as !== null || touched[name]) {
        errors[name] = message
      }
    }
    return { ...errors, ...server_errors }
  })

  $effect.pre(() => {
    is_dirty = is_about_translation_dirty(form_data, saved_form)
  })
  $effect.pre(() => {
    is_busy = is_saving || pending_action !== null
  })

  function set_form(next: AboutTranslationFormData) {
    if (next.text_html !== form_data.text_html) {
      editor_key += 1
    }
    form_data = next
  }

  // A page returned for a change in the Czech tab may bring other figures or an emptied alt.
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

  function show_saved(data: AdminAboutPage) {
    set_form(to_about_translation_form(data, normalize_html))
    touched = {}
    checked_as = null
    server_errors = {}
    onpage(data)
  }

  function touch(name: string) {
    touched[name] = true
  }

  function handle_change(field: keyof AboutTranslationFormData) {
    server_errors = without_field_errors(server_errors, field)
  }

  function show_failure(title: string, error: unknown) {
    console.error(error)
    if (error instanceof ApiValidationError) {
      server_errors = get_translation_field_errors(error)
    }
    form_error = { title, text: get_translation_error_message(error) }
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

    is_saving = true
    try {
      const { data } = await put_about_page_translation(to_about_translation_request(form_data))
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
  <Card element="section" class="grid gap-4" aria-labelledby="about-en-status-heading">
    <div class="flex flex-wrap items-center gap-3">
      <div bind:this={status_heading} tabindex="-1">
        <CardTitle id="about-en-status-heading">Stav překladu</CardTitle>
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

  <Card element="section" class="grid gap-5" aria-labelledby="about-en-text-heading">
    <CardTitle id="about-en-text-heading">Text o organizaci</CardTitle>
    <div class="grid items-start gap-5 xl:grid-cols-2">
      <SourceText name="Text o organizaci" html={page.text_html} />
      <div class="min-w-0">
        {#key editor_key}
          <RichTextEditor
            id="about-en-text"
            label="Anglický text"
            lang="en"
            profile="about"
            hint="Větu s odkazem na výroční zprávy web doplní sám."
            bind:value={form_data.text_html}
            error={visible_errors.text_html}
            onupdate={() => handle_change('text_html')}
            onblur={() => touch('text_html')}
          />
        {/key}
      </div>
    </div>
  </Card>

  <Card element="section" class="grid gap-5" aria-labelledby="about-en-stats-heading">
    <CardTitle id="about-en-stats-heading">Čísla</CardTitle>
    <p class="leading-6 text-admin-canvas-muted">
      Překládají se jen popisky. Čísla a rok web převezme z češtiny a zapíše je anglicky (2&nbsp;859
      jako 2,859). Údaj bez překladu se na anglické stránce neukáže.
    </p>

    {#each form_data.stats_labels as item, index (item.source_label)}
      {@const field = `stats_labels[${index}].label`}
      <div
        class="grid items-start gap-3 border-t border-admin-surface-border pt-5 first-of-type:border-t-0 xl:grid-cols-2 xl:gap-5"
      >
        <SourceText
          name="Popisek údaje {index + 1}"
          text="{page.stats[index]?.value ?? ''} {item.source_label}"
        />
        <Input
          id="about-en-stat-{index}"
          label="Anglický popisek údaje {index + 1}"
          lang="en"
          autocomplete="off"
          max_length={ABOUT_LIMITS.stat_label}
          bind:value={item.label}
          disabled={is_disabled}
          error={visible_errors[field]}
          oninput={() => handle_change('stats_labels')}
          onblur={() => touch(field)}
        />
      </div>
    {:else}
      <p class="leading-6">V češtině nejsou žádné údaje.</p>
    {/each}

    {#if visible_errors.stats_labels}
      <p class="text-sm leading-5 text-admin-error">{visible_errors.stats_labels}</p>
    {/if}

    {#if orphaned_labels.length > 0}
      <div
        class="grid gap-2 rounded-lg border border-admin-warning-border bg-admin-warning-surface px-4 py-3 leading-6"
      >
        <p>
          Tyto překlady patří k českým popiskům, které se změnily nebo zmizely. Uložením překladu se
          smažou, hodící se text si zkopírujte.
        </p>
        <ul class="grid list-disc gap-1 ps-5 wrap-anywhere">
          {#each orphaned_labels as { source_label, label } (source_label)}
            <li>{source_label}: <span lang="en" class="font-semibold">{label}</span></li>
          {/each}
        </ul>
      </div>
    {/if}
  </Card>

  <Card element="section" class="grid gap-5" aria-labelledby="about-en-photo-heading">
    <CardTitle id="about-en-photo-heading">Popis fotky pro čtečky</CardTitle>
    <p class="leading-6 text-admin-canvas-muted">
      Fotka je společná. Bez anglického popisu se na anglické stránce neukáže a po nahrání nové
      fotky je potřeba popis napsat znovu.
    </p>
    <div class="grid items-start gap-3 xl:grid-cols-2 xl:gap-5">
      <SourceText name="Popis fotky" text={page.photo_alt} />
      <Input
        id="about-en-photo-alt"
        label="Anglický popis fotky"
        lang="en"
        autocomplete="off"
        max_length={ABOUT_LIMITS.photo_alt}
        bind:value={form_data.photo_alt}
        disabled={is_disabled}
        error={visible_errors.photo_alt}
        oninput={() => handle_change('photo_alt')}
        onblur={() => touch('photo_alt')}
      />
    </div>
  </Card>

  {#if form_error}
    <Alert title={form_error.title} text={form_error.text} />
  {/if}

  <div class="grid gap-3">
    <div class="flex flex-wrap items-center gap-4">
      <Button
        type="submit"
        disabled={!can_save || is_disabled}
        aria-busy={is_saving}
        aria-describedby="about-en-save-hint"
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
    <p id="about-en-save-hint" class="text-sm leading-5 text-admin-canvas-muted">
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

{#snippet action_button(
  action: TranslationAction,
  variant: 'secondary' | 'danger',
  is_blocked = false
)}
  <Button
    {variant}
    disabled={is_disabled || is_blocked}
    aria-busy={pending_action === action}
    aria-describedby={is_blocked ? 'about-en-save-hint' : undefined}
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
