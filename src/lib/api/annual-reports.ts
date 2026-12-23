import type {
  AnnualReportRequest,
  AnnualReportTransitionResponse,
  GetAnnualReportResponse,
  GetAnnualReportsResponse,
  PatchAnnualReportResponse,
  PostAnnualReportResponse,
  PutAnnualReportFileResponse,
} from '../../types/api'
import { api_fetch, api_upload, get_api_url, type UploadOptions } from './fetch'

const path = (id: string) => `/v1/admin/annual-reports/${encodeURIComponent(id)}`

// Every report that is not deleted, newest year first. The API has no paging here: there are tens
// of reports at most.
export function get_annual_reports(abort_signal?: AbortSignal) {
  return api_fetch<GetAnnualReportsResponse>('/v1/admin/annual-reports', {
    method: 'GET',
    signal: abort_signal,
  })
}

export function get_annual_report(id: string, abort_signal?: AbortSignal) {
  return api_fetch<GetAnnualReportResponse>(path(id), { method: 'GET', signal: abort_signal })
}

// Creates a draft without a file.
export function post_annual_report(request: AnnualReportRequest) {
  return api_fetch<PostAnnualReportResponse>('/v1/admin/annual-reports', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function patch_annual_report(id: string, request: AnnualReportRequest) {
  return api_fetch<PatchAnnualReportResponse>(path(id), {
    method: 'PATCH',
    body: JSON.stringify(request),
  })
}

// Uploads the PDF, or replaces the stored one; on a published report the website shows the new
// file at once. Progress and abort work as described on `UploadOptions`.
export function put_annual_report_file(id: string, file: File, options?: UploadOptions) {
  const body = new FormData()
  body.append('file', file)

  return api_upload<PutAnnualReportFileResponse>(`${path(id)}/file`, 'PUT', body, options)
}

export function publish_annual_report(id: string) {
  return api_fetch<AnnualReportTransitionResponse>(`${path(id)}/publish`, { method: 'POST' })
}

export function unpublish_annual_report(id: string) {
  return api_fetch<AnnualReportTransitionResponse>(`${path(id)}/unpublish`, { method: 'POST' })
}

// The API answers 204 with no body, which api_fetch resolves as undefined. The file is removed from
// the storage with the report.
export function delete_annual_report(id: string) {
  return api_fetch<void>(path(id), { method: 'DELETE' })
}

// The staff address of the stored PDF. Unlike `file_url` it answers for drafts too, but only with
// the session cookie, so it is opened as a plain link in this browser and never handed out.
export function get_annual_report_file_url(id: string) {
  return get_api_url(`${path(id)}/file`).toString()
}
