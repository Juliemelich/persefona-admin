import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import {
  get_education_page,
  patch_education_page,
  publish_education_page,
  put_education_photo,
  unpublish_education_page,
} from '$lib/api/education'
import { ApiError, ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../app.css'
import type { AdminEducationPage } from '../../types/education'
import Page from './+page.svelte'

vi.mock('$env/dynamic/public', () => ({ env: {} }))
vi.mock('$lib/api/education', () => ({
  delete_education_photo: vi.fn(),
  get_education_page: vi.fn(),
  patch_education_page: vi.fn(),
  publish_education_page: vi.fn(),
  put_education_photo: vi.fn(),
  unpublish_education_page: vi.fn(),
}))
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn() }))

const DRAFT: AdminEducationPage = {
  status: 'draft',
  steps: [{ title: 'Název', text: '[PRACOVNÍ TEXT] Text' }],
  photo_url: null,
  photo_url_large: null,
  photo_alt: '',
  published_at: null,
  created_at: '',
  updated_at: '',
}
const READY = { ...DRAFT, steps: [{ title: 'Název', text: 'Text' }] }
const PUBLISHED: AdminEducationPage = { ...READY, status: 'published' }

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  toast.clear()
  vi.resetAllMocks()
  vi.restoreAllMocks()
})

describe('texts of the education page', () => {
  it('are saved and published with one button once the marker is gone', async () => {
    vi.mocked(get_education_page).mockResolvedValue({ data: DRAFT })
    vi.mocked(patch_education_page).mockResolvedValue({ data: READY })
    vi.mocked(publish_education_page).mockResolvedValue({ data: PUBLISHED })
    const screen = await render(Page)
    const text = screen.getByRole('textbox', { name: 'Text' })
    const publish = screen.getByRole('button', { name: 'Zveřejnit' })

    await publish.click()
    await expect.element(screen.getByText(/smažte značku/)).toBeVisible()
    await expect.element(text).toHaveFocus()
    expect(publish_education_page).not.toHaveBeenCalled()

    await text.fill('Text')
    await publish.click()
    await expect.element(screen.getByRole('button', { name: 'Stáhnout z webu' })).toHaveFocus()
    expect(patch_education_page).toHaveBeenCalledExactlyOnceWith({ steps: READY.steps })
    // The page always exists, so there is nothing to delete.
    expect(screen.getByRole('button', { name: 'Smazat' }).elements()).toHaveLength(0)
  })

  it('go off the website only after a question', async () => {
    vi.mocked(get_education_page).mockResolvedValue({ data: PUBLISHED })
    vi.mocked(unpublish_education_page).mockResolvedValue({ data: READY })
    const screen = await render(Page)
    await screen.getByRole('button', { name: 'Stáhnout z webu' }).click()
    expect(unpublish_education_page).not.toHaveBeenCalled()
    await screen.getByRole('dialog').getByRole('button', { name: 'Stáhnout z webu' }).click()
    await expect.element(screen.getByRole('button', { name: 'Zveřejnit' })).toHaveFocus()
  })

  it('show an error of the API at the field, in Czech', async () => {
    vi.mocked(get_education_page).mockResolvedValue({ data: PUBLISHED })
    vi.mocked(patch_education_page).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'steps[0].title', message: 'Duplicate title.' },
      ])
    )
    const screen = await render(Page)
    await screen.getByRole('textbox', { name: 'Název' }).fill('Jiný')
    await screen.getByRole('button', { name: 'Uložit změny' }).click()
    await expect.element(screen.getByText(/Stejný název už má/)).toBeVisible()
    await expect.element(screen.getByRole('textbox', { name: 'Název' })).toHaveValue('Jiný')
  })

  it('say when they cannot be loaded', async () => {
    vi.mocked(get_education_page).mockRejectedValue(new ApiError('Internal server error.', 500))
    const screen = await render(Page)
    await expect.element(screen.getByRole('alert')).toHaveTextContent('se nepodařilo načíst')
  })
})

describe('photo from a course', () => {
  const FILE = new File([new Uint8Array([1])], 'kurz.jpg', { type: 'image/jpeg' })

  it('reminds of the consent and waits for its description', async () => {
    vi.mocked(get_education_page).mockResolvedValue({ data: DRAFT })
    vi.mocked(put_education_photo).mockResolvedValue({
      data: { ...DRAFT, photo_url: 'data:,', photo_url_large: 'data:,', photo_alt: 'Učebna' },
    })
    const screen = await render(Page)
    await expect.element(screen.getByText(/nesmí být poznat, nebo jen s jejich/)).toBeVisible()
    // Unsaved edits of the items survive the upload.
    await screen.getByRole('textbox', { name: 'Název' }).fill('Rozepsaný')

    await screen.getByLabelText('Vybrat fotku').upload(FILE)
    await expect.element(screen.getByText('Popište, co je na fotce.')).toBeVisible()
    await expect.element(screen.getByLabelText('Popis fotky pro čtečky')).toHaveFocus()
    expect(put_education_photo).not.toHaveBeenCalled()

    await screen.getByLabelText('Popis fotky pro čtečky').fill(' Učebna ')
    await screen.getByRole('button', { name: 'Nahrát vybranou fotku' }).click()
    await expect.element(screen.getByRole('button', { name: 'Odstranit fotku' })).toBeVisible()
    expect(vi.mocked(put_education_photo).mock.calls[0][1]).toBe('Učebna')
    await expect.element(screen.getByRole('textbox', { name: 'Název' })).toHaveValue('Rozepsaný')
  })
})
