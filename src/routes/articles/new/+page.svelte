<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import ArticleForm from '$lib/components/ArticleForm.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import { toast } from '$lib/toast.svelte'
  import type { AdminArticle } from '../../../types/article'

  // The new article opens for editing in place of this page, so going back does not create another.
  async function open_created(article: AdminArticle) {
    toast.success(
      article.status === 'published' ? 'Článek byl vytvořen a publikován.' : 'Koncept byl vytvořen.'
    )
    await goto(resolve('/articles/[id]', { id: article.id }), { replaceState: true })
  }

  // Reachable once a draft created here failed to publish and the form edits it in place.
  async function open_list() {
    await goto(resolve('/articles'))
  }
</script>

<svelte:head>
  <title>Nový článek | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Nový článek"
    description="Článek uložte jako koncept, nebo ho rovnou publikujte."
    back={{ href: '/articles', label: 'Zpět na články' }}
  />

  <ArticleForm article={null} oncreated={open_created} ondeleted={open_list} />
</div>
