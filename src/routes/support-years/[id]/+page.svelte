<script lang="ts">
  import { tick } from 'svelte'
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { RiAddLine } from 'svelte-remixicon'
  import { get_projects } from '$lib/api/projects'
  import {
    delete_support_year,
    get_support_year,
    patch_support_year,
    publish_support_year,
    put_support_year_projects,
    unpublish_support_year,
  } from '$lib/api/support-years'
  import {
    MIN_SUPPORT_YEAR,
    format_period,
    get_max_support_year,
  } from '$lib/support/support-messages'
  import {
    HIDDEN_YEAR_WARNING,
    NO_PROJECTS_HINT,
    SUPPORT_YEAR_ACTION_DONE,
    SUPPORT_YEAR_ACTION_ERROR_TITLES,
    SUPPORT_YEAR_ACTION_LABELS,
    SUPPORT_YEAR_LIMITS,
    get_remove_project_confirmation,
    get_support_year_action_error_message,
    get_support_year_confirmation,
    get_support_year_error_message,
    get_support_year_field_errors,
    is_hidden_on_web,
    is_support_year_form_dirty,
    to_support_year_form_data,
    validate_support_year_form,
    type SupportYearAction,
    type SupportYearFormData,
    type SupportYearFormErrors,
  } from '$lib/support/support-year-form'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleStatusBadge from '$lib/components/ArticleStatusBadge.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte'
  import Input from '$lib/components/Input.svelte'
  import LeaveGuard from '$lib/components/LeaveGuard.svelte'
  import Label from '$lib/components/Label.svelte'
  import OrderList from '$lib/components/OrderList.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import Textarea from '$lib/components/Textarea.svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiError, ApiValidationError } from '$lib/errors'
  import { toast } from '$lib/toast.svelte'
  import type {
    AdminProject,
    AdminSupportYear,
    AdminSupportYearProject,
  } from '../../../types/support'
  import type { PageProps } from './$types'

  let { params }: PageProps = $props()

  const MAX_YEAR = get_max_support_year()
  const ACTION_REQUESTS: Record<
    SupportYearAction,
    (id: string) => Promise<{ data: AdminSupportYear } | void>
  > = {
    publish: publish_support_year,
    unpublish: unpublish_support_year,
    delete: delete_support_year,
  }

  let year = $state<AdminSupportYear | null>(null)
  let is_loading = $state(true)
  let loading_error = $state('')

  let form_data = $state<SupportYearFormData>(to_support_year_form_data(null))
  let touched = $state<Record<string, boolean>>({})
  let is_submitted = $state(false)
  let server_errors = $state<SupportYearFormErrors>({})
  let form_error = $state<{ title: string; text: string } | null>(null)

  // The projects of the year as the list shows them; the saved ones are `year.projects`.
  let items = $state<AdminSupportYearProject[]>([])
  let all_projects = $state<AdminProject[]>([])
  let projects_state = $state<'loading' | 'ok' | 'error'>('loading')
  let selected_project_id = $state('')
  let list_announcement = $state('')
  let list_errors = $state<string[]>([])
  let list_error = $state<{ title: string; text: string } | null>(null)

  let pending = $state<'save' | 'projects' | SupportYearAction | null>(null)
  let action_error = $state<{ title: string; text: string } | null>(null)
  let publish_button = $state<HTMLButtonElement | null>(null)
  let unpublish_button = $state<HTMLButtonElement | null>(null)
  let add_select = $state<HTMLSelectElement | null>(null)

  const confirmation = new Confirmation()
  let guard = $state<LeaveGuard | null>(null)

  let is_busy = $derived(pending !== null)
  let is_dirty = $derived(is_support_year_form_dirty(form_data, year))
  let is_list_dirty = $derived(
    year !== null &&
      (items.length !== year.projects.length ||
        items.some((item, index) => item.id !== year?.projects[index].id))
  )
  let is_full = $derived(items.length >= SUPPORT_YEAR_LIMITS.projects)
  let available_projects = $derived(
    all_projects.filter(({ id }) => !items.some((item) => item.id === id))
  )
  let client_errors = $derived(validate_support_year_form(form_data, MAX_YEAR))
  let visible_errors = $derived.by(() => {
    const errors: SupportYearFormErrors = {}
    for (const [name, message] of Object.entries(client_errors)) {
      if (is_submitted || touched[name]) {
        errors[name as keyof SupportYearFormErrors] = message
      }
    }
    return { ...errors, ...server_errors }
  })
  let publish_block = $derived.by(() => {
    if (year === null || year.status === 'published') {
      return ''
    }
    if (is_list_dirty) {
      return 'Zveřejnit půjde, až uložíte změny projektů.'
    }
    return year.projects.length === 0 ? NO_PROJECTS_HINT : ''
  })

  function take_year(data: AdminSupportYear) {
    year = data
    items = data.projects.map((project) => ({ ...project }))
  }

  async function fetch_year(id: string, abort_controller: AbortController) {
    year = null
    is_loading = true
    loading_error = ''
    try {
      const { data } = await get_support_year(id, abort_controller.signal)
      take_year(data)
      form_data = to_support_year_form_data(data)
    } catch (error) {
      if (abort_controller.signal.aborted) {
        return
      }
      console.error(error)
      // 400 is an id that is not a number, which cannot be a year either.
      loading_error =
        error instanceof ApiError && (error.status === 404 || error.status === 400)
          ? 'Rok nebyl nalezen. Mohl být smazán, nebo je odkaz chybný.'
          : 'Rok se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce.'
    }
    is_loading = false
  }

  async function fetch_projects(abort_controller: AbortController) {
    try {
      const { data } = await get_projects(abort_controller.signal)
      all_projects = data
      projects_state = 'ok'
    } catch (error) {
      if (abort_controller.signal.aborted) {
        return
      }
      console.error(error)
      projects_state = 'error'
    }
  }

  $effect(() => {
    const abort_controller = new AbortController()
    fetch_year(params.id, abort_controller)
    fetch_projects(abort_controller)
    return () => abort_controller.abort()
  })

  async function save_year(event: SubmitEvent) {
    event.preventDefault()
    if (is_busy || !is_dirty || year === null) {
      return
    }
    is_submitted = true
    server_errors = {}
    if (Object.keys(client_errors).length > 0 || form_data.year === null) {
      document
        .getElementById(client_errors.year ? 'support-year-year' : 'support-year-intro')
        ?.focus()
      return
    }

    form_error = null
    pending = 'save'
    try {
      const { data } = await patch_support_year(year.id, {
        year: form_data.year,
        intro: form_data.intro.trim(),
      })
      // Only the saved copy follows the server: unsaved changes of the list stay.
      year = data
      form_data = to_support_year_form_data(data)
      touched = {}
      is_submitted = false
      toast.success(
        data.status === 'published'
          ? 'Rok byl uložen. Na webu je změna vidět hned.'
          : 'Rok byl uložen.'
      )
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_errors = get_support_year_field_errors(error, MAX_YEAR)
      }
      form_error = {
        title: 'Rok se nepodařilo uložit',
        text:
          error instanceof ApiValidationError
            ? 'Opravte označená pole a uložte znovu.'
            : get_support_year_error_message(error),
      }
    }
    pending = null
  }

  async function add_project() {
    const project = all_projects.find(({ id }) => id === selected_project_id)
    if (is_busy || is_full || !project) {
      return
    }
    items = [
      ...items,
      {
        id: project.id,
        title: project.title,
        starts_on: project.starts_on,
        ends_on: project.ends_on,
        funder_name: project.funder_name,
      },
    ]
    selected_project_id = ''
    list_errors = []
    list_announcement = `Projekt ${project.title} je přidaný na ${items.length}. místo. Změnu uložte tlačítkem Uložit projekty.`
    // Focus stays on the picker, ready for the next project.
    await tick()
    add_select?.focus()
  }

  async function remove_project(item: AdminSupportYearProject) {
    if (is_busy || year === null) {
      return
    }
    const is_last_on_web = year.status === 'published' && items.length === 1
    if (
      !(await confirmation.ask(
        get_remove_project_confirmation(item.title, year.year, is_last_on_web)
      ))
    ) {
      return
    }
    const index = items.findIndex(({ id }) => id === item.id)
    if (index === -1 || is_busy) {
      return
    }
    items = items.filter(({ id }) => id !== item.id)
    list_errors = []
    list_announcement = `Projekt ${item.title} je odebraný. Změnu uložte tlačítkem Uložit projekty.`
    await tick()
    // Focus moves to the neighbouring row, or to the picker when the list is empty.
    const next = items[Math.min(index, items.length - 1)]
    const target = next ? document.getElementById(`support-year-remove-${next.id}`) : add_select
    target?.focus()
  }

  async function save_projects() {
    if (is_busy || !is_list_dirty || year === null) {
      return
    }
    list_error = null
    list_errors = []
    pending = 'projects'
    const sent = items
    try {
      const { data } = await put_support_year_projects(year.id, {
        project_ids: sent.map(({ id }) => id),
      })
      take_year(data)
      toast.success(
        data.status === 'published'
          ? data.projects.length === 0
            ? 'Projekty byly uloženy. Rok teď nemá žádný projekt, takže na webu není vidět.'
            : 'Projekty byly uloženy. Na webu je změna vidět hned.'
          : 'Projekty byly uloženy.'
      )
      // The list may also have changed projects' years.
      const abort_controller = new AbortController()
      fetch_projects(abort_controller)
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        // `project_ids[3]` points at a row; name the project rather than the position.
        const errors = get_support_year_field_errors(error, MAX_YEAR)
        list_errors = Object.entries(errors).map(([field, message]) => {
          const index = Number(/\[(\d+)\]$/.exec(field)?.[1])
          const title = Number.isInteger(index) ? sent[index]?.title : undefined
          return title ? `${title}: ${message}` : message
        })
      }
      list_error = {
        title: 'Projekty se nepodařilo uložit',
        text:
          error instanceof ApiValidationError
            ? list_errors.join(' ')
            : get_support_year_error_message(error),
      }
    }
    pending = null
  }

  async function handle_action(action: SupportYearAction) {
    if (is_busy || year === null) {
      return
    }
    const request = get_support_year_confirmation(action, year.year)
    if (request !== null && !(await confirmation.ask(request))) {
      return
    }
    if (is_busy || year === null) {
      return
    }

    action_error = null
    pending = action
    let result: { data: AdminSupportYear } | void
    try {
      result = await ACTION_REQUESTS[action](year.id)
    } catch (error) {
      console.error(error)
      action_error = {
        title: SUPPORT_YEAR_ACTION_ERROR_TITLES[action],
        text: get_support_year_action_error_message(action, error, year.projects),
      }
      pending = null
      return
    }

    toast.success(`${SUPPORT_YEAR_ACTION_DONE[action]}.`)
    if (action === 'delete' || !result) {
      guard?.allow()
      await goto(resolve('/support-years'))
      return
    }
    // The list may hold unsaved changes; only the saved copy follows the server.
    year = result.data
    pending = null
    await tick()
    ;(action === 'publish' ? unpublish_button : publish_button)?.focus()
  }
