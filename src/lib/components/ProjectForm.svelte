<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { resolve } from '$app/paths'
  import { get_funders } from '$lib/api/funders'
  import { delete_project, patch_project, post_project } from '$lib/api/projects'
  import {
    MAX_PROJECT_DATE,
    MIN_PROJECT_DATE,
    PROJECT_LIMITS,
    format_years,
    get_project_delete_confirmation,
    get_project_error_message,
    get_project_field_errors,
    is_project_form_dirty,
    to_project_form_data,
    to_project_request,
    validate_project_form,
    type ProjectFormData,
    type ProjectFormErrors,
  } from '$lib/support/project-form'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiValidationError } from '$lib/errors'
  import { INCOMPLETE_DATE_MESSAGE, INCOMPLETE_OPTIONAL_DATE_MESSAGE } from '$lib/incomplete-input'
  import { toast } from '$lib/toast.svelte'
  import type { AdminFunder, AdminProject } from '../../types/support'
  import Alert from './Alert.svelte'
  import Button from './Button.svelte'
  import Card from './Card.svelte'
  import CardTitle from './CardTitle.svelte'
  import ConfirmDialog from './ConfirmDialog.svelte'
  import Input from './Input.svelte'
  import LeaveGuard from './LeaveGuard.svelte'
  import Label from './Label.svelte'
  import Spinner from './Spinner.svelte'
  import Textarea from './Textarea.svelte'

  let {
    project,
    oncreated,
    ondeleted,
  }: {
    // Null for a new project. Read once; render the form inside a {#key} to switch projects.
    project: AdminProject | null
    oncreated?: (project: AdminProject) => void | Promise<void>
    ondeleted?: () => void | Promise<void>
  } = $props()

  const FIELD_ORDER: (keyof ProjectFormData)[] = [
    'title',
    'perex',
    'funder_id',
    'starts_on',
    'ends_on',
  ]
  const FIELD_IDS: Record<keyof ProjectFormData, string> = {
    title: 'project-title',
    perex: 'project-perex',
    funder_id: 'project-funder',
    starts_on: 'project-starts-on',
    ends_on: 'project-ends-on',
  }

  const initial_project = untrack(() => project)

  let current_project = $state(initial_project)
  let form_data = $state<ProjectFormData>(to_project_form_data(initial_project))
  let touched = $state<Record<string, boolean>>({})
  let is_submitted = $state(false)
  let server_errors = $state<ProjectFormErrors>({})
  let pending = $state<'save' | 'delete' | null>(null)
  let form_error = $state<{ title: string; text: string } | null>(null)

  let funders = $state<AdminFunder[]>([])
  let funders_state = $state<'loading' | 'ok' | 'error'>('loading')

  const confirmation = new Confirmation()
  let guard = $state<LeaveGuard | null>(null)

  let is_busy = $derived(pending !== null)
  // A half-typed date, which the form data hold as an empty one.
  let is_start_incomplete = $state(false)
  let is_end_incomplete = $state(false)
  let is_dirty = $derived(
    is_project_form_dirty(form_data, current_project) || is_start_incomplete || is_end_incomplete
  )
  let years_note = $derived.by(() => {
    const years = current_project?.years ?? []
    if (years.length === 0) {
      return 'Projekt zatím není v žádném roce, takže na webu není vidět.'
    }
    const label = years.length === 1 ? 'Rok' : 'Roky'
    return `${label} ${format_years(years)}. Na webu je vidět v těch, které jsou publikované.`
  })
  let client_errors = $derived<ProjectFormErrors>({
    ...validate_project_form(form_data),
    ...(is_start_incomplete ? { starts_on: INCOMPLETE_DATE_MESSAGE } : {}),
    ...(is_end_incomplete ? { ends_on: INCOMPLETE_OPTIONAL_DATE_MESSAGE } : {}),
  })
  let visible_errors = $derived.by(() => {
    const errors: ProjectFormErrors = {}
    for (const [name, message] of Object.entries(client_errors)) {
      if (is_submitted || touched[name]) {
        errors[name as keyof ProjectFormErrors] = message
      }
    }
    return { ...errors, ...server_errors }
  })
  // The stored funder stays selectable even when the list could not be loaded or no longer has it.
  let funder_options = $derived.by(() => {
    const options = funders.map(({ id, name }) => ({ id, name }))
    const saved = current_project
    if (
      saved?.funder_id &&
      saved.funder_name &&
      !options.some(({ id }) => id === saved.funder_id)
    ) {
      options.unshift({ id: saved.funder_id, name: saved.funder_name })
    }
    return options
  })
  let funder_message_id = $derived(
    visible_errors.funder_id ? 'project-funder-error' : 'project-funder-hint'
  )

  onMount(() => {
    const abort_controller = new AbortController()
    get_funders(abort_controller.signal).then(
      ({ data }) => {
        funders = data
        funders_state = 'ok'
      },
      (error) => {
        if (abort_controller.signal.aborted) {
          return
        }
        console.error(error)
        funders_state = 'error'
      }
    )
    return () => abort_controller.abort()
  })

  function touch(name: keyof ProjectFormData) {
    touched[name] = true
  }

  function clear_server_error(name: keyof ProjectFormData) {
    server_errors = { ...server_errors, [name]: undefined }
  }

  function focus_first_error(errors: ProjectFormErrors) {
    const field = FIELD_ORDER.find((name) => errors[name])
    if (field) {
      document.getElementById(FIELD_IDS[field])?.focus()
    }
  }

  async function handle_submit(event: SubmitEvent) {
    event.preventDefault()
    if (is_busy || (current_project !== null && !is_dirty)) {
      return
    }
    is_submitted = true
    server_errors = {}
    if (Object.keys(client_errors).length > 0) {
      focus_first_error(client_errors)
      return
    }

    form_error = null
    pending = 'save'
    try {
      const request = to_project_request(form_data)
      const { data } =
        current_project === null
          ? await post_project(request)
          : await patch_project(current_project.id, request)
      if (current_project === null) {
        guard?.allow()
        await oncreated?.(data)
        return
      }
      current_project = data
      form_data = to_project_form_data(data)
      touched = {}
      is_submitted = false
      toast.success(
        data.years.length > 0
          ? 'Projekt byl uložen. V publikovaných letech je změna na webu vidět hned.'
          : 'Projekt byl uložen.'
      )
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_errors = get_project_field_errors(error)
        focus_first_error(server_errors)
      }
      form_error = {
        title:
          current_project === null
            ? 'Projekt se nepodařilo vytvořit'
            : 'Projekt se nepodařilo uložit',
        text:
          error instanceof ApiValidationError
            ? 'Opravte označená pole a uložte znovu.'
            : get_project_error_message(error),
      }
    }
    pending = null
  }

  async function handle_delete() {
    if (is_busy || current_project === null) {
      return
    }
    if (!(await confirmation.ask(get_project_delete_confirmation(current_project))) || is_busy) {
      return
    }
    form_error = null
    pending = 'delete'
    try {
      await delete_project(current_project.id)
    } catch (error) {
      console.error(error)
      form_error = {
        title: 'Projekt se nepodařilo smazat',
        text: get_project_error_message(error),
      }
      pending = null
      return
    }
    toast.success('Projekt byl smazán.')
    guard?.allow()
    await ondeleted?.()
  }
