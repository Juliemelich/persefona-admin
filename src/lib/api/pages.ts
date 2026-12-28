import type {
  GetPagesResponse,
  PageRequest,
  PageResponse,
  PutPageDocumentsRequest,
  PutRecordPlacementsRequest,
} from '../../types/api'
import { api_fetch } from './fetch'

const path = (id: string) => `/v1/admin/pages/${encodeURIComponent(id)}`

// Every page that is not deleted, without its text. No paging.
export function get_pages(abort_signal?: AbortSignal) {
  return api_fetch<GetPagesResponse>('/v1/admin/pages', { method: 'GET', signal: abort_signal })
}

export function get_page(id: string, abort_signal?: AbortSignal) {
  return api_fetch<PageResponse>(path(id), { method: 'GET', signal: abort_signal })
}

// Creates a draft without attachments.
export function post_page(request: PageRequest) {
  return api_fetch<PageResponse>('/v1/admin/pages', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function put_page(id: string, request: PageRequest) {
  return api_fetch<PageResponse>(path(id), { method: 'PUT', body: JSON.stringify(request) })
}

// Replaces the attachments and their order in one step.
export function put_page_documents(id: string, request: PutPageDocumentsRequest) {
  return api_fetch<PageResponse>(`${path(id)}/documents`, {
    method: 'PUT',
    body: JSON.stringify(request),
  })
}

// Sets every place of the website that links to the page, all of them in one step.
export function put_page_placements(id: string, request: PutRecordPlacementsRequest) {
  return api_fetch<PageResponse>(`${path(id)}/placements`, {
    method: 'PUT',
    body: JSON.stringify(request),
  })
}

export function publish_page(id: string) {
  return api_fetch<PageResponse>(`${path(id)}/publish`, { method: 'POST' })
}

export function unpublish_page(id: string) {
  return api_fetch<PageResponse>(`${path(id)}/unpublish`, { method: 'POST' })
}

// 204 with no body. Refused with 409 for a system page and for a page in a placement. The attached
// documents stay in the library.
export function delete_page(id: string) {
  return api_fetch<void>(path(id), { method: 'DELETE' })
}