</script>

<svelte:head>
  <title>{year ? `Rok podpory ${year.year}` : 'Upravit rok podpory'} | Persefona administrace</title
  >
</svelte:head>

<div class="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title={year ? `Rok podpory ${year.year}` : 'Upravit rok podpory'}
    back={{ href: '/support-years', label: 'Zpět na roky podpory' }}
  />

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání roku…</p>
      <Skeleton type="card" class="h-64" />
      <Skeleton type="card" class="h-96" />
      <Skeleton type="card" class="h-40" />
    </div>
  {:else if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if year}
    {#if is_hidden_on_web(year)}
      <Alert variant="warning" title={HIDDEN_YEAR_WARNING.title} text={HIDDEN_YEAR_WARNING.text} />
    {/if}

    <form class="contents" novalidate onsubmit={save_year}>
      <Card element="section" class="grid gap-5" aria-labelledby="support-year-heading">
        <CardTitle id="support-year-heading">Rok</CardTitle>

        <Input
          id="support-year-year"
          label="Rok"
          type="number"
          inputmode="numeric"
          min={MIN_SUPPORT_YEAR}
          max={MAX_YEAR}
          step="1"
          required
          class="max-w-md"
          hint="Na webu je popiskem záložky."
          bind:value={form_data.year}
          disabled={is_busy}
          error={visible_errors.year}
          oninput={() => (server_errors = { ...server_errors, year: undefined })}
          onblur={() => (touched.year = true)}
        />

        <Textarea
          id="support-year-intro"
          label="Úvod (nepovinné)"
          rows={4}
          hint="Prostý text nad projekty roku. Může zůstat prázdný."
          max_length={SUPPORT_YEAR_LIMITS.intro}
          bind:value={form_data.intro}
          disabled={is_busy}
          error={visible_errors.intro}
          oninput={() => (server_errors = { ...server_errors, intro: undefined })}
          onblur={() => (touched.intro = true)}
        />

        {#if form_error}
          <Alert title={form_error.title} text={form_error.text} />
        {/if}

        <div class="flex flex-wrap items-center gap-4">
          <Button
            type="submit"
            disabled={!is_dirty || is_busy}
            aria-busy={pending === 'save'}
            aria-describedby={is_dirty ? undefined : 'support-year-save-hint'}
            class="disabled:cursor-not-allowed disabled:opacity-50"
          >
            {#if pending === 'save'}
              <Spinner class="size-4" />
            {/if}
            Uložit
          </Button>
          <p role="status" class="leading-6 text-admin-canvas-muted">
            {#if pending === 'save'}Ukládání…{/if}
          </p>
        </div>
        {#if !is_dirty}
          <p id="support-year-save-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
            Žádné neuložené změny.
          </p>
        {/if}
      </Card>
    </form>

    <Card element="section" class="grid gap-5" aria-labelledby="support-year-projects-heading">
      <CardTitle id="support-year-projects-heading">Projekty v roce</CardTitle>

      <p class="leading-6 text-admin-canvas-muted">
        V tomto pořadí je web ukáže pod záložkou roku. Přidání, odebrání i nové pořadí se uloží až
        tlačítkem Uložit projekty. Jeden projekt může být ve více letech.
      </p>

      {#if items.length > 0}
        <OrderList
          id="support-year-order"
          bind:items
          item_noun="Projekt"
          disabled={is_busy}
          aria-labelledby="support-year-projects-heading"
        >
          {#snippet details(item)}
            <span class="text-sm leading-5 wrap-anywhere text-admin-canvas-muted">
              {item.funder_name ?? 'Bez poskytovatele'} · {format_period(
                item.starts_on,
                item.ends_on
              )}
            </span>
            <Button
              id="support-year-remove-{item.id}"
              variant="secondary"
              size="sm"
              disabled={is_busy}
              class="w-fit disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Odebrat z roku: {item.title}"
              onclick={() => remove_project(item)}
            >
              Odebrat z roku
            </Button>
          {/snippet}
        </OrderList>
      {:else}
        <p class="leading-6">Rok zatím nemá žádný projekt.</p>
      {/if}

      <p role="status" class="sr-only">{list_announcement}</p>

      <div class="grid gap-1.5">
        <Label for="support-year-add">Přidat projekt</Label>
        <div class="flex flex-wrap items-center gap-3">
          <select
            id="support-year-add"
            bind:this={add_select}
            bind:value={selected_project_id}
            disabled={is_busy || is_full || projects_state !== 'ok'}
            aria-describedby="support-year-add-hint"
            class="block w-full max-w-md min-w-0 rounded-lg border border-admin-control-border bg-admin-surface py-2.5 ps-3.5 pe-10 leading-6 text-admin-canvas-fg shadow-xs focus:border-admin-control-border focus:ring-0 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="">Vyberte projekt</option>
            {#each available_projects as project (project.id)}
              <option value={project.id}>
                {project.title} ({format_period(project.starts_on, project.ends_on)})
              </option>
            {/each}
          </select>
          <Button
            variant="secondary"
            disabled={is_busy || is_full || selected_project_id === ''}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={add_project}
          >
            <span aria-hidden="true"><RiAddLine class="size-5" /></span>
            Přidat
          </Button>
        </div>
        <p id="support-year-add-hint" class="text-sm leading-5 text-admin-canvas-muted">
          {#if projects_state === 'error'}
            Seznam projektů se nepodařilo načíst. Obnovte stránku.
          {:else if is_full}
            Rok může mít nejvýše {SUPPORT_YEAR_LIMITS.projects} projektů.
          {:else if projects_state === 'ok' && available_projects.length === 0}
            Všechny projekty už v roce jsou.
          {:else}
            Nabízí projekty, které v roce ještě nejsou.
          {/if}
          Projekt v seznamu chybí?
          <a
            href={resolve('/projects/new')}
            class="font-semibold text-admin-accent underline-offset-2 hover:underline"
          >
            Založit nový projekt
          </a>
        </p>
      </div>

      {#if list_error}
        <Alert title={list_error.title} text={list_error.text} />
      {/if}

      <div class="flex flex-wrap items-center gap-4">
        <Button
          disabled={!is_list_dirty || is_busy}
          aria-busy={pending === 'projects'}
          aria-describedby={is_list_dirty ? undefined : 'support-year-projects-hint'}
          class="disabled:cursor-not-allowed disabled:opacity-50"
          onclick={save_projects}
        >
          {#if pending === 'projects'}
            <Spinner class="size-4" />
          {/if}
          Uložit projekty
        </Button>
        <p role="status" class="leading-6 text-admin-canvas-muted">
          {#if pending === 'projects'}Ukládání projektů…{/if}
        </p>
      </div>
      {#if !is_list_dirty}
        <p id="support-year-projects-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
          Žádné neuložené změny projektů.
        </p>
      {:else if year.status === 'published' && items.length === 0}
        <p class="-mt-3 text-sm leading-5 font-semibold">
          Po uložení rok nebude mít žádný projekt a na webu nebude vidět.
        </p>
      {/if}
    </Card>

    <Card element="section" class="grid gap-5" aria-labelledby="support-year-publish-heading">
      <CardTitle id="support-year-publish-heading">Zveřejnění</CardTitle>

      <div class="flex flex-wrap items-center gap-3">
        <ArticleStatusBadge status={year.status} />
        <p class="leading-6 text-admin-canvas-muted">
          {#if year.status === 'draft'}
            Koncept. Na webu není vidět.
          {:else if year.projects.length === 0}
            Zveřejněný, ale bez projektů, takže na webu není vidět.
          {:else}
            Rok je na webu jako záložka v sekci Podporují nás.
          {/if}
        </p>
      </div>

      {#if action_error}
        <Alert title={action_error.title} text={action_error.text} />
      {/if}

      <div class="flex flex-wrap items-center gap-4">
        {#if year.status === 'published'}
          <Button
            bind:element={unpublish_button}
            variant="secondary"
            disabled={is_busy}
            aria-busy={pending === 'unpublish'}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={() => handle_action('unpublish')}
          >
            {#if pending === 'unpublish'}
              <Spinner class="size-4" />
            {/if}
            {SUPPORT_YEAR_ACTION_LABELS.unpublish}
          </Button>
        {:else}
          <Button
            bind:element={publish_button}
            disabled={is_busy || publish_block !== ''}
            aria-busy={pending === 'publish'}
            aria-describedby={publish_block ? 'support-year-publish-block' : undefined}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={() => handle_action('publish')}
          >
            {#if pending === 'publish'}
              <Spinner class="size-4" />
            {/if}
            {SUPPORT_YEAR_ACTION_LABELS.publish}
          </Button>
        {/if}

        <Button
          variant="danger"
          disabled={is_busy}
          aria-busy={pending === 'delete'}
          class="disabled:cursor-not-allowed disabled:opacity-50"
          onclick={() => handle_action('delete')}
        >
          {#if pending === 'delete'}
            <Spinner class="size-4" />
          {/if}
          {SUPPORT_YEAR_ACTION_LABELS.delete}
        </Button>

        {#if publish_block}
          <p id="support-year-publish-block" class="leading-6 text-admin-canvas-muted">
            {publish_block}
          </p>
        {/if}
      </div>
    </Card>
  {/if}
</div>

<ConfirmDialog {confirmation} />
<LeaveGuard bind:this={guard} is_dirty={is_dirty || is_list_dirty} />
