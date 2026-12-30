import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { goto } from '$app/navigation'
import {
  delete_article,
  delete_article_cover,
  get_article,
  publish_article,
  put_article,
  put_article_cover,
  unpublish_article,
} from '$lib/api/articles'
import type { UploadOptions } from '$lib/api/fetch'
import { ApiError, ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import type { AdminArticle } from '../../../types/article'
import Page from './+page.svelte'

vi.mock('$lib/api/articles', () => ({
  get_article: vi.fn(),
  post_article: vi.fn(),
  put_article: vi.fn(),
  publish_article: vi.fn(),
  unpublish_article: vi.fn(),
  delete_article: vi.fn(),
  put_article_cover: vi.fn(),
  delete_article_cover: vi.fn(),
}))
vi.mock('$app/state', () => ({ page: { state: {} } }))
vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn().mockResolvedValue(undefined),
}))

function words(count: number) {
  return Array.from({ length: count }, () => 'slovo').join(' ')
}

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
    Promise.resolve({ data: { ...article, ...request } })
  )

  const screen = await render(Page, { params: { id: article.id }, data: {} })
  const fields = {
    title: screen.getByRole('textbox', { name: 'Název' }),
    perex: screen.getByRole('textbox', { name: 'Perex' }),
    content: screen.getByRole('textbox', { name: 'Obsah' }),
    cover_image_alt: screen.getByRole('textbox', { name: 'Popis obrázku' }),
    save: screen.getByRole('button', { name: 'Uložit změny' }),
  }
  await expect.element(fields.content).toHaveTextContent('První druhé třetí')
  return { screen, fields }
}

const COVER_URL = 'https://cdn.example.test/articles/7/detail.webp'

function make_cover_file(name = 'kocka.jpg') {
  return new File([new Uint8Array([1, 2, 3, 4])], name, { type: 'image/jpeg' })
}

// Holds the upload open so a test can report progress and answer it when it chooses.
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

const toast_texts = () => toast.items.map(({ text }) => text)

afterEach(() => {
  toast.clear()
})

