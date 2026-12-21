import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import {
  delete_article,
  get_all_articles,
  publish_article,
  unpublish_article,
} from '$lib/api/articles'
import { ApiError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../app.css'
import type { AdminArticle, ArticleStatus } from '../../types/article'
import Page from './+page.svelte'

vi.mock('$lib/api/articles', () => ({
  get_all_articles: vi.fn(),
  publish_article: vi.fn(),
  unpublish_article: vi.fn(),
  delete_article: vi.fn(),
}))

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

// A stand-in for the API that the lifecycle mocks change, so a reload sees the new state.
function mock_server(articles: Record<ArticleStatus, AdminArticle[]>) {
  const server = { draft: [...articles.draft], published: [...articles.published] }
  vi.mocked(get_all_articles).mockImplementation((status) => Promise.resolve([...server[status]]))

  function move(id: string, to: ArticleStatus) {
    const from: ArticleStatus = to === 'draft' ? 'published' : 'draft'
    const article = server[from].find((candidate) => candidate.id === id)!
    server[from] = server[from].filter((candidate) => candidate.id !== id)
    const moved: AdminArticle = {
      ...article,
      status: to,
      published_at: to === 'published' ? '2026-04-01T09:00:00Z' : null,
    }
    server[to] = [moved, ...server[to]]
    return { data: moved }
  }

  vi.mocked(publish_article).mockImplementation((id) => Promise.resolve(move(id, 'published')))
  vi.mocked(unpublish_article).mockImplementation((id) => Promise.resolve(move(id, 'draft')))
  vi.mocked(delete_article).mockImplementation((id) => {
    server.draft = server.draft.filter((article) => article.id !== id)
    server.published = server.published.filter((article) => article.id !== id)
    return Promise.resolve()
  })
}

const toast_texts = () => toast.items.map(({ text }) => text)

afterEach(() => {
  toast.clear()
})

afterEach(() => {
  vi.mocked(get_all_articles).mockReset()
  vi.mocked(publish_article).mockReset()
  vi.mocked(unpublish_article).mockReset()
  vi.mocked(delete_article).mockReset()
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
          .getByRole('link', { name: 'Rozepsaný text', exact: true })
      )
      .toHaveAttribute('href', '/articles/1')
    await expect
      .element(
        screen
          .getByRole('table', { name: /Publikované/ })
          .getByRole('link', { name: 'Hotový článek', exact: true })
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

describe('article actions on the articles page', () => {
  const draft = make_article(1, 'draft', { title: 'Rozepsaný text' })
  const published_article = make_article(2, 'published', { title: 'Hotový článek' })

  async function render_with_articles() {
    mock_server({ draft: [draft], published: [published_article] })
    const screen = await render(Page)
    await expect.element(screen.getByRole('table', { name: 'Koncepty (1)' })).toBeVisible()
    vi.mocked(get_all_articles).mockClear()
    return screen
  }

  it('shows compact, right-aligned row actions including edit and delete', async () => {
    const screen = await render_with_articles()
    const drafts = screen.getByRole('table', { name: 'Koncepty (1)' })
    const draft_row = drafts.getByRole('row', { name: /Rozepsaný text/ })
    const actions_cell = draft_row.getByRole('cell', {
      name: /Upravit článek Rozepsaný text/,
    })

    await expect.element(actions_cell).toHaveClass('text-end')
    await expect
      .element(draft_row.getByRole('button', { name: 'Publikovat článek Rozepsaný text' }))
      .toBeVisible()

    const published_row = screen
      .getByRole('table', { name: 'Publikované (1)' })
      .getByRole('row', { name: /Hotový článek/ })
    const edit = published_row.getByRole('link', { name: 'Upravit článek Hotový článek' })
    const unpublish = published_row.getByRole('button', {
      name: 'Stáhnout z webu článek Hotový článek',
    })
    const remove = published_row.getByRole('button', { name: 'Smazat článek Hotový článek' })

    const [edit_box, unpublish_box, remove_box] = [edit, unpublish, remove].map((action) =>
      action.element().getBoundingClientRect()
    )
    for (const box of [edit_box, unpublish_box, remove_box]) {
      expect(box.width).toBe(32)
      expect(box.height).toBe(32)
      expect(box.top).toBe(edit_box.top)
    }
    expect(unpublish_box.left - edit_box.right).toBe(4)
    expect(remove_box.left - unpublish_box.right).toBe(4)
  })

  it('publishes a draft without asking and reloads both lists from the API', async () => {
    const screen = await render_with_articles()

    await screen
      .getByRole('table', { name: /Koncepty/ })
      .getByRole('button', { name: 'Publikovat článek Rozepsaný text' })
      .click()

    await expect.element(screen.getByRole('table', { name: 'Koncepty (0)' })).toBeVisible()
    const published = screen.getByRole('table', { name: 'Publikované (2)' })
    await expect.element(published.getByRole('row', { name: /Rozepsaný text/ })).toBeVisible()
    await expect.poll(toast_texts).toContain('Článek byl publikován.')
    expect(publish_article).toHaveBeenCalledExactlyOnceWith('1')
    expect(screen.getByRole('dialog').query()).toBeNull()
    expect(
      vi
        .mocked(get_all_articles)
        .mock.calls.map(([status]) => status)
        .sort()
    ).toEqual(['draft', 'published'])
  })

  it('takes a published article off the site only after confirmation', async () => {
    const screen = await render_with_articles()
    const unpublish = screen
      .getByRole('table', { name: /Publikované/ })
      .getByRole('button', { name: 'Stáhnout z webu článek Hotový článek' })

    await unpublish.click()

    const dialog = screen.getByRole('dialog', { name: 'Stáhnout článek z webu' })
    await expect.element(dialog).toHaveTextContent('„Hotový článek“')
    await expect.element(dialog.getByRole('button', { name: 'Zrušit' })).toHaveFocus()
    await dialog.getByRole('button', { name: 'Zrušit' }).click()
    await expect.element(dialog).not.toBeInTheDocument()

    expect(unpublish_article).not.toHaveBeenCalled()
    expect(get_all_articles).not.toHaveBeenCalled()
    await expect.element(screen.getByRole('table', { name: 'Publikované (1)' })).toBeVisible()

    await unpublish.click()
    await dialog.getByRole('button', { name: 'Stáhnout z webu' }).click()

    await expect.element(screen.getByRole('table', { name: 'Publikované (0)' })).toBeVisible()
    const drafts = screen.getByRole('table', { name: 'Koncepty (2)' })
    await expect.element(drafts.getByRole('row', { name: /Hotový článek/ })).toBeVisible()
    expect(unpublish_article).toHaveBeenCalledExactlyOnceWith('2')
  })

  it('deletes an article only after confirmation and drops it from the reloaded list', async () => {
    const screen = await render_with_articles()
    const delete_button = screen
      .getByRole('table', { name: /Koncepty/ })
      .getByRole('button', { name: 'Smazat článek Rozepsaný text' })

    await delete_button.click()

    const dialog = screen.getByRole('dialog', { name: 'Smazat článek' })
    await expect.element(dialog).toHaveTextContent('nepůjde obnovit')
    await userEvent.keyboard('{Escape}')
    await expect.element(dialog).not.toBeInTheDocument()

    expect(delete_article).not.toHaveBeenCalled()
    expect(get_all_articles).not.toHaveBeenCalled()

    await delete_button.click()
    await dialog.getByRole('button', { name: 'Smazat' }).click()

    await expect.element(screen.getByRole('table', { name: 'Koncepty (0)' })).toBeVisible()
    await expect.poll(toast_texts).toContain('Článek byl smazán.')
    expect(delete_article).toHaveBeenCalledExactlyOnceWith('1')
    expect(screen.getByRole('table').getByText('Rozepsaný text').query()).toBeNull()
  })

  it('keeps the lists and explains the failure when an action is rejected', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const screen = await render_with_articles()
    vi.mocked(publish_article).mockRejectedValue(new ApiError('Article is already published.', 409))

    await screen.getByRole('button', { name: 'Publikovat článek Rozepsaný text' }).click()

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Článek se nepodařilo publikovat')
    await expect.element(screen.getByRole('alert')).toHaveTextContent('už je publikovaný')
    await expect.element(screen.getByRole('table', { name: 'Koncepty (1)' })).toBeVisible()
    await expect.element(screen.getByRole('table', { name: 'Publikované (1)' })).toBeVisible()
    await expect
      .element(screen.getByRole('button', { name: 'Publikovat článek Rozepsaný text' }))
      .toBeEnabled()
    expect(get_all_articles).not.toHaveBeenCalled()
  })

  it('says the action succeeded but the lists are stale when the reload fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const screen = await render_with_articles()
    vi.mocked(get_all_articles).mockRejectedValue(new ApiError('Internal server error.', 500))

    await screen.getByRole('button', { name: 'Publikovat článek Rozepsaný text' }).click()

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Článek byl publikován, ale seznam článků se nepodařilo obnovit.')
    expect(publish_article).toHaveBeenCalledOnce()
    await expect.element(screen.getByRole('table', { name: /Koncepty/ })).toBeVisible()
  })

  it('disables every action while one is running', async () => {
    const screen = await render_with_articles()
    vi.mocked(publish_article).mockReturnValue(new Promise(() => {}))

    await screen.getByRole('button', { name: 'Publikovat článek Rozepsaný text' }).click()

    await expect
      .element(screen.getByRole('button', { name: 'Smazat článek Hotový článek' }))
      .toBeDisabled()
    await expect.element(screen.getByRole('status')).toHaveTextContent('Publikování…')
  })
})
