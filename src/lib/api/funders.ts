import type { FunderRequest, FunderResponse, GetFundersResponse } from '../../types/api'
import { api_fetch, api_upload, type UploadOptions } from './fetch'

const path = (id: string) => `/v1/admin/funders/${encodeURIComponent(id)}`

// Every funder that is not deleted, by name. No paging: there are tens at most.
export function get_funders(abort_signal?: AbortSignal) {
  return api_fetch<GetFundersResponse>('/v1/admin/funders', { method: 'GET', signal: abort_signal })
}

export function get_funder(id: string, abort_signal?: AbortSignal) {
  return api_fetch<FunderResponse>(path(id), { method: 'GET', signal: abort_signal })
}

export function post_funder(request: FunderRequest) {
  return api_fetch<FunderResponse>('/v1/admin/funders', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function patch_funder(id: string, request: FunderRequest) {
  return api_fetch<FunderResponse>(path(id), { method: 'PATCH', body: JSON.stringify(request) })
}

// The API refuses (409) a funder that still has projects. 204 with no body.
export function delete_funder(id: string) {
  return api_fetch<void>(path(id), { method: 'DELETE' })
}

// Uploads or replaces the logo; the website shows it at once in every published year.
export function put_funder_logo(id: string, file: File, options?: UploadOptions) {
  const body = new FormData()
  body.append('file', file)

  return api_upload<FunderResponse>(`${path(id)}/logo`, 'PUT', body, options)
}

export function delete_funder_logo(id: string) {
  return api_fetch<FunderResponse>(`${path(id)}/logo`, { method: 'DELETE' })
}
