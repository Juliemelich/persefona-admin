import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  delete_document,
  get_document_file_url,
  get_documents,
  post_document,
  publish_document,
  put_document,
  put_document_file,
  put_document_placements,
  unpublish_document,
} from './documents'
import type { PutRecordPlacementsRequest } from '../../types/api'
import { FakeXhr, next_xhr } from './fake_xhr'
import {
  delete_page,
  get_pages,
  post_page,
  publish_page,
  put_page,
  put_page_documents,
  put_page_placements,
  unpublish_page,
} from './pages'
import { get_placement, put_placement } from './placements'

vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_API_BASE_URL: 'https://api.example.test' },
}))
vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }))
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }))
vi.mock('$app/state', () => ({ navigating: { to: null } }))

afterEach(() => {
  vi.unstubAllGlobals()
  FakeXhr.instances = []
})

const PAGE = { title: 'Stížnosti', lead: '', content_html: '', effective_on: null }
const DOCUMENT = { title: 'Formulář', language: 'cs' } as const
const PLACES: PutRecordPlacementsRequest = { placements: ['legal', 'help_violence'] }
const ITEMS = { items: [{ kind: 'page', id: '3' }] } as const

describe('pages, documents and placements API', () => {
  it.each([
    ['GET', '/pages', undefined, () => get_pages()],
    ['POST', '/pages', PAGE, () => post_page(PAGE)],
    ['PUT', '/pages/3', PAGE, () => put_page('3', PAGE)],
    [
      'PUT',
      '/pages/3/documents',
      { document_ids: ['7', '4'] },
      () => put_page_documents('3', { document_ids: ['7', '4'] }),
    ],
    ['PUT', '/pages/3/placements', PLACES, () => put_page_placements('3', PLACES)],
    ['POST', '/pages/3/publish', undefined, () => publish_page('3')],
    ['POST', '/pages/3/unpublish', undefined, () => unpublish_page('3')],
    ['DELETE', '/pages/3', undefined, () => delete_page('3')],
    ['GET', '/documents', undefined, () => get_documents()],
    ['POST', '/documents', DOCUMENT, () => post_document(DOCUMENT)],
    ['PUT', '/documents/7', DOCUMENT, () => put_document('7', DOCUMENT)],
    ['PUT', '/documents/7/placements', PLACES, () => put_document_placements('7', PLACES)],
    ['POST', '/documents/7/publish', undefined, () => publish_document('7')],
    ['POST', '/documents/7/unpublish', undefined, () => unpublish_document('7')],
    ['DELETE', '/documents/7', undefined, () => delete_document('7')],
    ['GET', '/placements/legal', undefined, () => get_placement('legal')],
    [
      'PUT',
      '/placements/help_anger',
      ITEMS,
      () => put_placement('help_anger', { items: [{ kind: 'page', id: '3' }] }),
    ],
  ] as const)('%s %s', async (method, path, body, request) => {
    const fetch_mock = vi.fn().mockResolvedValue(
      new Response('{"data":{}}', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    )
    vi.stubGlobal('fetch', fetch_mock)

    await request()

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe(`https://api.example.test/v1/admin${path}`)
    expect(init.method).toBe(method)
    expect(init.credentials).toBe('include')
    expect(init.body === undefined ? undefined : JSON.parse(String(init.body))).toEqual(body)
    expect(new Headers(init.headers).has('X-Requested-With')).toBe(method !== 'GET')
  })

  it('opens the file through the staff route, which works for drafts', () => {
    expect(get_document_file_url('7')).toBe('https://api.example.test/v1/admin/documents/7/file')
  })
})

describe('document upload', () => {
  it('sends the PDF as the multipart field "file" with PUT', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const file = new File(['%PDF'], 'formular.pdf', { type: 'application/pdf' })

    const result = put_document_file('7', file)
    const xhr = await next_xhr(0)
    xhr.respond(200, { data: {} })

    await expect(result).resolves.toEqual({ data: {} })
    expect(xhr.method).toBe('PUT')
    expect(xhr.url).toBe('https://api.example.test/v1/admin/documents/7/file')
    expect(xhr.withCredentials).toBe(true)
    expect(xhr.request_headers.get('X-Requested-With')).toBe('XMLHttpRequest')
    expect([...(xhr.body as FormData).keys()]).toEqual(['file'])
  })
})
