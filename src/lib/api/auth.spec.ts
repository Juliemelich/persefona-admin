import { get } from 'svelte/store'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { goto } from '$app/navigation'
import { ApiError } from '$lib/errors'
import { user } from '$lib/stores/auth'
import * as auth_api from './auth'

vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_API_BASE_URL: 'https://api.example.test' },
}))
vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }))
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }))
vi.mock('$app/state', () => ({ navigating: { to: null } }))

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
  user.set(null)
})

describe('own profile API', () => {
  it('changes the email with a credentialed PATCH that carries X-Requested-With', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: staff }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(
      auth_api.patch_profile_email({ email: 'new@example.test', current_password: 'secret' })
    ).resolves.toEqual({ data: staff })

    const call = get_call(fetch_mock, 0)
    expect(call.url).toBe('https://api.example.test/v1/auth/staff/profile/email')
    expect(call.init.method).toBe('PATCH')
    expect(call.init.credentials).toBe('include')
    expect(call.headers.get('X-Requested-With')).toBe('XMLHttpRequest')
    expect(JSON.parse(call.init.body as string)).toEqual({
      email: 'new@example.test',
      current_password: 'secret',
    })
  })

  it('changes the password with a credentialed PATCH and returns the session body', async () => {
    const session = { staff, access_expires_in: 900, refresh_expires_in: 604800 }
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: session }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(
      auth_api.patch_profile_password({ current_password: 'old', new_password: 'a new passphrase' })
    ).resolves.toEqual({ data: session })

    const call = get_call(fetch_mock, 0)
    expect(call.url).toBe('https://api.example.test/v1/auth/staff/profile/password')
    expect(call.init.method).toBe('PATCH')
    expect(call.init.credentials).toBe('include')
    expect(call.headers.get('X-Requested-With')).toBe('XMLHttpRequest')
    expect(JSON.parse(call.init.body as string)).toEqual({
      current_password: 'old',
      new_password: 'a new passphrase',
    })
  })

  // A wrong current password is 403: the session is fine, so there is no refresh and no logout.
  it.each([
    ['email', () => auth_api.patch_profile_email({ email: 'a@b.cz', current_password: 'x' })],
    [
      'password',
      () => auth_api.patch_profile_password({ current_password: 'x', new_password: 'y' }),
    ],
  ])('neither refreshes nor ends the session on a 403 from the %s change', async (_, call) => {
    const fetch_mock = vi
      .fn()
      .mockResolvedValue(json_response(403, { message: 'Current password is incorrect.' }))
    vi.stubGlobal('fetch', fetch_mock)
    user.set(staff)

    await expect(call()).rejects.toMatchObject({ status: 403 })

    expect(fetch_mock).toHaveBeenCalledOnce()
    expect(get(user)).toEqual(staff)
    expect(goto).not.toHaveBeenCalled()
  })

  it('reports a throttled attempt as a 429 without ending the session', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json_response(429, { message: 'Too many failed attempts.' }))
    )
    user.set(staff)

    const error = await auth_api
      .patch_profile_password({ current_password: 'x', new_password: 'y' })
      .catch((error: unknown) => error)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 429 })
    expect(get(user)).toEqual(staff)
    expect(goto).not.toHaveBeenCalled()
  })

  // An expired access token is still a genuine 401: one refresh, then the same change again.
  it('refreshes once on a genuine 401 and retries the change', async () => {
    const fetch_mock = vi
      .fn()
      .mockResolvedValueOnce(json_response(401, { message: 'Unauthorized.' }))
      .mockResolvedValueOnce(json_response(200, { data: {} }))
      .mockResolvedValueOnce(json_response(200, { data: staff }))
    vi.stubGlobal('fetch', fetch_mock)

    await auth_api.patch_profile_email({ email: 'new@example.test', current_password: 'secret' })

    expect(get_call(fetch_mock, 1).url).toBe('https://api.example.test/v1/auth/staff/refresh')
    expect(get_call(fetch_mock, 2).url).toBe('https://api.example.test/v1/auth/staff/profile/email')
    expect(get_call(fetch_mock, 2).init.body).toBe(get_call(fetch_mock, 0).init.body)
  })
})
