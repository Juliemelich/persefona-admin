<script lang="ts">
  import { resolve } from '$app/paths'
  import { RiCheckLine, RiDeleteBinLine, RiEditBoxLine, RiEyeOffLine } from 'svelte-remixicon'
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
    size="sm"
    disabled={is_busy}
    class="justify-center disabled:cursor-not-allowed disabled:opacity-50"
    title={ARTICLE_ACTION_LABELS[action]}
    aria-label={`${ARTICLE_ACTION_LABELS[action]} článek ${article.title}`}
    onclick={() => onaction(action, article)}
  >
    {#if action === 'delete'}
      <RiDeleteBinLine class="size-5" aria-hidden="true" />
    {:else if action === 'unpublish'}
      <RiEyeOffLine class="size-5" aria-hidden="true" />
    {:else}
      <RiCheckLine class="size-5" aria-hidden="true" />
    {/if}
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
    <th scope="col" class="w-44 text-end">Akce</th>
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
      <td class="w-44 text-end">
        <div class="flex flex-nowrap items-center justify-end gap-1">
          <a
            href={is_busy ? undefined : resolve('/articles/[id]', { id: article.id })}
            aria-disabled={is_busy}
            role={is_busy ? 'link' : undefined}
            tabindex={is_busy ? -1 : undefined}
            class={[
              'relative inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 py-2.5 leading-5 font-semibold transition-colors',
              'border-transparent bg-transparent text-admin-canvas-fg hover:bg-admin-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-accent',
              is_busy && 'cursor-not-allowed opacity-50',
            ]}
            title="Upravit"
            aria-label={`Upravit článek ${article.title}`}
          >
            <RiEditBoxLine class="size-5" aria-hidden="true" />
          </a>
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
