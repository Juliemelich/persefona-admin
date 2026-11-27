import { goto } from '$app/navigation'
import { resolve } from '$app/paths'
import { navigating } from '$app/state'
import { env } from '$env/dynamic/public'
import { ApiError, ApiValidationError } from '$lib/errors'
import { user } from '$lib/stores/auth'

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS']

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

  if (options.body !== undefined && !headers.has('Content-Type')) {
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

// A 401 ends the session at once: no refresh or retry. The login page is left in place so it can
// show its own error, and a navigation already heading there is not restarted.
function end_session() {
  user.set(null)

  const login_path = resolve('/login')
  if (location.pathname === login_path || navigating.to?.url.pathname === login_path) {
    return
  }

  goto(login_path).catch((error) => console.error(error))
}

export async function api_fetch<R>(path: string, options: RequestInit): Promise<R> {
  const res = await send(path, options)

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
