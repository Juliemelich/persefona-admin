<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { get_article } from '$lib/api/articles'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleForm from '$lib/components/ArticleForm.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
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
  <PageHeader title="Upravit článek" back={{ href: '/articles', label: 'Zpět na články' }} />

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání článku…</p>
      <Skeleton type="card" class="h-28" />
      <Skeleton type="input" label="Název" />
      <Skeleton type="card" class="h-24" />
      <Skeleton type="card" class="h-72" />
    </div>
  {:else if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if article}
    {#key article.id}
      <ArticleForm {article} ondeleted={open_list} />
    {/key}
  {/if}
</div>
