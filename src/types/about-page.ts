import type { TranslationState } from './translation'

// One figure of the "Kdo jsme" page, as `AboutPageStat` in persefona-api. `value` is display text;
// the API stores a space between digits as a non-breaking space (U+00A0).
export type AboutPageStat = {
  value: string
  label: string
}

// The translated label of the figure whose Czech label is `source_label`. The API may still return one
// whose figure was renamed or removed since; it refuses to store it again.
export type AboutPageStatLabel = {
  source_label: string
  label: string
}

// A missing translation has empty texts. Only translated figures are listed.
export type AdminAboutPageTranslation = TranslationState & {
  text_html: string
  stats_labels: AboutPageStatLabel[]
  photo_alt: string
}

// Staff view of the "Kdo jsme" page, as `AdminAboutPage` in persefona-api. Unlike the public shape
// it keeps the stored `stats_year` even without figures and the stored `photo_alt` (possibly empty)
// even without a photo. Without a photo, `photo_url` and `photo_url_large` are null; `photo_url` is
// the variant up to 960 px wide. Timestamps are RFC 3339 in UTC.
export type AdminAboutPage = {
  text_html: string
  stats_year: number | null
  stats: AboutPageStat[]
  photo_url: string | null
  photo_url_large: string | null
  photo_alt: string
  created_at: string
  updated_at: string
  translations: { en: AdminAboutPageTranslation }
}
