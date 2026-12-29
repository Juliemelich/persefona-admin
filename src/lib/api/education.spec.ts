import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  delete_education_photo,
  get_education_page,
  patch_education_page,
  publish_education_page,
  put_education_photo,
  unpublish_education_page,
} from './education'
import { FakeXhr, next_xhr } from './fake_xhr'
import {
  delete_feedback,
  get_feedback,
  get_feedbacks,
  post_feedback,
  publish_feedback,
  put_feedback,
  put_feedback_order,
  unpublish_feedback,
} from './feedbacks'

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

const PATCH = { steps: [{ title: 'Název', text: 'Text' }] }
const FEEDBACK = {
  quote: 'Testovací záznam, není to citace',
  signature: '',
  course: '',
  consent_given_on: null,
  consent_form: null,
  consent_confirmed: false,
}

describe('education API', () => {
  it.each([
    ['GET', '/education-page', undefined, () => get_education_page()],
    ['PATCH', '/education-page', PATCH, () => patch_education_page(PATCH)],
    ['POST', '/education-page/publish', undefined, () => publish_education_page()],
    ['POST', '/education-page/unpublish', undefined, () => unpublish_education_page()],
    ['DELETE', '/education-page/image', undefined, () => delete_education_photo()],
    ['GET', '/course-feedbacks', undefined, () => get_feedbacks()],
    ['GET', '/course-feedbacks/7', undefined, () => get_feedback('7')],
    ['POST', '/course-feedbacks', FEEDBACK, () => post_feedback(FEEDBACK)],
    ['PUT', '/course-feedbacks/7', FEEDBACK, () => put_feedback('7', FEEDBACK)],
    ['PUT', '/course-feedbacks/order', { ids: ['9', '8'] }, () => put_feedback_order(['9', '8'])],
    ['POST', '/course-feedbacks/7/publish', undefined, () => publish_feedback('7')],
    ['POST', '/course-feedbacks/7/unpublish', undefined, () => unpublish_feedback('7')],
    ['DELETE', '/course-feedbacks/7', undefined, () => delete_feedback('7')],
  ])('%s %s', async (method, path, body, call) => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ data: {} }))
    vi.stubGlobal('fetch', fetch)
    await call()
    const [url, options] = fetch.mock.calls[0]
    expect(String(url)).toBe(`https://api.example.test/v1/admin${path}`)
    expect(options.method).toBe(method)
    expect(options.credentials).toBe('include')
    expect(options.headers.has('X-Requested-With')).toBe(method !== 'GET')
    expect(options.body && JSON.parse(options.body)).toEqual(body)
  })

  it('sends the photo with its description', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const file = new File([new Uint8Array([1])], 'kurz.jpg', { type: 'image/jpeg' })
    const result = put_education_photo(file, 'Učebna')
    const xhr = await next_xhr(0)
    xhr.respond(200, { data: {} })
    await result
    expect([xhr.method, xhr.url]).toEqual([
      'PUT',
      'https://api.example.test/v1/admin/education-page/image',
    ])
    expect((xhr.body as FormData).get('alt')).toBe('Učebna')
    expect((xhr.body as FormData).get('file')).toBeInstanceOf(File)
  })
})
