import type { AdminArticle, ArticleStatus } from './article'
import type { Staff } from './staff'

type ApiResponse<T> = {
  data: T
}

export type PostLoginRequest = { email: string; password: string }

export type GetSessionResponse = ApiResponse<Staff>

// `domain.Session` in persefona-api: the login, refresh and password change body. The tokens
// themselves only ever arrive as HttpOnly cookies.
export type Session = { staff: Staff; access_expires_in: number; refresh_expires_in: number }

// `ChangeEmailRequest` in persefona-api. The account is always the signed-in one.
export type PatchProfileEmailRequest = { email: string; current_password: string }

export type PatchProfileEmailResponse = ApiResponse<Staff>

// `ChangePasswordRequest` in persefona-api.
export type PatchProfilePasswordRequest = { current_password: string; new_password: string }

export type PatchProfilePasswordResponse = ApiResponse<Session>

export type GetArticlesRequest = { status?: ArticleStatus; limit?: number; offset?: number }

export type GetArticlesResponse = ApiResponse<AdminArticle[]>

export type GetArticleResponse = ApiResponse<AdminArticle>

// `ArticleRequest` in persefona-api. The API generates the slug; there is no slug field. When
// `reading_minutes` is omitted the API computes it from the content; this app never sends it.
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
