import type { AdminArticle, ArticleStatus } from './article'
import type { Staff } from './staff'

type ApiResponse<T> = {
  data: T
}

export type PostLoginRequest = { email: string; password: string }

export type GetSessionResponse = ApiResponse<Staff>

export type GetArticlesRequest = { status?: ArticleStatus; limit?: number; offset?: number }

export type GetArticlesResponse = ApiResponse<AdminArticle[]>
