import { get } from 'svelte/store'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { get_session } from '$lib/api/auth'
import { ApiError } from '$lib/errors'
import { user } from '$lib/stores/auth'
import { load } from './+layout'

vi.mock('$lib/api/auth', () => ({ get_session: vi.fn() }))
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }))

type LayoutLoadEvent = Parameters<typeof load>[0]

function run_load(pathname: string) {
  return load({ url: new URL(pathname, 'https://admin.example.test') } as LayoutLoadEvent)
}

afterEach(() => {
  vi.mocked(get_session).mockReset()
  vi.restoreAllMocks()
  user.set(null)
})

describe('layout guard', () => {
  it('redirects to /login when the API says a cached session is no longer valid', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_session).mockRejectedValue(new ApiError('Unauthorized', 401))
    user.set({ id: 1, email: 'staff@example.test', full_name: 'Staff Member' })

    await expect(run_load('/')).rejects.toMatchObject({ status: 302, location: '/login' })

    expect(get_session).toHaveBeenCalledOnce()
    expect(get(user)).toBeNull()
  })

  it('protects the profile page like every other page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_session).mockRejectedValue(new ApiError('Unauthorized', 401))

    await expect(run_load('/profile')).rejects.toMatchObject({ status: 302, location: '/login' })
  })

  it('lets the login page load without a session', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_session).mockRejectedValue(new ApiError('Unauthorized', 401))

    await expect(run_load('/login')).resolves.toBeUndefined()
  })
})
