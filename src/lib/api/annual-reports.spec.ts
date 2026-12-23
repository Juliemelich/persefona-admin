import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdminAnnualReport } from '../../types/annual-report'
import {
  delete_annual_report,
  get_annual_report_file_url,
  get_annual_reports,
  patch_annual_report,
  post_annual_report,
  publish_annual_report,
  put_annual_report_file,
  unpublish_annual_report,
} from './annual-reports'
import { FakeXhr, next_xhr } from './fake_xhr'

vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_API_BASE_URL: 'https://api.example.test' },
}))
vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }))
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }))
vi.mock('$app/state', () => ({ navigating: { to: null } }))

const REPORT: AdminAnnualReport = {
  id: '7',
  year: 2024,
  title: 'Výroční zpráva 2024',
  status: 'draft',
  file_url: null,
  file_size_bytes: null,
  published_at: null,
  created_at: '2026-01-02T03:04:05Z',
  updated_at: '2026-01-02T03:04:05Z',
}

function json_response(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function stub_fetch(response: Response) {
  const fetch_mock = vi.fn().mockResolvedValue(response)
  vi.stubGlobal('fetch', fetch_mock)
  return () => fetch_mock.mock.calls[0] as [URL, RequestInit]
}

afterEach(() => {
  vi.unstubAllGlobals()
  FakeXhr.instances = []
})

describe('annual reports API', () => {
  it('lists the reports with credentials and no X-Requested-With', async () => {
    const call = stub_fetch(json_response(200, { data: [REPORT] }))

    await expect(get_annual_reports()).resolves.toEqual({ data: [REPORT] })

    const [url, init] = call()
    expect(url.toString()).toBe('https://api.example.test/v1/admin/annual-reports')
    expect(init.method).toBe('GET')
    expect(init.credentials).toBe('include')
    expect(new Headers(init.headers).has('X-Requested-With')).toBe(false)
  })

  it('creates a draft with POST and the year only', async () => {
    const call = stub_fetch(json_response(201, { data: REPORT }))

    await post_annual_report({ year: 2024 })

    const [url, init] = call()
    expect(url.toString()).toBe('https://api.example.test/v1/admin/annual-reports')
    expect(init.method).toBe('POST')
    expect(init.body).toBe('{"year":2024}')
    expect(new Headers(init.headers).get('X-Requested-With')).toBe('XMLHttpRequest')
  })

  it('changes the year with PATCH', async () => {
    const call = stub_fetch(json_response(200, { data: REPORT }))

    await patch_annual_report('7', { year: 2023 })

    const [url, init] = call()
    expect(url.toString()).toBe('https://api.example.test/v1/admin/annual-reports/7')
    expect(init.method).toBe('PATCH')
    expect(init.body).toBe('{"year":2023}')
  })

  it.each([
    ['publish', publish_annual_report, '/7/publish', 'POST'],
    ['unpublish', unpublish_annual_report, '/7/unpublish', 'POST'],
  ] as const)('%ss with %s', async (_, request, suffix, method) => {
    const call = stub_fetch(json_response(200, { data: REPORT }))

    await request('7')

    const [url, init] = call()
    expect(url.toString()).toBe(`https://api.example.test/v1/admin/annual-reports${suffix}`)
    expect(init.method).toBe(method)
  })

  it('deletes with DELETE and an empty answer', async () => {
    const call = stub_fetch(new Response(null, { status: 204 }))

    await expect(delete_annual_report('7')).resolves.toBeUndefined()

    const [url, init] = call()
    expect(url.toString()).toBe('https://api.example.test/v1/admin/annual-reports/7')
    expect(init.method).toBe('DELETE')
  })

  it('builds the staff file address, which works for drafts too', () => {
    expect(get_annual_report_file_url('7')).toBe(
      'https://api.example.test/v1/admin/annual-reports/7/file'
    )
  })
})

describe('annual report file upload', () => {
  it('sends the PDF as the multipart field "file" with PUT and reports progress', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const file = new File([new Uint8Array([37, 80, 68, 70])], 'zprava.pdf', {
      type: 'application/pdf',
    })
    const on_progress = vi.fn()

    const result = put_annual_report_file('7', file, { on_progress })
    const xhr = await next_xhr(0)
    xhr.progress(4, 4)
    xhr.respond(200, { data: REPORT })

    await expect(result).resolves.toEqual({ data: REPORT })
    expect(xhr.method).toBe('PUT')
    expect(xhr.url).toBe('https://api.example.test/v1/admin/annual-reports/7/file')
    expect(xhr.withCredentials).toBe(true)
    expect(xhr.request_headers.get('X-Requested-With')).toBe('XMLHttpRequest')
    expect([...(xhr.body as FormData).keys()]).toEqual(['file'])
    expect(on_progress).toHaveBeenCalledWith({ loaded: 4, total: 4 })
  })
})
