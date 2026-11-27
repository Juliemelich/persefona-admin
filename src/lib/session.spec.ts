import { get } from 'svelte/store'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { get_session } from '$lib/api/auth'
import { ApiError } from '$lib/errors'
import { user } from '$lib/stores/auth'
import { load_session } from './session'

vi.mock('$lib/api/auth', () => ({ get_session: vi.fn() }))

const cached_staff = { id: 1, email: 'old@example.test', full_name: 'Old Name' }
const fresh_staff = { id: 1, email: 'new@example.test', full_name: 'New Name' }

afterEach(() => {
  vi.mocked(get_session).mockReset()
  vi.restoreAllMocks()
  user.set(null)
})

describe('load_session', () => {
  it('revalidates a cached user against the API and replaces it', async () => {
    vi.mocked(get_session).mockResolvedValue({ data: fresh_staff })
    user.set(cached_staff)

    await expect(load_session()).resolves.toEqual(fresh_staff)

    expect(get_session).toHaveBeenCalledOnce()
    expect(get(user)).toEqual(fresh_staff)
  })

  it('clears a cached user when the API rejects the session', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_session).mockRejectedValue(new ApiError('Unauthorized', 401))
    user.set(cached_staff)

    await expect(load_session()).resolves.toBeNull()

    expect(get_session).toHaveBeenCalledOnce()
    expect(get(user)).toBeNull()
  })
})
