<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import DocumentForm from '$lib/components/DocumentForm.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
</script>

<svelte:head>
  <title>Nový dokument | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Nový dokument"
    back={{ href: '/documents', label: 'Zpět na stránky a dokumenty' }}
  />

  <!-- The saved document opens in place of this page, so going back does not offer an empty form. -->
  <DocumentForm
    document={null}
    onsaved={({ id }) => goto(resolve('/documents/files/[id]', { id }), { replaceState: true })}
  />
</div>
