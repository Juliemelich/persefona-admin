<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import PageForm from '$lib/components/PageForm.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import { toast } from '$lib/toast.svelte'
  import type { AdminPage } from '../../../types/page'

  // The new page opens for editing in place of this one, so going back does not create another.
  async function open_created(page: AdminPage) {
    toast.success('Koncept stránky byl vytvořen.')
    await goto(resolve('/pages/[id]', { id: page.id }), { replaceState: true })
  }
</script>

<svelte:head>
  <title>Nová stránka | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Nová stránka"
    description="Stránka se uloží jako koncept. Přílohy a publikování přijdou potom."
    back={{ href: '/pages', label: 'Zpět na stránky' }}
  />

  <PageForm page={null} onsaved={open_created} />
</div>
