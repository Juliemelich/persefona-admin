<script lang="ts">
  import MediaForm from '$lib/components/MediaForm.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import type { AdminMediaItem } from '../../../types/media'

  // Set once the first step is stored, so saving again after a failed publication continues with the
  // same item.
  let item = $state.raw<AdminMediaItem | null>(null)
</script>

<svelte:head>
  <title>Nový mediální výstup | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Nový mediální výstup"
    description="Odkaz na rozhovor, reportáž nebo článek, který o Persefoně vyšel jinde."
    back={{ href: '/media', label: 'Zpět na mediální výstupy' }}
  />

  <MediaForm {item} onitem={(saved) => (item = saved)} />
</div>
