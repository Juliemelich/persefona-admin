import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdminContactsPage } from '../../types/contacts-page'
import {
  delete_contacts_page_translation,
  get_contacts_page,
  patch_contacts_page,
  publish_contacts_page_translation,
  put_contacts_page_translation,
  unpublish_contacts_page_translation,
} from './contacts-page'

vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_API_BASE_URL: 'https://api.example.test' },
}))
vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }))
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }))
vi.mock('$app/state', () => ({ navigating: { to: null } }))

const PAGE: AdminContactsPage = {
  office_hours: [{ day: 1, opens_at: '09:00', closes_at: '17:00' }],
  office_note: '',
  directions_html: '',
  outreach_html: '',
  created_at: '2026-01-02T03:04:05Z',
  updated_at: '2026-01-02T03:04:05Z',
  translations: {
    en: {
      status: 'missing',
      is_outdated: false,
      office_note: '',
      directions_html: '',
      outreach_html: '',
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
})

describe('contacts page API', () => {
  it('loads the page with credentials and no X-Requested-With', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: PAGE }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(get_contacts_page()).resolves.toEqual({ data: PAGE })

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('https://api.example.test/v1/admin/contacts-page')
    expect(init.method).toBe('GET')
    expect(init.credentials).toBe('include')
    expect(new Headers(init.headers).has('X-Requested-With')).toBe(false)
  })

  it('sends only the given fields with PATCH, empty ones included', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: PAGE }))
    vi.stubGlobal('fetch', fetch_mock)

    await patch_contacts_page({ office_hours: [], office_note: '' })

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('https://api.example.test/v1/admin/contacts-page')
    expect(init.method).toBe('PATCH')
    expect(init.body).toBe('{"office_hours":[],"office_note":""}')
    expect(new Headers(init.headers).get('X-Requested-With')).toBe('XMLHttpRequest')
  })
})

describe('contacts page translation API', () => {
  const REQUEST = { office_note: 'Closed', directions_html: '', outreach_html: '' }

  it.each([
    ['PUT', '', () => put_contacts_page_translation(REQUEST), JSON.stringify(REQUEST)],
    ['DELETE', '', () => delete_contacts_page_translation(), undefined],
    ['POST', '/publish', () => publish_contacts_page_translation(), undefined],
    ['POST', '/unpublish', () => unpublish_contacts_page_translation(), undefined],
  ])('sends %s to the English translation%s', async (method, suffix, call, body) => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: PAGE }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(call()).resolves.toEqual({ data: PAGE })

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe(
      `https://api.example.test/v1/admin/contacts-page/translations/en${suffix}`
    )
    expect(init.method).toBe(method)
    expect(init.body).toBe(body)
    expect(new Headers(init.headers).get('X-Requested-With')).toBe('XMLHttpRequest')
  })
})
