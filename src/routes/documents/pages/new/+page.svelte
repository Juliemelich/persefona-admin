<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import PageForm from '$lib/components/PageForm.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
</script>

<svelte:head>
  <title>Nová stránka | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Nová stránka"
    back={{ href: '/documents', label: 'Zpět na stránky a dokumenty' }}
  />

  <!-- The saved page opens in place of this one, so going back does not offer an empty form. -->
  <PageForm
    page={null}
    onsaved={({ id }) => goto(resolve('/documents/pages/[id]', { id }), { replaceState: true })}
  />
</div>
