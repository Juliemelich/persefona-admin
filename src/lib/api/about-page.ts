import type {
  AboutPageTranslationResponse,
  DeleteAboutPagePhotoResponse,
  GetAboutPageResponse,
  PatchAboutPageRequest,
  PatchAboutPageResponse,
  PutAboutPagePhotoResponse,
  PutAboutPageTranslationRequest,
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

const ENGLISH_PATH = '/v1/admin/about-page/translations/en'

// Creates a draft when there is no translation yet. Saving also marks the translation as checked
// against the current Czech texts, so it is no longer outdated.
export function put_about_page_translation(request: PutAboutPageTranslationRequest) {
  return api_fetch<AboutPageTranslationResponse>(ENGLISH_PATH, {
    method: 'PUT',
    body: JSON.stringify(request),
  })
}

export function delete_about_page_translation() {
  return api_fetch<AboutPageTranslationResponse>(ENGLISH_PATH, { method: 'DELETE' })
}

export function publish_about_page_translation() {
  return api_fetch<AboutPageTranslationResponse>(`${ENGLISH_PATH}/publish`, { method: 'POST' })
}

export function unpublish_about_page_translation() {
  return api_fetch<AboutPageTranslationResponse>(`${ENGLISH_PATH}/unpublish`, { method: 'POST' })
}
