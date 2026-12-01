<script lang="ts">
  import { onMount } from 'svelte'
  import { resolve } from '$app/paths'
  import { RiAddLine } from 'svelte-remixicon'
  import { get_all_articles } from '$lib/api/articles'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleTable from '$lib/components/ArticleTable.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import type { AdminArticle } from '../../types/article'

  let drafts = $state<AdminArticle[]>([])
  let published = $state<AdminArticle[]>([])
  let is_loading = $state(true)
  let has_loading_failed = $state(false)

  async function fetch_articles(abort_controller: AbortController) {
    try {
      // Both lists are shown only once every page of both has arrived, never a partial one.
      const [all_drafts, all_published] = await Promise.all([
        get_all_articles('draft', abort_controller.signal),
        get_all_articles('published', abort_controller.signal),
      ])
      drafts = all_drafts
      published = all_published
    } catch (error) {
      if (abort_controller.signal.aborted) {
        return
      }

      console.error(error)
      has_loading_failed = true
      // Stops the other status from paging on after this one has failed.
      abort_controller.abort()
    }

    is_loading = false
  }

  onMount(() => {
    const abort_controller = new AbortController()
    fetch_articles(abort_controller)

    return () => {
      abort_controller.abort()
    }
  })
</script>

<svelte:head>
  <title>Články | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-7xl gap-8 px-4 py-8 md:px-8">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="grid gap-1">
      <h1 class="text-3xl leading-9.5 font-semibold">Články</h1>
      <p class="leading-6 text-admin-canvas-muted">Koncepty a publikované články webu Persefona.</p>
    </div>
    <a
      href={resolve('/articles/new')}
      class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-btn bg-admin-btn px-4 py-2.5 leading-5 font-semibold text-admin-btn-fg shadow-xs transition-colors hover:border-admin-btn-hover hover:bg-admin-btn-hover hover:text-admin-btn-hover-fg"
    >
      <span aria-hidden="true"><RiAddLine class="size-5" /></span>
      Nový článek
    </a>
  </header>

  {#if is_loading}
    <p role="status" class="flex items-center gap-3 text-admin-canvas-muted">
      <Spinner class="size-5" />
      Načítání článků…
    </p>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Články se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    <section class="grid gap-3" aria-labelledby="drafts-heading">
      <h2 id="drafts-heading" class="text-xl leading-7.5 font-semibold">
        Koncepty <span class="font-normal text-admin-canvas-muted">({drafts.length})</span>
      </h2>
      <ArticleTable
        articles={drafts}
        status="draft"
        empty_text="Žádné koncepty."
        aria-labelledby="drafts-heading"
      />
    </section>

    <section class="grid gap-3" aria-labelledby="published-heading">
      <h2 id="published-heading" class="text-xl leading-7.5 font-semibold">
        Publikované <span class="font-normal text-admin-canvas-muted">({published.length})</span>
      </h2>
      <ArticleTable
        articles={published}
        status="published"
        empty_text="Žádné publikované články."
        aria-labelledby="published-heading"
      />
    </section>
  {/if}
</div>
