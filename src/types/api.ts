import type { AdminArticle, ArticleStatus } from './article'
import type { Staff } from './staff'

type ApiResponse<T> = {
  data: T
}

export type PostLoginRequest = { email: string; password: string }

export type GetSessionResponse = ApiResponse<Staff>

export type GetArticlesRequest = { status?: ArticleStatus; limit?: number; offset?: number }

export type GetArticlesResponse = ApiResponse<AdminArticle[]>

export type GetArticleResponse = ApiResponse<AdminArticle>

// `ArticleRequest` in persefona-api. The API generates the slug; there is no slug field. When
// `reading_minutes` is omitted the API estimates it, but this app always sends the field's value.
// `cover_image_alt` describes the cover, which has its own endpoints; this app always sends the
// field's trimmed value, empty when there is no description.
export type ArticleRequest = {
  title: string
  perex: string
  content_html: string
  reading_minutes?: number
  cover_image_alt?: string
}

export type PostArticleResponse = ApiResponse<AdminArticle>

export type PutArticleResponse = ApiResponse<AdminArticle>

export type PutArticleCoverResponse = ApiResponse<AdminArticle>

export type DeleteArticleCoverResponse = ApiResponse<AdminArticle>
