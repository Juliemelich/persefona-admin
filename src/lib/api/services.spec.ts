import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  delete_service,
  delete_service_translation,
  get_service,
  get_services,
  post_service,
  publish_service,
  publish_service_translation,
  put_service,
  put_service_order,
  put_service_translation,
  unpublish_service,
  unpublish_service_translation,
} from './services'

vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_API_BASE_URL: 'https://api.example.test' },
}))
vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }))
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }))
vi.mock('$app/state', () => ({ navigating: { to: null } }))

afterEach(() => vi.unstubAllGlobals())

const TEXTS = { title: 'Poradenství', eyebrow: '', description: '', tags: [], detail_html: '' }
const SERVICE = { ...TEXTS, group: 'violence' } as const
const ORDER = { group: 'anger' as const, ids: ['9', '8'] }

describe('services API', () => {
  it.each([
    ['GET', '', undefined, () => get_services()],
    ['GET', '/7', undefined, () => get_service('7')],
    ['POST', '', SERVICE, () => post_service(SERVICE)],
    ['PUT', '/7', SERVICE, () => put_service('7', SERVICE)],
    ['PUT', '/order', ORDER, () => put_service_order(ORDER)],
    ['POST', '/7/publish', undefined, () => publish_service('7')],
    ['POST', '/7/unpublish', undefined, () => unpublish_service('7')],
    ['DELETE', '/7', undefined, () => delete_service('7')],
    ['PUT', '/7/translations/en', TEXTS, () => put_service_translation('7', TEXTS)],
    ['POST', '/7/translations/en/publish', undefined, () => publish_service_translation('7')],
    ['POST', '/7/translations/en/unpublish', undefined, () => unpublish_service_translation('7')],
    ['DELETE', '/7/translations/en', undefined, () => delete_service_translation('7')],
  ])('%s /services%s', async (method, path, body, call) => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ data: {} }))
    vi.stubGlobal('fetch', fetch)
    await call()
    const [url, options] = fetch.mock.calls[0]
    expect(String(url)).toBe(`https://api.example.test/v1/admin/services${path}`)
    expect(options.method).toBe(method)
    expect(options.credentials).toBe('include')
    expect(options.headers.has('X-Requested-With')).toBe(method !== 'GET')
    expect(options.body && JSON.parse(options.body)).toEqual(body)
  })
})
