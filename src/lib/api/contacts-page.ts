import type {
  ContactsPageTranslationResponse,
  GetContactsPageResponse,
  PatchContactsPageRequest,
  PatchContactsPageResponse,
  PutContactsPageTranslationRequest,
} from '../../types/api'
import { api_fetch } from './fetch'

export function get_contacts_page(abort_signal?: AbortSignal) {
  return api_fetch<GetContactsPageResponse>('/v1/admin/contacts-page', {
    method: 'GET',
    signal: abort_signal,
  })
}

// Sends only the fields to change; see `PatchContactsPageRequest`.
export function patch_contacts_page(request: PatchContactsPageRequest) {
  return api_fetch<PatchContactsPageResponse>('/v1/admin/contacts-page', {
    method: 'PATCH',
    body: JSON.stringify(request),
  })
}

const ENGLISH_PATH = '/v1/admin/contacts-page/translations/en'

// Creates a draft when there is no translation yet. Saving also marks the translation as checked
// against the current Czech texts, so it is no longer outdated.
export function put_contacts_page_translation(request: PutContactsPageTranslationRequest) {
  return api_fetch<ContactsPageTranslationResponse>(ENGLISH_PATH, {
    method: 'PUT',
    body: JSON.stringify(request),
  })
}

export function delete_contacts_page_translation() {
  return api_fetch<ContactsPageTranslationResponse>(ENGLISH_PATH, { method: 'DELETE' })
}

export function publish_contacts_page_translation() {
  return api_fetch<ContactsPageTranslationResponse>(`${ENGLISH_PATH}/publish`, { method: 'POST' })
}

export function unpublish_contacts_page_translation() {
  return api_fetch<ContactsPageTranslationResponse>(`${ENGLISH_PATH}/unpublish`, { method: 'POST' })
}
