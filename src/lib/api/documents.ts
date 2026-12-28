import type {
  DocumentRequest,
  DocumentResponse,
  GetDocumentsResponse,
  PutRecordPlacementsRequest,
} from '../../types/api'
import { api_fetch, api_upload, get_api_url, type UploadOptions } from './fetch'

const path = (id: string) => `/v1/admin/documents/${encodeURIComponent(id)}`

// Every document that is not deleted, each with the places it is used in. No paging.
export function get_documents(abort_signal?: AbortSignal) {
  return api_fetch<GetDocumentsResponse>('/v1/admin/documents', {
    method: 'GET',
    signal: abort_signal,
  })
}

export function get_document(id: string, abort_signal?: AbortSignal) {
  return api_fetch<DocumentResponse>(path(id), { method: 'GET', signal: abort_signal })
}

// Creates a draft without a file.
export function post_document(request: DocumentRequest) {
  return api_fetch<DocumentResponse>('/v1/admin/documents', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function put_document(id: string, request: DocumentRequest) {
  return api_fetch<DocumentResponse>(path(id), { method: 'PUT', body: JSON.stringify(request) })
}

// Uploads the PDF, or replaces the stored one everywhere it is used; on a published document the
// website shows the new file at once.
export function put_document_file(id: string, file: File, options?: UploadOptions) {
  const body = new FormData()
  body.append('file', file)

  return api_upload<DocumentResponse>(`${path(id)}/file`, 'PUT', body, options)
}

// Sets every place of the website that links to the document, all of them in one step.
export function put_document_placements(id: string, request: PutRecordPlacementsRequest) {
  return api_fetch<DocumentResponse>(`${path(id)}/placements`, {
    method: 'PUT',
    body: JSON.stringify(request),
  })
}

export function publish_document(id: string) {
  return api_fetch<DocumentResponse>(`${path(id)}/publish`, { method: 'POST' })
}

export function unpublish_document(id: string) {
  return api_fetch<DocumentResponse>(`${path(id)}/unpublish`, { method: 'POST' })
}

// 204 with no body. Refused with 409 while a page or a placement uses the document.
export function delete_document(id: string) {
  return api_fetch<void>(path(id), { method: 'DELETE' })
}

// The staff address of the stored PDF. Unlike `file_url` it answers for drafts too, but only with
// the session cookie, so it is opened as a plain link in this browser and never handed out.
export function get_document_file_url(id: string) {
  return get_api_url(`${path(id)}/file`).toString()
}
