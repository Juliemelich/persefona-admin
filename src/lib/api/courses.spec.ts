import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdminCourse } from '../../types/course'
import { get_all_courses, put_course, put_course_order } from './courses'

vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_API_BASE_URL: 'https://api.example.test' },
}))
vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }))
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }))
vi.mock('$app/state', () => ({ navigating: { to: null } }))

function make_course(id: number, position = id): AdminCourse {
  return {
    id: String(id),
    author_id: 1,
    status: 'draft',
    position,
    slug: `kurz-${id}`,
    field: '',
    title: `Kurz ${id}`,
    lead: '',
    hours: '',
    meta: [],
    detail_lead: '',
    for_whom: [],
    outcome: [],
    program: [],
    lektor: '',
    published_at: null,
    first_published_at: null,
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-01-02T03:04:05Z',
  }
}

function json_response(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('get_all_courses', () => {
  it('reads every page of drafts and published courses together, in the order of the website', async () => {
    const first_page = Array.from({ length: 100 }, (_, index) => make_course(index + 1))
    const fetch_mock = vi
      .fn()
      .mockResolvedValueOnce(json_response(200, { data: first_page }))
      .mockResolvedValueOnce(json_response(200, { data: [make_course(101, -1)] }))
    vi.stubGlobal('fetch', fetch_mock)

    const courses = await get_all_courses()

    expect(fetch_mock.mock.calls.map(([url]) => (url as URL).toString())).toEqual([
      'https://api.example.test/v1/admin/courses?limit=100&offset=0',
      'https://api.example.test/v1/admin/courses?limit=100&offset=100',
    ])
    expect(courses).toHaveLength(101)
    expect(courses[0].id).toBe('101')
  })

  it('stops when a full page brings nothing new', async () => {
    const page = Array.from({ length: 100 }, (_, index) => make_course(index + 1))
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => Promise.resolve(json_response(200, { data: page })))
    )

    await expect(get_all_courses()).rejects.toThrow('did not advance')
  })
})

describe('course writes', () => {
  it('saves the order with every id, credentials and X-Requested-With', async () => {
    const fetch_mock = vi
      .fn()
      .mockResolvedValue(json_response(200, { data: [make_course(3), make_course(7)] }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(put_course_order(['3', '7'])).resolves.toEqual({
      data: [make_course(3), make_course(7)],
    })

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('https://api.example.test/v1/admin/courses/order')
    expect(init.method).toBe('PUT')
    expect(init.credentials).toBe('include')
    expect(JSON.parse(init.body as string)).toEqual({ ids: ['3', '7'] })
    expect(new Headers(init.headers).get('X-Requested-With')).toBe('XMLHttpRequest')
  })

  it('turns a validation response into field errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        json_response(400, {
          message: 'Validation failed.',
          errors: [{ field: 'meta[0]', message: 'Must not repeat hours.' }],
        })
      )
    )

    await expect(
      put_course('7', {
        field: '',
        title: 'Kurz',
        lead: '',
        hours: 'Jednodenní',
        meta: ['Jednodenní'],
        detail_lead: '',
        for_whom: [],
        outcome: [],
        program: [],
        lektor: '',
      })
    ).rejects.toMatchObject({
      name: 'ApiValidationError',
      errors: [{ field: 'meta[0]', message: 'Must not repeat hours.' }],
    })
  })
})
