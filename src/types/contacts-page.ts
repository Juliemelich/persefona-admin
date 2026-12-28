import type { TranslationState } from './translation'

// One interval for visits in person, as `OfficeHours` in persefona-api. Days run from Monday (1) to
// Sunday (7), times are `HH:MM`. A lunch break is two intervals of the same day.
export type OfficeHours = {
  day: number
  opens_at: string
  closes_at: string
}

// A missing translation has empty texts. The office hours are shared by both languages.
export type AdminContactsPageTranslation = TranslationState & {
  office_note: string
  directions_html: string
  outreach_html: string
}

// Staff view of the editable parts of the contacts page, as `AdminContactsPage` in persefona-api.
// `office_hours` come ordered by day and time. Phone numbers, e-mails, the address and the donation
// account live in the website code. Timestamps are RFC 3339 in UTC.
export type AdminContactsPage = {
  office_hours: OfficeHours[]
  office_note: string
  directions_html: string
  outreach_html: string
  created_at: string
  updated_at: string
  translations: { en: AdminContactsPageTranslation }
}
