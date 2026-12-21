<script lang="ts">
  import { onMount } from 'svelte'
  import { resolve } from '$app/paths'
  import { RiAddLine, RiCheckLine } from 'svelte-remixicon'
  import {
    delete_article,
    get_all_articles,
    publish_article,
    unpublish_article,
  } from '$lib/api/articles'
  import {
    ARTICLE_ACTION_DONE,
    ARTICLE_ACTION_ERROR_TITLES,
    ARTICLE_ACTION_PROGRESS,
    get_action_confirmation,
    get_action_error_message,
    type ArticleAction,
  } from '$lib/articles/article-actions'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleTable from '$lib/components/ArticleTable.svelte'
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import type { AdminArticle } from '../../types/article'

  const ACTION_REQUESTS: Record<ArticleAction, (id: string) => Promise<unknown>> = {
    publish: publish_article,
    unpublish: unpublish_article,
    delete: delete_article,
  }

  // Aborted when the page goes away, which stops any load still paging.
  const page_abort_controller = new AbortController()

  let drafts = $state<AdminArticle[]>([])
  let published = $state<AdminArticle[]>([])
  let is_loading = $state(true)
  let has_loading_failed = $state(false)

  let pending_action = $state<ArticleAction | null>(null)
  let action_error = $state<{ title: string; text: string } | null>(null)
  let action_message = $state('')

  const confirmation = new Confirmation()

  // Resolves whether both lists were replaced. Both are shown only once every page of both has
  // arrived, never a partial one.
  async function fetch_articles() {
    const load_abort_controller = new AbortController()
    const signal = AbortSignal.any([page_abort_controller.signal, load_abort_controller.signal])

    try {
      const [all_drafts, all_published] = await Promise.all([
        get_all_articles('draft', signal),
        get_all_articles('published', signal),
      ])
      drafts = all_drafts
      published = all_published
      return true
    } catch (error) {
      if (!page_abort_controller.signal.aborted) {
        console.error(error)
        // Stops the other status from paging on after this one has failed.
        load_abort_controller.abort()
      }
      return false
    }
  }

  // Every successful action reloads both lists, so rows and counts show the server's state rather
  // than a local guess.
  async function handle_action(action: ArticleAction, article: AdminArticle) {
    if (pending_action !== null) {
      return
    }

    const request = get_action_confirmation(action, article.title)
    if (request !== null && !(await confirmation.ask(request))) {
      return
    }
    // Another action may have started while the question was open.
    if (pending_action !== null) {
      return
    }

    action_error = null
    action_message = ''
    pending_action = action

    try {
      await ACTION_REQUESTS[action](article.id)
    } catch (error) {
      console.error(error)
      action_error = {
        title: ARTICLE_ACTION_ERROR_TITLES[action],
        text: get_action_error_message(action, error),
      }
      pending_action = null
      return
    }

    if (await fetch_articles()) {
      action_message = `${ARTICLE_ACTION_DONE[action]}.`
    } else {
      action_error = {
        title: 'Seznam není aktuální',
        text: `${ARTICLE_ACTION_DONE[action]}, ale seznam článků se nepodařilo obnovit. Obnovte stránku.`,
      }
    }
    pending_action = null
  }

  onMount(() => {
    fetch_articles().then((is_loaded) => {
      if (page_abort_controller.signal.aborted) {
        return
      }
      has_loading_failed = !is_loaded
      is_loading = false
    })

    return () => {
      page_abort_controller.abort()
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
    {#if action_error}
      <Alert title={action_error.title} text={action_error.text} />
    {/if}

    {#if pending_action}
      <p role="status" class="flex items-center gap-3 text-admin-canvas-muted">
        <Spinner class="size-5" />
        {ARTICLE_ACTION_PROGRESS[pending_action]}
      </p>
    {:else if action_message}
      <p role="status" class="flex items-center gap-2 leading-6 text-admin-canvas-muted">
        <span class="text-admin-status-published-fg" aria-hidden="true">
          <RiCheckLine class="size-5" />
        </span>
        {action_message}
      </p>
    {/if}

    <section class="grid gap-3" aria-labelledby="drafts-heading">
      <h2 id="drafts-heading" class="text-xl leading-7.5 font-semibold">
        Koncepty <span class="font-normal text-admin-canvas-muted">({drafts.length})</span>
      </h2>
      <ArticleTable
        articles={drafts}
        status="draft"
        empty_text="Žádné koncepty."
        is_busy={pending_action !== null}
        onaction={handle_action}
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
        is_busy={pending_action !== null}
        onaction={handle_action}
        aria-labelledby="published-heading"
      />
    </section>
  {/if}
</div>

<ConfirmDialog {confirmation} />
