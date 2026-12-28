<script lang="ts">
  import { tick, untrack, type Snippet } from 'svelte'
  import {
    delete_service,
    delete_service_translation,
    get_services,
    post_service,
    publish_service,
    publish_service_translation,
    put_service,
    put_service_translation,
    unpublish_service,
    unpublish_service_translation,
  } from '$lib/api/services'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiValidationError } from '$lib/errors'
  import { RECORD_ACTION_LABELS, type RecordAction } from '$lib/pages/record-actions'
  import {
    SERVICE_GROUPS,
    SERVICE_LIMITS,
    TRANSLATION_RECORD_LABELS,
    follow_saved_service,
    get_group_label,
    get_service_confirmation,
    get_translation_note,
    is_last_in_group,
    is_service_form_dirty,
    to_service_form,
    to_service_request,
    to_texts_request,
    validate_service_form,
    type ServiceField,
    type ServiceFormData,
  } from '$lib/services/service-form'
  import {
    get_service_error_message,
    get_service_field_errors,
    type ServiceFormErrors,
    type ServiceLanguage,
  } from '$lib/services/service-messages'
  import { create_list_editor } from '$lib/tiptap/list-editor'
  import { toast } from '$lib/toast.svelte'
  import type { AdminService } from '../../types/service'
  import Alert from './Alert.svelte'
  import Card from './Card.svelte'
  import ConfirmDialog from './ConfirmDialog.svelte'
  import Input from './Input.svelte'
  import RecordActions from './RecordActions.svelte'
  import RepeatableList from './RepeatableList.svelte'
  import RichTextEditor from './RichTextEditor.svelte'
  import SourceText from './SourceText.svelte'
  import Textarea from './Textarea.svelte'

  // One language of one service: its texts and the buttons that save and publish them. The Czech
  // form also has the tab of the website; the English one shows the Czech original at every field.
  let {
    language,
    service,
    disabled = false,
    is_other_dirty = false,
    is_busy = $bindable(false),
    is_dirty = $bindable(false),
    onservice,
    onsaved,
    ondeleted,
  }: {
    language: ServiceLanguage
    // Null for a new service, which has no English form yet.
    service: AdminService | null
    // While the other language is saving: both requests return the whole service.
    disabled?: boolean
    // The originals here are the saved Czech texts, so unsaved Czech edits are worth a note.
    is_other_dirty?: boolean
    is_busy?: boolean
    is_dirty?: boolean
    // Every request returns the whole service.
    onservice: (service: AdminService) => void
    // After every step of saving or publishing was carried out.
    onsaved?: (service: AdminService) => void | Promise<void>
    // After the service itself, not only its translation, was deleted.
    ondeleted?: () => void | Promise<void>
  } = $props()

  const is_english = untrack(() => language === 'en')
  const id = is_english ? 'service-en' : 'service'
  const labels = is_english ? TRANSLATION_RECORD_LABELS : RECORD_ACTION_LABELS
  const confirmation = new Confirmation()

  function normalize_html(html: string) {
    const editor = create_list_editor({ element: null, content: html })
    const normalized = editor.getHTML()
    editor.destroy()
    return normalized
  }

  let saved_form = $derived(to_service_form(service, language, normalize_html))
  let form_data = $state<ServiceFormData>(untrack(() => ({ ...saved_form })))
  // The editor reads its text once; a new key remounts it with another text.
  let editor_key = $state(0)
  let errors = $state<ServiceFormErrors>({})
  let failure = $state<{ title: string; text: string } | null>(null)
  let pending = $state<RecordAction | null>(null)

  let translation = $derived(service?.translations.en)
  let status = $derived(
    is_english
      ? translation?.status === 'published'
        ? 'published'
        : 'draft'
      : (service?.status ?? 'draft')
  )
  let is_published = $derived(status === 'published')
  let is_new = $derived(is_english ? translation?.status === 'missing' : service === null)
  // Saving an unchanged translation confirms that it still fits the changed Czech text.
  let is_outdated = $derived(is_english && (translation?.is_outdated ?? false))
  let is_moving = $derived(
    !is_english && service !== null && form_data.group !== null && form_data.group !== service.group
  )

  $effect.pre(() => {
    is_dirty = is_service_form_dirty(form_data, saved_form)
  })
  $effect.pre(() => {
    is_busy = pending !== null
  })

  function set_form(next: ServiceFormData) {
    if (next.detail_html !== form_data.detail_html) {
      editor_key += 1
    }
    form_data = next
  }

  // What was sent is what is stored now, so those fields take the stored values; edits of the other
  // language return the same texts and change nothing here.
  let previous_form = untrack(() => saved_form)
  $effect.pre(() => {
    const next = saved_form
    untrack(() => {
      if (next !== previous_form) {
        set_form(follow_saved_service(form_data, previous_form, next))
        previous_form = next
      }
    })
  })

  // `tags` clears the messages of its rows too.
  function clear(field: ServiceField) {
    errors = Object.fromEntries(
      Object.entries(errors).filter(([name]) => name.replace(/\[.*$/, '') !== field)
    )
  }

  async function focus_first_error() {
    await tick()
    const row = form_data.tags.findIndex((_, index) => errors[`tags[${index}]`])
    const target = errors.group
      ? `${id}-group-${SERVICE_GROUPS[0].value}`
      : errors.title
        ? `${id}-title`
        : errors.eyebrow
          ? `${id}-eyebrow`
          : errors.description
            ? `${id}-description`
            : row >= 0
              ? `${id}-tags-${form_data.tags[row].key}`
              : errors.detail_html
                ? `${id}-detail`
                : null
    if (target) {
      document.getElementById(target)?.focus()
    }
  }

  async function store() {
    const { data } =
      service === null
        ? await post_service(to_service_request(form_data))
        : is_english
          ? await put_service_translation(service.id, to_texts_request(form_data))
          : await put_service(service.id, to_service_request(form_data))
    // The stored texts replace the typed ones, trimmed as the API keeps them.
    set_form(to_service_form(data, language, normalize_html))
    onservice(data)
    return data
  }

  async function save(publish: boolean) {
    const was_published = is_published
    errors = validate_service_form(form_data, language, publish || was_published)
    if (Object.keys(errors).length > 0) {
      await focus_first_error()
      return false
    }

    pending = publish ? 'publish' : 'save'
    let is_stored = false
    let saved: AdminService
    try {
      // An unchanged draft needs no saving before it is published.
      saved = service === null || is_dirty || is_outdated || !publish ? await store() : service
      is_stored = true
      if (publish) {
        saved = (await (is_english ? publish_service_translation : publish_service)(saved.id)).data
        onservice(saved)
      }
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        errors = get_service_field_errors(error, language)
      }
      const noun = is_english ? 'Překlad' : 'Službu'
      failure = {
        title: `${noun} se nepodařilo ${publish ? 'zveřejnit' : 'uložit'}`,
        text: `${get_service_error_message(error)}${is_stored ? ' Texty jsou uložené jako koncept a můžete pokračovat tady.' : ''}`,
      }
      pending = null
      await focus_first_error()
      return false
    }
    toast.success(get_done_text(publish, was_published))
    await onsaved?.(saved)
    pending = null
    return true
  }

  function get_done_text(publish: boolean, was_published: boolean) {
    if (is_english) {
      return publish
        ? 'Anglický překlad je zveřejněný.'
        : was_published
          ? 'Změny překladu jsou uložené a zveřejněné.'
          : 'Koncept překladu je uložený. Na webu není vidět.'
    }
    return publish
      ? 'Služba je na webu.'
      : was_published
        ? 'Změny jsou uložené a na webu.'
        : 'Koncept je uložený. Na webu není vidět.'
  }

  // Whether the tab stays empty on the website. Only a warning, so not knowing it stops nothing.
  async function find_is_last(service: AdminService) {
    if (is_english || service.status !== 'published') {
      return false
    }
    try {
      return is_last_in_group(service, (await get_services()).data)
    } catch (error) {
      console.error(error)
      return false
    }
  }

  async function remove(action: 'unpublish' | 'delete', service: AdminService) {
    if (action === 'unpublish') {
      onservice(
        (await (is_english ? unpublish_service_translation : unpublish_service)(service.id)).data
      )
      toast.success(
        is_english ? 'Anglický překlad byl stažen z webu.' : 'Služba byla stažena z webu.'
      )
    } else if (is_english) {
      const { data } = await delete_service_translation(service.id)
      set_form(to_service_form(data, language, normalize_html))
      errors = {}
      onservice(data)
      toast.success('Anglický překlad byl smazán.')
      await tick()
      document.getElementById(`${id}-title`)?.focus()
    } else {
      await delete_service(service.id)
      toast.success('Služba byla smazána.')
      await ondeleted?.()
    }
  }

  async function handle_action(action: RecordAction) {
    if (is_busy || disabled) {
      return false
    }
    failure = null
    if (action === 'save' || action === 'publish') {
      return save(action === 'publish')
    }
    if (service === null) {
      return false
    }
    const request = get_service_confirmation(action, service, {
      language,
      is_last: await find_is_last(service),
    })
    if (!request || !(await confirmation.ask(request)) || is_busy) {
      return false
    }

    pending = action
    try {
      await remove(action, service)
    } catch (error) {
      console.error(error)
      const noun = is_english ? 'Překlad' : 'Službu'
      failure = {
        title: `${noun} se nepodařilo ${action === 'delete' ? 'smazat' : 'stáhnout z webu'}`,
        text: get_service_error_message(error),
      }
      pending = null
      return false
    }
    pending = null
    return true
  }
