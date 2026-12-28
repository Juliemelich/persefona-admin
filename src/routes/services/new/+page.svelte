<script lang="ts">
  import PageHeader from '$lib/components/PageHeader.svelte'
  import ServiceEditor from '$lib/components/ServiceEditor.svelte'
  import type { AdminService } from '../../../types/service'

  // Set once the first step is stored, so saving again after a failed publication continues with the
  // same service.
  let service = $state<AdminService | null>(null)
</script>

<svelte:head>
  <title>Nová služba | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Nová služba"
    description="Zařadí se na konec zvolené záložky. Anglický překlad půjde přidat po prvním uložení."
    back={{ href: '/services', label: 'Zpět na služby' }}
  />

  <ServiceEditor {service} onservice={(saved) => (service = saved)} />
</div>
