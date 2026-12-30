<script lang="ts">
  import { onDestroy, untrack } from 'svelte'
  import {
    delete_course,
    post_course,
    publish_course,
    put_course,
    unpublish_course,
  } from '$lib/api/courses'
  import {
    COURSE_ACTION_DONE,
    COURSE_ACTION_ERROR_TITLES,
    COURSE_ACTION_LABELS,
    COURSE_ACTION_PROGRESS,
    get_course_action_error_message,
    get_course_confirmation,
    get_course_save_error_message,
    type CourseAction,
  } from '$lib/courses/course-actions'
  import {
    COURSE_LIMITS,
    get_server_field_errors,
    is_course_form_dirty,
    to_course_form_data,
    to_course_request,
    validate_course_form,
    without_field_errors,
    type CourseFormData,
    type CourseFormErrors,
    type ProgramItem,
  } from '$lib/courses/course-form'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiValidationError } from '$lib/errors'
  import { next_key } from '$lib/repeatable/repeatable'
  import { toast } from '$lib/toast.svelte'
  import type { AdminCourse } from '../../types/course'
  import Alert from './Alert.svelte'
  import ArticleStatusBadge from './ArticleStatusBadge.svelte'
  import Button from './Button.svelte'
  import Card from './Card.svelte'
  import CardTitle from './CardTitle.svelte'
  import ConfirmDialog from './ConfirmDialog.svelte'
  import Input from './Input.svelte'
  import LeaveGuard from './LeaveGuard.svelte'
  import RepeatableGroup from './RepeatableGroup.svelte'
  import RepeatableList from './RepeatableList.svelte'
  import Spinner from './Spinner.svelte'
  import Textarea from './Textarea.svelte'

  let {
    course,
    oncreated,
    ondeleted,
  }: {
    // Null for a new course. Read once; render the form inside a {#key} to switch courses.
    course: AdminCourse | null
    // Called with the created course, already published when it was published from this form.
    oncreated?: (course: AdminCourse) => void | Promise<void>
    ondeleted?: () => void | Promise<void>
  } = $props()

  const initial_course = untrack(() => course)

  // Unsaved edits live only in this component's memory.
  let current_course = $state(initial_course)
  let form_data = $state<CourseFormData>(to_course_form_data(initial_course))

  // A field's own mistakes show once it has been left, every mistake once a save or publish was
  // tried. The checks for publishing apply after a publish was tried and while the course is public.
  let touched = $state<Record<string, boolean>>({})
  let is_submitted = $state(false)
  let is_publish_tried = $state(false)
  let server_errors = $state<CourseFormErrors>({})

  let pending_action = $state<'save' | CourseAction | null>(null)
  let form_error = $state<{ title: string; text: string } | null>(null)
  let is_destroyed = false

  const confirmation = new Confirmation()
  let guard = $state<LeaveGuard | null>(null)

  onDestroy(() => {
    is_destroyed = true
  })

  let is_published = $derived(current_course?.status === 'published')
  let is_busy = $derived(pending_action !== null)
  let is_dirty = $derived(is_course_form_dirty(form_data, current_course))
  // A published course is saved only complete, as the API shows every save on the website.
  let save_errors = $derived(validate_course_form(form_data, is_published))
  let client_errors = $derived(validate_course_form(form_data, is_published || is_publish_tried))
  let visible_errors = $derived.by(() => {
    const errors: CourseFormErrors = {}
    for (const [name, message] of Object.entries(client_errors)) {
      if (is_submitted || touched[name]) {
        errors[name] = message
      }
    }
    return { ...errors, ...server_errors }
  })

  function touch(name: string) {
    touched[name] = true
  }

  // Any edit of a field drops the server's message for it, and for its items: they may have moved.
  function handle_change(field: keyof CourseFormData) {
    server_errors = without_field_errors(server_errors, field)
  }

  function create_program_item(): ProgramItem {
    return { key: next_key(), no: '', title: '', text: '' }
  }

  // Creates or updates the course from the form. Resolves the saved course, or null after showing
  // why it was not saved; the form keeps its values either way.
  async function save_form() {
    try {
      const request = to_course_request(form_data)
      const { data } =
        current_course === null
          ? await post_course(request)
          : await put_course(current_course.id, request)

      if (is_destroyed) {
        return null
      }

      current_course = data
      form_data = to_course_form_data(data)
      touched = {}
      return data
    } catch (error) {
      if (is_destroyed) {
        return null
      }
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_errors = get_server_field_errors(error)
      }
      form_error = {
        title: 'Kurz se nepodařilo uložit',
        text: get_course_save_error_message(error),
      }
      return null
    }
  }

  async function handle_submit(event: SubmitEvent) {
    event.preventDefault()
    if (is_busy || !is_dirty) {
      return
    }

    is_submitted = true
    server_errors = {}
    if (Object.keys(save_errors).length > 0) {
      form_error = {
        title: 'Kurz se nepodařilo uložit',
        text: is_published
          ? 'Opravte zvýrazněná pole. Publikovaný kurz jde uložit jen celý, protože se změny hned ukážou na webu.'
          : 'Opravte zvýrazněná pole a uložte znovu.',
      }
      return
    }

    form_error = null
    pending_action = 'save'
    const is_new = current_course === null
    const data = await save_form()

    if (data && is_new) {
      await oncreated?.(data)
    } else if (data) {
      toast.success('Změny byly uloženy.')
    }
    pending_action = null
  }

  // Publishes what the form shows: a new course or unsaved edits are saved first, so stale server
  // content is never published. When the save succeeds and the publish fails, the form stays on the
  // saved draft with its values.
  async function handle_publish() {
    if (is_busy) {
      return
    }

    is_submitted = true
    is_publish_tried = true
    server_errors = {}
    if (Object.keys(validate_course_form(form_data, true)).length > 0) {
      form_error = {
        title: 'Kurz zatím nejde publikovat',
        text: 'Doplňte zvýrazněná pole. Na webu musí mít kurz název, obor, větu do karty, rozsah, anotaci, lektorky a aspoň jeden blok programu.',
      }
      return
    }

    form_error = null
    pending_action = 'publish'
    const is_new = current_course === null
    const needs_save = is_new || is_dirty

    if (needs_save && (await save_form()) === null) {
      pending_action = null
      return
    }

    try {
      const { data } = await publish_course(current_course!.id)
      current_course = data
      // A course created in this form opens for editing once published, also after a retry.
      if (initial_course === null) {
        await oncreated?.(data)
      } else {
        toast.success(`${COURSE_ACTION_DONE.publish}.`)
      }
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_errors = get_server_field_errors(error)
      }
      const saved_note = is_new ? 'Koncept byl uložen. ' : needs_save ? 'Změny byly uloženy. ' : ''
      form_error = {
        title: COURSE_ACTION_ERROR_TITLES.publish,
        text: saved_note + get_course_action_error_message('publish', error),
      }
    }
    pending_action = null
  }

  // Unsaved edits stay in the form after unpublishing; only the status follows the server.
  async function handle_lifecycle_action(action: 'unpublish' | 'delete') {
    if (is_busy || current_course === null) {
      return
    }

    const request = get_course_confirmation(action, current_course.title)
    if (request !== null && !(await confirmation.ask(request))) {
      return
    }
    // The course may have been acted on while the question was open.
    if (is_busy || current_course === null) {
      return
    }

    form_error = null
    pending_action = action

    try {
      if (action === 'delete') {
        await delete_course(current_course.id)
      } else {
        const { data } = await unpublish_course(current_course.id)
        current_course = data
        is_publish_tried = false
        toast.success(`${COURSE_ACTION_DONE.unpublish}.`)
      }
    } catch (error) {
      console.error(error)
      form_error = {
        title: COURSE_ACTION_ERROR_TITLES[action],
        text: get_course_action_error_message(action, error),
      }
      pending_action = null
      return
    }

    // A deleted course has nothing left to act on, so the form stays disabled while it leaves.
    if (action === 'delete') {
      // Shown on the page the form leaves for, as the form itself goes away.
      toast.success(`${COURSE_ACTION_DONE.delete}.`)
      guard?.allow()
      await ondeleted?.()
      return
    }
    pending_action = null
  }
