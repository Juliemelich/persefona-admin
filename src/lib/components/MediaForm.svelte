<script lang="ts">
  import { tick, untrack } from 'svelte'
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { RiExternalLinkLine } from 'svelte-remixicon'
  import {
    delete_media_item,
    get_media_items,
    post_media_item,
    publish_media_item,
    put_media_item,
    unpublish_media_item,
  } from '$lib/api/media'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiValidationError } from '$lib/errors'
  import { INCOMPLETE_DATE_MESSAGE } from '$lib/incomplete-input'
  import { get_today } from '$lib/feedbacks/feedback-form'
  import {
    FIRST_MEDIA_DATE,
    MEDIA_LIMITS,
    get_media_confirmation,
    get_media_error_message,
    get_media_field_errors,
    get_media_url_error,
    is_last_published,
    is_media_form_dirty,
    to_media_form,
    to_media_request,
    validate_media_form,
    type MediaField,
    type MediaFormData,
    type MediaFormErrors,
  } from '$lib/media/media-form'
  import type { RecordAction } from '$lib/pages/record-actions'
  import { toast } from '$lib/toast.svelte'
  import type { AdminMediaItem } from '../../types/media'
  import Alert from './Alert.svelte'
  import Card from './Card.svelte'
  import ConfirmDialog from './ConfirmDialog.svelte'
  import Input from './Input.svelte'
  import LeaveGuard from './LeaveGuard.svelte'
  import RecordActions from './RecordActions.svelte'

  // One link to an interview, a report or an article in other media.
  let {
    item,
    onitem,
  }: {
    // Null for a new item.
    item: AdminMediaItem | null
    onitem: (item: AdminMediaItem) => void
  } = $props()

  // In the order of the form, so the first error gets the focus.
  const FIELDS: MediaField[] = ['url', 'outlet', 'title', 'date', 'kind']
  const LINK_CLASS =
    'inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-lg border border-admin-control-border bg-admin-surface px-4 py-2.5 leading-5 font-semibold text-admin-canvas-fg shadow-xs transition-colors hover:bg-admin-surface-hover'
  const was_new = untrack(() => item === null)
  const confirmation = new Confirmation()

  let form_data = $state<MediaFormData>(untrack(() => to_media_form(item)))
  let errors = $state<MediaFormErrors>({})
  let failure = $state<{ title: string; text: string } | null>(null)
  let pending = $state<RecordAction | null>(null)
  let guard = $state<LeaveGuard | null>(null)

  let is_busy = $derived(pending !== null)
  let is_published = $derived(item?.status === 'published')
  // A half-typed date, which the form data hold as an empty one.
  let is_date_incomplete = $state(false)
  let is_dirty = $derived(is_media_form_dirty(form_data, to_media_form(item)) || is_date_incomplete)
  let url_error = $derived(get_media_url_error(form_data.url))

  function clear(field: MediaField) {
    errors = Object.fromEntries(Object.entries(errors).filter(([name]) => name !== field))
  }

  async function focus_first_error() {
    await tick()
    const field = FIELDS.find((name) => errors[name])
    if (field) {
      document.getElementById(`media-${field}`)?.focus()
    }
  }

  // Instead of opening an address that is missing or wrong.
  function show_url_error() {
    errors = { ...errors, url: url_error }
    document.getElementById('media-url')?.focus()
  }

  async function save(publish: boolean) {
    errors = validate_media_form(form_data, publish || is_published)
    if (is_date_incomplete) {
      errors.date = INCOMPLETE_DATE_MESSAGE
    }
    if (Object.keys(errors).length > 0) {
      await focus_first_error()
      return false
    }

    pending = publish ? 'publish' : 'save'
    let saved = item
    let is_stored = false
    try {
      if (saved === null || is_dirty) {
        const request = to_media_request(form_data)
        saved = (
          await (saved === null ? post_media_item(request) : put_media_item(saved.id, request))
        ).data
        // The stored values replace the typed ones, trimmed as the API keeps them.
        form_data = to_media_form(saved)
        onitem(saved)
        is_stored = true
      }
      if (publish) {
        saved = (await publish_media_item(saved.id)).data
        onitem(saved)
      }
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        errors = get_media_field_errors(error)
      }
      failure = {
        title: `Mediální výstup se nepodařilo ${publish ? 'zveřejnit' : 'uložit'}`,
        text: `${get_media_error_message(error)}${is_stored ? ' Je uložený jako koncept a můžete pokračovat tady.' : ''}`,
      }
      pending = null
      await focus_first_error()
      return false
    }
    toast.success(
      saved.status === 'draft'
        ? 'Koncept je uložený. Na webu není vidět.'
        : publish
          ? 'Mediální výstup je na webu.'
          : 'Změny jsou uložené a na webu.'
    )
    pending = null
    // The saved item opens in place of the empty form, so going back does not offer it again.
    if (was_new) {
      await tick()
      await goto(resolve('/media/[id]', { id: saved.id }), { replaceState: true })
    }
    return true
  }

  // Whether the section leaves the website with this item. Only a warning, so not knowing it stops
  // nothing.
  async function find_is_last(current: AdminMediaItem) {
    if (current.status !== 'published') {
      return false
    }
    try {
      return is_last_published(current, (await get_media_items()).data)
    } catch (error) {
      console.error(error)
      return false
    }
  }

  async function handle_action(action: RecordAction) {
    if (is_busy) {
      return false
    }
    failure = null
    if (action === 'save' || action === 'publish') {
      return save(action === 'publish')
    }
    if (item === null) {
      return false
    }
    const { id } = item
    const request = get_media_confirmation(action, item, await find_is_last(item))
    if (!(await confirmation.ask(request)) || is_busy) {
      return false
    }

    pending = action
    try {
      if (action === 'unpublish') {
        // Unsaved edits stay in the form.
        onitem((await unpublish_media_item(id)).data)
        toast.success('Mediální výstup byl stažen z webu.')
      } else {
        await delete_media_item(id)
        toast.success('Mediální výstup byl smazán.')
        guard?.allow()
        await goto(resolve('/media'), { replaceState: true })
      }
    } catch (error) {
      console.error(error)
      failure = {
        title: `Mediální výstup se nepodařilo ${action === 'delete' ? 'smazat' : 'stáhnout z webu'}`,
        text: get_media_error_message(error),
      }
      pending = null
      return false
    }
    pending = null
    return true
  }
