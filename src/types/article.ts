export type ArticleStatus = 'draft' | 'published'

export const ARTICLE_STATUS_LABELS: Record<ArticleStatus, string> = {
  draft: 'Koncept',
  published: 'Publikováno',
}

// Staff view of an article with its Czech translation, as `AdminArticle` in persefona-api.
// Timestamps are RFC 3339 in UTC; `published_at` is null exactly while the article is a draft.
export type AdminArticle = {
  id: string
  author_id: number
  status: ArticleStatus
  language: string
  slug: string
  title: string
  perex: string
  content_html: string
  reading_minutes: number
  is_machine_translated: boolean
  cover_image_url: string | null
  cover_image_alt: string | null
  published_at: string | null
  created_at: string
  updated_at: string
}
