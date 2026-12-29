import type { FeedbackRequest, FeedbackResponse, GetFeedbacksResponse } from '../../types/api'
import { api_fetch } from './fetch'

const LIST_PATH = '/v1/admin/course-feedbacks'
const path = (id: string) => `${LIST_PATH}/${encodeURIComponent(id)}`

// Every feedback in the order of the website. No paging.
export function get_feedbacks(abort_signal?: AbortSignal) {
  return api_fetch<GetFeedbacksResponse>(LIST_PATH, { method: 'GET', signal: abort_signal })
}

export function get_feedback(id: string, abort_signal?: AbortSignal) {
  return api_fetch<FeedbackResponse>(path(id), { method: 'GET', signal: abort_signal })
}

// Creates a draft at the end of the list.
export function post_feedback(request: FeedbackRequest) {
  return api_fetch<FeedbackResponse>(LIST_PATH, { method: 'POST', body: JSON.stringify(request) })
}

export function put_feedback(id: string, request: FeedbackRequest) {
  return api_fetch<FeedbackResponse>(path(id), { method: 'PUT', body: JSON.stringify(request) })
}

// Returns every feedback in the new order.
export function put_feedback_order(ids: string[]) {
  return api_fetch<GetFeedbacksResponse>(`${LIST_PATH}/order`, {
    method: 'PUT',
    body: JSON.stringify({ ids }),
  })
}

export function publish_feedback(id: string) {
  return api_fetch<FeedbackResponse>(`${path(id)}/publish`, { method: 'POST' })
}

export function unpublish_feedback(id: string) {
  return api_fetch<FeedbackResponse>(`${path(id)}/unpublish`, { method: 'POST' })
}

// Withdraws the consent: the API deletes the row for good. 204 with no body.
export function delete_feedback(id: string) {
  return api_fetch<void>(path(id), { method: 'DELETE' })
}
