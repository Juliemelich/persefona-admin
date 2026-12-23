import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import {
  delete_about_page_photo,
  get_about_page,
  patch_about_page,
  put_about_page_photo,
} from '$lib/api/about-page'
import { ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../app.css'
import type { AdminAboutPage } from '../../types/about-page'
import Page from './+page.svelte'

vi.mock('$lib/api/about-page', () => ({
  get_about_page: vi.fn(),
  patch_about_page: vi.fn(),
  put_about_page_photo: vi.fn(),
  delete_about_page_photo: vi.fn(),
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
