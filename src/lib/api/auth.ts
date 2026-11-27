import type { GetSessionResponse, PostLoginRequest } from '../../types/api'
import { api_fetch } from './fetch'

export async function get_session() {
  return api_fetch<GetSessionResponse>('/v1/auth/staff/userinfo', {
    method: 'GET',
  })
}

export async function post_login(request: PostLoginRequest) {
  return api_fetch<unknown>('/v1/auth/staff/login', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export async function post_logout() {
  return api_fetch<unknown>('/v1/auth/staff/logout', {
    method: 'POST',
  })
}
