import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { goto } from '$app/navigation'
import {
  delete_document,
  get_document,
  post_document,
  publish_document,
  put_document_file,
  put_document_placements,
  unpublish_document,
} from '$lib/api/documents'
import { ApiError, ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../../../app.css'
import type { AdminDocument } from '../../../../types/page'
import NewPage from '../new/+page.svelte'
import Page from './+page.svelte'

vi.mock('$lib/api/documents', () => ({
  get_document: vi.fn(),
  post_document: vi.fn(),
  put_document: vi.fn(),
  put_document_file: vi.fn(),
  put_document_placements: vi.fn(),
  publish_document: vi.fn(),
  unpublish_document: vi.fn(),
  delete_document: vi.fn(),
  get_document_file_url: (id: string) => `https://api.example.test/v1/admin/documents/${id}/file`,
}))
vi.mock('$lib/api/auth', () => ({ get_session: vi.fn() }))
vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn().mockResolvedValue(undefined),
}))

function make_document(overrides: Partial<AdminDocument> = {}): AdminDocument {
  return {
    id: '7',
    title: 'Formulář stížnosti',
    language: 'cs',
    status: 'draft',
    file_url: null,
    file_size_bytes: null,
    used_in: { pages: [], placements: [] },
    published_at: null,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  }
}

const PDF = new File(['%PDF'], 'formular.pdf', { type: 'application/pdf' })
const PUBLISHED = { status: 'published', file_size_bytes: 245_760 } as const

async function render_page(stored = make_document()) {
  vi.mocked(get_document).mockResolvedValue({ data: stored })
  const screen = await render(Page, { params: { id: '7' } } as never)
  await expect.element(screen.getByLabelText('Název')).toBeVisible()
  return screen
}

afterEach(() => {
  toast.clear()
  vi.resetAllMocks()
  vi.mocked(goto).mockResolvedValue(undefined)
  vi.restoreAllMocks()
})

describe('new document', () => {
  it('goes to the website from one form', async () => {
    const used_in = { pages: [], placements: ['legal' as const, 'help_anger' as const] }
    vi.mocked(post_document).mockResolvedValue({ data: make_document() })
    vi.mocked(put_document_file).mockResolvedValue({ data: make_document({ file_size_bytes: 4 }) })
    vi.mocked(put_document_placements).mockResolvedValue({
      data: make_document({ file_size_bytes: 4, used_in }),
    })
    vi.mocked(publish_document).mockResolvedValue({ data: make_document(PUBLISHED) })
    const screen = await render(NewPage)
    await expect.element(screen.getByText('PDF neobsahuje osobní údaje klientů.')).toBeVisible()
    await expect.element(screen.getByText(/nepovede žádný odkaz/)).toBeVisible()
    await expect.element(screen.getByLabelText('Jazyk dokumentu')).not.toBeVisible()

    await screen.getByLabelText('Vybrat PDF').upload(PDF)
    await expect.element(screen.getByText('formular.pdf')).toBeVisible()
    await screen.getByLabelText('Název').fill('Formulář stížnosti')
    await screen.getByRole('checkbox', { name: 'Jak pomáháme: zvládání vzteku' }).click()
    await screen.getByRole('checkbox', { name: 'Dokumenty v patičce' }).click()
    await expect.element(screen.getByText(/nepovede žádný odkaz/)).not.toBeInTheDocument()
    expect(post_document).not.toHaveBeenCalled()
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()

    await vi.waitFor(() =>
      expect(goto).toHaveBeenCalledWith('/documents/files/7', { replaceState: true })
    )
    expect(put_document_placements).toHaveBeenCalledWith('7', {
      placements: ['legal', 'help_anger'],
    })
    expect(publish_document).toHaveBeenCalledOnce()
    expect(toast.items[0].text).toBe('Dokument je na webu.')
  })

  it('says at the fields what is missing', async () => {
    const screen = await render(NewPage)
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()
    await expect.element(screen.getByText(/Bez něj dokument nejde zveřejnit/)).toBeVisible()
    await expect.element(screen.getByText('Vyplňte název.')).toBeVisible()
    await expect.element(screen.getByLabelText('Vybrat PDF')).toHaveFocus()
    expect(post_document).not.toHaveBeenCalled()
  })

  it('keeps a draft after a refused file and does not create it twice', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(post_document).mockResolvedValue({ data: make_document() })
    vi.mocked(put_document_file).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'file', message: 'The file is not a valid PDF.' },
      ])
    )
    const screen = await render(NewPage)
    await screen.getByLabelText('Vybrat PDF').upload(PDF)
    await screen.getByLabelText('Název').fill('Formulář stížnosti')
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()

    await expect.element(screen.getByText(/Soubor není platné PDF/)).toBeVisible()
    await expect.element(screen.getByText(/Zůstal uložený jako koncept/)).toBeVisible()
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()
    await vi.waitFor(() => expect(put_document_file).toHaveBeenCalledTimes(2))
    expect(post_document).toHaveBeenCalledOnce()
    expect(publish_document).not.toHaveBeenCalled()
  })
})