afterEach(() => {
  vi.mocked(get_article).mockReset()
  vi.mocked(put_article).mockReset()
  vi.mocked(publish_article).mockReset()
  vi.mocked(unpublish_article).mockReset()
  vi.mocked(delete_article).mockReset()
  vi.mocked(put_article_cover).mockReset()
  vi.mocked(delete_article_cover).mockReset()
  vi.mocked(goto).mockClear()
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
    await expect.element(screen.getByText('puvodni-nazev')).toBeVisible()
    await expect.element(screen.getByText('Koncept', { exact: true })).toBeVisible()
    await expect.element(fields.save).toBeEnabled()
  })

  it('saves the form values', async () => {
    const { fields } = await render_page()

    await fields.save.click()

    await vi.waitFor(() => expect(put_article).toHaveBeenCalledOnce())
    expect(vi.mocked(put_article).mock.calls).toStrictEqual([
      [
        '7',
        {
          title: 'Původní název',
          perex: 'Původní perex.',
          content_html: '<p>První <strong>druhé</strong> třetí</p>',
          cover_image_alt: '',
        },
      ],
    ])
  })

  // The API computes the reading time from the content on every write.
  it('offers no reading time field and sends no reading time after a body edit', async () => {
    const { screen, fields } = await render_page()

    expect(screen.getByRole('textbox', { name: /Doba čtení/ }).query()).toBeNull()
    expect(screen.getByText(/Doba čtení|dobu čtení/).query()).toBeNull()

    await fields.content.fill(words(201))
    await fields.save.click()

    await vi.waitFor(() => expect(put_article).toHaveBeenCalledOnce())
    expect(vi.mocked(put_article).mock.calls[0][1]).toMatchObject({
      content_html: `<p>${words(201)}</p>`,
    })
    expect(vi.mocked(put_article).mock.calls[0][1]).not.toHaveProperty('reading_minutes')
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

    await expect.poll(toast_texts).toContain('Změny byly uloženy.')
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

describe('article actions on the edit page', () => {
  const published_article = make_article({
    status: 'published',
    published_at: '2026-03-15T10:30:00Z',
  })

  it('publishes an unchanged draft straight away and shows the returned status', async () => {
    const { screen } = await render_page()
    vi.mocked(publish_article).mockResolvedValue({ data: published_article })

    await screen.getByRole('button', { name: 'Publikovat' }).click()

    await expect.element(screen.getByText('Publikováno', { exact: true })).toBeVisible()
    await expect.poll(toast_texts).toContain('Článek byl publikován.')
    await expect.element(screen.getByRole('button', { name: 'Stáhnout z webu' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Publikovat' }).query()).toBeNull()
    expect(publish_article).toHaveBeenCalledExactlyOnceWith('7')
    expect(put_article).not.toHaveBeenCalled()
  })

  it('saves unsaved edits before publishing, so the published text is the current one', async () => {
    const { screen, fields } = await render_page()
    vi.mocked(publish_article).mockImplementation(async () => {
      // The save must have finished before the publish request is sent.
      expect(put_article).toHaveBeenCalledOnce()
      return { data: { ...published_article, title: 'Nový název' } }
    })

    await fields.title.fill('Nový název')
    await screen.getByRole('button', { name: 'Publikovat' }).click()

    await expect.element(screen.getByText('Publikováno', { exact: true })).toBeVisible()
    expect(vi.mocked(put_article).mock.calls[0]).toEqual([
      '7',
      expect.objectContaining({ title: 'Nový název' }),
    ])
    expect(publish_article).toHaveBeenCalledExactlyOnceWith('7')
    await expect.element(fields.title).toHaveValue('Nový název')
  })

  it('does not publish when saving the edits fails and keeps them', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { screen, fields } = await render_page()
    vi.mocked(put_article).mockRejectedValue(new ApiError('Internal server error.', 500))

    await fields.title.fill('Nový název')
    await screen.getByRole('button', { name: 'Publikovat' }).click()

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Článek se nepodařilo uložit')
    expect(publish_article).not.toHaveBeenCalled()
    await expect.element(fields.title).toHaveValue('Nový název')
    await expect.element(screen.getByText('Koncept', { exact: true })).toBeVisible()
  })

  it('keeps the draft and the edits and explains why publishing failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { screen, fields } = await render_page()
    vi.mocked(publish_article).mockRejectedValue(new ApiError('Internal server error.', 500))

    await fields.perex.fill('Nový perex.')
    await screen.getByRole('button', { name: 'Publikovat' }).click()

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Článek se nepodařilo publikovat')
    await expect.element(screen.getByRole('alert')).toHaveTextContent('Změny byly uloženy')
    await expect.element(fields.perex).toHaveValue('Nový perex.')
    await expect.element(screen.getByText('Koncept', { exact: true })).toBeVisible()
    await expect.element(screen.getByRole('button', { name: 'Publikovat' })).toBeEnabled()
  })

  it('takes the article off the site only after confirmation and keeps unsaved edits', async () => {
    const { screen, fields } = await render_page(published_article)
    vi.mocked(unpublish_article).mockResolvedValue({ data: make_article() })
    const unpublish = screen.getByRole('button', { name: 'Stáhnout z webu' })

    await fields.title.fill('Neuložený název')
    await unpublish.click()

    const dialog = screen.getByRole('dialog', { name: 'Stáhnout článek z webu' })
    await expect.element(dialog).toHaveTextContent('z webu')
    await dialog.getByRole('button', { name: 'Zrušit' }).click()
    await expect.element(dialog).not.toBeInTheDocument()

    expect(unpublish_article).not.toHaveBeenCalled()
    await expect.element(screen.getByText('Publikováno', { exact: true })).toBeVisible()

    await unpublish.click()
    await dialog.getByRole('button', { name: 'Stáhnout z webu' }).click()

    await expect.element(screen.getByText('Koncept', { exact: true })).toBeVisible()
    await expect.poll(toast_texts).toContain('Článek byl stažen z webu.')
    await expect.element(screen.getByRole('button', { name: 'Publikovat' })).toBeVisible()
    await expect.element(fields.title).toHaveValue('Neuložený název')
    expect(unpublish_article).toHaveBeenCalledExactlyOnceWith('7')
    expect(put_article).not.toHaveBeenCalled()
  })

  it('deletes the article only after confirmation and returns to the list', async () => {
    const { screen } = await render_page()
    vi.mocked(delete_article).mockResolvedValue(undefined)
    const delete_button = screen.getByRole('button', { name: 'Smazat' })

    await delete_button.click()

    const dialog = screen.getByRole('dialog', { name: 'Smazat článek' })
    await expect.element(dialog).toHaveTextContent('nepůjde obnovit')
    await dialog.getByRole('button', { name: 'Zavřít dialog' }).click()
    await expect.element(dialog).not.toBeInTheDocument()

    expect(delete_article).not.toHaveBeenCalled()
    expect(goto).not.toHaveBeenCalled()

    await delete_button.click()
    await dialog.getByRole('button', { name: 'Smazat' }).click()

    await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce())
    expect(delete_article).toHaveBeenCalledExactlyOnceWith('7')
    expect(vi.mocked(goto).mock.calls[0][0]).toBe('/articles')
    expect(toast_texts()).toEqual(['Článek byl smazán.'])
  })

  it('stays on the article with its edits when deleting fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { screen, fields } = await render_page()
    vi.mocked(delete_article).mockRejectedValue(new TypeError('Failed to fetch'))

    await fields.title.fill('Neuložený název')
    await screen.getByRole('button', { name: 'Smazat' }).click()
    await screen.getByRole('dialog').getByRole('button', { name: 'Smazat' }).click()

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Článek se nepodařilo smazat')
    await expect.element(screen.getByRole('alert')).toHaveTextContent('připojení k internetu')
    await expect.element(fields.title).toHaveValue('Neuložený název')
    expect(goto).not.toHaveBeenCalled()
    expect(toast_texts()).toEqual([])
  })
})

describe('cover alt text on the edit page', () => {
  const article_with_cover = make_article({
    cover_image_url: COVER_URL,
    cover_image_alt: 'Kočka na okně',
  })

  it('fills the alt text from the article and saves the edited value', async () => {
    const { fields } = await render_page(article_with_cover)

    await expect.element(fields.cover_image_alt).toHaveValue('Kočka na okně')
    await fields.cover_image_alt.fill(' Zrzavá kočka na okně ')
    await fields.save.click()

    await vi.waitFor(() => expect(put_article).toHaveBeenCalledOnce())
    expect(vi.mocked(put_article).mock.calls[0][1].cover_image_alt).toBe('Zrzavá kočka na okně')
  })

  it('asks for the alt text before publishing a draft with a cover and blocks publishing', async () => {
    const { screen, fields } = await render_page(
      make_article({ cover_image_url: COVER_URL, cover_image_alt: null })
    )
    const publish = screen.getByRole('button', { name: 'Publikovat' })
    const message = 'Před publikováním popište obrázek pro čtenáře, kteří ho neuvidí.'

    // Shown before any publish attempt, not only once the server rejects one.
    await expect.element(fields.cover_image_alt).toHaveAccessibleDescription(message)
    await expect.element(fields.cover_image_alt).toHaveAttribute('aria-invalid', 'true')
    await expect.element(publish).toBeDisabled()
    await expect
      .element(publish)
      .toHaveAccessibleDescription('Pro publikování doplňte popis obrázku.')

    // The draft can still be saved without it.
    await expect.element(fields.save).toBeEnabled()
    await fields.save.click()
    await vi.waitFor(() => expect(put_article).toHaveBeenCalledOnce())
    expect(vi.mocked(put_article).mock.calls[0][1].cover_image_alt).toBe('')

    await fields.cover_image_alt.fill('Kočka na okně')
    await expect.element(fields.cover_image_alt).not.toHaveAttribute('aria-invalid')
    await expect.element(publish).toBeEnabled()
    expect(publish_article).not.toHaveBeenCalled()
  })

  it('does not save a published article whose cover lacks alt text', async () => {
    const { screen, fields } = await render_page(
      make_article({
        status: 'published',
        published_at: '2026-03-15T10:30:00Z',
        cover_image_url: COVER_URL,
        cover_image_alt: 'Kočka na okně',
      })
    )

    await fields.cover_image_alt.fill(' ')

    await expect.element(fields.save).toBeDisabled()
    await expect
      .element(fields.save)
      .toHaveAccessibleDescription(
        'Publikovaný článek s obrázkem jde uložit jen s popisem obrázku.'
      )
    await expect
      .element(screen.getByText('Před publikováním popište obrázek pro čtenáře, kteří ho neuvidí.'))
      .toBeVisible()
  })

  it('does not ask for alt text while the article has no cover', async () => {
    const { screen, fields } = await render_page()

    await expect.element(fields.cover_image_alt).toHaveValue('')
    await expect.element(fields.cover_image_alt).not.toHaveAttribute('aria-invalid')
    await expect.element(screen.getByRole('button', { name: 'Publikovat' })).toBeEnabled()
  })
})

describe('cover image on the edit page', () => {
  const PREVIEW_NAME = 'Náhled úvodního obrázku'
  const NEW_COVER_URL = 'https://cdn.example.test/articles/7/detail-2.webp'

  it('accepts only the image types the API processes', async () => {
    const { screen } = await render_page()

    await expect
      .element(screen.getByLabelText('Nahrát obrázek'))
      .toHaveAttribute('accept', 'image/jpeg,image/png,image/webp')
    await expect
      .element(screen.getByLabelText('Nahrát obrázek'))
      .toHaveAccessibleDescription('JPEG, PNG nebo WebP.')
  })

  it('shows upload progress, then server processing, then previews only the processed URL', async () => {
    const create_object_url = vi.spyOn(URL, 'createObjectURL')
    const { screen } = await render_page()
    const upload = hold_cover_upload()

    await screen.getByLabelText('Nahrát obrázek').upload(make_cover_file())

    await vi.waitFor(() => expect(put_article_cover).toHaveBeenCalledOnce())
    const [id, sent_file] = vi.mocked(put_article_cover).mock.calls[0]
    expect(id).toBe('7')
    expect(sent_file).toMatchObject({ name: 'kocka.jpg', type: 'image/jpeg', size: 4 })
    const progressbar = screen.getByRole('progressbar', { name: 'Průběh nahrávání obrázku' })
    await expect.element(progressbar).toBeVisible()
    await expect.element(screen.getByText('Nahrávání obrázku…')).toBeVisible()
    await expect.element(screen.getByLabelText('Nahrát obrázek')).toBeDisabled()

    upload.options!.on_progress!({ loaded: 1, total: 4 })
    await expect.element(screen.getByText('25 %')).toBeVisible()
    await expect.element(screen.getByText('Nahrávání obrázku…')).toBeVisible()
    await expect.element(progressbar).toHaveAttribute('value', '1')
    await expect.element(progressbar).toHaveAttribute('max', '4')

    // Every byte is sent, but the API still resizes the image before it answers.
    upload.options!.on_progress!({ loaded: 4, total: 4 })
    await expect.element(screen.getByText('Zpracování obrázku na serveru…')).toBeVisible()
    await expect.element(progressbar).not.toHaveAttribute('value')
    expect(screen.getByRole('img', { name: PREVIEW_NAME }).query()).toBeNull()

    upload.respond({ data: make_article({ cover_image_url: COVER_URL }) })

    await expect
      .element(screen.getByRole('img', { name: PREVIEW_NAME }))
      .toHaveAttribute('src', COVER_URL)
    await expect.poll(toast_texts).toContain('Obrázek byl nahrán.')
    expect(screen.getByRole('progressbar', { name: 'Průběh nahrávání obrázku' }).query()).toBeNull()
    expect(create_object_url).not.toHaveBeenCalled()
    for (const image of document.querySelectorAll('img')) {
      expect(image.getAttribute('src')).not.toMatch(/^(blob|data):/)
    }
  })

  it('keeps unsaved text edits as they are after an upload', async () => {
    const { screen, fields } = await render_page()
    vi.mocked(put_article_cover).mockResolvedValue({
      data: make_article({ cover_image_url: COVER_URL }),
    })

    await fields.title.fill('Neuložený název')
    await fields.cover_image_alt.fill('Kočka na okně')
    await screen.getByLabelText('Nahrát obrázek').upload(make_cover_file())

    await expect.element(screen.getByRole('img', { name: PREVIEW_NAME })).toBeVisible()
    await expect.element(fields.title).toHaveValue('Neuložený název')
    await expect.element(fields.cover_image_alt).toHaveValue('Kočka na okně')
    expect(put_article).not.toHaveBeenCalled()
    await expect
      .element(screen.getByText('Publikování nejdřív uloží formulář a pak článek zobrazí na webu.'))
      .toBeVisible()
  })

  it('replaces the cover with the newly processed one', async () => {
    const { screen, fields } = await render_page(
      make_article({ cover_image_url: COVER_URL, cover_image_alt: 'Kočka na okně' })
    )
    vi.mocked(put_article_cover).mockResolvedValue({
      data: make_article({ cover_image_url: NEW_COVER_URL, cover_image_alt: 'Kočka na okně' }),
    })

    await expect
      .element(screen.getByRole('img', { name: PREVIEW_NAME }))
      .toHaveAttribute('src', COVER_URL)
    await screen.getByLabelText('Nahradit obrázek').upload(make_cover_file('pes.png'))

    await expect
      .element(screen.getByRole('img', { name: PREVIEW_NAME }))
      .toHaveAttribute('src', NEW_COVER_URL)
    expect(vi.mocked(put_article_cover).mock.calls[0][1].name).toBe('pes.png')
    await expect.element(fields.cover_image_alt).toHaveValue('Kočka na okně')
  })

  it('removes the cover only after confirmation', async () => {
    const { screen } = await render_page(
      make_article({ cover_image_url: COVER_URL, cover_image_alt: 'Kočka na okně' })
    )
    vi.mocked(delete_article_cover).mockResolvedValue({ data: make_article() })
    const remove = screen.getByRole('button', { name: 'Odstranit obrázek' })

    await remove.click()

    const dialog = screen.getByRole('dialog', { name: 'Odstranit úvodní obrázek' })
    await expect.element(dialog).toHaveTextContent('smaže hned')
    await dialog.getByRole('button', { name: 'Zrušit' }).click()
    await expect.element(dialog).not.toBeInTheDocument()

    expect(delete_article_cover).not.toHaveBeenCalled()
    await expect.element(screen.getByRole('img', { name: PREVIEW_NAME })).toBeVisible()

    await remove.click()
    await dialog.getByRole('button', { name: 'Odstranit obrázek' }).click()

    await expect.poll(toast_texts).toContain('Obrázek byl odstraněn.')
    expect(delete_article_cover).toHaveBeenCalledExactlyOnceWith('7')
    await expect.element(dialog).not.toBeInTheDocument()
    expect(screen.getByRole('img', { name: PREVIEW_NAME }).query()).toBeNull()
    expect(screen.getByRole('button', { name: 'Odstranit obrázek' }).query()).toBeNull()
    await expect.element(screen.getByLabelText('Nahrát obrázek')).toBeEnabled()
  })

  it('explains in Czech why the API rejected the image', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { screen } = await render_page()
    vi.mocked(put_article_cover).mockRejectedValue(
      new ApiValidationError('Invalid request body.', [
        { field: 'file', message: 'Image must be at most 8000×8000 pixels.' },
      ])
    )

    await screen.getByLabelText('Nahrát obrázek').upload(make_cover_file())

    const alert = screen.getByRole('alert')
    await expect.element(alert).toHaveTextContent('Obrázek se nepodařilo nahrát')
    await expect.element(alert).toHaveTextContent('JPEG, PNG nebo WebP')
    await expect.element(alert).toHaveTextContent('nejvýše 8000 × 8000 pixelů')
    await expect.element(alert).not.toHaveTextContent('Image must')
    await expect.element(screen.getByLabelText('Nahrát obrázek')).toBeEnabled()
  })

  it('never shows an unknown English reason from the API', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { screen } = await render_page()
    vi.mocked(put_article_cover).mockRejectedValue(
      new ApiValidationError('Invalid request body.', [
        { field: 'file', message: 'Unsupported image type.' },
      ])
    )

    await screen.getByLabelText('Nahrát obrázek').upload(make_cover_file())

    const alert = screen.getByRole('alert')
    await expect
      .element(alert)
      .toHaveTextContent('Server obrázek odmítl. Použijte obrázek JPEG, PNG nebo WebP.')
    await expect.element(alert).not.toHaveTextContent('Unsupported')
  })

  it('explains that a published article needs a saved alt text before upload', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { screen } = await render_page(
      make_article({ status: 'published', published_at: '2026-03-15T10:30:00Z' })
    )
    vi.mocked(put_article_cover).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        {
          field: 'cover_image_alt',
          message:
            'Cover image alt text is required before adding a cover image to a published article.',
        },
      ])
    )

    await screen.getByLabelText('Nahrát obrázek').upload(make_cover_file())

    const alert = screen.getByRole('alert')
    await expect.element(alert).toHaveTextContent('Nejdřív uložte popis obrázku')
    await expect.element(alert).not.toHaveTextContent('Použijte obrázek JPEG')
  })

  it('says when the upload failed on the network', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { screen } = await render_page()
    vi.mocked(put_article_cover).mockRejectedValue(new TypeError('The upload failed.'))

    await screen.getByLabelText('Nahrát obrázek').upload(make_cover_file())

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Zkontrolujte připojení k internetu a zkuste to znovu.')
  })

  it('says when removing the cover failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { screen } = await render_page(make_article({ cover_image_url: COVER_URL }))
    vi.mocked(delete_article_cover).mockRejectedValue(new ApiError('Internal server error.', 500))

    await screen.getByRole('button', { name: 'Odstranit obrázek' }).click()
    await screen.getByRole('dialog').getByRole('button', { name: 'Odstranit obrázek' }).click()

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Obrázek se nepodařilo odstranit')
    await expect.element(screen.getByRole('img', { name: PREVIEW_NAME })).toBeVisible()
  })
})
