export type CourseStatus = 'draft' | 'published'

// One block of the course program, as `CourseProgramBlock` in persefona-api. `no` is the block
// number as display text ("01").
export type CourseProgramBlock = {
  no: string
  title: string
  text: string
}

// Staff view of a course, as `AdminCourse` in persefona-api. Every array is present and keeps its
// order. `hours` is the whole extent shown on the card and as the first tag of the detail, so
// `meta` holds only the other tags. `field` is in normal case; the website capitalises it.
// Timestamps are RFC 3339 in UTC; `published_at` is null exactly while the course is a draft.
export type AdminCourse = {
  id: string
  author_id: number
  status: CourseStatus
  position: number
  slug: string
  field: string
  title: string
  lead: string
  hours: string
  meta: string[]
  detail_lead: string
  for_whom: string[]
  outcome: string[]
  program: CourseProgramBlock[]
  lektor: string
  published_at: string | null
  first_published_at: string | null
  created_at: string
  updated_at: string
}
