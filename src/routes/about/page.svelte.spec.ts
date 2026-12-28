import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import {
  delete_about_page_photo,
  delete_about_page_translation,
  get_about_page,
  patch_about_page,
  publish_about_page_translation,
  put_about_page_photo,
  put_about_page_translation,
  unpublish_about_page_translation,
} from '$lib/api/about-page'
import { ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../app.css'
import type { AdminAboutPage, AdminAboutPageTranslation } from '../../types/about-page'
import Page from './+page.svelte'

vi.mock('$lib/api/about-page', () => ({
  get_about_page: vi.fn(),
  patch_about_page: vi.fn(),
  put_about_page_photo: vi.fn(),
  delete_about_page_photo: vi.fn(),
  delete_about_page_translation: vi.fn(),
  publish_about_page_translation: vi.fn(),
  put_about_page_translation: vi.fn(),
  unpublish_about_page_translation: vi.fn(),
}))
vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_WEB_BASE_URL: 'https://web.example.test/' },
}))

function make_page(overrides: Partial<AdminAboutPage> = {}): AdminAboutPage {
  return {
    text_html: '<p>Persefona vznikla v roce 2007.</p>',
    stats_year: 2020,
    stats: [{ value: '2\u00a0859', label: 'konzultací' }],
    photo_url: null,
    photo_url_large: null,
    photo_alt: '',
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-01-02T03:04:05Z',
    translations: {
      en: {
        status: 'missing',
        is_outdated: false,
        text_html: '',
        stats_labels: [],
        photo_alt: '',
        published_at: null,
        created_at: null,
        updated_at: null,
      },
    },
    ...overrides,
  }
}

const PHOTO = {
  photo_url: 'https://api.example.test/images/pages/about/x/md.jpg',
  photo_url_large: 'https://api.example.test/images/pages/about/x/lg.jpg',
  photo_alt: 'Poradenská místnost',
}

// A real PNG of the given size, so the page reads its dimensions like those of a picked photo.
async function make_photo(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'))
  return new File([blob], 'poradna.png', { type: 'image/png' })
}

async function render_page(page = make_page()) {
  vi.mocked(get_about_page).mockResolvedValue({ data: page })
  const screen = await render(Page)
  await expect.element(screen.getByRole('textbox', { name: 'Text', exact: true })).toBeVisible()
  return screen
}

afterEach(() => {
  toast.clear()
  vi.mocked(get_about_page).mockReset()
  vi.mocked(patch_about_page).mockReset()
  vi.mocked(put_about_page_photo).mockReset()
  vi.mocked(delete_about_page_photo).mockReset()
  vi.mocked(delete_about_page_translation).mockReset()
  vi.mocked(publish_about_page_translation).mockReset()
  vi.mocked(put_about_page_translation).mockReset()
  vi.mocked(unpublish_about_page_translation).mockReset()
  vi.restoreAllMocks()
})

