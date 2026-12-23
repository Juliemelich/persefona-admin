export type AnnualReportStatus = 'draft' | 'published'

// Staff view of an annual report, as `AdminAnnualReport` in persefona-api. `title` is built by the
// API („Výroční zpráva 2024“). Without a file, `file_url` and `file_size_bytes` are null.
// `file_url` is the public address and answers only while the report is published; staff open the
// file through `get_annual_report_file_url`, which works for drafts too. Timestamps are RFC 3339 in
// UTC; `published_at` is null exactly while the report is a draft.
export type AdminAnnualReport = {
  id: string
  year: number
  title: string
  status: AnnualReportStatus
  file_url: string | null
  file_size_bytes: number | null
  published_at: string | null
  created_at: string
  updated_at: string
}
