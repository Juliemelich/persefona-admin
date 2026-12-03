import { get } from 'svelte/store'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { goto } from '$app/navigation'
import { ApiError } from '$lib/errors'
import { user } from '$lib/stores/auth'
import { api_fetch } from './fetch'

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

afterEach(() => {
  vi.unstubAllGlobals()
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
    }
  )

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