describe('about page', () => {
  it('links to the public page and offers only bold, italic and link in the editor', async () => {
    const screen = await render_page()

    await expect
      .element(screen.getByRole('link', { name: /Zobrazit na webu/ }))
      .toHaveAttribute('href', 'https://web.example.test/kdo-jsme')
    const toolbar = screen.getByRole('toolbar', { name: 'Formátování textu' })
    const labels = toolbar
      .getByRole('button')
      .elements()
      .map((button) => button.getAttribute('aria-label') ?? button.textContent?.trim())
    expect(labels).toEqual(['Tučně (Ctrl+B)', 'Kurzíva (Ctrl+I)', 'Odkaz'])
    await expect
      .element(
        screen.getByText(
          'Pište kratší odstavce. Na počítači se text skládá do dvou sloupců a odstavec se nedělí.'
        )
      )
      .toBeVisible()
  })

  it('saves only the changed field, after a change', async () => {
    vi.mocked(patch_about_page).mockImplementation((request) =>
      Promise.resolve({ data: make_page({ stats_year: request.stats_year ?? null }) })
    )
    const screen = await render_page()

    const save = screen.getByRole('button', { name: 'Uložit', exact: true })
    await expect.element(save).toBeDisabled()

    await screen.getByRole('spinbutton', { name: 'Rok' }).fill('2021')
    await expect.element(save).toBeEnabled()
    await save.click()

    expect(patch_about_page).toHaveBeenCalledWith({ stats_year: 2021 })
    await expect.element(save).toBeDisabled()
    expect(toast.items.map(({ text }) => text)).toEqual([
      'Změny byly uloženy. Na webu jsou hned vidět.',
    ])
  })

  it('clears the year with null once the figures are gone', async () => {
    vi.mocked(patch_about_page).mockResolvedValue({
      data: make_page({ stats_year: null, stats: [] }),
    })
    const screen = await render_page()

    await screen.getByRole('button', { name: 'Odebrat údaj 1' }).click()
    await screen.getByRole('spinbutton', { name: 'Rok' }).fill('')
    await screen.getByRole('button', { name: 'Uložit', exact: true }).click()

    expect(patch_about_page).toHaveBeenCalledWith({ stats_year: null, stats: [] })
  })

  it('stops a save that the API would refuse and shows the reason at the field', async () => {
    const screen = await render_page()

    await screen.getByRole('spinbutton', { name: 'Rok' }).fill('')
    await screen.getByRole('button', { name: 'Uložit', exact: true }).click()

    await expect.element(screen.getByText('Zadejte rok, ke kterému čísla patří.')).toBeVisible()
    expect(patch_about_page).not.toHaveBeenCalled()
  })

  it('shows the API reasons in Czech at their fields', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(patch_about_page).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'stats[0].label', message: 'Duplicate item.' },
      ])
    )
    const screen = await render_page()

    await screen.getByRole('textbox', { name: 'Popisek' }).fill('klientů')
    await screen.getByRole('button', { name: 'Uložit', exact: true }).click()

    await expect.element(screen.getByText('Stejný popisek už je u čísla výš.')).toBeVisible()
    await expect.element(screen.getByText('Duplicate item.')).not.toBeInTheDocument()
  })

  it('asks for the alt before it uploads a photo, then sends both', async () => {
    vi.mocked(put_about_page_photo).mockResolvedValue({ data: make_page(PHOTO) })
    const screen = await render_page()

    await screen.getByLabelText('Vybrat fotku').upload(await make_photo(1600, 1000))

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Fotku zatím nejde nahrát')
    await expect
      .element(screen.getByRole('textbox', { name: 'Popis fotky pro čtečky' }))
      .toHaveFocus()
    expect(put_about_page_photo).not.toHaveBeenCalled()

    await screen
      .getByRole('textbox', { name: 'Popis fotky pro čtečky' })
      .fill('Poradenská místnost')
    await screen.getByRole('button', { name: 'Nahrát vybranou fotku' }).click()

    // The page reads the photo's size before it sends it.
    await vi.waitFor(() =>
      expect(put_about_page_photo).toHaveBeenCalledWith(
        expect.any(File),
        'Poradenská místnost',
        expect.any(Object)
      )
    )
    await expect.element(screen.getByRole('img', { name: 'Náhled fotky poradny' })).toBeVisible()
    // The alt went with the photo, so there is nothing left to save.
    await expect.element(screen.getByRole('button', { name: 'Uložit', exact: true })).toBeDisabled()
    expect(toast.items.map(({ text }) => text)).toEqual(['Fotka byla nahrána.'])
  })

  it('warns about a small portrait photo but uploads it anyway', async () => {
    vi.mocked(put_about_page_photo).mockResolvedValue({ data: make_page(PHOTO) })
    const screen = await render_page(make_page(PHOTO))

    await screen.getByLabelText('Vybrat jinou fotku').upload(await make_photo(600, 900))

    await expect.element(screen.getByText('Fotka je menší, než doporučujeme')).toBeVisible()
    await expect.element(screen.getByText('Fotka je na výšku')).toBeVisible()
    expect(put_about_page_photo).toHaveBeenCalledWith(
      expect.any(File),
      'Poradenská místnost',
      expect.any(Object)
    )
  })

  it('removes the photo only after a confirmation', async () => {
    vi.mocked(delete_about_page_photo).mockResolvedValue({
      data: make_page({ photo_alt: PHOTO.photo_alt }),
    })
    const screen = await render_page(make_page(PHOTO))

    await screen.getByRole('button', { name: 'Odstranit fotku' }).click()
    const dialog = screen.getByRole('dialog', { name: 'Odstranit fotku poradny' })
    await expect.element(dialog).toBeVisible()
    expect(delete_about_page_photo).not.toHaveBeenCalled()

    await dialog.getByRole('button', { name: 'Odstranit fotku' }).click()

    expect(delete_about_page_photo).toHaveBeenCalled()
    await expect.element(screen.getByLabelText('Vybrat fotku')).toHaveFocus()
  })
})

