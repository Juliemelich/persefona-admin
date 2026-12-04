import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { goto } from '$app/navigation'
import { post_article, publish_article, put_article } from '$lib/api/articles'
import { ApiError, ApiValidationError } from '$lib/errors'
import type { AdminArticle } from '../../../types/article'
import Page from './+page.svelte'

vi.mock('$lib/api/articles', () => ({
  post_article: vi.fn(),
  put_article: vi.fn(),
  publish_article: vi.fn(),
  unpublish_article: vi.fn(),
  delete_article: vi.fn(),
  put_article_cover: vi.fn(),
  delete_article_cover: vi.fn(),
}))
vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }))

function words(count: number) {
  return Array.from({ length: count }, () => 'slovo').join(' ')
}

function make_article(overrides: Partial<AdminArticle> = {}): AdminArticle {
  return {
    id: '12',
    author_id: 1,
    status: 'draft',
    language: 'cs',
    slug: 'novy-clanek',
    title: 'Nový článek',
    perex: 'Perex.',
    content_html: '<p>Obsah.</p>',
    reading_minutes: 1,
    is_machine_translated: false,
    cover_image_url: null,
    cover_image_alt: null,
    published_at: null,
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-01-02T03:04:05Z',
    ...overrides,
  }
}

async function render_page() {
  const screen = await render(Page)
  const fields = {
    title: screen.getByRole('textbox', { name: 'Název' }),
    perex: screen.getByRole('textbox', { name: 'Perex' }),
    content: screen.getByRole('textbox', { name: 'Obsah' }),
    reading_minutes: screen.getByRole('textbox', { name: 'Doba čtení (min)' }),
    save: screen.getByRole('button', { name: 'Uložit koncept' }),
  }
  await expect.element(fields.content).toBeVisible()
  return { screen, fields }
}

async function fill_valid_form(fields: Awaited<ReturnType<typeof render_page>>['fields']) {
  await fields.title.fill('Nový článek')
  await fields.perex.fill('Krátké shrnutí.')
  await fields.content.fill('Obsah článku.')
}

afterEach(() => {
  vi.mocked(post_article).mockReset()
  vi.mocked(put_article).mockReset()
  vi.mocked(publish_article).mockReset()
  vi.mocked(goto).mockClear()
  vi.restoreAllMocks()
})

