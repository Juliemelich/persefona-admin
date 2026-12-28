import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdminAboutPage } from '../../types/about-page'
import {
  delete_about_page_photo,
  delete_about_page_translation,
  get_about_page,
  patch_about_page,
  publish_about_page_translation,
  put_about_page_photo,
  put_about_page_translation,
  unpublish_about_page_translation,
} from './about-page'
import { FakeXhr, next_xhr } from './fake_xhr'

vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_API_BASE_URL: 'https://api.example.test' },
}))
vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }))
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }))
vi.mock('$app/state', () => ({ navigating: { to: null } }))

const PAGE: AdminAboutPage = {
  text_html: '<p>Text</p>',
  stats_year: 2020,
  stats: [{ value: '458', label: 'klientů' }],
  photo_url: null,
  photo_url_large: null,
  photo_alt: '',
  created_at: '2026-01-02T03:04:05Z',
  updated_at: '2026-01-02T03:04:05Z',
  translations: {
    en: {
      status: 'missing',
      is_outdated: false,
      text_html: '',
      stats_labels: [],
      photo_alt: '',
      published_at: null,
      created_at: null,
      updated_at: null,
    },
  },
}

function json_response(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  FakeXhr.instances = []
})

describe('about page API', () => {
  it('loads the page with credentials and no X-Requested-With', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: PAGE }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(get_about_page()).resolves.toEqual({ data: PAGE })

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('https://api.example.test/v1/admin/about-page')
    expect(init.method).toBe('GET')
    expect(init.credentials).toBe('include')
    expect(new Headers(init.headers).has('X-Requested-With')).toBe(false)
  })

  it('sends only the given fields with PATCH, null included', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: PAGE }))
    vi.stubGlobal('fetch', fetch_mock)

    await patch_about_page({ stats_year: null, stats: [] })

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('https://api.example.test/v1/admin/about-page')
    expect(init.method).toBe('PATCH')
    expect(init.body).toBe('{"stats_year":null,"stats":[]}')
    expect(new Headers(init.headers).get('X-Requested-With')).toBe('XMLHttpRequest')
  })

  it('removes the photo with DELETE', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: PAGE }))
    vi.stubGlobal('fetch', fetch_mock)

    await delete_about_page_photo()

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('https://api.example.test/v1/admin/about-page/image')
    expect(init.method).toBe('DELETE')
  })
})

describe('about page translation API', () => {
  const REQUEST = { text_html: '<p>Text</p>', stats_labels: [], photo_alt: '' }

  it.each([
    ['PUT', '', () => put_about_page_translation(REQUEST), JSON.stringify(REQUEST)],
    ['DELETE', '', () => delete_about_page_translation(), undefined],
    ['POST', '/publish', () => publish_about_page_translation(), undefined],
    ['POST', '/unpublish', () => unpublish_about_page_translation(), undefined],
  ])('sends %s to the English translation%s', async (method, suffix, call, body) => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: PAGE }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(call()).resolves.toEqual({ data: PAGE })

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe(
      `https://api.example.test/v1/admin/about-page/translations/en${suffix}`
    )
    expect(init.method).toBe(method)
    expect(init.body).toBe(body)
    expect(new Headers(init.headers).get('X-Requested-With')).toBe('XMLHttpRequest')
  })
})

describe('about page photo upload', () => {
  it('sends the file and the alt as multipart fields with PUT and reports progress', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const file = new File([new Uint8Array([1, 2, 3])], 'poradna.jpg', { type: 'image/jpeg' })
    const on_progress = vi.fn()

    const result = put_about_page_photo(file, 'Poradenská místnost', { on_progress })
    const xhr = await next_xhr(0)
    xhr.progress(3, 3)
    xhr.respond(200, { data: PAGE })

    await expect(result).resolves.toEqual({ data: PAGE })
    expect(xhr.method).toBe('PUT')
    expect(xhr.url).toBe('https://api.example.test/v1/admin/about-page/image')
    expect(xhr.withCredentials).toBe(true)
    expect(xhr.request_headers.get('X-Requested-With')).toBe('XMLHttpRequest')
    expect(xhr.request_headers.has('Content-Type')).toBe(false)
    const body = xhr.body as FormData
    expect([...body.keys()]).toEqual(['file', 'alt'])
    expect(body.get('alt')).toBe('Poradenská místnost')
    expect(on_progress).toHaveBeenCalledWith({ loaded: 3, total: 3 })
  })

  it('leaves the alt out when it is empty, so the API uses the stored one', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const file = new File([new Uint8Array([1])], 'poradna.jpg', { type: 'image/jpeg' })

    const result = put_about_page_photo(file, '')
    const xhr = await next_xhr(0)
    xhr.respond(200, { data: PAGE })

    await result
    expect([...(xhr.body as FormData).keys()]).toEqual(['file'])
  })
})
