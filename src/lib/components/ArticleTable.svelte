<script lang="ts">
  import { resolve } from '$app/paths'
  import { RiCheckLine, RiDeleteBinLine, RiEyeOffLine } from 'svelte-remixicon'
  import { ARTICLE_ACTION_LABELS, type ArticleAction } from '$lib/articles/article-actions'
  import type { AdminArticle, ArticleStatus } from '../../types/article'
  import ArticleStatusBadge from './ArticleStatusBadge.svelte'
  import Button from './Button.svelte'
  import Datetime from './Datetime.svelte'
  import EditLink from './EditLink.svelte'
  import type { TableCellContext } from './table-columns'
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
  variant: 'ghost' | 'danger',
  is_card: boolean
)}
  <Button
    {variant}
    size={is_card ? 'icon-touch' : 'icon'}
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

{#snippet title_cell(article: AdminArticle)}
  <a
    href={resolve('/articles/[id]', { id: article.id })}
    class="rounded-md font-medium wrap-anywhere text-admin-canvas-fg underline-offset-4 hover:text-admin-accent hover:underline"
  >
    {article.title}
  </a>
{/snippet}

{#snippet slug_cell(article: AdminArticle)}
  <code class="font-mono text-xs">{article.slug}</code>
{/snippet}

{#snippet status_cell(article: AdminArticle)}
  <ArticleStatusBadge status={article.status} />
{/snippet}

{#snippet date_cell(article: AdminArticle)}
  <Datetime
    datetime={status === 'published' && article.published_at
      ? article.published_at
      : article.updated_at}
  />
{/snippet}

{#snippet actions_cell(article: AdminArticle, { is_card }: TableCellContext)}
  <EditLink
    href={resolve('/articles/[id]', { id: article.id })}
    label={`Upravit článek ${article.title}`}
    is_touch={is_card}
    is_disabled={is_busy}
  />
  {@render action_button(
    article.status === 'published' ? 'unpublish' : 'publish',
    article,
    'ghost',
    is_card
  )}
  {@render action_button('delete', article, 'danger', is_card)}
{/snippet}

<Table
  rows={articles}
  get_key={(article) => article.id}
  columns={[
    { label: 'Název', cell: title_cell, card: 'title', class: 'min-w-60' },
    { label: 'Slug', cell: slug_cell, card: 'hidden', class: 'break-all' },
    { label: 'Stav', cell: status_cell, card: 'status' },
    {
      label: status === 'published' ? 'Zveřejněno' : 'Naposledy upraveno',
      cell: date_cell,
      card: 'field',
      head_class: 'text-nowrap',
    },
    { label: 'Akce', cell: actions_cell, card: 'actions' },
  ]}
  {empty_text}
  aria-labelledby={labelled_by}
/>