</script>

<form class="grid gap-6" novalidate onsubmit={handle_submit}>
  <Card element="section" class="grid gap-5" aria-labelledby="project-heading">
    <CardTitle id="project-heading">Projekt</CardTitle>

    <Input
      id="project-title"
      label="Název"
      required
      autocomplete="off"
      hint="Na webu je nadpisem karty projektu."
      max_length={PROJECT_LIMITS.title}
      bind:value={form_data.title}
      disabled={is_busy}
      error={visible_errors.title}
      oninput={() => clear_server_error('title')}
      onblur={() => touch('title')}
    />

    <Textarea
      id="project-perex"
      label="Popis"
      required
      rows={5}
      hint="Krátce, co projekt dělá a pro koho. Prostý text, na webu je pod názvem."
      max_length={PROJECT_LIMITS.perex}
      bind:value={form_data.perex}
      disabled={is_busy}
      error={visible_errors.perex}
      oninput={() => clear_server_error('perex')}
      onblur={() => touch('perex')}
    />

    <div class="grid gap-1.5">
      <Label for="project-funder">Poskytovatel</Label>
      <select
        id="project-funder"
        bind:value={form_data.funder_id}
        disabled={is_busy}
        aria-invalid={visible_errors.funder_id ? 'true' : undefined}
        aria-describedby={funder_message_id}
        class={[
          'block w-full max-w-md rounded-lg border bg-admin-surface py-2.5 ps-3.5 pe-10 leading-6 text-admin-canvas-fg shadow-xs focus:ring-0 disabled:cursor-not-allowed disabled:opacity-50',
          visible_errors.funder_id
            ? 'border-admin-error-border focus:border-admin-error-border'
            : 'border-admin-control-border focus:border-admin-control-border',
        ]}
        onchange={() => {
          clear_server_error('funder_id')
          touch('funder_id')
        }}
      >
        <option value="">Bez poskytovatele</option>
        {#each funder_options as option (option.id)}
          <option value={option.id}>{option.name}</option>
        {/each}
      </select>
      {#if visible_errors.funder_id}
        <p id="project-funder-error" class="text-sm leading-5 text-admin-error">
          {visible_errors.funder_id}
        </p>
      {:else}
        <p id="project-funder-hint" class="text-sm leading-5 text-admin-canvas-muted">
          {#if funders_state === 'error'}
            Seznam poskytovatelů se nepodařilo načíst. Obnovte stránku.
          {:else}
            Web ukáže jeho jméno a logo vedle projektu. Chybí v seznamu?
          {/if}
          <a
            href={resolve('/funders')}
            class="font-semibold text-admin-accent underline-offset-2 hover:underline"
          >
            Spravovat poskytovatele
          </a>
        </p>
      {/if}
    </div>

    <div class="grid gap-5 sm:grid-cols-2">
      <Input
        id="project-starts-on"
        label="Začátek"
        type="date"
        required
        min={MIN_PROJECT_DATE}
        max={MAX_PROJECT_DATE}
        bind:value={form_data.starts_on}
        bind:is_incomplete={is_start_incomplete}
        disabled={is_busy}
        error={visible_errors.starts_on}
        oninput={() => clear_server_error('starts_on')}
        onblur={() => touch('starts_on')}
      />
      <Input
        id="project-ends-on"
        label="Konec (nepovinné)"
        type="date"
        min={form_data.starts_on || MIN_PROJECT_DATE}
        max={MAX_PROJECT_DATE}
        hint="Prázdný konec znamená, že konec zatím není známý. Web pak napíše „od“ a datum začátku."
        bind:value={form_data.ends_on}
        bind:is_incomplete={is_end_incomplete}
        disabled={is_busy}
        error={visible_errors.ends_on}
        oninput={() => clear_server_error('ends_on')}
        onblur={() => touch('ends_on')}
      />
    </div>
  </Card>

  {#if current_project}
    <Card element="section" class="grid gap-3" aria-labelledby="project-years-heading">
      <CardTitle id="project-years-heading">Zařazení do let</CardTitle>
      <p class="leading-6">
        {years_note}
      </p>
      <p class="text-sm leading-5 text-admin-canvas-muted">
        Do roku se projekt přidává na stránce
        <a
          href={resolve('/support-years')}
          class="font-semibold text-admin-accent underline-offset-2 hover:underline">Roky podpory</a
        >.
      </p>
    </Card>
  {/if}

  {#if form_error}
    <Alert title={form_error.title} text={form_error.text} />
  {/if}

  <div class="flex flex-wrap items-center gap-4">
    <Button
      type="submit"
      disabled={is_busy || (current_project !== null && !is_dirty)}
      aria-busy={pending === 'save'}
      aria-describedby={current_project !== null && !is_dirty ? 'project-save-hint' : undefined}
      class="disabled:cursor-not-allowed disabled:opacity-50"
    >
      {#if pending === 'save'}
        <Spinner class="size-4" />
      {/if}
      {current_project === null ? 'Vytvořit projekt' : 'Uložit'}
    </Button>

    {#if current_project}
      <Button
        variant="danger"
        disabled={is_busy}
        aria-busy={pending === 'delete'}
        class="disabled:cursor-not-allowed disabled:opacity-50"
        onclick={handle_delete}
      >
        {#if pending === 'delete'}
          <Spinner class="size-4" />
        {/if}
        Smazat projekt
      </Button>
    {/if}

    <p role="status" class="leading-6 text-admin-canvas-muted">
      {#if pending === 'save'}Ukládání…{:else if pending === 'delete'}Mazání…{/if}
    </p>
  </div>
  {#if current_project !== null && !is_dirty}
    <p id="project-save-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
      Žádné neuložené změny.
    </p>
  {/if}
</form>

<ConfirmDialog {confirmation} />
<LeaveGuard bind:this={guard} {is_dirty} />
