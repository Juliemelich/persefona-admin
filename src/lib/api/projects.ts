import type { GetProjectsResponse, ProjectRequest, ProjectResponse } from '../../types/api'
import { api_fetch } from './fetch'

const path = (id: string) => `/v1/admin/projects/${encodeURIComponent(id)}`

// Every project that is not deleted, newest start first. No paging.
export function get_projects(abort_signal?: AbortSignal) {
  return api_fetch<GetProjectsResponse>('/v1/admin/projects', {
    method: 'GET',
    signal: abort_signal,
  })
}

export function get_project(id: string, abort_signal?: AbortSignal) {
  return api_fetch<ProjectResponse>(path(id), { method: 'GET', signal: abort_signal })
}

export function post_project(request: ProjectRequest) {
  return api_fetch<ProjectResponse>('/v1/admin/projects', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function patch_project(id: string, request: ProjectRequest) {
  return api_fetch<ProjectResponse>(path(id), { method: 'PATCH', body: JSON.stringify(request) })
}

// Removes the project from every year it is listed in, in the same step. 204 with no body.
export function delete_project(id: string) {
  return api_fetch<void>(path(id), { method: 'DELETE' })
}
