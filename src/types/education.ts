import type { PublishStatus } from './page'

// The editable parts of „Vzdělávání“ and the feedbacks of course participants, as
// `internal/domain/education.go` in persefona-api. Timestamps are RFC 3339 in UTC; `published_at` is
// null exactly while the record is a draft.

export type EducationStep = { title: string; text: string }

export type AdminEducationPage = {
  status: PublishStatus
  steps: EducationStep[]
  photo_url: string | null
  photo_url_large: string | null
  // '' without a photo.
  photo_alt: string
  published_at: string | null
  created_at: string
  updated_at: string
}

export type ConsentForm = 'paper' | 'email' | 'online_form'

export type AdminCourseFeedback = {
  id: string
  status: PublishStatus
  // False also for a published feedback that does not fit the number the website shows.
  is_on_website: boolean
  position: number
  quote: string
  signature: string
  course: string
  // `YYYY-MM-DD`.
  consent_given_on: string | null
  consent_form: ConsentForm | null
  consent_confirmed: boolean
  published_at: string | null
  created_at: string
  updated_at: string
}
