<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { get_project } from '$lib/api/projects'
  import Alert from '$lib/components/Alert.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import ProjectForm from '$lib/components/ProjectForm.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import { ApiError } from '$lib/errors'
  import type { AdminProject } from '../../../types/support'
  import type { PageProps } from './$types'

  let { params }: PageProps = $props()

  let project = $state<AdminProject | null>(null)
  let is_loading = $state(true)
  let loading_error = $state('')

  async function fetch_project(id: string, abort_controller: AbortController) {
    project = null
    is_loading = true
    loading_error = ''
    try {
      const { data } = await get_project(id, abort_controller.signal)
      project = data
    } catch (error) {
      if (abort_controller.signal.aborted) {
        return
      }
      console.error(error)
      // 400 is an id that is not a number, which cannot be a project either.
      loading_error =
        error instanceof ApiError && (error.status === 404 || error.status === 400)
          ? 'Projekt nebyl nalezen. Mohl být smazán, nebo je odkaz chybný.'
          : 'Projekt se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce.'
    }
    is_loading = false
  }

  $effect(() => {
    const abort_controller = new AbortController()
    fetch_project(params.id, abort_controller)
    return () => abort_controller.abort()
  })

  async function open_list() {
    await goto(resolve('/projects'))
  }
</script>

<svelte:head>
  <title>{project ? project.title : 'Upravit projekt'} | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title={project ? project.title : 'Upravit projekt'}
    back={{ href: '/projects', label: 'Zpět na projekty' }}
  />

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání projektu…</p>
      <Skeleton type="card" class="h-96" />
      <Skeleton type="card" class="h-32" />
    </div>
  {:else if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if project}
    {#key project.id}
      <ProjectForm {project} ondeleted={open_list} />
    {/key}
  {/if}
</div>
