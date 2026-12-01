<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { page } from '$app/state'
  import { RiArrowLeftLine } from 'svelte-remixicon'
  import { get_article } from '$lib/api/articles'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleForm from '$lib/components/ArticleForm.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import { ApiError } from '$lib/errors'
  import type { AdminArticle } from '../../../types/article'
  import type { PageProps } from './$types'

  let { params }: PageProps = $props()

  let article = $state<AdminArticle | null>(null)
  let is_loading = $state(true)
  let loading_error = $state('')

  async function fetch_article(id: string, abort_controller: AbortController) {
    article = null
    is_loading = true
    loading_error = ''

    try {
      const { data } = await get_article(id, abort_controller.signal)
      article = data
    } catch (error) {
      if (abort_controller.signal.aborted) {
        return
      }

      console.error(error)
      // 400 is an id that is not a number, which cannot be an article either.
      loading_error =
        error instanceof ApiError && (error.status === 404 || error.status === 400)
          ? 'Článek nebyl nalezen. Mohl být smazán, nebo je odkaz chybný.'
          : 'Článek se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce.'
    }

    is_loading = false
  }

  // The list page loads both lists afresh when it opens, so the deleted article is gone from it.
  async function open_list() {
    await goto(resolve('/articles'))
  }

  $effect(() => {
    const abort_controller = new AbortController()
    fetch_article(params.id, abort_controller)

    return () => {
      abort_controller.abort()
    }
  })
</script>

<svelte:head>
  <title>{article ? article.title : 'Upravit článek'} | Persefona administrace</title>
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
    <h1 class="text-3xl leading-9.5 font-semibold">Upravit článek</h1>
  </header>

  {#if is_loading}
    <p role="status" class="flex items-center gap-3 text-admin-canvas-muted">
      <Spinner class="size-5" />
      Načítání článku…
    </p>
  {:else if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if article}
    {#key article.id}
      <ArticleForm {article} saved_message={page.state.saved_message} ondeleted={open_list} />
    {/key}
  {/if}
</div>
