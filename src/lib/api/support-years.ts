import type {
  GetSupportYearsResponse,
  PutSupportYearProjectsRequest,
  SupportYearRequest,
  SupportYearResponse,
} from '../../types/api'
import { api_fetch } from './fetch'

const path = (id: string) => `/v1/admin/support-years/${encodeURIComponent(id)}`

// Every year that is not deleted, newest first, each with its projects. No paging.
export function get_support_years(abort_signal?: AbortSignal) {
  return api_fetch<GetSupportYearsResponse>('/v1/admin/support-years', {
    method: 'GET',
    signal: abort_signal,
  })
}

export function get_support_year(id: string, abort_signal?: AbortSignal) {
  return api_fetch<SupportYearResponse>(path(id), { method: 'GET', signal: abort_signal })
}

// Creates a draft without projects.
export function post_support_year(request: SupportYearRequest) {
  return api_fetch<SupportYearResponse>('/v1/admin/support-years', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function patch_support_year(id: string, request: SupportYearRequest) {
  return api_fetch<SupportYearResponse>(path(id), {
    method: 'PATCH',
    body: JSON.stringify(request),
  })
}

// Replaces the projects of the year and their order in one step.
export function put_support_year_projects(id: string, request: PutSupportYearProjectsRequest) {
  return api_fetch<SupportYearResponse>(`${path(id)}/projects`, {
    method: 'PUT',
    body: JSON.stringify(request),
  })
}

export function publish_support_year(id: string) {
  return api_fetch<SupportYearResponse>(`${path(id)}/publish`, { method: 'POST' })
}

export function unpublish_support_year(id: string) {
  return api_fetch<SupportYearResponse>(`${path(id)}/unpublish`, { method: 'POST' })
}

// 204 with no body. The projects stay; only their place in this year goes.
export function delete_support_year(id: string) {
  return api_fetch<void>(path(id), { method: 'DELETE' })
}