</script>

<!--
  A field with the Czech original next to it in the English form. A part that Czech leaves empty is
  empty on the English page too, so there is nothing to translate; a translation left over from
  before stays editable and says why nobody sees it.
-->
{#snippet translated(
  name: string,
  source: { text?: string; html?: string },
  is_filled: boolean,
  field: Snippet
)}
  {#if !is_english}
    {@render field()}
  {:else if source.text || source.html || is_filled}
    <div class="grid items-start gap-3 xl:grid-cols-2 xl:gap-5">
      <SourceText {name} profile="list" {...source} />
      <div class="grid min-w-0 gap-3">
        {@render field()}
        {#if !source.text && !source.html}
          <p class="text-sm leading-5 text-admin-canvas-muted">
            V češtině tato část chybí, na anglické stránce se proto neukáže.
          </p>
        {/if}
      </div>
    </div>
  {:else}
    <div class="grid gap-1">
      <p class="label">{name}</p>
      <p class="leading-6 text-admin-canvas-muted">V češtině není vyplněno, není co překládat.</p>
    </div>
  {/if}
{/snippet}

{#snippet title_field()}
  <Input
    id="{id}-title"
    label={is_english ? 'Anglický název' : 'Název'}
    required
    autocomplete="off"
    lang={is_english ? 'en' : undefined}
    max_length={SERVICE_LIMITS.title}
    bind:value={form_data.title}
    error={errors.title}
    oninput={() => clear('title')}
  />
{/snippet}

{#snippet eyebrow_field()}
  <Input
    id="{id}-eyebrow"
    label={is_english ? 'Anglická poznámka nad názvem' : 'Poznámka nad názvem (nepovinné)'}
    autocomplete="off"
    lang={is_english ? 'en' : undefined}
    hint={is_english
      ? undefined
      : 'Pár slov, např. Začíná se tady. Akreditaci uvádějte jen ověřenou a v přesném znění.'}
    max_length={SERVICE_LIMITS.eyebrow}
    bind:value={form_data.eyebrow}
    error={errors.eyebrow}
    oninput={() => clear('eyebrow')}
  />
{/snippet}

{#snippet description_field()}
  <Textarea
    id="{id}-description"
    label={is_english ? 'Anglický popis' : 'Popis'}
    rows={4}
    lang={is_english ? 'en' : undefined}
    hint={is_english
      ? undefined
      : 'Dvě až tři věty na kartu: co se při službě děje a pro koho je. Neslibujte výsledek.'}
    max_length={SERVICE_LIMITS.description}
    bind:value={form_data.description}
    error={errors.description}
    oninput={() => clear('description')}
  />
{/snippet}

{#snippet tags_field()}
  <RepeatableList
    id="{id}-tags"
    field="tags"
    lang={is_english ? 'en' : undefined}
    label={is_english ? 'Anglické štítky' : 'Štítky (nepovinné)'}
    hint={is_english
      ? undefined
      : `Krátké praktické údaje, např. osobně i telefonem. Nejvýše ${SERVICE_LIMITS.tags}, každý do ${SERVICE_LIMITS.tag} znaků.`}
    bind:items={form_data.tags}
    max_items={SERVICE_LIMITS.tags}
    add_label="Přidat štítek"
    {errors}
    onchange={() => clear('tags')}
  />
{/snippet}

{#snippet detail_field()}
  {#key editor_key}
    <RichTextEditor
      id="{id}-detail"
      label={is_english ? 'Anglické podrobnosti' : 'Podrobnosti (nepovinné)'}
      lang={is_english ? 'en' : undefined}
      profile="list"
      hint={is_english
        ? undefined
        : 'Otevřou se po kliknutí na „Více o službě“. Když zůstanou prázdné, odkaz se neukáže.'}
      bind:value={form_data.detail_html}
      error={errors.detail_html}
      onupdate={() => clear('detail_html')}
    />
  {/key}
{/snippet}

<Card element="section" class="grid gap-6" aria-label={is_english ? 'Anglický překlad' : 'Služba'}>
  {#if is_outdated}
    <Alert
      variant="warning"
      title="Český text se změnil, zkontrolujte překlad."
      text="Upravte, co už neplatí. Když překlad sedí, uložte ho beze změny a upozornění zmizí."
    />
  {/if}
  {#if is_english && is_other_dirty}
    <p class="leading-6 text-admin-canvas-muted">
      V záložce Česky máte neuložené změny. Český originál tady ukazuje poslední uložený text.
    </p>
  {/if}

  <div class="grid min-w-0 gap-6" inert={is_busy || disabled}>
    {#if !is_english}
      <fieldset
        class="grid min-w-0 gap-1"
        aria-describedby={errors.group ? `${id}-group-error` : undefined}
      >
        <legend class="label">Záložka na webu</legend>
        {#each SERVICE_GROUPS as { value, label } (value)}
          <label class="flex min-h-11 cursor-pointer items-start gap-3 py-2">
            <input
              id="{id}-group-{value}"
              type="radio"
              name="{id}-group"
              {value}
              required
              bind:group={form_data.group}
              class="mt-0.5 size-5 shrink-0 cursor-pointer border-admin-control-border text-admin-accent focus:ring-0 focus:ring-offset-0"
              onchange={() => clear('group')}
            />
            <span class="min-w-0 leading-6 font-medium">{label}</span>
          </label>
        {/each}
        {#if errors.group}
          <p id="{id}-group-error" class="text-sm leading-5 text-admin-error">{errors.group}</p>
        {/if}
        <!-- Present from the start, so the change is announced. -->
        <div role="status">
          {#if is_moving && form_data.group}
            <p
              class="mt-1 rounded-lg border border-admin-warning-border bg-admin-warning-surface px-4 py-3 leading-6"
            >
              {is_published
                ? 'Po uložení se služba na webu hned přesune'
                : 'Po uložení se služba přesune'} na konec záložky „{get_group_label(
                form_data.group
              )}“. Texty i překlad zůstanou.
            </p>
          {/if}
        </div>
      </fieldset>
    {/if}

    {@render translated('Název', { text: service?.title }, form_data.title !== '', title_field)}
    {@render translated(
      'Poznámka nad názvem',
      { text: service?.eyebrow },
      form_data.eyebrow !== '',
      eyebrow_field
    )}
    {@render translated(
      'Popis',
      { text: service?.description },
      form_data.description !== '',
      description_field
    )}
    {@render translated(
      'Štítky',
      { text: service?.tags.join('\n') },
      form_data.tags.length > 0,
      tags_field
    )}
    {@render translated(
      'Podrobnosti',
      { html: service?.detail_html },
      to_texts_request(form_data).detail_html !== '',
      detail_field
    )}
  </div>

  {#if failure}
    <Alert title={failure.title} text={failure.text} />
  {/if}

  <div inert={disabled}>
    <RecordActions
      {id}
      {status}
      {is_new}
      {is_dirty}
      can_save={is_dirty || is_outdated || (is_new && !is_english)}
      {labels}
      note={is_english && service ? get_translation_note(service) : undefined}
      {pending}
      delete_block=""
      onaction={handle_action}
    />
  </div>
</Card>

<ConfirmDialog {confirmation} />
