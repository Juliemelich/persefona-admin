<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { RiArrowLeftLine } from 'svelte-remixicon'
  import ArticleForm from '$lib/components/ArticleForm.svelte'
  import type { AdminArticle } from '../../../types/article'

  // The new article opens for editing in place of this page, so going back does not create another.
  async function open_created(article: AdminArticle) {
    await goto(resolve('/articles/[id]', { id: article.id }), {
      replaceState: true,
      state: {
        saved_message:
          article.status === 'published'
            ? 'Článek byl vytvořen a publikován.'
            : 'Koncept byl vytvořen.',
      },
    })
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
  <header class="grid gap-3">
    <a
      href={resolve('/articles')}
      class="inline-flex w-fit items-center gap-1 rounded-md text-sm leading-5 font-semibold text-admin-canvas-fg hover:text-admin-accent"
    >
      <span aria-hidden="true"><RiArrowLeftLine class="size-4" /></span>
      Zpět na články
    </a>
    <h1 class="text-3xl leading-9.5 font-semibold">Nový článek</h1>
    <p class="leading-6 text-admin-canvas-muted">
      Článek uložte jako koncept, nebo ho rovnou publikujte.
    </p>
  </header>

  <ArticleForm article={null} oncreated={open_created} ondeleted={open_list} />
</div>
