import type { AdminArticle, ArticleStatus } from '../../types/article'
import type {
  ArticleRequest,
  DeleteArticleCoverResponse,
  GetArticleResponse,
  GetArticlesRequest,
  GetArticlesResponse,
  PostArticleResponse,
  PutArticleCoverResponse,
  PutArticleResponse,
} from '../../types/api'
import { api_fetch, api_upload, type UploadOptions } from './fetch'

// The largest page the API serves. It reports no total, so a shorter page is the only sign of the
// last one.
export const ARTICLES_PAGE_LIMIT = 100

export function get_articles(request: GetArticlesRequest = {}, abort_signal?: AbortSignal) {
  const params = new URLSearchParams()
  if (request.status) {
    params.set('status', request.status)
  }
  if (request.limit !== undefined) {
    params.set('limit', String(request.limit))
  }
  if (request.offset !== undefined) {
    params.set('offset', String(request.offset))
  }

  const query = params.size > 0 ? `?${params}` : ''
  return api_fetch<GetArticlesResponse>(`/v1/admin/articles${query}`, {
    method: 'GET',
    signal: abort_signal,
  })
}

export function get_article(id: string, abort_signal?: AbortSignal) {
  return api_fetch<GetArticleResponse>(`/v1/admin/articles/${encodeURIComponent(id)}`, {
    method: 'GET',
    signal: abort_signal,
  })
}

export function post_article(request: ArticleRequest) {
  return api_fetch<PostArticleResponse>('/v1/admin/articles', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function put_article(id: string, request: ArticleRequest) {
  return api_fetch<PutArticleResponse>(`/v1/admin/articles/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(request),
  })
}

type ArticleTransitionResponse = { data: AdminArticle }

export function publish_article(id: string) {
  return api_fetch<ArticleTransitionResponse>(
    `/v1/admin/articles/${encodeURIComponent(id)}/publish`,
    { method: 'POST' }
  )
}

export function unpublish_article(id: string) {
  return api_fetch<ArticleTransitionResponse>(
    `/v1/admin/articles/${encodeURIComponent(id)}/unpublish`,
    { method: 'POST' }
  )
}

// The API answers 204 with no body, which api_fetch resolves as undefined.
export function delete_article(id: string) {
  return api_fetch<void>(`/v1/admin/articles/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

// Replaces the cover with `file`, sent as the multipart field the API reads. The returned
// `cover_image_url` points to the processed detail variant. Progress and abort work as described on
// `UploadOptions`.
export function put_article_cover(id: string, file: File, options?: UploadOptions) {
  const body = new FormData()
  body.append('file', file)

  return api_upload<PutArticleCoverResponse>(
    `/v1/admin/articles/${encodeURIComponent(id)}/cover`,
    'PUT',
    body,
    options
  )
}

export function delete_article_cover(id: string) {
  return api_fetch<DeleteArticleCoverResponse>(
    `/v1/admin/articles/${encodeURIComponent(id)}/cover`,
    { method: 'DELETE' }
  )
}

// Walks every page of one status. A failed page rejects the whole call, so a caller never gets a
// list that silently stops short. An article that moves between pages while they are read (for
// example after someone else publishes one) is kept once.
export async function get_all_articles(status: ArticleStatus, abort_signal?: AbortSignal) {
  const articles = new Map<string, AdminArticle>()

  for (let offset = 0; ; offset += ARTICLES_PAGE_LIMIT) {
    const { data } = await get_articles(
      { status, limit: ARTICLES_PAGE_LIMIT, offset },
      abort_signal
    )

    const known_count = articles.size
    for (const article of data) {
      if (!articles.has(article.id)) {
        articles.set(article.id, article)
      }
    }

    if (data.length < ARTICLES_PAGE_LIMIT) {
      return [...articles.values()]
    }

    // A full page with nothing new means the API is not advancing through the offset; stop rather
    // than request the same page forever.
    if (articles.size === known_count) {
      throw new Error(`Article pagination for status "${status}" did not advance at ${offset}.`)
    }
  }
}
