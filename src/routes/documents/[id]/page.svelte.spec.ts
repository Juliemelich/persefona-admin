import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import {
  get_document,
  put_document,
  put_document_file,
  unpublish_document,
} from '$lib/api/documents'
import { ApiError, ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../../app.css'
import type { AdminDocument } from '../../../types/page'
import Page from './+page.svelte'

vi.mock('$lib/api/documents', () => ({
  get_document: vi.fn(),
  put_document: vi.fn(),
  put_document_file: vi.fn(),
  publish_document: vi.fn(),
  unpublish_document: vi.fn(),
  delete_document: vi.fn(),
  get_document_file_url: (id: string) => `https://api.example.test/v1/admin/documents/${id}/file`,
}))
vi.mock('$lib/api/auth', () => ({ get_session: vi.fn() }))
vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }))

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

async function render_page(stored = make_document()) {
  vi.mocked(get_document).mockResolvedValue({ data: stored })
  const screen = await render(Page, { params: { id: '7' } } as never)
  await expect.element(screen.getByLabelText('Název')).toBeVisible()
  return screen
}

afterEach(() => {
  toast.clear()
  vi.resetAllMocks()
  vi.restoreAllMocks()
})

describe('document detail', () => {
  it('warns that the PDF is not checked, uploads it and then allows publishing', async () => {
    vi.mocked(put_document_file).mockResolvedValue({
      data: make_document({ file_size_bytes: 245_760 }),
    })
    const screen = await render_page()
    const publish = screen.getByRole('button', { name: 'Publikovat' })
    await expect.element(publish).toBeDisabled()
    await expect.element(publish).toHaveAccessibleDescription(/až nahrajete soubor PDF/)
    await expect.element(screen.getByText(/Server obsah souboru nečte/)).toBeVisible()
    await expect.element(screen.getByText('PDF neobsahuje osobní údaje klientů.')).toBeVisible()

    await screen.getByLabelText('Vybrat PDF').upload(PDF)

    await expect.element(screen.getByText('Nahraný soubor: PDF, 245,8 kB')).toBeVisible()
    await expect
      .element(screen.getByRole('link', { name: /Otevřít PDF/ }))
      .toHaveAttribute('href', 'https://api.example.test/v1/admin/documents/7/file')
    await expect.element(publish).toBeEnabled()
  })

  it('explains a refused file in Czech and offers to send it again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(put_document_file).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'file', message: 'The file is not a valid PDF.' },
      ])
    )
    const screen = await render_page()

    await screen.getByLabelText('Vybrat PDF').upload(PDF)

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Soubor není platné PDF.')
    await expect
      .element(screen.getByRole('button', { name: 'Nahrát vybraný soubor znovu' }))
      .toBeVisible()
  })

  it('saves the title and the language together', async () => {
    vi.mocked(put_document).mockImplementation(async (_, request) => ({
      data: make_document(request),
    }))
    const screen = await render_page()
    const save = screen.getByRole('button', { name: 'Uložit' })
    await expect.element(save).toBeDisabled()

    await screen.getByLabelText('Název').fill('Complaint form')
    await screen.getByLabelText('Jazyk dokumentu').selectOptions('en')
    await save.click()

    expect(put_document).toHaveBeenCalledWith('7', { title: 'Complaint form', language: 'en' })
    await expect.element(save).toBeDisabled()
  })

  it('names the places a used document leaves and does not offer to delete it', async () => {
    vi.mocked(unpublish_document).mockResolvedValue({ data: make_document() })
    const screen = await render_page(
      make_document({
        status: 'published',
        file_size_bytes: 1000,
        used_in: {
          placements: ['help'],
          pages: [{ id: '3', title: 'Stížnosti', status: 'draft' }],
        },
      })
    )
    const remove = screen.getByRole('button', { name: 'Smazat' })
    await expect.element(remove).toBeDisabled()
    await expect.element(remove).toHaveAccessibleDescription(/odeberete ze všech míst/)
    await expect
      .element(screen.getByRole('link', { name: 'Stížnosti' }))
      .toHaveAttribute('href', '/pages/3')

    await screen.getByRole('button', { name: 'Stáhnout z webu' }).click()
    await expect
      .element(screen.getByRole('dialog', { name: 'Stáhnout dokument z webu' }))
      .toHaveTextContent('Zmizí ze stránky Jak pomáháme a z příloh stránky „Stížnosti“.')
    expect(unpublish_document).not.toHaveBeenCalled()
  })

  it('says when the document does not exist', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_document).mockRejectedValue(new ApiError('Document not found.', 404))

    const screen = await render(Page, { params: { id: '7' } } as never)

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Dokument nebyl nalezen.')
  })
})
