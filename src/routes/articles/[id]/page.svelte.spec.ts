import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { get_article, put_article } from '$lib/api/articles'
import { ApiError } from '$lib/errors'
import type { AdminArticle } from '../../../types/article'
import Page from './+page.svelte'

vi.mock('$lib/api/articles', () => ({
  get_article: vi.fn(),
  post_article: vi.fn(),
  put_article: vi.fn(),
}))
vi.mock('$app/state', () => ({ page: { state: {} } }))

function words(count: number) {
  return Array.from({ length: count }, () => 'slovo').join(' ')
}

// A 3-word body stored with 7 minutes: a value the estimate (1 minute) would never give, so it
// must have been set by hand.
function make_article(overrides: Partial<AdminArticle> = {}): AdminArticle {
  return {
    id: '7',
    author_id: 1,
    status: 'draft',
    language: 'cs',
    slug: 'puvodni-nazev',
    title: 'Původní název',
    perex: 'Původní perex.',
    content_html: '<p>První <strong>druhé</strong> třetí</p>',
    reading_minutes: 7,
    is_machine_translated: false,
    cover_image_url: null,
    cover_image_alt: null,
    published_at: null,
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-01-02T03:04:05Z',
    ...overrides,
  }
}

async function render_page(article: AdminArticle = make_article()) {
  vi.mocked(get_article).mockResolvedValue({ data: article })
  vi.mocked(put_article).mockImplementation((_, request) =>
    Promise.resolve({ data: { ...article, ...request, reading_minutes: request.reading_minutes! } })
  )

  const screen = await render(Page, { params: { id: article.id }, data: {} })
  const fields = {
    title: screen.getByRole('textbox', { name: 'Název' }),
    perex: screen.getByRole('textbox', { name: 'Perex' }),
    content: screen.getByRole('textbox', { name: 'Obsah' }),
    reading_minutes: screen.getByRole('textbox', { name: 'Doba čtení (min)' }),
    save: screen.getByRole('button', { name: 'Uložit změny' }),
  }
  await expect.element(fields.content).toHaveTextContent('První druhé třetí')
  return { screen, fields }
}

afterEach(() => {
  vi.mocked(get_article).mockReset()
  vi.mocked(put_article).mockReset()
  vi.restoreAllMocks()
})

