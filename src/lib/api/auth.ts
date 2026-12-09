import type {
  GetSessionResponse,
  PatchProfileEmailRequest,
  PatchProfileEmailResponse,
  PatchProfilePasswordRequest,
  PatchProfilePasswordResponse,
  PostLoginRequest,
} from '../../types/api'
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

// A wrong current password answers 403, not 401, so api_fetch neither refreshes nor ends the
// session for it. The account is always the signed-in one; no ID is sent.
export async function patch_profile_email(request: PatchProfileEmailRequest) {
  return api_fetch<PatchProfileEmailResponse>('/v1/auth/staff/profile/email', {
    method: 'PATCH',
    body: JSON.stringify(request),
  })
}

// On success the API ends every other session and sets fresh session cookies for this browser,
// so the user stays signed in.
export async function patch_profile_password(request: PatchProfilePasswordRequest) {
  return api_fetch<PatchProfilePasswordResponse>('/v1/auth/staff/profile/password', {
    method: 'PATCH',
    body: JSON.stringify(request),
  })
}

export async function post_logout() {
  return api_fetch<unknown>('/v1/auth/staff/logout', {
    method: 'POST',
  })
}
