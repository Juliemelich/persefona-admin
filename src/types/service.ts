import type { PublishStatus } from './page'
import type { TranslationState } from './translation'

// Services of „Jak pomáháme“, as `internal/domain/service.go` in persefona-api. Timestamps are
// RFC 3339 in UTC; `published_at` is null exactly while the service is a draft.

// The tab of the website a service belongs to.
export type ServiceGroup = 'violence' | 'anger'

export type ServiceTexts = {
  title: string
  eyebrow: string
  description: string
  tags: string[]
  detail_html: string
}

export type AdminService = ServiceTexts & {
  id: string
  author_id: number
  status: PublishStatus
  position: number
  group: ServiceGroup
  published_at: string | null
  created_at: string
  updated_at: string
  translations: { en: TranslationState & ServiceTexts }
}