describe('edit article page', () => {
  it('shows a loading state until the article arrives', async () => {
    let finish = (_: { data: AdminArticle }) => {}
    vi.mocked(get_article).mockReturnValue(new Promise((resolve) => (finish = resolve)))

    const screen = await render(Page, { params: { id: '7' }, data: {} })

    await expect.element(screen.getByRole('status')).toHaveTextContent('Načítání článku…')
    expect(screen.getByRole('textbox', { name: 'Název' }).query()).toBeNull()
    expect(vi.mocked(get_article).mock.calls[0][0]).toBe('7')

    finish({ data: make_article() })

    await expect
      .element(screen.getByRole('textbox', { name: 'Název' }))
      .toHaveValue('Původní název')
    expect(screen.getByText('Načítání článku…').query()).toBeNull()
  })

  it('says when the article does not exist', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_article).mockRejectedValue(new ApiError('Article not found.', 404))

    const screen = await render(Page, { params: { id: '404' }, data: {} })

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Článek nebyl nalezen.')
    await expect
      .element(screen.getByRole('link', { name: 'Zpět na články' }))
      .toHaveAttribute('href', '/articles')
    expect(screen.getByRole('textbox', { name: 'Název' }).query()).toBeNull()
  })

  it('shows an error when the article cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_article).mockRejectedValue(new TypeError('Failed to fetch'))

    const screen = await render(Page, { params: { id: '7' }, data: {} })

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Článek se nepodařilo načíst.')
    expect(screen.getByRole('textbox', { name: 'Název' }).query()).toBeNull()
  })

  it('fills the form with the stored article, its slug and status', async () => {
    const { screen, fields } = await render_page()

    await expect
      .element(screen.getByRole('heading', { level: 1 }))
      .toHaveTextContent('Upravit článek')
    await expect.element(fields.title).toHaveValue('Původní název')
    await expect.element(fields.perex).toHaveValue('Původní perex.')
    await expect.element(fields.reading_minutes).toHaveValue('7')
    await expect.element(screen.getByText('puvodni-nazev')).toBeVisible()
    await expect.element(screen.getByText('Koncept', { exact: true })).toBeVisible()
    await expect.element(fields.save).toBeEnabled()
  })

  it('saves unchanged content with the stored reading time', async () => {
    const { fields } = await render_page()

    await fields.save.click()

    await vi.waitFor(() => expect(put_article).toHaveBeenCalledOnce())
    expect(put_article).toHaveBeenCalledWith('7', {
      title: 'Původní název',
      perex: 'Původní perex.',
      content_html: '<p>První <strong>druhé</strong> třetí</p>',
      reading_minutes: 7,
    })
  })

  it('keeps the stored reading time when only the title and perex change', async () => {
    const { fields } = await render_page()

    await fields.title.fill('Nový název')
    await fields.perex.fill('Nový perex.')
    await expect.element(fields.reading_minutes).toHaveValue('7')

    await fields.save.click()

    await vi.waitFor(() => expect(put_article).toHaveBeenCalledOnce())
    expect(vi.mocked(put_article).mock.calls[0][1]).toMatchObject({
      title: 'Nový název',
      perex: 'Nový perex.',
      reading_minutes: 7,
    })
  })

  it('recomputes the reading time once the body text changes', async () => {
    const { fields } = await render_page()

    await fields.content.fill(words(201))
    await expect.element(fields.reading_minutes).toHaveValue('2')

    await fields.save.click()

    await vi.waitFor(() => expect(put_article).toHaveBeenCalledOnce())
    expect(vi.mocked(put_article).mock.calls[0][1]).toMatchObject({
      content_html: `<p>${words(201)}</p>`,
      reading_minutes: 2,
    })
  })

  it('saves a manual reading time set after a body edit', async () => {
    const { fields } = await render_page()

    await fields.content.fill('Úplně nový text')
    await expect.element(fields.reading_minutes).toHaveValue('1')
    await fields.reading_minutes.fill('5')

    await fields.save.click()

    await vi.waitFor(() => expect(put_article).toHaveBeenCalledOnce())
    expect(vi.mocked(put_article).mock.calls[0][1].reading_minutes).toBe(5)
  })

  it('keeps a published article editable and shows the slug the API returns', async () => {
    const article = make_article({
      status: 'published',
      published_at: '2026-03-15T10:30:00Z',
    })
    const { screen, fields } = await render_page(article)
    vi.mocked(put_article).mockResolvedValue({
      data: { ...article, title: 'Nový název', slug: 'puvodni-nazev' },
    })

    await expect.element(screen.getByText('Publikováno', { exact: true })).toBeVisible()
    await fields.title.fill('Nový název')
    await fields.save.click()

    await expect.element(screen.getByRole('status')).toHaveTextContent('Změny byly uloženy.')
    expect(put_article).toHaveBeenCalledOnce()
    await expect.element(screen.getByText('puvodni-nazev')).toBeVisible()
    await expect.element(fields.title).toHaveValue('Nový název')
  })

  it('keeps the edits and shows an error when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { screen, fields } = await render_page()
    vi.mocked(put_article).mockRejectedValue(new ApiError('Internal server error.', 500))

    await fields.title.fill('Nový název')
    await fields.save.click()

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Článek se nepodařilo uložit')
    await expect.element(fields.title).toHaveValue('Nový název')
    await expect.element(fields.save).toBeEnabled()
  })

  it('says when the article was deleted in the meantime', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { screen, fields } = await render_page()
    vi.mocked(put_article).mockRejectedValue(new ApiError('Article not found.', 404))

    await fields.save.click()

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Článek už neexistuje. Mohl ho mezitím smazat někdo jiný.')
  })
})
