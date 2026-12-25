<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import ProjectForm from '$lib/components/ProjectForm.svelte'
  import { toast } from '$lib/toast.svelte'
  import type { AdminProject } from '../../../types/support'

  // The new project opens for editing in place of this page, so going back does not create another.
  async function open_created(project: AdminProject) {
    toast.success('Projekt byl vytvořen. Do roku ho přidáte na stránce Roky podpory.')
    await goto(resolve('/projects/[id]', { id: project.id }), { replaceState: true })
  }
</script>

<svelte:head>
  <title>Nový projekt | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Nový projekt"
    description="Projekt se na webu ukáže, až ho přidáte do publikovaného roku podpory."
    back={{ href: '/projects', label: 'Zpět na projekty' }}
  />

  <ProjectForm project={null} oncreated={open_created} />
</div>
