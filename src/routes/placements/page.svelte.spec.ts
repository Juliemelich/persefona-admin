import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { get_documents } from '$lib/api/documents'
import { get_pages } from '$lib/api/pages'
import { get_placement, put_placement } from '$lib/api/placements'
import { ApiError, ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../app.css'
import type { AdminPlacementItem } from '../../types/page'
import Page from './+page.svelte'

vi.mock('$lib/api/placements', () => ({ get_placement: vi.fn(), put_placement: vi.fn() }))
vi.mock('$lib/api/pages', () => ({ get_pages: vi.fn() }))
vi.mock('$lib/api/documents', () => ({ get_documents: vi.fn() }))

// The page and the document share an id on purpose: the lists must tell them apart.
const PAGE: AdminPlacementItem = { kind: 'page', id: '3', title: 'Stížnosti', status: 'published' }
const FORM: AdminPlacementItem = { kind: 'document', id: '3', title: 'Formulář', status: 'draft' }

async function render_page(legal: AdminPlacementItem[] = [PAGE]) {
  vi.mocked(get_placement).mockImplementation(async (placement) => ({
    data: { placement, items: placement === 'legal' ? legal : [] },
  }))
  vi.mocked(get_pages).mockResolvedValue({ data: [PAGE] } as never)
  vi.mocked(get_documents).mockResolvedValue({ data: [FORM] } as never)
  const screen = await render(Page)
  await expect
    .element(screen.getByRole('heading', { level: 2, name: 'Dokumenty v patičce' }))
    .toBeVisible()
  return screen
}

afterEach(() => {
  toast.clear()
  vi.resetAllMocks()
  vi.restoreAllMocks()
})

describe('placements', () => {
  it('adds a document with the same id as a page, reorders and saves one list only', async () => {
    vi.mocked(put_placement).mockResolvedValue({
      data: { placement: 'legal', items: [FORM, PAGE] },
    })
    const screen = await render_page()
    const card = screen.getByRole('region', { name: 'Dokumenty v patičce' })
    const save = card.getByRole('button', { name: /Uložit seznam/ })
    await expect.element(save).toBeDisabled()

    await card.getByLabelText('Přidat stránku nebo dokument').selectOptions('document-3')
    await card.getByRole('button', { name: /Přidat do seznamu/ }).click()
    await expect.element(card.getByText('Na webu není vidět')).toBeVisible()
    await card.getByRole('button', { name: 'Posunout nahoru: Formulář' }).click()
    await save.click()

    expect(put_placement).toHaveBeenCalledExactlyOnceWith('legal', {
      items: [
        { kind: 'document', id: '3' },
        { kind: 'page', id: '3' },
      ],
    })
    await expect.element(save).toBeDisabled()
    expect(toast.items[0].text).toContain('Dokumenty v patičce')
  })

  it('removes a link after a confirmation and moves the focus to the picker', async () => {
    const screen = await render_page()

    await screen.getByRole('button', { name: 'Odebrat ze seznamu: Stížnosti' }).click()
    const dialog = screen.getByRole('dialog', { name: 'Odebrat ze seznamu' })
    await expect.element(dialog).toHaveTextContent('odkaz z tohoto místa na webu zmizí')
    await dialog.getByRole('button', { name: 'Odebrat', exact: true }).click()

    const card = screen.getByRole('region', { name: 'Dokumenty v patičce' })
    await expect.element(card.getByText('Seznam je zatím prázdný.')).toBeVisible()
    await expect.element(card.getByLabelText('Přidat stránku nebo dokument')).toHaveFocus()
  })

  it('names the row the API refused and keeps the edited list', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(put_placement).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'items[1]', message: 'Document not found.' },
      ])
    )
    const screen = await render_page()
    const card = screen.getByRole('region', { name: 'Dokumenty v patičce' })

    await card.getByLabelText('Přidat stránku nebo dokument').selectOptions('document-3')
    await card.getByRole('button', { name: /Přidat do seznamu/ }).click()
    await card.getByRole('button', { name: /Uložit seznam/ }).click()

    await expect
      .element(card.getByRole('alert'))
      .toHaveTextContent('Formulář: Dokument už neexistuje.')
    await expect.element(card.getByRole('button', { name: /Uložit seznam/ })).toBeEnabled()
  })

  it('says when the lists cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_placement).mockRejectedValue(new ApiError('Internal server error.', 500))
    vi.mocked(get_pages).mockResolvedValue({ data: [] })
    vi.mocked(get_documents).mockResolvedValue({ data: [] })

    const screen = await render(Page)

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Umístění se nepodařilo načíst.')
  })
})
