import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { get_all_articles } from '$lib/api/articles'
import { ApiError } from '$lib/errors'
import type { AdminArticle, ArticleStatus } from '../../types/article'
import Page from './+page.svelte'

vi.mock('$lib/api/articles', () => ({ get_all_articles: vi.fn() }))

function make_article(
  id: number,
  status: ArticleStatus,
  overrides: Partial<AdminArticle> = {}
): AdminArticle {
  return {
    id: String(id),
    author_id: 1,
    status,
    language: 'cs',
    slug: `clanek-${id}`,
    title: `Článek ${id}`,
    perex: '',
    content_html: '',
    reading_minutes: 1,
    is_machine_translated: false,
    cover_image_url: null,
    cover_image_alt: null,
    published_at: status === 'published' ? '2026-03-15T10:30:00Z' : null,
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-02-01T08:00:00Z',
    ...overrides,
  }
}

function mock_articles(articles: Record<ArticleStatus, AdminArticle[] | Error>) {
  vi.mocked(get_all_articles).mockImplementation((status) => {
    const result = articles[status]
    return result instanceof Error ? Promise.reject(result) : Promise.resolve(result)
  })
}

afterEach(() => {
  vi.mocked(get_all_articles).mockReset()
  vi.restoreAllMocks()
})

describe('articles page', () => {
  it('shows a loading state until both lists have arrived', async () => {
    let finish_drafts = (_: AdminArticle[]) => {}
    vi.mocked(get_all_articles).mockImplementation((status) =>
      status === 'draft'
        ? new Promise((resolve) => (finish_drafts = resolve))
        : Promise.resolve([make_article(2, 'published')])
    )

    const screen = await render(Page)

    await expect.element(screen.getByRole('status')).toHaveTextContent('Načítání článků…')
    await expect.element(screen.getByRole('table')).not.toBeInTheDocument()

    finish_drafts([make_article(1, 'draft')])

    await expect.element(screen.getByRole('table', { name: /Koncepty/ })).toBeVisible()
    await expect.element(screen.getByRole('status')).not.toBeInTheDocument()
  })

  it('asks for every draft and every published article', async () => {
    mock_articles({ draft: [], published: [] })

    const screen = await render(Page)

    await expect.element(screen.getByRole('table', { name: /Koncepty/ })).toBeVisible()
    expect(get_all_articles).toHaveBeenCalledTimes(2)
    expect(
      vi
        .mocked(get_all_articles)
        .mock.calls.map(([status]) => status)
        .sort()
    ).toEqual(['draft', 'published'])
  })

  it('lists drafts and published articles in separate tables with their status and date', async () => {
    mock_articles({
      draft: [make_article(1, 'draft', { title: 'Rozepsaný text', slug: 'rozepsany-text' })],
      published: [
        make_article(2, 'published', { title: 'Hotový článek', slug: 'hotovy-clanek' }),
        make_article(3, 'published'),
      ],
    })

    const screen = await render(Page)

    const drafts = screen.getByRole('table', { name: 'Koncepty (1)' })
    await expect.element(drafts).toBeVisible()
    await expect
      .element(drafts.getByRole('columnheader', { name: 'Naposledy upraveno' }))
      .toBeVisible()
    const draft_row = drafts.getByRole('row', { name: /Rozepsaný text/ })
    await expect.element(draft_row).toHaveTextContent('rozepsany-text')
    await expect.element(draft_row).toHaveTextContent('Koncept')
    await expect
      .element(draft_row.getByText('1. 2. 2026 9:00'))
      .toHaveAttribute('datetime', '2026-02-01T08:00:00Z')

    const published = screen.getByRole('table', { name: 'Publikované (2)' })
    await expect.element(published.getByRole('columnheader', { name: 'Publikováno' })).toBeVisible()
    const published_row = published.getByRole('row', { name: /Hotový článek/ })
    await expect.element(published_row).toHaveTextContent('hotovy-clanek')
    await expect.element(published_row).toHaveTextContent('Publikováno')
    await expect
      .element(published_row.getByText('15. 3. 2026 11:30'))
      .toHaveAttribute('datetime', '2026-03-15T10:30:00Z')

    expect(drafts.getByText('Hotový článek').query()).toBeNull()
    expect(published.getByText('Rozepsaný text').query()).toBeNull()
  })

  it('links to a new article and to editing every draft and published article', async () => {
    mock_articles({
      draft: [make_article(1, 'draft', { title: 'Rozepsaný text' })],
      published: [make_article(2, 'published', { title: 'Hotový článek' })],
    })

    const screen = await render(Page)

    await expect
      .element(screen.getByRole('link', { name: 'Nový článek' }))
      .toHaveAttribute('href', '/articles/new')
    await expect
      .element(
        screen
          .getByRole('table', { name: /Koncepty/ })
          .getByRole('link', { name: 'Rozepsaný text' })
      )
      .toHaveAttribute('href', '/articles/1')
    await expect
      .element(
        screen
          .getByRole('table', { name: /Publikované/ })
          .getByRole('link', { name: 'Hotový článek' })
      )
      .toHaveAttribute('href', '/articles/2')
  })

  it('shows more than 100 articles of one status', async () => {
    mock_articles({
      draft: [],
      published: Array.from({ length: 150 }, (_, index) => make_article(index + 1, 'published')),
    })

    const screen = await render(Page)

    const published = screen.getByRole('table', { name: 'Publikované (150)' })
    await expect.element(published).toBeVisible()
    // The header row plus one row per article.
    expect(published.getByRole('row').all()).toHaveLength(151)
    await expect.element(published.getByText('Článek 150', { exact: true })).toBeVisible()
  })

  it('shows an empty state for each list without articles', async () => {
    mock_articles({ draft: [], published: [] })

    const screen = await render(Page)

    await expect
      .element(screen.getByRole('table', { name: 'Koncepty (0)' }))
      .toHaveTextContent('Žádné koncepty.')
    await expect
      .element(screen.getByRole('table', { name: 'Publikované (0)' }))
      .toHaveTextContent('Žádné publikované články.')
  })

  it('shows an error and no partial list when either list fails to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mock_articles({
      draft: [make_article(1, 'draft')],
      published: new ApiError('Internal Server Error', 500),
    })

    const screen = await render(Page)

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Články se nepodařilo načíst.')
    expect(screen.getByRole('table').query()).toBeNull()
    expect(screen.getByText('Článek 1').query()).toBeNull()
    expect(screen.getByRole('status').query()).toBeNull()
  })
})
