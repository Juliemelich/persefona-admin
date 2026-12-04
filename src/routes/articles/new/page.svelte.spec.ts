import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { goto } from '$app/navigation'
import { post_article, publish_article, put_article, put_article_cover } from '$lib/api/articles'
import type { UploadOptions } from '$lib/api/fetch'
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

const COVER_URL = 'https://cdn.example.test/articles/12/detail.webp'

function make_cover_file(name = 'kocka.jpg') {
  return new File([new Uint8Array([1, 2, 3, 4])], name, { type: 'image/jpeg' })
}

// The picker hands the page its own File built from the test's one, so they are compared by content.
function expect_picked_file(file: File) {
  expect(file.name).toBe('kocka.jpg')
  expect(file.size).toBe(4)
}

// Holds the upload open so a test can check the form meanwhile and answer it when it chooses.
function hold_cover_upload() {
  const upload = {
    options: undefined as UploadOptions | undefined,
    respond: (_: { data: AdminArticle }) => {},
  }
  vi.mocked(put_article_cover).mockImplementation((_, __, options) => {
    upload.options = options
    return new Promise((resolve) => (upload.respond = resolve))
  })
  return upload
}

// Answers like the API: the created draft carries the posted values.
function echo_created_article() {
  vi.mocked(post_article).mockImplementation(async (request) => ({
    data: make_article({ ...request, reading_minutes: request.reading_minutes! }),
  }))
}

