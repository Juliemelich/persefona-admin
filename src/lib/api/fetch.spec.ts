import { get } from 'svelte/store'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { goto } from '$app/navigation'
import { ApiError, ApiValidationError } from '$lib/errors'
import { user } from '$lib/stores/auth'
import { FakeXhr, next_xhr } from './fake_xhr'

let api_fetch: typeof import('./fetch').api_fetch
let api_upload: typeof import('./fetch').api_upload

const navigation_state = vi.hoisted(() => ({
  navigating: { to: null as { url: URL } | null },
}))

vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_API_BASE_URL: 'https://api.example.test/' },
}))
vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }))
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }))
vi.mock('$app/state', () => navigation_state)

const staff = { id: 1, email: 'staff@example.test', full_name: 'Staff Member' }

function json_response(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function get_call(fetch_mock: ReturnType<typeof vi.fn>, index: number) {
  const [url, init] = fetch_mock.mock.calls[index] as [URL, RequestInit]
  return { url: url.toString(), init, headers: new Headers(init.headers) }
}

function make_cover_body() {
  const body = new FormData()
  body.append('file', new File([new Uint8Array([1, 2, 3])], 'cover.png', { type: 'image/png' }))
  return body
}

beforeEach(async () => {
  vi.resetModules()
  // Keep the store shared with the assertions when reloading the API module.
  vi.doMock('$lib/stores/auth', () => ({ user }))
  vi.doMock('$lib/errors', () => ({ ApiError, ApiValidationError }))
  const api = await import('./fetch')
  api_fetch = api.api_fetch
  api_upload = api.api_upload
})

afterEach(() => {
  vi.doUnmock('$lib/stores/auth')
  vi.doUnmock('$lib/errors')
  vi.unstubAllGlobals()
  FakeXhr.instances = []
  vi.mocked(goto).mockClear()
  navigation_state.navigating.to = null
  user.set(null)
})

describe('api_fetch', () => {
  it('sends credentials and no X-Requested-With on a GET', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: 1 }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(api_fetch('/v1/test', { method: 'GET' })).resolves.toEqual({ data: 1 })

    const call = get_call(fetch_mock, 0)
    expect(call.url).toBe('https://api.example.test/v1/test')
    expect(call.init.credentials).toBe('include')
    expect(call.headers.has('X-Requested-With')).toBe(false)
  })

  it('sends X-Requested-With on a mutating request', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetch_mock)

    await api_fetch('/v1/test', { method: 'post', body: '{}' })

    const call = get_call(fetch_mock, 0)
    expect(call.init.method).toBe('POST')
    expect(call.init.credentials).toBe('include')
    expect(call.headers.get('X-Requested-With')).toBe('XMLHttpRequest')
    expect(call.headers.get('Content-Type')).toBe('application/json')
  })

  it('lets the browser set the multipart Content-Type and resends a FormData body after a refresh', async () => {
    const fetch_mock = vi
      .fn()
      .mockResolvedValueOnce(json_response(401, { message: 'Unauthorized' }))
      .mockResolvedValueOnce(json_response(200, { data: {} }))
      .mockResolvedValueOnce(json_response(200, { data: 1 }))
    vi.stubGlobal('fetch', fetch_mock)
    vi.stubGlobal('location', { pathname: '/' })
    user.set(staff)
    const body = new FormData()
    body.append('file', new File([new Uint8Array([1, 2, 3])], 'cover.png', { type: 'image/png' }))

    await expect(api_fetch('/v1/test', { method: 'PUT', body })).resolves.toEqual({ data: 1 })

    expect(fetch_mock).toHaveBeenCalledTimes(3)
    for (const index of [0, 2]) {
      const call = get_call(fetch_mock, index)
      expect(call.url).toBe('https://api.example.test/v1/test')
      expect(call.init.method).toBe('PUT')
      expect(call.headers.has('Content-Type')).toBe(false)
      expect(call.headers.get('X-Requested-With')).toBe('XMLHttpRequest')

      const request = new Request(call.url, { method: 'PUT', body: call.init.body })
      expect(request.headers.get('Content-Type')).toMatch(/^multipart\/form-data; boundary=/)
      const file = (await request.formData()).get('file')
      expect(file).toBeInstanceOf(File)
      expect((file as File).name).toBe('cover.png')
      expect(new Uint8Array(await (file as File).arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]))
    }
  })

  it('refreshes the session on a 401 and retries the request once', async () => {
    const fetch_mock = vi
      .fn()
      .mockResolvedValueOnce(json_response(401, { message: 'Unauthorized' }))
      .mockResolvedValueOnce(json_response(200, { data: {} }))
      .mockResolvedValueOnce(json_response(200, { data: 1 }))
    vi.stubGlobal('fetch', fetch_mock)
    vi.stubGlobal('location', { pathname: '/' })
    user.set(staff)

    await expect(api_fetch('/v1/test', { method: 'GET' })).resolves.toEqual({ data: 1 })

    expect(fetch_mock).toHaveBeenCalledTimes(3)
    const refresh = get_call(fetch_mock, 1)
    expect(refresh.url).toBe('https://api.example.test/v1/auth/staff/refresh')
    expect(refresh.init.method).toBe('POST')
    expect(refresh.init.credentials).toBe('include')
    expect(refresh.headers.get('X-Requested-With')).toBe('XMLHttpRequest')
    const retry = get_call(fetch_mock, 2)
    expect(retry.url).toBe('https://api.example.test/v1/test')
    expect(retry.init.method).toBe('GET')
    expect(retry.init.credentials).toBe('include')
    expect(get(user)).toEqual(staff)
    expect(goto).not.toHaveBeenCalled()
  })

  it.each([
    ['rejects the refresh', () => Promise.resolve(json_response(401, {}))],
    ['fails on the refresh', () => Promise.resolve(json_response(500, {}))],
    ['is unreachable on the refresh', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])(
    'clears the user and navigates to /login without retrying when the API %s',
    async (_, refresh_response) => {
      const fetch_mock = vi
        .fn()
        .mockResolvedValueOnce(json_response(401, { message: 'Unauthorized' }))
        .mockImplementationOnce(refresh_response)
        .mockResolvedValue(json_response(200, { data: 'protected' }))
      vi.stubGlobal('fetch', fetch_mock)
      vi.stubGlobal('location', { pathname: '/' })
      user.set(staff)

      await expect(api_fetch('/v1/test', { method: 'GET' })).rejects.toMatchObject({
        status: 401,
        message: 'Unauthorized',
      })

      expect(fetch_mock).toHaveBeenCalledTimes(2)
      expect(get_call(fetch_mock, 1).url).toBe('https://api.example.test/v1/auth/staff/refresh')
      expect(get(user)).toBeNull()
      expect(goto).toHaveBeenCalledExactlyOnceWith('/login')
      await expect(api_fetch('/v1/auth/staff/userinfo', { method: 'GET' })).rejects.toMatchObject({
        status: 401,
      })
      await expect(api_upload('/v1/cover', 'PUT', make_cover_body())).rejects.toMatchObject({
        status: 401,
      })
      expect(FakeXhr.instances).toHaveLength(0)
      expect(fetch_mock).toHaveBeenCalledTimes(2)
    }
  )

  it('blocks requests until an explicit login succeeds', async () => {
    const fetch_mock = vi
      .fn()
      .mockResolvedValueOnce(json_response(401, {}))
      .mockResolvedValueOnce(json_response(401, {}))
      .mockResolvedValueOnce(json_response(401, {}))
      .mockResolvedValueOnce(json_response(200, {}))
      .mockResolvedValueOnce(json_response(200, { data: staff }))
    vi.stubGlobal('fetch', fetch_mock)
    vi.stubGlobal('location', { pathname: '/login' })

    await expect(api_fetch('/v1/auth/staff/userinfo', {})).rejects.toMatchObject({ status: 401 })
    await expect(api_fetch('/v1/auth/staff/login', { method: 'POST' })).rejects.toMatchObject({
      status: 401,
    })
    await expect(api_fetch('/v1/auth/staff/userinfo', {})).rejects.toMatchObject({ status: 401 })
    expect(fetch_mock).toHaveBeenCalledTimes(3)

    await api_fetch('/v1/auth/staff/login', { method: 'POST' })
    await expect(api_fetch('/v1/auth/staff/userinfo', {})).resolves.toEqual({ data: staff })
    expect(fetch_mock).toHaveBeenCalledTimes(5)
  })

  it('shares one refresh between concurrent 401 responses', async () => {
    let finish_refresh = (_: Response) => {}
    const retried = new Set<string>()
    const fetch_mock = vi.fn((url: URL) => {
      if (url.pathname === '/v1/auth/staff/refresh') {
        return new Promise<Response>((resolve) => (finish_refresh = resolve))
      }
      if (retried.has(url.pathname)) {
        return Promise.resolve(json_response(200, { data: url.pathname }))
      }
      retried.add(url.pathname)
      return Promise.resolve(json_response(401, {}))
    })
    vi.stubGlobal('fetch', fetch_mock)
    vi.stubGlobal('location', { pathname: '/' })
    user.set(staff)

    const results = Promise.allSettled([
      api_fetch('/v1/first', { method: 'GET' }),
      api_fetch('/v1/second', { method: 'POST', body: '{}' }),
    ])
    await vi.waitFor(() => expect(fetch_mock).toHaveBeenCalledTimes(3))
    finish_refresh(json_response(200, { data: {} }))

    await expect(results).resolves.toEqual([
      { status: 'fulfilled', value: { data: '/v1/first' } },
      { status: 'fulfilled', value: { data: '/v1/second' } },
    ])

    const urls = fetch_mock.mock.calls.map(([url]) => url.pathname)
    expect(urls.filter((path) => path === '/v1/auth/staff/refresh')).toHaveLength(1)
    expect(fetch_mock).toHaveBeenCalledTimes(5)
    expect(get_call(fetch_mock, 4).headers.get('X-Requested-With')).toBe('XMLHttpRequest')
    expect(get(user)).toEqual(staff)
    expect(goto).not.toHaveBeenCalled()
  })

  it('ends the session once when a shared refresh fails', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(401, {}))
    vi.stubGlobal('fetch', fetch_mock)
    vi.stubGlobal('location', { pathname: '/' })
    user.set(staff)

    const results = await Promise.allSettled([
      api_fetch('/v1/first', { method: 'GET' }),
      api_fetch('/v1/second', { method: 'GET' }),
    ])

    expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected'])
    expect(fetch_mock).toHaveBeenCalledTimes(3)
    expect(get(user)).toBeNull()
    expect(goto).toHaveBeenCalledExactlyOnceWith('/login')
  })

  it('refreshes again for a 401 that arrives after an earlier refresh has finished', async () => {
    const fetch_mock = vi
      .fn()
      .mockResolvedValueOnce(json_response(401, {}))
      .mockResolvedValueOnce(json_response(200, { data: {} }))
      .mockResolvedValueOnce(json_response(200, { data: 1 }))
      .mockResolvedValueOnce(json_response(401, {}))
      .mockResolvedValueOnce(json_response(200, { data: {} }))
      .mockResolvedValueOnce(json_response(200, { data: 2 }))
    vi.stubGlobal('fetch', fetch_mock)
    vi.stubGlobal('location', { pathname: '/' })

    await expect(api_fetch('/v1/test', { method: 'GET' })).resolves.toEqual({ data: 1 })
    await expect(api_fetch('/v1/test', { method: 'GET' })).resolves.toEqual({ data: 2 })

    expect(fetch_mock).toHaveBeenCalledTimes(6)
  })

  it('does not refresh again when the retried request also returns 401', async () => {
    const fetch_mock = vi
      .fn()
      .mockResolvedValueOnce(json_response(401, {}))
      .mockResolvedValueOnce(json_response(200, { data: {} }))
      .mockResolvedValue(json_response(401, { message: 'Still unauthorized' }))
    vi.stubGlobal('fetch', fetch_mock)
    vi.stubGlobal('location', { pathname: '/' })
    user.set(staff)

    await expect(api_fetch('/v1/test', { method: 'GET' })).rejects.toMatchObject({
      status: 401,
      message: 'Still unauthorized',
    })

    expect(fetch_mock).toHaveBeenCalledTimes(3)
    expect(get(user)).toBeNull()
    expect(goto).toHaveBeenCalledExactlyOnceWith('/login')
  })

  it.each(['/v1/auth/staff/refresh', '/v1/auth/staff/logout'])(
    'does not refresh on a 401 from %s',
    async (path) => {
      const fetch_mock = vi.fn().mockResolvedValue(json_response(401, {}))
      vi.stubGlobal('fetch', fetch_mock)
      vi.stubGlobal('location', { pathname: '/' })
      user.set(staff)

      await expect(api_fetch(path, { method: 'POST' })).rejects.toMatchObject({ status: 401 })

      expect(fetch_mock).toHaveBeenCalledTimes(1)
      expect(get(user)).toBeNull()
      expect(goto).toHaveBeenCalledExactlyOnceWith('/login')
    }
  )

  it('clears the user without navigating on a 401 while on /login', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(401, { message: 'Bad login' }))
    vi.stubGlobal('fetch', fetch_mock)
    vi.stubGlobal('location', { pathname: '/login' })
    user.set(staff)

    const error = await api_fetch('/v1/auth/staff/login', { method: 'POST' }).catch((e) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 401, message: 'Bad login' })
    expect(fetch_mock).toHaveBeenCalledTimes(1)
    expect(get(user)).toBeNull()
    expect(goto).not.toHaveBeenCalled()
  })

  it('does not navigate again on a 401 while already navigating to /login', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json_response(401, {})))
    vi.stubGlobal('location', { pathname: '/' })
    navigation_state.navigating.to = { url: new URL('https://admin.example.test/login') }
    user.set(staff)

    await expect(api_fetch('/v1/test', { method: 'GET' })).rejects.toBeInstanceOf(ApiError)

    expect(get(user)).toBeNull()
    expect(goto).not.toHaveBeenCalled()
  })

  it('keeps the user on a non-401 error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json_response(500, {})))
    vi.stubGlobal('location', { pathname: '/' })
    user.set(staff)

    await expect(api_fetch('/v1/test', { method: 'GET' })).rejects.toMatchObject({ status: 500 })

    expect(get(user)).toEqual(staff)
    expect(goto).not.toHaveBeenCalled()
  })
})

