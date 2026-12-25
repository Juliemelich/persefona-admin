// Projects and support years for „Podporují nás“ on the website's Kdo jsme page, as persefona-api
// returns them to staff (`domain.AdminFunder`, `AdminProject`, `AdminSupportYear`). Ids are strings,
// dates are `YYYY-MM-DD`, timestamps RFC 3339 in UTC.

// The institution behind a project. `logo_url` is a transparent PNG served by the API; `logo_alt`
// is set only when the logo says more than the name. `project_count` counts projects that are not
// deleted: a funder with projects cannot be deleted.
export type AdminFunder = {
  id: string
  name: string
  logo_url: string | null
  logo_alt: string | null
  project_count: number
  created_at: string
  updated_at: string
}

// A project has no status of its own: it is on the website while a published year lists it.
// `ends_on` null means no known end; `years` are the years it is listed in, oldest first.
export type AdminProject = {
  id: string
  title: string
  perex: string
  starts_on: string
  ends_on: string | null
  funder_id: string | null
  funder_name: string | null
  years: number[]
  created_at: string
  updated_at: string
}

export type SupportYearStatus = 'draft' | 'published'

export type AdminSupportYearProject = {
  id: string
  title: string
  starts_on: string
  ends_on: string | null
  funder_name: string | null
}

// The year is what gets published. `projects` are in the website's order. A published year
// without projects is left out of the website.
export type AdminSupportYear = {
  id: string
  year: number
  intro: string
  status: SupportYearStatus
  published_at: string | null
  projects: AdminSupportYearProject[]
  created_at: string
  updated_at: string
}
