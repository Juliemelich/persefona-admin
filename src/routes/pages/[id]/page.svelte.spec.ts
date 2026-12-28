import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { goto } from '$app/navigation'
import { get_documents } from '$lib/api/documents'
import {
  delete_page,
  get_page,
  publish_page,
  put_page,
  put_page_documents,
  unpublish_page,
} from '$lib/api/pages'
import { ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../../app.css'
import type { AdminDocument, AdminPage } from '../../../types/page'
import Page from './+page.svelte'

vi.mock('$lib/api/pages', () => ({
  get_page: vi.fn(),
  post_page: vi.fn(),
  put_page: vi.fn(),
  put_page_documents: vi.fn(),
  publish_page: vi.fn(),
  unpublish_page: vi.fn(),
  delete_page: vi.fn(),
}))
vi.mock('$lib/api/documents', () => ({ get_documents: vi.fn() }))
vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }))
vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_WEB_BASE_URL: 'https://web.example.test/' },
}))

const TIMES = {
  published_at: null,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
}

function make_page(overrides: Partial<AdminPage> = {}): AdminPage {
  return {
    id: '3',
    system_key: null,
    slug: 'stiznosti',
    title: 'Stížnosti',
    lead: 'Jak podat stížnost.',
    // The API stores no paragraph in a list item, unlike the editor.
    content_html: '<h2>Kdo</h2><ul><li>Kdokoli</li></ul>',
    status: 'draft',
    effective_on: null,
    placements: [],
    documents: [],
    ...TIMES,
    ...overrides,
  }
}

const make_document = (id: string, title: string): AdminDocument => ({
  id,
  title,
  language: 'cs',
  status: 'published',
  file_url: null,
  file_size_bytes: 1000,
  used_in: { pages: [], placements: [] },
  ...TIMES,
})

const PUBLISHED = { status: 'published', published_at: '2026-12-02T10:00:00Z' } as const
const toast_texts = () => toast.items.map(({ text }) => text)

async function render_page(page = make_page()) {
  vi.mocked(get_page).mockResolvedValue({ data: page })
  vi.mocked(get_documents).mockResolvedValue({
    data: [make_document('7', 'Formulář'), make_document('8', 'Leták')],
  })
  const screen = await render(Page, { params: { id: '3' } } as never)
  await expect.element(screen.getByLabelText('Perex')).toBeVisible()
  return screen
}

afterEach(() => {
  toast.clear()
  vi.resetAllMocks()
  vi.mocked(goto).mockResolvedValue(undefined)
  vi.restoreAllMocks()
})

