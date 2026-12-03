import { goto } from '$app/navigation'
import { resolve } from '$app/paths'
import { navigating } from '$app/state'
import { env } from '$env/dynamic/public'
import { ApiError, ApiValidationError } from '$lib/errors'
import { user } from '$lib/stores/auth'

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS']
const REFRESH_PATH = '/v1/auth/staff/refresh'
// A 401 from these means wrong credentials or a session that is already gone, never an expired
// access token, so they are not refreshed.
const NO_REFRESH_PATHS = ['/v1/auth/staff/login', REFRESH_PATH, '/v1/auth/staff/logout']

let refresh_promise: Promise<boolean> | null = null

export function get_api_url(path: string) {
  const base_url = env.PUBLIC_API_BASE_URL
  if (!base_url) {
    throw new Error('PUBLIC_API_BASE_URL is not configured.')
  }

  return new URL(base_url.replace(/\/+$/, '') + path)
}

async function send(path: string, options: RequestInit) {
  const method = (options.method ?? 'GET').toUpperCase()
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')

  // A FormData body gets its multipart Content-Type, including the boundary, from fetch itself.
  // FormData is not a one-shot stream, so the same body can be resent after a session refresh.
  if (
    options.body !== undefined &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json')
  }

  // The API rejects every mutating request without this header; it is what stands in for a CSRF
  // token, since a cross-site form cannot set it.
  if (!SAFE_METHODS.includes(method)) {
    headers.set('X-Requested-With', 'XMLHttpRequest')
  }

  return fetch(get_api_url(path), {
    ...options,
    method,
    headers,
    credentials: 'include',
  })
}

async function read_error(res: Response) {
  const body = await res.json().catch(() => null)
  const message = typeof body?.message === 'string' ? body.message : res.statusText

  if (res.status === 400 && Array.isArray(body?.errors)) {
    return new ApiValidationError(message, body.errors)
  }

  return new ApiError(message, res.status)
}

// Clears the user once the session cannot be recovered. The login page is left in place so it can
// show its own error, and a navigation already heading there is not restarted.
function end_session() {
  user.set(null)

  const login_path = resolve('/login')
  if (location.pathname === login_path || navigating.to?.url.pathname === login_path) {
    return
  }

  goto(login_path).catch((error) => console.error(error))
}

// Every 401 that arrives while a refresh is running waits for that same refresh, so the rotating
// refresh token is presented once. A failed refresh ends the session here, once for all waiters.
function refresh_session() {
  refresh_promise ??= send(REFRESH_PATH, { method: 'POST' })
    .then(
      (res) => res.ok,
      () => false
    )
    .then((is_refreshed) => {
      if (!is_refreshed) {
        end_session()
      }
      return is_refreshed
    })
    .finally(() => {
      refresh_promise = null
    })

  return refresh_promise
}

export async function api_fetch<R>(path: string, options: RequestInit): Promise<R> {
  let res = await send(path, options)

  // An expired access token gets one refresh and one retry. The retry is sent directly, never
  // through api_fetch, so a second 401 ends the session below instead of refreshing again.
  if (res.status === 401 && !NO_REFRESH_PATHS.includes(path)) {
    if (!(await refresh_session())) {
      throw await read_error(res)
    }

    res = await send(path, options)
  }

  if (res.status === 401) {
    end_session()
  }

  if (!res.ok) {
    throw await read_error(res)
  }

  if (res.status === 204) {
    return undefined as R
  }

  return (await res.json()) as R
}
