import type { GetMediaItemsResponse, MediaItemRequest, MediaItemResponse } from '../../types/api'
import { api_fetch } from './fetch'

const LIST_PATH = '/v1/admin/media'
const path = (id: string) => `${LIST_PATH}/${encodeURIComponent(id)}`

// Every item, the newest date first. No paging.
export function get_media_items(abort_signal?: AbortSignal) {
  return api_fetch<GetMediaItemsResponse>(LIST_PATH, { method: 'GET', signal: abort_signal })
}

export function get_media_item(id: string, abort_signal?: AbortSignal) {
  return api_fetch<MediaItemResponse>(path(id), { method: 'GET', signal: abort_signal })
}

// Creates a draft.
export function post_media_item(request: MediaItemRequest) {
  return api_fetch<MediaItemResponse>(LIST_PATH, { method: 'POST', body: JSON.stringify(request) })
}

export function put_media_item(id: string, request: MediaItemRequest) {
  return api_fetch<MediaItemResponse>(path(id), { method: 'PUT', body: JSON.stringify(request) })
}

export function publish_media_item(id: string) {
  return api_fetch<MediaItemResponse>(`${path(id)}/publish`, { method: 'POST' })
}

export function unpublish_media_item(id: string) {
  return api_fetch<MediaItemResponse>(`${path(id)}/unpublish`, { method: 'POST' })
}

// 204 with no body.
export function delete_media_item(id: string) {
  return api_fetch<void>(path(id), { method: 'DELETE' })
}
