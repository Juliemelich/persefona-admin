import type { PublishStatus } from './page'

// A link to an interview, a report or an article in other media, as `internal/domain/media.go` in
// persefona-api. Timestamps are RFC 3339 in UTC; `published_at` is null exactly while it is a draft.
export type AdminMediaItem = {
  id: string
  status: PublishStatus
  outlet: string
  title: string
  // `YYYY-MM-DD`, the day the medium published it.
  date: string
  kind: string
  url: string
  published_at: string | null
  created_at: string
  updated_at: string
}
