import type { EducationPageResponse, PatchEducationPageRequest } from '../../types/api'
import { api_fetch, api_upload, type UploadOptions } from './fetch'

const PATH = '/v1/admin/education-page'

// Every request returns the whole page.

export function get_education_page(abort_signal?: AbortSignal) {
  return api_fetch<EducationPageResponse>(PATH, { method: 'GET', signal: abort_signal })
}

export function patch_education_page(request: PatchEducationPageRequest) {
  return api_fetch<EducationPageResponse>(PATH, { method: 'PATCH', body: JSON.stringify(request) })
}

export function publish_education_page() {
  return api_fetch<EducationPageResponse>(`${PATH}/publish`, { method: 'POST' })
}

export function unpublish_education_page() {
  return api_fetch<EducationPageResponse>(`${PATH}/unpublish`, { method: 'POST' })
}

// Replaces the photo together with its alt text, which the API requires. On a published page it is
// public at once. The API encodes the photo again, so no metadata of the file is kept.
export function put_education_photo(file: File, alt: string, options?: UploadOptions) {
  const body = new FormData()
  body.append('file', file)
  body.append('alt', alt)
  return api_upload<EducationPageResponse>(`${PATH}/image`, 'PUT', body, options)
}

// Deletes the alt text too.
export function delete_education_photo() {
  return api_fetch<EducationPageResponse>(`${PATH}/image`, { method: 'DELETE' })
}