describe('text page detail', () => {
  it('opens without a change and saves the edited texts', async () => {
    vi.mocked(put_page).mockImplementation(async (_, request) => ({ data: make_page(request) }))
    const screen = await render_page()
    const save = screen.getByRole('button', { name: 'Uložit', exact: true })
    await expect.element(save).toBeDisabled()
    await expect.element(screen.getByText('/informace/stiznosti')).toBeVisible()

    await screen.getByLabelText('Název').fill('Jak podat stížnost')
    await expect.element(screen.getByRole('button', { name: 'Publikovat' })).toBeDisabled()
    await save.click()

    expect(put_page).toHaveBeenCalledWith(
      '3',
      expect.objectContaining({ title: 'Jak podat stížnost', effective_on: null })
    )
    await expect.element(save).toBeDisabled()
    await expect.element(screen.getByRole('button', { name: 'Publikovat' })).toBeEnabled()
    expect(toast_texts()).toEqual(['Koncept byl uložen.'])
  })

  it('shows a refusal of the API in Czech at its field and keeps the text', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(put_page).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        {
          field: 'content_html',
          message:
            'The formatting is broken and could not be repaired. Remove the formatting and try again.',
        },
      ])
    )
    const screen = await render_page()

    await screen.getByLabelText('Perex').fill('Nový perex')
    await screen.getByRole('button', { name: 'Uložit', exact: true }).click()

    await expect.element(screen.getByText(/Formátování textu je poškozené/)).toBeVisible()
    await expect.element(screen.getByLabelText('Perex')).toHaveValue('Nový perex')
    await expect.element(screen.getByRole('button', { name: 'Uložit', exact: true })).toBeEnabled()
  })

  it('warns about a subheading before the first heading', async () => {
    const screen = await render_page(make_page({ content_html: '<h3>Kdo</h3><p>x</p>' }))

    await expect.element(screen.getByText('Podnadpis je dřív než nadpis')).toBeVisible()
  })

  it('says why a working text cannot be published', async () => {
    const screen = await render_page(make_page({ content_html: '<p>[PRACOVNÍ TEXT]</p>' }))

    const publish = screen.getByRole('button', { name: 'Publikovat' })
    await expect.element(publish).toBeDisabled()
    await expect.element(publish).toHaveAccessibleDescription(/smažete z něj pracovní značku/)
  })

  it('adds an attachment and saves the list, keeping an unsaved text', async () => {
    vi.mocked(put_page_documents).mockResolvedValue({
      data: make_page({
        documents: [{ id: '8', title: 'Leták', language: 'cs', status: 'published' }],
      }),
    })
    const screen = await render_page()
    await screen.getByLabelText('Perex').fill('Rozepsaný perex')

    await screen.getByLabelText('Přidat dokument').selectOptions('document-8')
    await screen.getByRole('button', { name: 'Přidat do seznamu Přílohy' }).click()
    const save = screen.getByRole('button', { name: 'Uložit seznam Přílohy' })
    await save.click()

    expect(put_page_documents).toHaveBeenCalledWith('3', { document_ids: ['8'] })
    await expect.element(save).toBeDisabled()
    await expect.element(screen.getByLabelText('Perex')).toHaveValue('Rozepsaný perex')
  })

  it('publishes, moves the focus and links to the website', async () => {
    vi.mocked(publish_page).mockResolvedValue({ data: make_page(PUBLISHED) })
    const screen = await render_page()

    await screen.getByRole('button', { name: 'Publikovat' }).click()

    await expect.element(screen.getByRole('button', { name: 'Stáhnout z webu' })).toHaveFocus()
    await expect
      .element(screen.getByRole('link', { name: /Zobrazit na webu/ }))
      .toHaveAttribute('href', 'https://web.example.test/informace/stiznosti')
  })

  it('names the lists a page leaves when it is taken off the website', async () => {
    vi.mocked(unpublish_page).mockResolvedValue({ data: make_page() })
    const screen = await render_page(make_page({ ...PUBLISHED, placements: ['legal'] }))
    await expect.element(screen.getByRole('button', { name: 'Smazat' })).toBeDisabled()

    await screen.getByRole('button', { name: 'Stáhnout z webu' }).click()
    const dialog = screen.getByRole('dialog', { name: 'Stáhnout stránku z webu' })
    await expect.element(dialog).toHaveTextContent('Zmizí ze seznamu Dokumenty v patičce.')
    expect(unpublish_page).not.toHaveBeenCalled()
    await dialog.getByRole('button', { name: 'Stáhnout z webu' }).click()

    await expect.element(screen.getByRole('button', { name: 'Publikovat' })).toHaveFocus()
  })

  it('does not offer to delete a page the website needs', async () => {
    const screen = await render_page(
      make_page({ system_key: 'recognise_violence', slug: 'jak-poznam-nasili' })
    )

    const remove = screen.getByRole('button', { name: 'Smazat' })
    await expect.element(remove).toBeDisabled()
    await expect.element(remove).toHaveAccessibleDescription(/web potřebuje/)
    await expect.element(screen.getByText('/jak-poznam-nasili', { exact: true })).toBeVisible()
  })

  it('deletes only after a confirmation and returns to the list', async () => {
    vi.mocked(delete_page).mockResolvedValue(undefined)
    const screen = await render_page()

    await screen.getByRole('button', { name: 'Smazat' }).click()
    const dialog = screen.getByRole('dialog', { name: 'Smazat stránku' })
    expect(delete_page).not.toHaveBeenCalled()
    await dialog.getByRole('button', { name: 'Smazat' }).click()

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/pages'))
    expect(delete_page).toHaveBeenCalledWith('3')
  })
})
