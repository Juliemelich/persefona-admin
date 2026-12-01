<script lang="ts">
  import { resolve } from '$app/paths'
  import type { AdminArticle, ArticleStatus } from '../../types/article'
  import ArticleStatusBadge from './ArticleStatusBadge.svelte'
  import Datetime from './Datetime.svelte'
  import Table from './Table.svelte'

  let {
    articles,
    status,
    empty_text,
    'aria-labelledby': labelled_by,
  }: {
    articles: AdminArticle[]
    status: ArticleStatus
    empty_text: string
    'aria-labelledby'?: string
  } = $props()
</script>

<Table aria-labelledby={labelled_by}>
  {#snippet head()}
    <th scope="col">Název</th>
    <th scope="col">Slug</th>
    <th scope="col">Stav</th>
    <th scope="col" class="text-nowrap">
      {status === 'published' ? 'Publikováno' : 'Naposledy upraveno'}
    </th>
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
    </tr>
  {:else}
    <tr>
      <td colspan={4} class="text-center">{empty_text}</td>
    </tr>
  {/each}
</Table>