describe('api_upload', () => {
  it('sends the FormData with credentials and X-Requested-With, leaving Content-Type to the browser', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const body = make_cover_body()

    const result = api_upload('/v1/test', 'PUT', body)
    const xhr = await next_xhr(0)
    xhr.respond(200, { data: 1 })

    await expect(result).resolves.toEqual({ data: 1 })
    expect(xhr.method).toBe('PUT')
    expect(xhr.url).toBe('https://api.example.test/v1/test')
    expect(xhr.withCredentials).toBe(true)
    expect(xhr.request_headers.get('X-Requested-With')).toBe('XMLHttpRequest')
    expect(xhr.request_headers.get('Accept')).toBe('application/json')
    expect(xhr.request_headers.has('Content-Type')).toBe(false)
    expect(xhr.body).toBe(body)
  })

  it('reports upload progress that has a known total', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const on_progress = vi.fn()

    const result = api_upload('/v1/test', 'PUT', make_cover_body(), { on_progress })
    const xhr = await next_xhr(0)
    xhr.progress(0, 0, false)
    xhr.progress(512, 2048)
    xhr.progress(2048, 2048)
    xhr.respond(200, { data: 1 })
    await result

    expect(on_progress.mock.calls).toEqual([
      [{ loaded: 512, total: 2048 }],
      [{ loaded: 2048, total: 2048 }],
    ])
  })

  it('rejects with an ApiValidationError for a 400 with field errors', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const errors = [{ field: 'file', message: 'Unsupported image type.' }]

    const result = api_upload('/v1/test', 'PUT', make_cover_body())
    const xhr = await next_xhr(0)
    xhr.respond(400, { message: 'Invalid upload.', errors })

    const error = await result.catch((e) => e)
    expect(error).toBeInstanceOf(ApiValidationError)
    expect(error).toMatchObject({ message: 'Invalid upload.', errors })
  })

  it('rejects with the status and message of an error response and keeps the user', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    vi.stubGlobal('location', { pathname: '/' })
    user.set(staff)

    const result = api_upload('/v1/test', 'PUT', make_cover_body())
    const xhr = await next_xhr(0)
    xhr.respond(413, { message: 'File too large.' })

    const error = await result.catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 413, message: 'File too large.' })
    expect(get(user)).toEqual(staff)
    expect(goto).not.toHaveBeenCalled()
  })

  it('falls back to the status text for an error response without a JSON body', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)

    const result = api_upload('/v1/test', 'PUT', make_cover_body())
    const xhr = await next_xhr(0)
    xhr.respond(502, undefined, 'Bad Gateway')

    await expect(result).rejects.toMatchObject({ status: 502, message: 'Bad Gateway' })
  })

  it('rejects with a TypeError when the request fails on the network', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const fetch_mock = vi.fn()
    vi.stubGlobal('fetch', fetch_mock)
    user.set(staff)

    const result = api_upload('/v1/test', 'PUT', make_cover_body())
    const xhr = await next_xhr(0)
    xhr.fail()

    await expect(result).rejects.toBeInstanceOf(TypeError)
    expect(fetch_mock).not.toHaveBeenCalled()
    expect(get(user)).toEqual(staff)
  })

  it('aborts the request and rejects with an AbortError when the signal aborts', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const abort_controller = new AbortController()

    const result = api_upload('/v1/test', 'PUT', make_cover_body(), {
      abort_signal: abort_controller.signal,
    })
    const xhr = await next_xhr(0)
    abort_controller.abort()

    await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    expect(xhr.is_aborted).toBe(true)
  })

  it('sends nothing when the signal is already aborted', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const abort_controller = new AbortController()
    abort_controller.abort()

    await expect(
      api_upload('/v1/test', 'PUT', make_cover_body(), { abort_signal: abort_controller.signal })
    ).rejects.toMatchObject({ name: 'AbortError' })

    expect(FakeXhr.instances).toHaveLength(0)
  })

  it('refreshes the session on a 401 and resends the same FormData once', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: {} }))
    vi.stubGlobal('fetch', fetch_mock)
    vi.stubGlobal('location', { pathname: '/' })
    user.set(staff)
    const body = make_cover_body()
    const on_progress = vi.fn()

    const result = api_upload('/v1/test', 'PUT', body, { on_progress })
    const first = await next_xhr(0)
    first.progress(2048, 2048)
    first.respond(401, { message: 'Unauthorized' })
    const retry = await next_xhr(1)
    retry.progress(2048, 2048)
    retry.respond(200, { data: 1 })

    await expect(result).resolves.toEqual({ data: 1 })
    expect(fetch_mock).toHaveBeenCalledOnce()
    const refresh = get_call(fetch_mock, 0)
    expect(refresh.url).toBe('https://api.example.test/v1/auth/staff/refresh')
    expect(refresh.init.method).toBe('POST')
    expect(refresh.init.credentials).toBe('include')
    expect(retry.method).toBe('PUT')
    expect(retry.url).toBe('https://api.example.test/v1/test')
    expect(retry.withCredentials).toBe(true)
    expect(retry.request_headers.get('X-Requested-With')).toBe('XMLHttpRequest')
    expect(retry.request_headers.has('Content-Type')).toBe(false)
    expect(retry.body).toBe(body)
    expect(on_progress).toHaveBeenCalledTimes(2)
    expect(get(user)).toEqual(staff)
    expect(goto).not.toHaveBeenCalled()
  })

  it('ends the session without resending when the refresh fails', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const fetch_mock = vi.fn().mockResolvedValue(json_response(401, {}))
    vi.stubGlobal('fetch', fetch_mock)
    vi.stubGlobal('location', { pathname: '/' })
    user.set(staff)

    const result = api_upload('/v1/test', 'PUT', make_cover_body())
    const xhr = await next_xhr(0)
    xhr.respond(401, { message: 'Unauthorized' })

    await expect(result).rejects.toMatchObject({ status: 401, message: 'Unauthorized' })
    expect(fetch_mock).toHaveBeenCalledOnce()
    expect(FakeXhr.instances).toHaveLength(1)
    expect(get(user)).toBeNull()
    expect(goto).toHaveBeenCalledExactlyOnceWith('/login')
  })

  it('ends the session without refreshing again when the resent upload also returns 401', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: {} }))
    vi.stubGlobal('fetch', fetch_mock)
    vi.stubGlobal('location', { pathname: '/' })
    user.set(staff)

    const result = api_upload('/v1/test', 'PUT', make_cover_body())
    const first = await next_xhr(0)
    first.respond(401, {})
    const retry = await next_xhr(1)
    retry.respond(401, { message: 'Still unauthorized' })

    await expect(result).rejects.toMatchObject({ status: 401, message: 'Still unauthorized' })
    expect(fetch_mock).toHaveBeenCalledOnce()
    expect(FakeXhr.instances).toHaveLength(2)
    expect(get(user)).toBeNull()
    expect(goto).toHaveBeenCalledExactlyOnceWith('/login')
  })

  it('shares one refresh with a concurrent api_fetch that also gets a 401', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    let finish_refresh = (_: Response) => {}
    let is_retried = false
    const fetch_mock = vi.fn((url: URL) => {
      if (url.pathname === '/v1/auth/staff/refresh') {
        return new Promise<Response>((resolve) => (finish_refresh = resolve))
      }
      const response = is_retried ? json_response(200, { data: 'fetched' }) : json_response(401, {})
      is_retried = true
      return Promise.resolve(response)
    })
    vi.stubGlobal('fetch', fetch_mock)
    vi.stubGlobal('location', { pathname: '/' })
    user.set(staff)

    const results = Promise.all([
      api_upload('/v1/upload', 'PUT', make_cover_body()),
      api_fetch('/v1/fetch', { method: 'GET' }),
    ])
    const first = await next_xhr(0)
    first.respond(401, {})
    await vi.waitFor(() => expect(fetch_mock).toHaveBeenCalledTimes(2))
    finish_refresh(json_response(200, { data: {} }))
    const retry = await next_xhr(1)
    retry.respond(200, { data: 'uploaded' })

    await expect(results).resolves.toEqual([{ data: 'uploaded' }, { data: 'fetched' }])
    const urls = fetch_mock.mock.calls.map(([url]) => url.pathname)
    expect(urls.filter((path) => path === '/v1/auth/staff/refresh')).toHaveLength(1)
    expect(get(user)).toEqual(staff)
  })
})
