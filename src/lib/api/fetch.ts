import { goto } from '$app/navigation'
import { resolve } from '$app/paths'
import { navigating } from '$app/state'
import { env } from '$env/dynamic/public'
import { ApiError, ApiValidationError } from '$lib/errors'
import { user } from '$lib/stores/auth'

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS']
const REFRESH_PATH = '/v1/auth/staff/refresh'
const LOGIN_PATH = '/v1/auth/staff/login'
const ENDED_SESSION_KEY = 'persefona.session-ended'
// A 401 from these means wrong credentials or a session that is already gone, never an expired
// access token, so they are not refreshed.
const NO_REFRESH_PATHS = [LOGIN_PATH, REFRESH_PATH, '/v1/auth/staff/logout']

let refresh_promise: Promise<boolean> | null = null
let session_ended = false

export function is_session_ended() {
  try {
    return session_ended || globalThis.sessionStorage?.getItem(ENDED_SESSION_KEY) === '1'
  } catch {
    return session_ended
  }
}

function resume_session_requests() {
  session_ended = false
  try {
    globalThis.sessionStorage?.removeItem(ENDED_SESSION_KEY)
  } catch {
    // The in-memory guard still works when browser storage is unavailable.
  }
}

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
  if (is_session_ended()) return

  session_ended = true
  try {
    // Store only the signed-out marker so a reload cannot retry rejected cookies.
    globalThis.sessionStorage?.setItem(ENDED_SESSION_KEY, '1')
  } catch {
    // The in-memory guard still works when browser storage is unavailable.
  }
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

export type UploadProgress = { loaded: number; total: number }

export type UploadOptions = {
  // Called as the body is sent, only while the browser knows its total size. After a session
  // refresh the body is sent again, so progress starts over from zero.
  on_progress?: (progress: UploadProgress) => void
  // Aborting rejects with the signal's reason, an AbortError by default, as fetch does.
  abort_signal?: AbortSignal
}

// fetch cannot report upload progress, so multipart uploads go through XMLHttpRequest. The request
// carries what send() would add for a mutating FormData request: credentials, Accept and
// X-Requested-With, but no Content-Type, which the browser sets with the multipart boundary.
function send_upload(path: string, method: string, body: FormData, options: UploadOptions) {
  const { on_progress, abort_signal } = options

  return new Promise<Response>((resolve, reject) => {
    if (abort_signal?.aborted) {
      reject(abort_signal.reason)
      return
    }

    const xhr = new XMLHttpRequest()
    const abort = () => xhr.abort()
    const settle = (callback: () => void) => {
      abort_signal?.removeEventListener('abort', abort)
      callback()
    }

    xhr.open(method, get_api_url(path))
    xhr.withCredentials = true
    xhr.setRequestHeader('Accept', 'application/json')
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest')

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        on_progress?.({ loaded: event.loaded, total: event.total })
      }
    })
    xhr.addEventListener('load', () =>
      settle(() =>
        resolve(
          new Response(xhr.responseText || null, { status: xhr.status, statusText: xhr.statusText })
        )
      )
    )
    xhr.addEventListener('error', () =>
      settle(() => reject(new TypeError('The upload failed on the network.')))
    )
    xhr.addEventListener('abort', () =>
      settle(() =>
        reject(abort_signal?.reason ?? new DOMException('The upload was aborted.', 'AbortError'))
      )
    )

    abort_signal?.addEventListener('abort', abort, { once: true })
    xhr.send(body)
  })
}

// An expired access token gets one refresh and one retry. The retry calls send_request directly,
// never back through here, so a second 401 ends the session below instead of refreshing again.
async function request<R>(path: string, send_request: () => Promise<Response>): Promise<R> {
  const is_login = path === LOGIN_PATH
  if (!is_login && is_session_ended()) throw new ApiError('Session ended.', 401)

  let res = await send_request()

  if (!is_login && is_session_ended()) throw new ApiError('Session ended.', 401)

  if (res.status === 401 && !NO_REFRESH_PATHS.includes(path)) {
    if (!(await refresh_session())) {
      throw await read_error(res)
    }

    if (is_session_ended()) throw new ApiError('Session ended.', 401)
    res = await send_request()
  }

  if (res.status === 401) {
    if (is_login) user.set(null)
    else end_session()
  }

  if (!res.ok) {
    throw await read_error(res)
  }

  if (is_login) resume_session_requests()
  else if (is_session_ended()) throw new ApiError('Session ended.', 401)

  if (res.status === 204) {
    return undefined as R
  }

  return (await res.json()) as R
}

export function api_fetch<R>(path: string, options: RequestInit): Promise<R> {
  return request<R>(path, () => send(path, options))
}

// FormData is not a one-shot stream, so the same body is resent after a session refresh.
export function api_upload<R>(
  path: string,
  method: 'POST' | 'PUT',
  body: FormData,
  options: UploadOptions = {}
): Promise<R> {
  return request<R>(path, () => send_upload(path, method, body, options))
}
