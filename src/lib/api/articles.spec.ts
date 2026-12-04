import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdminArticle } from '../../types/article'
import {
  delete_article,
  delete_article_cover,
  get_all_articles,
  get_article,
  get_articles,
  post_article,
  publish_article,
  put_article,
  put_article_cover,
  unpublish_article,
} from './articles'
import { FakeXhr, next_xhr } from './fake_xhr'

vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_API_BASE_URL: 'https://api.example.test' },
}))
vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }))
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }))
vi.mock('$app/state', () => ({ navigating: { to: null } }))

function make_article(id: number): AdminArticle {
  return {
    id: String(id),
    author_id: 1,
    status: 'draft',
    language: 'cs',
    slug: `clanek-${id}`,
    title: `Článek ${id}`,
    perex: '',
    content_html: '',
    reading_minutes: 1,
    is_machine_translated: false,
    cover_image_url: null,
    cover_image_alt: null,
    published_at: null,
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-01-02T03:04:05Z',
  }
}

function make_articles(first_id: number, count: number) {
  return Array.from({ length: count }, (_, index) => make_article(first_id + index))
}

function json_response(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function get_urls(fetch_mock: ReturnType<typeof vi.fn>) {
  return fetch_mock.mock.calls.map(([url]) => (url as URL).toString())
}

afterEach(() => {
  vi.unstubAllGlobals()
  FakeXhr.instances = []
})

describe('get_articles', () => {
  it('sends the filters as query parameters with credentials and no X-Requested-With', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: [] }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(get_articles({ status: 'published', limit: 100, offset: 200 })).resolves.toEqual({
      data: [],
    })

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe(
      'https://api.example.test/v1/admin/articles?status=published&limit=100&offset=200'
    )
    expect(init.method).toBe('GET')
    expect(init.credentials).toBe('include')
    expect(new Headers(init.headers).has('X-Requested-With')).toBe(false)
  })

  it('sends no query string without filters', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: [] }))
    vi.stubGlobal('fetch', fetch_mock)

    await get_articles()

    expect(get_urls(fetch_mock)).toEqual(['https://api.example.test/v1/admin/articles'])
  })
})

describe('get_article', () => {
  it('reads one article by id with credentials and no X-Requested-With', async () => {
    const article = make_article(7)
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: article }))
    vi.stubGlobal('fetch', fetch_mock)
    const abort_controller = new AbortController()

    await expect(get_article('7', abort_controller.signal)).resolves.toEqual({ data: article })

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('https://api.example.test/v1/admin/articles/7')
    expect(init.method).toBe('GET')
    expect(init.credentials).toBe('include')
    expect(init.signal).toBe(abort_controller.signal)
    expect(new Headers(init.headers).has('X-Requested-With')).toBe(false)
  })

  it('escapes the id in the path', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(404, { message: 'Not found.' }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(get_article('7/../x')).rejects.toMatchObject({ status: 404 })

    expect(get_urls(fetch_mock)).toEqual(['https://api.example.test/v1/admin/articles/7%2F..%2Fx'])
  })
})

describe('saving articles', () => {
  const request = {
    title: 'Nový článek',
    perex: 'Perex.',
    content_html: '<p>Obsah.</p>',
    reading_minutes: 4,
  }

  it('creates an article with POST, a JSON body and X-Requested-With', async () => {
    const article = make_article(8)
    const fetch_mock = vi.fn().mockResolvedValue(json_response(201, { data: article }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(post_article(request)).resolves.toEqual({ data: article })

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('https://api.example.test/v1/admin/articles')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('include')
    expect(JSON.parse(init.body as string)).toEqual(request)
    const headers = new Headers(init.headers)
    expect(headers.get('X-Requested-With')).toBe('XMLHttpRequest')
    expect(headers.get('Content-Type')).toBe('application/json')
  })

  it('updates an article with PUT, a JSON body and X-Requested-With', async () => {
    const article = make_article(9)
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: article }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(put_article('9', request)).resolves.toEqual({ data: article })

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('https://api.example.test/v1/admin/articles/9')
    expect(init.method).toBe('PUT')
    expect(init.credentials).toBe('include')
    expect(JSON.parse(init.body as string)).toEqual(request)
    expect(new Headers(init.headers).get('X-Requested-With')).toBe('XMLHttpRequest')
  })

  it('rejects with the field errors of a 400 response', async () => {
    const errors = [{ field: 'title', message: 'Title is required.' }]
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json_response(400, { message: 'Validation failed.', errors }))
    )

    await expect(put_article('9', request)).rejects.toMatchObject({
      name: 'ApiValidationError',
      errors,
    })
  })
})