describe('new article page', () => {
  it('starts empty with save disabled and an estimate of 1 minute', async () => {
    const { screen, fields } = await render_page()

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Nový článek')
    await expect.element(fields.title).toHaveValue('')
    await expect.element(fields.perex).toHaveValue('')
    await expect.element(fields.reading_minutes).toHaveValue('1')
    await expect.element(fields.save).toBeDisabled()
    await expect
      .element(screen.getByText('Pro uložení vyplňte název, perex a obsah.'))
      .toBeVisible()
  })

  it('shows an error on each required field left empty', async () => {
    const { screen, fields } = await render_page()

    await fields.title.click()
    await userEvent.tab()
    await expect.element(screen.getByText('Zadejte název.')).toBeVisible()
    await expect.element(fields.title).toHaveAttribute('aria-invalid', 'true')
    await expect.element(fields.title).toHaveAccessibleDescription('Zadejte název.')

    await fields.perex.click()
    await userEvent.tab()
    await expect.element(screen.getByText('Zadejte perex.')).toBeVisible()

    await fields.content.click()
    await userEvent.tab()
    await expect.element(screen.getByText('Napište obsah článku.')).toBeVisible()
    await expect.element(fields.content).toHaveAttribute('aria-invalid', 'true')

    await expect.element(fields.save).toBeDisabled()
  })

  it('enables save once title, perex and content are filled in', async () => {
    const { fields } = await render_page()

    await fields.title.fill('Nový článek')
    await fields.perex.fill('Krátké shrnutí.')
    await expect.element(fields.save).toBeDisabled()

    await fields.content.fill('Obsah článku.')
    await expect.element(fields.save).toBeEnabled()

    await fields.title.fill(' ')
    await expect.element(fields.save).toBeDisabled()
  })

  it('recomputes the reading time whenever the body text changes', async () => {
    const { fields } = await render_page()

    await fields.content.fill(words(201))
    await expect.element(fields.reading_minutes).toHaveValue('2')

    await fields.content.fill(words(401))
    await expect.element(fields.reading_minutes).toHaveValue('3')

    // A manual value holds until the body text changes again.
    await fields.reading_minutes.fill('9')
    await fields.title.fill('Jiný název')
    await expect.element(fields.reading_minutes).toHaveValue('9')

    await fields.content.fill(words(5))
    await expect.element(fields.reading_minutes).toHaveValue('1')
  })

  it('creates a draft from the entered values and opens it for editing', async () => {
    vi.mocked(post_article).mockResolvedValue({ data: make_article() })
    const { fields } = await render_page()

    await fill_valid_form(fields)
    await fields.reading_minutes.fill('4')
    await fields.save.click()

    await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce())
    expect(post_article).toHaveBeenCalledExactlyOnceWith({
      title: 'Nový článek',
      perex: 'Krátké shrnutí.',
      content_html: '<p>Obsah článku.</p>',
      reading_minutes: 4,
      cover_image_alt: '',
    })
    expect(vi.mocked(goto).mock.calls[0][0]).toBe('/articles/12')
  })

  it('sends the estimate when the reading time was not overridden', async () => {
    vi.mocked(post_article).mockResolvedValue({ data: make_article() })
    const { fields } = await render_page()

    await fill_valid_form(fields)
    await fields.content.fill(words(201))
    await fields.save.click()

    await vi.waitFor(() => expect(post_article).toHaveBeenCalledOnce())
    expect(vi.mocked(post_article).mock.calls[0][0].reading_minutes).toBe(2)
  })

  it('disables save and announces progress while saving', async () => {
    vi.mocked(post_article).mockReturnValue(new Promise(() => {}))
    const { screen, fields } = await render_page()

    await fill_valid_form(fields)
    await fields.save.click()

    await expect.element(fields.save).toBeDisabled()
    await expect.element(screen.getByRole('status')).toHaveTextContent('Ukládání…')
  })

  it('keeps the entered values and marks the fields the API rejected', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(post_article).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'title', message: 'Title must not exceed 300 characters.' },
      ])
    )
    const { screen, fields } = await render_page()

    await fill_valid_form(fields)
    await fields.save.click()

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Článek se nepodařilo uložit')
    await expect.element(screen.getByText('Název může mít nejvýše 300 znaků.')).toBeVisible()
    await expect.element(fields.title).toHaveValue('Nový článek')
    await expect.element(fields.perex).toHaveValue('Krátké shrnutí.')
    await expect.element(fields.content).toHaveTextContent('Obsah článku.')
    await expect.element(fields.save).toBeEnabled()
    expect(goto).not.toHaveBeenCalled()

    // Editing the field clears the API error on it.
    await fields.title.fill('Kratší název')
    await expect
      .element(screen.getByText('Název může mít nejvýše 300 znaků.'))
      .not.toBeInTheDocument()
  })

  it('keeps the entered values and shows an error when the request fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(post_article).mockRejectedValue(new TypeError('Failed to fetch'))
    const { screen, fields } = await render_page()

    await fill_valid_form(fields)
    await fields.save.click()

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Zkontrolujte připojení k internetu a zkuste to znovu.')
    await expect.element(fields.title).toHaveValue('Nový článek')
    await expect.element(fields.content).toHaveTextContent('Obsah článku.')
    await expect.element(fields.save).toBeEnabled()
  })
})

