// State of a stored translation, as `translation.Status` in persefona-api. Whether the Czech
// original has changed since the last save comes separately, as `is_outdated`.
export type TranslationStatus = 'missing' | 'draft' | 'published'

// What every translation of the admin API carries, whatever its fields are. The times are null while
// the translation is missing.
export type TranslationState = {
  status: TranslationStatus
  is_outdated: boolean
  published_at: string | null
  created_at: string | null
  updated_at: string | null
}