describe('article lifecycle', () => {
  it.each([
    ['publish_article', publish_article, 'publish'],
    ['unpublish_article', unpublish_article, 'unpublish'],
  ] as const)(
    '%s sends POST with no body and X-Requested-With and returns the article',
    async (_, transition, action) => {
      const article = make_article(10)
      const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: article }))
      vi.stubGlobal('fetch', fetch_mock)

      await expect(transition('10')).resolves.toEqual({ data: article })

      const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
      expect(url.toString()).toBe(`https://api.example.test/v1/admin/articles/10/${action}`)
      expect(init.method).toBe('POST')
      expect(init.credentials).toBe('include')
      expect(init.body).toBeUndefined()
      expect(new Headers(init.headers).get('X-Requested-With')).toBe('XMLHttpRequest')
    }
  )

  it('deletes an article with DELETE and X-Requested-With and resolves the 204 without a body', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(delete_article('11')).resolves.toBeUndefined()

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('https://api.example.test/v1/admin/articles/11')
    expect(init.method).toBe('DELETE')
    expect(init.credentials).toBe('include')
    expect(init.body).toBeUndefined()
    expect(new Headers(init.headers).get('X-Requested-With')).toBe('XMLHttpRequest')
  })

  it.each([
    [(id: string) => publish_article(id), '7%2F..%2Fx/publish'],
    [(id: string) => unpublish_article(id), '7%2F..%2Fx/unpublish'],
    [(id: string) => delete_article(id), '7%2F..%2Fx'],
  ])('escapes the id in the path (%#)', async (call, path) => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(404, { message: 'Not found.' }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(call('7/../x')).rejects.toMatchObject({ status: 404 })

    expect(get_urls(fetch_mock)).toEqual([`https://api.example.test/v1/admin/articles/${path}`])
  })

  it('rejects publishing with the field errors of a 400 response', async () => {
    const errors = [{ field: 'perex', message: 'Perex is required.' }]
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json_response(400, { message: 'Validation failed.', errors }))
    )

    await expect(publish_article('10')).rejects.toMatchObject({
      name: 'ApiValidationError',
      errors,
    })
  })

  it('rejects unpublishing with the status and message of a 409 response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json_response(409, { message: 'Article is not published.' }))
    )

    await expect(unpublish_article('10')).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      message: 'Article is not published.',
    })
  })

  it('rejects deleting with the status and message of a 404 response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json_response(404, { message: 'Article not found.' }))
    )

    await expect(delete_article('11')).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      message: 'Article not found.',
    })
  })
})

describe('article cover', () => {
  it('uploads the file as the multipart field "file" with PUT and reports progress', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const article = {
      ...make_article(12),
      cover_image_url: 'https://cdn.example.test/articles/12/detail.webp',
    }
    const file = new File([new Uint8Array([1, 2, 3])], 'cover.png', { type: 'image/png' })
    const on_progress = vi.fn()
    const abort_controller = new AbortController()

    const result = put_article_cover('12', file, {
      on_progress,
      abort_signal: abort_controller.signal,
    })
    const xhr = await next_xhr(0)
    xhr.progress(3, 3)
    xhr.respond(200, { data: article })

    await expect(result).resolves.toEqual({ data: article })
    expect(xhr.method).toBe('PUT')
    expect(xhr.url).toBe('https://api.example.test/v1/admin/articles/12/cover')
    expect(xhr.withCredentials).toBe(true)
    expect(xhr.request_headers.get('X-Requested-With')).toBe('XMLHttpRequest')
    expect(xhr.request_headers.has('Content-Type')).toBe(false)
    expect(xhr.body).toBeInstanceOf(FormData)
    const body = xhr.body as FormData
    expect([...body.keys()]).toEqual(['file'])
    expect(body.get('file')).toBeInstanceOf(File)
    expect((body.get('file') as File).name).toBe('cover.png')
    expect(on_progress).toHaveBeenCalledExactlyOnceWith({ loaded: 3, total: 3 })
  })

  it('removes the cover with DELETE and X-Requested-With and returns the article', async () => {
    const article = make_article(12)
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: article }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(delete_article_cover('12')).resolves.toEqual({ data: article })

    const [url, init] = fetch_mock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('https://api.example.test/v1/admin/articles/12/cover')
    expect(init.method).toBe('DELETE')
    expect(init.credentials).toBe('include')
    expect(init.body).toBeUndefined()
    expect(new Headers(init.headers).get('X-Requested-With')).toBe('XMLHttpRequest')
  })

  it('escapes the id in the upload path', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const file = new File([], 'cover.png', { type: 'image/png' })

    const result = put_article_cover('7/../x', file)
    const xhr = await next_xhr(0)
    xhr.respond(404, { message: 'Not found.' })

    await expect(result).rejects.toMatchObject({ status: 404 })
    expect(xhr.url).toBe('https://api.example.test/v1/admin/articles/7%2F..%2Fx/cover')
  })

  it('escapes the id in the removal path', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(404, { message: 'Not found.' }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(delete_article_cover('7/../x')).rejects.toMatchObject({ status: 404 })

    expect(get_urls(fetch_mock)).toEqual([
      'https://api.example.test/v1/admin/articles/7%2F..%2Fx/cover',
    ])
  })

  it('rejects an upload with the field errors of a 400 response', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const errors = [{ field: 'file', message: 'Unsupported image type.' }]
    const file = new File([new Uint8Array([1])], 'cover.gif', { type: 'image/gif' })

    const result = put_article_cover('12', file)
    const xhr = await next_xhr(0)
    xhr.respond(400, { message: 'Validation failed.', errors })

    await expect(result).rejects.toMatchObject({ name: 'ApiValidationError', errors })
  })
})