</script>

<form class="grid gap-6" novalidate onsubmit={handle_submit}>
  {#if current_course}
    <Card>
      <dl class="grid gap-x-6 gap-y-3 text-sm leading-5 sm:grid-cols-[auto_1fr]">
        <dt class="font-medium">Stav</dt>
        <dd><ArticleStatusBadge status={current_course.status} /></dd>
        <dt class="font-medium">Adresa na webu</dt>
        <dd class="grid gap-1">
          <code class="font-mono text-xs break-all">/vzdelavani/{current_course.slug}</code>
          <span class="text-admin-canvas-muted">
            {is_published
              ? 'Kurz je na webu. Uložené změny se tam projeví hned.'
              : 'Na webu bude kurz vidět po publikování. Adresu vytváří API z názvu a po prvním publikování se už nemění.'}
          </span>
        </dd>
      </dl>
    </Card>
  {/if}

  <p class="leading-6 text-admin-canvas-muted">
    Koncept stačí uložit s názvem. Pro publikování vyplňte všechna pole karty, anotaci, lektorky a
    aspoň jeden blok programu.
  </p>

  {#if form_error}
    <Alert title={form_error.title} text={form_error.text} />
  {/if}

  <Card element="section" class="grid gap-5" aria-labelledby="course-card-heading">
    <CardTitle id="course-card-heading">Karta kurzu</CardTitle>

    <Input
      id="course-title"
      label="Název"
      required
      autocomplete="off"
      max_length={COURSE_LIMITS.title}
      bind:value={form_data.title}
      disabled={is_busy}
      error={visible_errors.title}
      oninput={() => handle_change('title')}
      onblur={() => touch('title')}
    />

    <Input
      id="course-field"
      label="Obor"
      autocomplete="off"
      hint="Pište běžně, např. Psychologie · práce s agresí. Velká písmena doplní web."
      bind:value={form_data.field}
      disabled={is_busy}
      error={visible_errors.field}
      oninput={() => handle_change('field')}
      onblur={() => touch('field')}
    />

    <Textarea
      id="course-lead"
      label="Jedna věta do karty"
      rows={3}
      max_length={COURSE_LIMITS.lead}
      bind:value={form_data.lead}
      disabled={is_busy}
      error={visible_errors.lead}
      oninput={() => handle_change('lead')}
      onblur={() => touch('lead')}
    />

    <Input
      id="course-hours"
      label="Rozsah"
      autocomplete="off"
      hint="Např. Jednodenní · 8 vyučovacích hodin. Na webu je v kartě a jako první štítek detailu."
      bind:value={form_data.hours}
      disabled={is_busy}
      error={visible_errors.hours}
      oninput={() => handle_change('hours')}
      onblur={() => touch('hours')}
    />
  </Card>

  <Card element="section" class="grid gap-6" aria-labelledby="course-detail-heading">
    <CardTitle id="course-detail-heading">Detail kurzu</CardTitle>

    <Textarea
      id="course-detail-lead"
      label="Anotace"
      rows={6}
      bind:value={form_data.detail_lead}
      disabled={is_busy}
      error={visible_errors.detail_lead}
      oninput={() => handle_change('detail_lead')}
      onblur={() => touch('detail_lead')}
    />

    <RepeatableList
      id="course-meta"
      field="meta"
      label="Štítky"
      hint="Rozsah sem nepište, zobrazí se sám."
      bind:items={form_data.meta}
      max_items={COURSE_LIMITS.meta_items}
      add_label="Přidat štítek"
      errors={visible_errors}
      disabled={is_busy}
      onchange={() => handle_change('meta')}
      onblur={touch}
    />

    <RepeatableList
      id="course-for-whom"
      field="for_whom"
      label="Pro koho je"
      bind:items={form_data.for_whom}
      max_items={COURSE_LIMITS.list_items}
      errors={visible_errors}
      disabled={is_busy}
      onchange={() => handle_change('for_whom')}
      onblur={touch}
    />

    <RepeatableList
      id="course-outcome"
      field="outcome"
      label="Co si odnesete"
      bind:items={form_data.outcome}
      max_items={COURSE_LIMITS.list_items}
      errors={visible_errors}
      disabled={is_busy}
      onchange={() => handle_change('outcome')}
      onblur={touch}
    />

    <Textarea
      id="course-lektor"
      label="Lektorky"
      rows={4}
      bind:value={form_data.lektor}
      disabled={is_busy}
      error={visible_errors.lektor}
      oninput={() => handle_change('lektor')}
      onblur={() => touch('lektor')}
    />
  </Card>

  <Card element="section" class="grid gap-5" aria-labelledby="course-program-heading">
    <CardTitle id="course-program-heading">Obsah kurzu</CardTitle>

    <RepeatableGroup
      id="course-program"
      field="program"
      label="Bloky programu"
      hint="Na webu jsou v sekci Obsah kurzu v tomto pořadí."
      item_name="Blok"
      item_accusative="blok"
      bind:items={form_data.program}
      create_item={create_program_item}
      max_items={COURSE_LIMITS.program_blocks}
      add_label="Přidat blok"
      errors={visible_errors}
      disabled={is_busy}
      onchange={() => handle_change('program')}
    >
      {#snippet fields(block, index)}
        <Input
          id="course-program-{block.key}-no"
          label="Číslo"
          autocomplete="off"
          hint="Např. 01"
          class="max-w-40"
          bind:value={block.no}
          disabled={is_busy}
          error={visible_errors[`program[${index}].no`]}
          oninput={() => handle_change('program')}
          onblur={() => touch(`program[${index}].no`)}
        />
        <Input
          id="course-program-{block.key}-title"
          label="Název bloku"
          autocomplete="off"
          bind:value={block.title}
          disabled={is_busy}
          error={visible_errors[`program[${index}].title`]}
          oninput={() => handle_change('program')}
          onblur={() => touch(`program[${index}].title`)}
        />
        <Textarea
          id="course-program-{block.key}-text"
          label="Text"
          rows={3}
          bind:value={block.text}
          disabled={is_busy}
          error={visible_errors[`program[${index}].text`]}
          oninput={() => handle_change('program')}
          onblur={() => touch(`program[${index}].text`)}
        />
      {/snippet}
    </RepeatableGroup>
  </Card>

  <div class="flex flex-wrap items-center gap-4">
    <Button
      type="submit"
      disabled={!is_dirty || is_busy}
      aria-busy={pending_action === 'save'}
      aria-describedby={is_dirty ? undefined : 'course-save-hint'}
      class="disabled:cursor-not-allowed disabled:opacity-50"
    >
      {#if pending_action === 'save'}
        <Spinner class="size-4" />
      {/if}
      {current_course ? 'Uložit změny' : 'Uložit koncept'}
    </Button>

    {#if is_published}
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
        {COURSE_ACTION_LABELS.unpublish}
      </Button>
    {:else}
      <Button
        variant="secondary"
        disabled={is_busy}
        aria-busy={pending_action === 'publish'}
        aria-describedby="course-publish-hint"
        class="disabled:cursor-not-allowed disabled:opacity-50"
        onclick={handle_publish}
      >
        {#if pending_action === 'publish'}
          <Spinner class="size-4" />
        {/if}
        {COURSE_ACTION_LABELS.publish}
      </Button>
    {/if}

    <p role="status" class="flex items-center gap-2 leading-6 text-admin-canvas-muted">
      {#if pending_action === 'save'}
        Ukládání…
      {:else if pending_action}
        {COURSE_ACTION_PROGRESS[pending_action]}
      {/if}
    </p>

    {#if current_course}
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
        {COURSE_ACTION_LABELS.delete}
      </Button>
    {/if}
  </div>

  <div class="-mt-3 grid gap-1 text-sm leading-5 text-admin-canvas-muted">
    {#if !is_dirty}
      <p id="course-save-hint">
        {current_course ? 'Žádné neuložené změny.' : 'Pro uložení konceptu vyplňte aspoň název.'}
      </p>
    {/if}
    {#if !is_published}
      <p id="course-publish-hint">
        {current_course && !is_dirty
          ? 'Kurz se po publikování hned zobrazí na webu.'
          : 'Publikování nejdřív uloží formulář a pak kurz zobrazí na webu.'}
      </p>
    {/if}
  </div>
</form>

<ConfirmDialog {confirmation} />
<LeaveGuard bind:this={guard} {is_dirty} />
