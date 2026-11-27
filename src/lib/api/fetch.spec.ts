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

  it('clears the user and navigates to /login on 401 without retrying', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(401, { message: 'Unauthorized' }))
    vi.stubGlobal('fetch', fetch_mock)
    vi.stubGlobal('location', { pathname: '/' })
    user.set(staff)

    await expect(api_fetch('/v1/test', { method: 'GET' })).rejects.toMatchObject({ status: 401 })

    expect(fetch_mock).toHaveBeenCalledTimes(1)
    expect(get(user)).toBeNull()
    expect(goto).toHaveBeenCalledExactlyOnceWith('/login')
  })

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
