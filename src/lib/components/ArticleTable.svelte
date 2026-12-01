<script lang="ts">
  import { resolve } from '$app/paths'
  import { ARTICLE_ACTION_LABELS, type ArticleAction } from '$lib/articles/article-actions'
  import type { AdminArticle, ArticleStatus } from '../../types/article'
  import ArticleStatusBadge from './ArticleStatusBadge.svelte'
  import Button from './Button.svelte'
  import Datetime from './Datetime.svelte'
  import Table from './Table.svelte'

  let {
    articles,
    status,
    empty_text,
    is_busy = false,
    onaction,
    'aria-labelledby': labelled_by,
  }: {
    articles: AdminArticle[]
    status: ArticleStatus
    empty_text: string
    // Disables every action while one is running.
    is_busy?: boolean
    onaction: (action: ArticleAction, article: AdminArticle) => void
    'aria-labelledby'?: string
  } = $props()
</script>

{#snippet action_button(
  action: ArticleAction,
  article: AdminArticle,
  variant: 'secondary' | 'danger'
)}
  <Button
    {variant}
    disabled={is_busy}
    class="disabled:cursor-not-allowed disabled:opacity-50"
    onclick={() => onaction(action, article)}
  >
    {ARTICLE_ACTION_LABELS[action]} <span class="sr-only">článek {article.title}</span>
  </Button>
{/snippet}

<Table aria-labelledby={labelled_by}>
  {#snippet head()}
    <th scope="col">Název</th>
    <th scope="col">Slug</th>
    <th scope="col">Stav</th>
    <th scope="col" class="text-nowrap">
      {status === 'published' ? 'Publikováno' : 'Naposledy upraveno'}
    </th>
    <th scope="col">Akce</th>
  {/snippet}

  {#each articles as article (article.id)}
    <tr>
      <td class="min-w-60">
        <a
          href={resolve('/articles/[id]', { id: article.id })}
          class="rounded-md font-medium text-admin-canvas-fg underline-offset-4 hover:text-admin-accent hover:underline"
        >
          {article.title}
        </a>
      </td>
      <td class="break-all">
        <code class="font-mono text-xs">{article.slug}</code>
      </td>
      <td><ArticleStatusBadge status={article.status} /></td>
      <td>
        <Datetime
          datetime={status === 'published' && article.published_at
            ? article.published_at
            : article.updated_at}
        />
      </td>
      <td>
        <div class="flex flex-wrap gap-2">
          {@render action_button(
            article.status === 'published' ? 'unpublish' : 'publish',
            article,
            'secondary'
          )}
          {@render action_button('delete', article, 'danger')}
        </div>
      </td>
    </tr>
  {:else}
    <tr>
      <td colspan={5} class="text-center">{empty_text}</td>
    </tr>
  {/each}
</Table>