afterEach(() => {
  vi.mocked(post_article).mockReset()
  vi.mocked(put_article).mockReset()
  vi.mocked(publish_article).mockReset()
  vi.mocked(put_article_cover).mockReset()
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
  it('offers the file picker right away, without asking for a save first', async () => {
    const { screen } = await render_page()

    await expect.element(screen.getByRole('group', { name: 'Úvodní obrázek' })).toBeVisible()
    await expect.element(screen.getByLabelText('Nahrát obrázek')).toBeEnabled()
    await expect
      .element(screen.getByLabelText('Nahrát obrázek'))
      .toHaveAccessibleDescription('JPEG, PNG nebo WebP.')
    expect(screen.getByText('Obrázek půjde nahrát, až koncept uložíte.').query()).toBeNull()
    expect(goto).not.toHaveBeenCalled()
  })

  it('creates the draft from the form, uploads the picked file to it, and opens it once done', async () => {
    echo_created_article()
    const upload = hold_cover_upload()
    const file = make_cover_file()
    const { screen, fields } = await render_page()
    const alt = screen.getByRole('textbox', { name: 'Popis obrázku' })

    // A draft needs only the title; perex and content may still be empty.
    await fields.title.fill('Nový článek')
    await alt.fill('Kočka na okně')
    await screen.getByLabelText('Nahrát obrázek').upload(file)

    await vi.waitFor(() => expect(put_article_cover).toHaveBeenCalledOnce())
    expect(post_article).toHaveBeenCalledExactlyOnceWith({
      title: 'Nový článek',
      perex: '',
      content_html: expect.any(String),
      reading_minutes: 1,
      cover_image_alt: 'Kočka na okně',
    })
    expect(vi.mocked(post_article).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(put_article_cover).mock.invocationCallOrder[0]
    )
    expect(vi.mocked(put_article_cover).mock.calls[0][0]).toBe('12')
    expect_picked_file(vi.mocked(put_article_cover).mock.calls[0][1])

    // Leaving now would cancel the upload, so the page stays until it is answered.
    await expect.element(screen.getByText('Nahrávání obrázku…')).toBeVisible()
    expect(goto).not.toHaveBeenCalled()
    await expect.element(fields.title).toHaveValue('Nový článek')
    await expect.element(alt).toHaveValue('Kočka na okně')

    upload.respond({
      data: make_article({ title: 'Nový článek', perex: '', cover_image_url: COVER_URL }),
    })

    await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce())
    expect(vi.mocked(goto).mock.calls[0][0]).toBe('/articles/12')
    expect(post_article).toHaveBeenCalledOnce()
    expect(put_article).not.toHaveBeenCalled()
  })

  it('does not navigate after the cover upload resolves once the form is destroyed', async () => {
    echo_created_article()
    const upload = hold_cover_upload()
    const { screen, fields } = await render_page()

    await fields.title.fill('Nový článek')
    await screen.getByLabelText('Nahrát obrázek').upload(make_cover_file())
    await vi.waitFor(() => expect(put_article_cover).toHaveBeenCalledOnce())

    await screen.unmount()
    upload.respond({
      data: make_article({ title: 'Nový článek', perex: '', cover_image_url: COVER_URL }),
    })
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(goto).not.toHaveBeenCalled()
  })

  it('does not start the cover upload after the form is destroyed during draft creation', async () => {
    let resolve_post!: (response: { data: AdminArticle }) => void
    vi.mocked(post_article).mockImplementation(
      () => new Promise((resolve) => (resolve_post = resolve))
    )
    const { screen, fields } = await render_page()

    await fields.title.fill('Nový článek')
    await screen.getByLabelText('Nahrát obrázek').upload(make_cover_file())
    await vi.waitFor(() => expect(post_article).toHaveBeenCalledOnce())

    await screen.unmount()
    resolve_post({ data: make_article() })
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(put_article_cover).not.toHaveBeenCalled()
  })

  it('asks for the title before creating the draft and keeps the picked file for a retry', async () => {
    echo_created_article()
    vi.mocked(put_article_cover).mockResolvedValue({
      data: make_article({ cover_image_url: COVER_URL }),
    })
    const file = make_cover_file()
    const { screen, fields } = await render_page()
    const cover = screen.getByRole('group', { name: 'Úvodní obrázek' })

    await fields.perex.fill('Krátké shrnutí.')
    await screen.getByLabelText('Nahrát obrázek').upload(file)

    await expect.element(cover.getByRole('alert')).toHaveTextContent('Zadejte název')
    await expect.element(fields.title).toHaveAccessibleDescription(/Zadejte název\./)
    await expect.element(fields.perex).toHaveValue('Krátké shrnutí.')
    await expect.element(cover.getByText('Vybraný soubor: kocka.jpg')).toBeVisible()
    expect(post_article).not.toHaveBeenCalled()
    expect(put_article_cover).not.toHaveBeenCalled()

    await fields.title.fill('Nový článek')
    await cover.getByRole('button', { name: 'Nahrát vybraný obrázek' }).click()

    await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce())
    expect(post_article).toHaveBeenCalledOnce()
    expect(vi.mocked(post_article).mock.calls[0][0].perex).toBe('Krátké shrnutí.')
    expect_picked_file(vi.mocked(put_article_cover).mock.calls[0][1])
  })

  it('stays on a draft saved by hand while a picked file waits, and uploads it without another POST', async () => {
    echo_created_article()
    vi.mocked(put_article_cover).mockResolvedValue({
      data: make_article({ cover_image_url: COVER_URL }),
    })
    const { screen, fields } = await render_page()
    const cover = screen.getByRole('group', { name: 'Úvodní obrázek' })

    await screen.getByLabelText('Nahrát obrázek').upload(make_cover_file())
    await expect.element(cover.getByText('Vybraný soubor: kocka.jpg')).toBeVisible()

    await fill_valid_form(fields)
    await fields.save.click()

    // Leaving would drop the waiting file, so the form edits the saved draft in place.
    await expect.element(screen.getByRole('button', { name: 'Uložit změny' })).toBeVisible()
    expect(post_article).toHaveBeenCalledOnce()
    expect(goto).not.toHaveBeenCalled()

    await cover.getByRole('button', { name: 'Nahrát vybraný obrázek' }).click()

    await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce())
    expect(post_article).toHaveBeenCalledOnce()
    expect(vi.mocked(put_article_cover).mock.calls[0][0]).toBe('12')
    expect_picked_file(vi.mocked(put_article_cover).mock.calls[0][1])
  })

  it('keeps the values and the picked file when the API refuses the draft, and does not upload', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(post_article).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'title', message: 'Title must not exceed 300 characters.' },
      ])
    )
    const { screen, fields } = await render_page()
    const cover = screen.getByRole('group', { name: 'Úvodní obrázek' })

    await fields.title.fill('Nový článek')
    await fields.perex.fill('Krátké shrnutí.')
    await screen.getByLabelText('Nahrát obrázek').upload(make_cover_file())

    await expect.element(cover.getByRole('alert')).toHaveTextContent('Koncept se nepodařilo uložit')
    await expect.element(screen.getByText('Název může mít nejvýše 300 znaků.')).toBeVisible()
    await expect.element(fields.title).toHaveValue('Nový článek')
    await expect.element(fields.perex).toHaveValue('Krátké shrnutí.')
    await expect
      .element(cover.getByRole('button', { name: 'Nahrát vybraný obrázek' }))
      .toBeEnabled()
    expect(put_article_cover).not.toHaveBeenCalled()
    expect(goto).not.toHaveBeenCalled()
  })

  it('keeps the created draft when the upload fails, then saves and retries without another POST', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    echo_created_article()
    vi.mocked(put_article).mockImplementation(async (_, request) => ({
      data: make_article({ ...request, reading_minutes: request.reading_minutes! }),
    }))
    vi.mocked(put_article_cover).mockRejectedValueOnce(new TypeError('The upload failed.'))
    const file = make_cover_file()
    const { screen, fields } = await render_page()
    const cover = screen.getByRole('group', { name: 'Úvodní obrázek' })

    await fields.title.fill('Nový článek')
    await fields.perex.fill('Krátké shrnutí.')
    await screen.getByLabelText('Nahrát obrázek').upload(file)

    await expect.element(cover.getByRole('alert')).toHaveTextContent('Obrázek se nepodařilo nahrát')
    expect(goto).not.toHaveBeenCalled()
    await expect.element(fields.title).toHaveValue('Nový článek')
    await expect.element(fields.perex).toHaveValue('Krátké shrnutí.')
    // The form now edits the created draft.
    await expect.element(screen.getByText('Koncept', { exact: true })).toBeVisible()
    await expect.element(screen.getByRole('button', { name: 'Uložit změny' })).toBeVisible()

    await fields.content.fill('Obsah článku.')
    await screen.getByRole('button', { name: 'Uložit změny' }).click()
    await vi.waitFor(() => expect(put_article).toHaveBeenCalledOnce())
    expect(vi.mocked(put_article).mock.calls[0][0]).toBe('12')
    expect(goto).not.toHaveBeenCalled()

    vi.mocked(put_article_cover).mockResolvedValue({
      data: make_article({ cover_image_url: COVER_URL }),
    })
    await cover.getByRole('button', { name: 'Nahrát vybraný obrázek' }).click()

    await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce())
    expect(post_article).toHaveBeenCalledOnce()
    expect(put_article_cover).toHaveBeenCalledTimes(2)
    expect(vi.mocked(put_article_cover).mock.calls[1][0]).toBe('12')
    // The retry sends the very file that failed, not a copy picked again.
    expect(vi.mocked(put_article_cover).mock.calls[1][1]).toBe(
      vi.mocked(put_article_cover).mock.calls[0][1]
    )
    expect(vi.mocked(goto).mock.calls[0][0]).toBe('/articles/12')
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
