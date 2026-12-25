<script lang="ts">
  import { onMount } from 'svelte'
  import { resolve } from '$app/paths'
  import { RiAddLine, RiDeleteBinLine, RiEditBoxLine } from 'svelte-remixicon'
  import { delete_project, get_projects } from '$lib/api/projects'
  import {
    format_years,
    get_project_delete_confirmation,
    get_project_error_message,
  } from '$lib/support/project-form'
  import { format_period } from '$lib/support/support-messages'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import Table from '$lib/components/Table.svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { toast } from '$lib/toast.svelte'
  import type { AdminProject } from '../../types/support'

  const page_abort_controller = new AbortController()

  let projects = $state<AdminProject[]>([])
  let is_loading = $state(true)
  let has_loading_failed = $state(false)
  let is_deleting = $state(false)
  let action_error = $state<{ title: string; text: string } | null>(null)

  const confirmation = new Confirmation()

  async function fetch_projects() {
    try {
      const { data } = await get_projects(page_abort_controller.signal)
      projects = data
      return true
    } catch (error) {
      if (!page_abort_controller.signal.aborted) {
        console.error(error)
      }
      return false
    }
  }

  async function handle_delete(project: AdminProject) {
    if (is_deleting) {
      return
    }
    if (!(await confirmation.ask(get_project_delete_confirmation(project))) || is_deleting) {
      return
    }
    action_error = null
    is_deleting = true
    try {
      await delete_project(project.id)
    } catch (error) {
      console.error(error)
      action_error = {
        title: 'Projekt se nepodařilo smazat',
        text: get_project_error_message(error),
      }
      is_deleting = false
      return
    }
    if (await fetch_projects()) {
      toast.success('Projekt byl smazán.')
    } else {
      action_error = {
        title: 'Seznam není aktuální',
        text: 'Projekt byl smazán, ale seznam se nepodařilo obnovit. Obnovte stránku.',
      }
    }
    is_deleting = false
  }

  onMount(() => {
    fetch_projects().then((is_loaded) => {
      if (page_abort_controller.signal.aborted) {
        return
      }
      has_loading_failed = !is_loaded
      is_loading = false
    })
    return () => page_abort_controller.abort()
  })
</script>

<svelte:head>
  <title>Projekty | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-7xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Projekty"
    description="Projekty, které financují poskytovatelé. Na webu jsou vidět v publikovaných rocích podpory, do kterých je přidáte."
  >
    {#snippet actions()}
      <a
        href={resolve('/projects/new')}
        class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-btn bg-admin-btn px-4 py-2.5 leading-5 font-semibold text-admin-btn-fg shadow-xs transition-colors hover:border-admin-btn-hover hover:bg-admin-btn-hover hover:text-admin-btn-hover-fg"
      >
        <span aria-hidden="true"><RiAddLine class="size-5" /></span>
        Přidat projekt
      </a>
    {/snippet}
  </PageHeader>

  {#if is_loading}
    <div class="grid gap-3">
      <p role="status" class="sr-only">Načítání projektů…</p>
      <Skeleton class="h-7 w-40" />
      <Skeleton type="card" class="h-64" />
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Projekty se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    {#if action_error}
      <Alert title={action_error.title} text={action_error.text} />
    {/if}

    {#if is_deleting}
      <p role="status" class="flex items-center gap-3 text-admin-canvas-muted">
        <Spinner class="size-5" />
        Mazání…
      </p>
    {/if}

    <section class="grid gap-3" aria-labelledby="projects-heading">
      <h2 id="projects-heading" class="text-xl leading-7.5 font-semibold">
        Všechny projekty
        <span class="font-normal text-admin-canvas-muted">({projects.length})</span>
      </h2>
      <Table aria-labelledby="projects-heading">
        {#snippet head()}
          <th scope="col">Název</th>
          <th scope="col">Poskytovatel</th>
          <th scope="col">Období</th>
          <th scope="col">Roky</th>
          <th scope="col" class="w-1 text-end!">Akce</th>
        {/snippet}

        {#each projects as project (project.id)}
          <tr>
            <td class="min-w-56">
              <a
                href={resolve('/projects/[id]', { id: project.id })}
                class="rounded-md font-medium wrap-anywhere text-admin-canvas-fg underline-offset-4 hover:text-admin-accent hover:underline"
              >
                {project.title}
              </a>
            </td>
            <td class="min-w-40 wrap-anywhere">
              {#if project.funder_name}
                {project.funder_name}
              {:else}
                <span class="text-admin-canvas-muted">Bez poskytovatele</span>
              {/if}
            </td>
            <td class="text-nowrap">{format_period(project.starts_on, project.ends_on)}</td>
            <td class="min-w-28">
              {#if project.years.length > 0}
                {format_years(project.years)}
              {:else}
                <span class="text-admin-canvas-muted">V žádném roce</span>
              {/if}
            </td>
            <td class="text-end">
              <div class="flex flex-nowrap items-center justify-end gap-1">
                <a
                  href={resolve('/projects/[id]', { id: project.id })}
                  class="relative inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent bg-transparent text-admin-canvas-fg transition-colors hover:bg-admin-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-accent"
                  title="Upravit"
                  aria-label="Upravit projekt {project.title}"
                >
                  <RiEditBoxLine class="size-5" aria-hidden="true" />
                </a>
                <Button
                  variant="danger"
                  size="icon"
                  disabled={is_deleting}
                  class="justify-center disabled:cursor-not-allowed disabled:opacity-50"
                  title="Smazat"
                  aria-label="Smazat projekt {project.title}"
                  onclick={() => handle_delete(project)}
                >
                  <RiDeleteBinLine class="size-5" aria-hidden="true" />
                </Button>
              </div>
            </td>
          </tr>
        {:else}
          <tr>
            <td colspan={5} class="text-center">Zatím tu není žádný projekt.</td>
          </tr>
        {/each}
      </Table>
    </section>
  {/if}
</div>

<ConfirmDialog {confirmation} />