describe('cover image on a new article', () => {
  it('explains that the draft must be saved before a cover can be uploaded', async () => {
    const { screen } = await render_page()
    const explanation = 'Obrázek půjde nahrát, až koncept uložíte.'

    await expect.element(screen.getByRole('group', { name: 'Úvodní obrázek' })).toBeVisible()
    await expect
      .element(screen.getByRole('group', { name: 'Úvodní obrázek' }))
      .toHaveAccessibleDescription(explanation)
    expect(screen.getByLabelText('Nahrát obrázek').query()).toBeNull()
    expect(goto).not.toHaveBeenCalled()
  })

  it('sends the alt text typed before the first save', async () => {
    vi.mocked(post_article).mockResolvedValue({ data: make_article() })
    const { screen, fields } = await render_page()

    await fill_valid_form(fields)
    await screen.getByRole('textbox', { name: 'Popis obrázku' }).fill('Kočka na okně')
    await fields.save.click()

    await vi.waitFor(() => expect(post_article).toHaveBeenCalledOnce())
    expect(vi.mocked(post_article).mock.calls[0][0].cover_image_alt).toBe('Kočka na okně')
  })
})

describe('publishing a new article', () => {
  const published_article = make_article({
    status: 'published',
    published_at: '2026-03-15T10:30:00Z',
  })

  it('saves the entered values first, then publishes the saved article and opens it', async () => {
    vi.mocked(post_article).mockResolvedValue({ data: make_article() })
    vi.mocked(publish_article).mockImplementation(async () => {
      // The article must exist before it is published.
      expect(post_article).toHaveBeenCalledOnce()
      return { data: published_article }
    })
    const { screen, fields } = await render_page()
    const publish = screen.getByRole('button', { name: 'Publikovat' })

    await expect.element(publish).toBeDisabled()
    await fill_valid_form(fields)
    await publish.click()

    await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce())
    expect(post_article).toHaveBeenCalledExactlyOnceWith({
      title: 'Nový článek',
      perex: 'Krátké shrnutí.',
      content_html: '<p>Obsah článku.</p>',
      reading_minutes: 1,
      cover_image_alt: '',
    })
    expect(publish_article).toHaveBeenCalledExactlyOnceWith('12')
    expect(vi.mocked(goto).mock.calls[0]).toEqual([
      '/articles/12',
      { replaceState: true, state: { saved_message: 'Článek byl vytvořen a publikován.' } },
    ])
  })

  it('does not publish when creating the article fails and keeps the values', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(post_article).mockRejectedValue(new TypeError('Failed to fetch'))
    const { screen, fields } = await render_page()

    await fill_valid_form(fields)
    await screen.getByRole('button', { name: 'Publikovat' }).click()

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Článek se nepodařilo uložit')
    expect(publish_article).not.toHaveBeenCalled()
    expect(goto).not.toHaveBeenCalled()
    await expect.element(fields.title).toHaveValue('Nový článek')
  })

  it('keeps the created draft and its values when publishing fails, and retries without creating another', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(post_article).mockResolvedValue({
      data: make_article({ title: 'Nový článek', perex: 'Krátké shrnutí.' }),
    })
    vi.mocked(publish_article).mockRejectedValueOnce(new ApiError('Internal server error.', 500))
    const { screen, fields } = await render_page()

    await fill_valid_form(fields)
    await screen.getByRole('button', { name: 'Publikovat' }).click()

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Článek se nepodařilo publikovat')
    await expect.element(screen.getByRole('alert')).toHaveTextContent('Koncept byl uložen.')
    expect(goto).not.toHaveBeenCalled()
    await expect.element(fields.title).toHaveValue('Nový článek')
    await expect.element(fields.perex).toHaveValue('Krátké shrnutí.')
    await expect.element(fields.content).toHaveTextContent('Obsah článku.')
    // The form now edits the saved draft, so saving again cannot create a duplicate.
    await expect.element(screen.getByText('Koncept', { exact: true })).toBeVisible()
    await expect.element(screen.getByRole('button', { name: 'Uložit změny' })).toBeVisible()

    vi.mocked(publish_article).mockResolvedValue({ data: published_article })
    await screen.getByRole('button', { name: 'Publikovat' }).click()

    await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce())
    expect(post_article).toHaveBeenCalledOnce()
    expect(put_article).not.toHaveBeenCalled()
    expect(publish_article).toHaveBeenCalledTimes(2)
    expect(vi.mocked(publish_article).mock.calls[1][0]).toBe('12')
    expect(vi.mocked(goto).mock.calls[0][0]).toBe('/articles/12')
  })
})