describe('get_all_articles', () => {
  it('reads every page until a short one instead of stopping at the 100 limit', async () => {
    const fetch_mock = vi
      .fn()
      .mockResolvedValueOnce(json_response(200, { data: make_articles(1, 100) }))
      .mockResolvedValueOnce(json_response(200, { data: make_articles(101, 100) }))
      .mockResolvedValueOnce(json_response(200, { data: make_articles(201, 37) }))
    vi.stubGlobal('fetch', fetch_mock)

    const articles = await get_all_articles('draft')

    expect(articles).toHaveLength(237)
    expect(articles.map((article) => article.id)).toEqual(
      make_articles(1, 237).map((article) => article.id)
    )
    expect(get_urls(fetch_mock)).toEqual([
      'https://api.example.test/v1/admin/articles?status=draft&limit=100&offset=0',
      'https://api.example.test/v1/admin/articles?status=draft&limit=100&offset=100',
      'https://api.example.test/v1/admin/articles?status=draft&limit=100&offset=200',
    ])
  })

  it('asks for one more page after exactly 100 articles, since the API reports no total', async () => {
    const fetch_mock = vi
      .fn()
      .mockResolvedValueOnce(json_response(200, { data: make_articles(1, 100) }))
      .mockResolvedValueOnce(json_response(200, { data: [] }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(get_all_articles('published')).resolves.toHaveLength(100)

    expect(get_urls(fetch_mock)).toEqual([
      'https://api.example.test/v1/admin/articles?status=published&limit=100&offset=0',
      'https://api.example.test/v1/admin/articles?status=published&limit=100&offset=100',
    ])
  })

  it('makes a single request for an empty list', async () => {
    const fetch_mock = vi.fn().mockResolvedValue(json_response(200, { data: [] }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(get_all_articles('draft')).resolves.toEqual([])

    expect(fetch_mock).toHaveBeenCalledOnce()
  })

  it('rejects instead of returning the pages read so far when a later page fails', async () => {
    const fetch_mock = vi
      .fn()
      .mockResolvedValueOnce(json_response(200, { data: make_articles(1, 100) }))
      .mockResolvedValueOnce(json_response(500, { message: 'Internal Server Error' }))
    vi.stubGlobal('fetch', fetch_mock)

    await expect(get_all_articles('draft')).rejects.toMatchObject({ status: 500 })

    expect(fetch_mock).toHaveBeenCalledTimes(2)
  })

  it('keeps an article once when it shifts onto the next page between requests', async () => {
    const fetch_mock = vi
      .fn()
      .mockResolvedValueOnce(json_response(200, { data: make_articles(1, 100) }))
      .mockResolvedValueOnce(json_response(200, { data: make_articles(100, 5) }))
    vi.stubGlobal('fetch', fetch_mock)

    const articles = await get_all_articles('draft')

    expect(articles.map((article) => article.id)).toEqual(
      make_articles(1, 104).map((article) => article.id)
    )
  })

  it('rejects rather than looping when a full page brings nothing new', async () => {
    const fetch_mock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(json_response(200, { data: make_articles(1, 100) }))
      )
    vi.stubGlobal('fetch', fetch_mock)

    await expect(get_all_articles('draft')).rejects.toThrow('did not advance')

    expect(fetch_mock).toHaveBeenCalledTimes(2)
  })

  it('passes the abort signal to every page request', async () => {
    const fetch_mock = vi
      .fn()
      .mockResolvedValueOnce(json_response(200, { data: make_articles(1, 100) }))
      .mockResolvedValueOnce(json_response(200, { data: [] }))
    vi.stubGlobal('fetch', fetch_mock)
    const abort_controller = new AbortController()

    await get_all_articles('draft', abort_controller.signal)

    for (const [, init] of fetch_mock.mock.calls as [URL, RequestInit][]) {
      expect(init.signal).toBe(abort_controller.signal)
    }
  })
})
