import { afterEach, describe, expect, it, vi } from 'vitest'
import { FakeXhr, next_xhr } from './fake_xhr'
import {
  delete_funder,
  delete_funder_logo,
  get_funders,
  patch_funder,
  post_funder,
  put_funder_logo,
} from './funders'
import { delete_project, get_projects, patch_project, post_project } from './projects'
import {
  delete_support_year,
  get_support_years,
  patch_support_year,
  post_support_year,
  publish_support_year,
  put_support_year_projects,
  unpublish_support_year,
} from './support-years'

vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_API_BASE_URL: 'https://api.example.test' },
}))
vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }))
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }))
vi.mock('$app/state', () => ({ navigating: { to: null } }))

function stub_fetch(status = 200, body: unknown = { data: {} }) {
  const fetch_mock = vi.fn().mockResolvedValue(
    status === 204
      ? new Response(null, { status })
      : new Response(JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json' },
        })
  )
  vi.stubGlobal('fetch', fetch_mock)
  return () => {
    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    return {
      url: url.toString(),
      method: init.method,
      body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
      has_csrf_header: new Headers(init.headers).get('X-Requested-With') === 'XMLHttpRequest',
      credentials: init.credentials,
    }
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  FakeXhr.instances = []
})

const BASE = 'https://api.example.test/v1/admin'

describe('support API calls', () => {
  it.each([
    ['get_funders', () => get_funders(), 'GET', `${BASE}/funders`, undefined],
    [
      'post_funder',
      () => post_funder({ name: 'Nadace', logo_alt: null }),
      'POST',
      `${BASE}/funders`,
      { name: 'Nadace', logo_alt: null },
    ],
    [
      'patch_funder',
      () => patch_funder('3', { name: 'N' }),
      'PATCH',
      `${BASE}/funders/3`,
      { name: 'N' },
    ],
    [
      'delete_funder_logo',
      () => delete_funder_logo('3'),
      'DELETE',
      `${BASE}/funders/3/logo`,
      undefined,
    ],
    ['get_projects', () => get_projects(), 'GET', `${BASE}/projects`, undefined],
    [
      'post_project',
      () => post_project({ title: 'P', ends_on: null, funder_id: null }),
      'POST',
      `${BASE}/projects`,
      { title: 'P', ends_on: null, funder_id: null },
    ],
    [
      'patch_project',
      () => patch_project('12', { perex: 'x' }),
      'PATCH',
      `${BASE}/projects/12`,
      { perex: 'x' },
    ],
    ['get_support_years', () => get_support_years(), 'GET', `${BASE}/support-years`, undefined],
    [
      'post_support_year',
      () => post_support_year({ year: 2026, intro: '' }),
      'POST',
      `${BASE}/support-years`,
      { year: 2026, intro: '' },
    ],
    [
      'patch_support_year',
      () => patch_support_year('4', { intro: 'Úvod' }),
      'PATCH',
      `${BASE}/support-years/4`,
      { intro: 'Úvod' },
    ],
    [
      'put_support_year_projects',
      () => put_support_year_projects('4', { project_ids: ['2', '1'] }),
      'PUT',
      `${BASE}/support-years/4/projects`,
      { project_ids: ['2', '1'] },
    ],
    [
      'publish_support_year',
      () => publish_support_year('4'),
      'POST',
      `${BASE}/support-years/4/publish`,
      undefined,
    ],
    [
      'unpublish_support_year',
      () => unpublish_support_year('4'),
      'POST',
      `${BASE}/support-years/4/unpublish`,
      undefined,
    ],
  ])('%s', async (_name, call, method, url, body) => {
    const request = stub_fetch()
    await call()
    const sent = request()
    expect(sent.method).toBe(method)
    expect(sent.url).toBe(url)
    expect(sent.body).toEqual(body)
    expect(sent.credentials).toBe('include')
    expect(sent.has_csrf_header).toBe(method !== 'GET')
  })

  it.each([
    ['funder', () => delete_funder('3'), `${BASE}/funders/3`],
    ['project', () => delete_project('12'), `${BASE}/projects/12`],
    ['support year', () => delete_support_year('4'), `${BASE}/support-years/4`],
  ])('deletes a %s with an empty 204', async (_name, call, url) => {
    const request = stub_fetch(204)
    await expect(call()).resolves.toBeUndefined()
    expect(request()).toMatchObject({ method: 'DELETE', url, has_csrf_header: true })
  })
})

describe('funder logo upload', () => {
  it('sends the logo as the multipart field "file" with PUT', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const file = new File([new Uint8Array([137, 80, 78, 71])], 'logo.png', { type: 'image/png' })

    const result = put_funder_logo('3', file)
    const xhr = await next_xhr(0)
    xhr.respond(200, { data: { id: '3' } })

    await expect(result).resolves.toEqual({ data: { id: '3' } })
    expect(xhr.method).toBe('PUT')
    expect(xhr.url).toBe(`${BASE}/funders/3/logo`)
    expect(xhr.withCredentials).toBe(true)
    expect(xhr.request_headers.get('X-Requested-With')).toBe('XMLHttpRequest')
    expect([...(xhr.body as FormData).keys()]).toEqual(['file'])
  })
})