const DRAFT: AdminAboutPageTranslation = {
  status: 'draft',
  is_outdated: false,
  text_html: '<p>Persefona was founded in 2007.</p>',
  stats_labels: [{ source_label: 'konzultací', label: 'consultations' }],
  photo_alt: '',
  published_at: null,
  created_at: '2026-01-02T03:04:05Z',
  updated_at: '2026-01-02T03:04:05Z',
}

async function render_english(en: Partial<AdminAboutPageTranslation> = {}) {
  const screen = await render_page(make_page({ translations: { en: { ...DRAFT, ...en } } }))
  await screen.getByRole('tab', { name: /English/ }).click()
  return screen
}

describe('English translation', () => {
  it('switches languages with the keyboard and keeps unsaved Czech edits', async () => {
    const screen = await render_page()
    await screen.getByRole('spinbutton', { name: 'Rok' }).fill('2021')
    const czech = screen.getByRole('tab', { name: /Česky/ })
    await expect.element(czech).toHaveTextContent('neuloženo')
    await expect.element(screen.getByRole('tab', { name: /English/ })).toHaveTextContent('Chybí')

    await czech.click()
    czech
      .element()
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    await expect.element(screen.getByRole('tab', { name: /English/ })).toHaveFocus()
    await expect
      .element(screen.getByText(/V záložce Česky máte neuložené změny/))
      .toBeInTheDocument()

    await czech.click()
    await expect.element(screen.getByRole('spinbutton', { name: 'Rok' })).toHaveValue(2021)
  })

  it('shows the Czech original at each field and marks the English ones with lang', async () => {
    const screen = await render_english()

    const text = screen.getByRole('group', { name: 'Český originál: Text o organizaci' })
    await expect.element(text).toHaveTextContent('Persefona vznikla v roce 2007.')
    await expect
      .element(screen.getByRole('group', { name: 'Český originál: Popisek údaje 1' }))
      .toHaveTextContent('konzultací')
    for (const name of ['Anglický text', 'Anglický popisek údaje 1', 'Anglický popis fotky']) {
      await expect.element(screen.getByRole('textbox', { name })).toHaveAttribute('lang', 'en')
    }
  })

  it('saves the whole translation and nothing Czech', async () => {
    vi.mocked(put_about_page_translation).mockImplementation((request) =>
      Promise.resolve({ data: make_page({ translations: { en: { ...DRAFT, ...request } } }) })
    )
    const screen = await render_english()
    const save = screen.getByRole('button', { name: 'Uložit překlad' })
    await expect.element(save).toBeDisabled()

    await screen.getByRole('textbox', { name: 'Anglický popis fotky' }).fill(' Room ')
    await expect.element(screen.getByRole('button', { name: 'Publikovat překlad' })).toBeDisabled()
    await save.click()

    expect(put_about_page_translation).toHaveBeenCalledWith({
      text_html: DRAFT.text_html,
      stats_labels: DRAFT.stats_labels,
      photo_alt: 'Room',
    })
    expect(patch_about_page).not.toHaveBeenCalled()
    await expect.element(save).toBeDisabled()
    await expect.element(screen.getByRole('button', { name: 'Publikovat překlad' })).toBeEnabled()
  })

  it('asks to check an outdated translation and lets an unchanged one be confirmed', async () => {
    vi.mocked(put_about_page_translation).mockResolvedValue({
      data: make_page({ translations: { en: DRAFT } }),
    })
    const screen = await render_english({ is_outdated: true })
    const notice = screen.getByText('Český text se změnil, zkontrolujte překlad.')
    await expect.element(notice).toBeVisible()

    await screen.getByRole('button', { name: 'Uložit překlad' }).click()

    expect(put_about_page_translation).toHaveBeenCalledOnce()
    await expect.element(notice).not.toBeInTheDocument()
  })

  it('does not publish a working draft and says why at the field', async () => {
    const screen = await render_english({ text_html: '<p>[WORKING DRAFT] Text</p>' })

    await screen.getByRole('button', { name: 'Publikovat překlad' }).click()

    await expect.element(screen.getByText(/^Text je pracovní\./)).toBeVisible()
    expect(publish_about_page_translation).not.toHaveBeenCalled()
  })

  it('publishes and, after a confirmation, takes the translation off the website', async () => {
    vi.mocked(publish_about_page_translation).mockResolvedValue({
      data: make_page({ translations: { en: { ...DRAFT, status: 'published' } } }),
    })
    vi.mocked(unpublish_about_page_translation).mockResolvedValue({
      data: make_page({ translations: { en: DRAFT } }),
    })
    const screen = await render_english()

    await screen.getByRole('button', { name: 'Publikovat překlad' }).click()
    await expect
      .element(screen.getByRole('link', { name: /Zobrazit anglickou stránku/ }))
      .toHaveAttribute('href', 'https://web.example.test/en/about-us')

    await screen.getByRole('button', { name: 'Stáhnout překlad z webu' }).click()
    expect(unpublish_about_page_translation).not.toHaveBeenCalled()
    await screen
      .getByRole('dialog', { name: 'Stáhnout překlad z webu' })
      .getByRole('button', { name: 'Stáhnout překlad z webu' })
      .click()

    await expect.element(screen.getByRole('button', { name: 'Publikovat překlad' })).toBeVisible()
    expect(unpublish_about_page_translation).toHaveBeenCalledOnce()
  })

  it('empties the form once the translation is deleted', async () => {
    vi.mocked(delete_about_page_translation).mockResolvedValue({ data: make_page() })
    const screen = await render_english()

    await screen.getByRole('button', { name: 'Smazat překlad' }).click()
    await screen
      .getByRole('dialog', { name: 'Smazat překlad' })
      .getByRole('button', { name: 'Smazat překlad' })
      .click()

    await expect
      .element(screen.getByRole('textbox', { name: 'Anglický text' }))
      .toHaveTextContent('')
    await expect
      .element(screen.getByRole('textbox', { name: 'Anglický popisek údaje 1' }))
      .toHaveValue('')
    await expect.element(screen.getByRole('tab', { name: /English/ })).toHaveTextContent('Chybí')
  })

  it('shows the API reasons in Czech, a missing figure at its label', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(put_about_page_translation).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'stats_labels[0].source_label', message: 'Unknown figure label.' },
      ])
    )
    const screen = await render_english()

    await screen.getByRole('textbox', { name: 'Anglický popis fotky' }).fill('Room')
    await screen.getByRole('button', { name: 'Uložit překlad' }).click()

    await expect
      .element(screen.getByText(/Český popisek tohoto čísla se mezitím změnil/))
      .toBeVisible()
    await expect.element(screen.getByText('Unknown figure label.')).not.toBeInTheDocument()
    await expect
      .element(screen.getByRole('textbox', { name: 'Anglický popis fotky' }))
      .toHaveValue('Room')
  })

  it('follows a Czech save: state, labels and the edits kept in the English form', async () => {
    vi.mocked(patch_about_page).mockResolvedValue({
      data: make_page({
        stats: [{ value: '458', label: 'klientů' }],
        translations: { en: { ...DRAFT, is_outdated: true } },
      }),
    })
    const screen = await render_english()
    await screen.getByRole('textbox', { name: 'Anglický popis fotky' }).fill('Room')
    await screen.getByRole('tab', { name: /Česky/ }).click()
    await screen.getByRole('textbox', { name: 'Popisek' }).fill('klientů')
    await screen.getByRole('button', { name: 'Uložit', exact: true }).click()

    const tab = screen.getByRole('tab', { name: /English/ })
    await expect.element(tab).toHaveTextContent('Koncept, k aktualizaci')
    await tab.click()
    await expect
      .element(screen.getByRole('group', { name: 'Český originál: Popisek údaje 1' }))
      .toHaveTextContent('klientů')
    await expect
      .element(screen.getByRole('textbox', { name: 'Anglický popis fotky' }))
      .toHaveValue('Room')
    // The label of the renamed figure is offered for copying, not silently dropped.
    await expect.element(screen.getByText('consultations', { exact: true })).toBeVisible()
  })
})