</script>

<Card element="section" class="grid gap-6" aria-label="Mediální výstup">
  <div class="grid min-w-0 gap-5" inert={is_busy}>
    <div class="grid gap-3">
      <Input
        id="media-url"
        label="Odkaz"
        required
        autocomplete="off"
        inputmode="url"
        spellcheck={false}
        hint="Celá adresa stránky s výstupem. Musí začínat https://."
        bind:value={form_data.url}
        error={errors.url}
        oninput={() => clear('url')}
      />
      {#if url_error}
        <button type="button" class={LINK_CLASS} onclick={show_url_error}>
          {@render try_link()}
        </button>
      {:else}
        <!-- The address of another website, which resolve() does not cover. -->
        <!-- eslint-disable svelte/no-navigation-without-resolve -->
        <a href={form_data.url.trim()} target="_blank" rel="noopener noreferrer" class={LINK_CLASS}>
          {@render try_link()}
        </a>
        <!-- eslint-enable svelte/no-navigation-without-resolve -->
      {/if}
    </div>

    <Input
      id="media-outlet"
      label="Název média"
      required
      autocomplete="off"
      hint="Tak, jak se médium samo píše, např. MF DNES."
      max_length={MEDIA_LIMITS.outlet}
      bind:value={form_data.outlet}
      error={errors.outlet}
      oninput={() => clear('outlet')}
    />
    <Input
      id="media-title"
      label="Titulek"
      required
      autocomplete="off"
      hint="Přesně podle redakce, i když používá slova, která my nepoužíváme. Text článku sem nekopírujte."
      max_length={MEDIA_LIMITS.title}
      bind:value={form_data.title}
      error={errors.title}
      oninput={() => clear('title')}
    />
    <Input
      id="media-date"
      label="Datum vydání"
      type="date"
      required
      class="max-w-md"
      min={FIRST_MEDIA_DATE}
      max={get_today()}
      hint="Podle data se výstupy na webu samy řadí, nejnovější je první."
      bind:value={form_data.date}
      bind:is_incomplete={is_date_incomplete}
      error={errors.date}
      oninput={() => clear('date')}
    />
    <Input
      id="media-kind"
      label="Druh"
      required
      autocomplete="off"
      class="max-w-md"
      hint="Např. Rozhovor, Reportáž, Článek."
      max_length={MEDIA_LIMITS.kind}
      bind:value={form_data.kind}
      error={errors.kind}
      oninput={() => clear('kind')}
    />
  </div>

  {#if failure}
    <Alert title={failure.title} text={failure.text} />
  {/if}

  <RecordActions
    id="media"
    status={item?.status ?? 'draft'}
    is_new={item === null}
    {is_dirty}
    {pending}
    onaction={handle_action}
  />
</Card>

{#snippet try_link()}
  Vyzkoušet odkaz
  <span aria-hidden="true"><RiExternalLinkLine class="size-4" /></span>
  <span class="sr-only">(otevře se v novém panelu)</span>
{/snippet}

<LeaveGuard bind:this={guard} {is_dirty} />
<ConfirmDialog {confirmation} />
