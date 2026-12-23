import type {
  DeleteAboutPagePhotoResponse,
  GetAboutPageResponse,
  PatchAboutPageRequest,
  PatchAboutPageResponse,
  PutAboutPagePhotoResponse,
} from '../../types/api'
import { api_fetch, api_upload, type UploadOptions } from './fetch'

export function get_about_page(abort_signal?: AbortSignal) {
  return api_fetch<GetAboutPageResponse>('/v1/admin/about-page', {
    method: 'GET',
    signal: abort_signal,
  })
}

// Sends only the fields to change; see `PatchAboutPageRequest`.
export function patch_about_page(request: PatchAboutPageRequest) {
  return api_fetch<PatchAboutPageResponse>('/v1/admin/about-page', {
    method: 'PATCH',
    body: JSON.stringify(request),
  })
}

// Replaces the photo with `file`. `alt` is stored with it; without one the API uses the stored alt
// and refuses the photo when that is empty. Progress and abort work as described on `UploadOptions`.
export function put_about_page_photo(file: File, alt: string, options?: UploadOptions) {
  const body = new FormData()
  body.append('file', file)
  if (alt !== '') {
    body.append('alt', alt)
  }

  return api_upload<PutAboutPagePhotoResponse>('/v1/admin/about-page/image', 'PUT', body, options)
}

// Removing without a photo is a no-op. The alt stays stored for the next photo.
export function delete_about_page_photo() {
  return api_fetch<DeleteAboutPagePhotoResponse>('/v1/admin/about-page/image', {
    method: 'DELETE',
  })
}
