// Text pages, the shared library of PDF documents and the placements, as `internal/domain/pages.go`
// in persefona-api. Timestamps are RFC 3339 in UTC; `published_at` is null exactly while the record
// is a draft.

export type PublishStatus = 'draft' | 'published'

// Places of the website whose links staff choose; `help_violence` and `help_anger` are the two tabs
// of „Jak pomáháme“.
export type PlacementName = 'legal' | 'help_violence' | 'help_anger' | 'education'

// Pages the website refers to by name. Their address never changes and they cannot be deleted.
export type SystemPageKey = 'privacy' | 'recognise_violence'

export type DocumentLanguage = 'cs' | 'en'

export type AdminPageMinimal = {
  id: string
  system_key: SystemPageKey | null
  slug: string
  title: string
  lead: string
  status: PublishStatus
  // „Platí od“, `YYYY-MM-DD`.
  effective_on: string | null
  placements: PlacementName[]
  published_at: string | null
  created_at: string
  updated_at: string
}

export type AdminPageDocument = {
  id: string
  title: string
  language: DocumentLanguage
  status: PublishStatus
}

export type AdminPage = AdminPageMinimal & {
  content_html: string
  // Attachments in the order of the website.
  documents: AdminPageDocument[]
}

export type DocumentUsage = {
  pages: { id: string; title: string; status: PublishStatus }[]
  placements: PlacementName[]
}

// `file_url` is the public address and answers only while the document is published; staff open the
// file through `get_document_file_url`, which works for drafts too.
export type AdminDocument = {
  id: string
  title: string
  language: DocumentLanguage
  status: PublishStatus
  file_url: string | null
  file_size_bytes: number | null
  used_in: DocumentUsage
  published_at: string | null
  created_at: string
  updated_at: string
}

export type PlacementItemKind = 'page' | 'document'

export type AdminPlacementItem = {
  kind: PlacementItemKind
  id: string
  title: string
  status: PublishStatus
}

export type AdminPlacement = { placement: PlacementName; items: AdminPlacementItem[] }