describe('document detail', () => {
  it('replaces the PDF on the website only after saving', async () => {
    vi.mocked(put_document_file).mockResolvedValue({ data: make_document(PUBLISHED) })
    const screen = await render_page(make_document(PUBLISHED))
    const save = screen.getByRole('button', { name: 'Uložit změny' })
    await expect.element(save).toBeDisabled()
    await expect
      .element(screen.getByRole('link', { name: /Otevřít PDF/ }))
      .toHaveAttribute('href', 'https://api.example.test/v1/admin/documents/7/file')

    await screen.getByLabelText('Vybrat jiné PDF').upload(PDF)
    expect(put_document_file).not.toHaveBeenCalled()
    await save.click()

    await vi.waitFor(() => expect(toast.items[0]?.text).toBe('Změny jsou uložené a na webu.'))
    expect(put_document_file).toHaveBeenCalledOnce()
    await expect.element(save).toBeDisabled()
  })

  it('names the places a used document leaves and does not offer to delete it', async () => {
    vi.mocked(unpublish_document).mockResolvedValue({
      data: make_document({ file_size_bytes: 1000 }),
    })
    const screen = await render_page(
      make_document({
        ...PUBLISHED,
        used_in: {
          placements: ['help_violence'],
          pages: [{ id: '3', title: 'Stížnosti', status: 'draft' }],
        },
      })
    )
    const remove = screen.getByRole('button', { name: 'Smazat' })
    await expect.element(remove).toBeDisabled()
    await expect.element(remove).toHaveAccessibleDescription(/z příloh stránky „Stížnosti“/)
    await expect
      .element(screen.getByRole('link', { name: 'Stížnosti' }))
      .toHaveAttribute('href', '/documents/pages/3')

    await screen.getByRole('button', { name: 'Stáhnout z webu' }).click()
    const dialog = screen.getByRole('dialog', { name: 'Stáhnout dokument z webu' })
    await expect
      .element(dialog)
      .toHaveTextContent(
        'Zmizí ze stránky Jak pomáháme (zažívám násilí) a z příloh stránky „Stížnosti“.'
      )
    expect(unpublish_document).not.toHaveBeenCalled()
    await dialog.getByRole('button', { name: 'Stáhnout z webu' }).click()
    await expect.element(screen.getByRole('button', { name: 'Zveřejnit' })).toHaveFocus()
  })

  it('deletes an unused document after a confirmation', async () => {
    vi.mocked(delete_document).mockResolvedValue(undefined)
    const screen = await render_page()
    await screen.getByRole('button', { name: 'Smazat' }).click()
    await screen.getByRole('dialog').getByRole('button', { name: 'Smazat' }).click()
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/documents'))
  })

  it('says when the document does not exist', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_document).mockRejectedValue(new ApiError('Document not found.', 404))
    const screen = await render(Page, { params: { id: '7' } } as never)
    await expect.element(screen.getByRole('alert')).toHaveTextContent('Dokument nebyl nalezen.')
  })
})
