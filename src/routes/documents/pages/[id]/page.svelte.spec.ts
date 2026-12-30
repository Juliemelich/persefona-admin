import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { goto } from '$app/navigation'
import {
  get_documents,
  post_document,
  publish_document,
  put_document_file,
  unpublish_document,
} from '$lib/api/documents'
import {
  delete_page,
  get_page,
  post_page,
  publish_page,
  put_page,
  put_page_documents,
  put_page_placements,
  unpublish_page,
} from '$lib/api/pages'
import { ApiError, ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../../../app.css'
import type { AdminDocument, AdminPage } from '../../../../types/page'
import NewPage from '../new/+page.svelte'
import Page from './+page.svelte'

vi.mock('$lib/api/pages', () => ({
  get_page: vi.fn(),
  post_page: vi.fn(),
  put_page: vi.fn(),
  put_page_documents: vi.fn(),
  put_page_placements: vi.fn(),
  publish_page: vi.fn(),
  unpublish_page: vi.fn(),
  delete_page: vi.fn(),
}))
vi.mock('$lib/api/documents', () => ({
  get_documents: vi.fn(),
  post_document: vi.fn(),
  put_document: vi.fn(),
  put_document_file: vi.fn(),
  publish_document: vi.fn(),
  unpublish_document: vi.fn(),
}))
vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn().mockResolvedValue(undefined),
}))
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

const PDF = new File(['%PDF'], 'formular.pdf', { type: 'application/pdf' })
const PUBLISHED = { status: 'published', published_at: '2026-12-02T10:00:00Z' } as const
const toast_texts = () => toast.items.map(({ text }) => text)

function mock_library() {
  vi.mocked(get_documents).mockResolvedValue({
    data: [make_document('7', 'Formulář'), make_document('8', 'Leták')],
  })
}

// `library` null stands for a list that cannot be loaded.
async function render_page(page = make_page(), library?: AdminDocument[] | null) {
  vi.mocked(get_page).mockResolvedValue({ data: page })
  mock_library()
  if (library === null) {
    vi.mocked(get_documents).mockRejectedValue(new TypeError('Failed to fetch'))
  } else if (library) {
    vi.mocked(get_documents).mockResolvedValue({ data: library })
  }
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

describe('new page', () => {
  it('is saved as a draft with a new PDF and its places in one step', async () => {
    mock_library()
    const form = { ...make_document('9', 'Formulář stížnosti'), status: 'draft' as const }
    vi.mocked(post_page).mockResolvedValue({ data: make_page() })
    vi.mocked(post_document).mockResolvedValue({ data: form })
    vi.mocked(put_document_file).mockResolvedValue({ data: form })
    vi.mocked(put_page_documents).mockResolvedValue({ data: make_page({ documents: [form] }) })
    vi.mocked(put_page_placements).mockResolvedValue({
      data: make_page({ documents: [form], placements: ['help_violence'] }),
    })
    const screen = await render(NewPage)

    await screen.getByLabelText('Název', { exact: true }).fill('Stížnosti')
    await screen.getByLabelText('Vybrat PDF').upload(PDF)
    await expect.element(screen.getByLabelText('Název přílohy')).toHaveFocus()
    await expect.element(screen.getByText('PDF neobsahuje osobní údaje klientů.')).toBeVisible()
    await screen.getByLabelText('Název přílohy').fill('Formulář stížnosti')
    await screen.getByRole('checkbox', { name: 'Jak pomáháme: zažívám násilí' }).click()
    await screen.getByRole('button', { name: 'Uložit jako koncept' }).click()

    await vi.waitFor(() =>
      expect(goto).toHaveBeenCalledWith('/documents/pages/3', { replaceState: true })
    )
    expect(post_document).toHaveBeenCalledWith({ title: 'Formulář stížnosti', language: 'cs' })
    expect(put_page_documents).toHaveBeenCalledWith('3', { document_ids: ['9'] })
    expect(put_page_placements).toHaveBeenCalledWith('3', { placements: ['help_violence'] })
    expect(publish_document).not.toHaveBeenCalled()
    expect(publish_page).not.toHaveBeenCalled()
    expect(toast_texts()).toEqual(['Koncept je uložený. Na webu není vidět.'])
  })

  it('says at the fields what publishing misses', async () => {
    mock_library()
    const screen = await render(NewPage)
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()
    await expect.element(screen.getByText('Vyplňte název.')).toBeVisible()
    await expect.element(screen.getByText('Na web patří i perex. Vyplňte ho.')).toBeVisible()
    await expect.element(screen.getByText('Na web patří i text stránky. Vyplňte ho.')).toBeVisible()
    await expect.element(screen.getByLabelText('Název', { exact: true })).toHaveFocus()
    expect(post_page).not.toHaveBeenCalled()
  })
})

describe('text page detail', () => {
  it('opens without a change and publishes unsaved texts in one step', async () => {
    vi.mocked(put_page).mockImplementation(async (_, request) => ({ data: make_page(request) }))
    vi.mocked(publish_page).mockResolvedValue({ data: make_page(PUBLISHED) })
    const screen = await render_page()
    await expect.element(screen.getByRole('button', { name: 'Uložit jako koncept' })).toBeDisabled()

    await screen.getByLabelText('Název', { exact: true }).fill('Jak podat stížnost')
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()

    await expect.element(screen.getByRole('button', { name: 'Stáhnout z webu' })).toHaveFocus()
    expect(put_page).toHaveBeenCalledWith(
      '3',
      expect.objectContaining({ title: 'Jak podat stížnost', effective_on: null })
    )
    await expect
      .element(screen.getByRole('link', { name: /Zobrazit na webu/ }))
      .toHaveAttribute('href', 'https://web.example.test/informace/stiznosti')
    await expect.element(screen.getByRole('button', { name: 'Uložit změny' })).toBeVisible()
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
    await screen.getByRole('button', { name: 'Uložit jako koncept' }).click()

    await expect.element(screen.getByText(/Formátování textu je poškozené/)).toBeVisible()
    await expect.element(screen.getByLabelText('Perex')).toHaveValue('Nový perex')
    await expect.element(screen.getByRole('button', { name: 'Uložit jako koncept' })).toBeEnabled()
  })

  it('warns about a subheading before the first heading', async () => {
    const screen = await render_page(make_page({ content_html: '<h3>Kdo</h3><p>x</p>' }))
    await expect.element(screen.getByText('Podnadpis je dřív než nadpis')).toBeVisible()
  })

  it('does not publish a working text', async () => {
    const screen = await render_page(make_page({ content_html: '<p>[PRACOVNÍ TEXT]</p>' }))
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()
    await expect.element(screen.getByText(/Text je pracovní/)).toBeVisible()
    expect(publish_page).not.toHaveBeenCalled()
  })

  it('attaches a document from the library, in the chosen order', async () => {
    const documents = [make_document('7', 'Formulář')]
    vi.mocked(put_page_documents).mockResolvedValue({ data: make_page({ documents }) })
    const screen = await render_page(make_page({ documents }))

    await screen.getByLabelText(/Nebo přidat dokument/).selectOptions('8')
    await screen.getByRole('button', { name: 'Přidat dokument' }).click()
    await screen.getByRole('button', { name: 'Posunout nahoru: Leták' }).click()
    await screen.getByRole('button', { name: 'Uložit jako koncept' }).click()

    await vi.waitFor(() =>
      expect(put_page_documents).toHaveBeenCalledWith('3', { document_ids: ['8', '7'] })
    )
  })

  it('names the lists a page leaves when it is taken off the website', async () => {
    vi.mocked(unpublish_page).mockResolvedValue({ data: make_page() })
    const screen = await render_page(make_page({ ...PUBLISHED, placements: ['legal'] }))
    const remove = screen.getByRole('button', { name: 'Smazat' })
    await expect.element(remove).toBeDisabled()
    await expect.element(remove).toHaveAccessibleDescription(/zrušíte zaškrtnutí všech míst/)

    await screen.getByRole('button', { name: 'Stáhnout z webu' }).click()
    const dialog = screen.getByRole('dialog', { name: 'Stáhnout stránku z webu' })
    await expect.element(dialog).toHaveTextContent('Zmizí ze seznamu Dokumenty v patičce.')
    expect(unpublish_page).not.toHaveBeenCalled()
    await dialog.getByRole('button', { name: 'Stáhnout z webu' }).click()

    await expect.element(screen.getByRole('button', { name: 'Zveřejnit' })).toHaveFocus()
  })

  describe('taking the attachments off the website with the page', () => {
    const here = { id: '3', title: 'Stížnosti', status: 'published' as const }
    const own = {
      ...make_document('7', 'Formulář'),
      used_in: { pages: [here], placements: [] },
    }
    const shared: AdminDocument = {
      ...make_document('8', 'Leták'),
      used_in: { pages: [here, { ...here, id: '4', title: 'Standardy' }], placements: ['legal'] },
    }
    const page = make_page({ ...PUBLISHED, documents: [own, shared] })
    const draft_page = make_page({ documents: [own, shared] })

    async function open_dialog(library: AdminDocument[] | null = [own, shared]) {
      vi.mocked(unpublish_page).mockResolvedValue({ data: draft_page })
      const screen = await render_page(page, library)
      await screen.getByRole('button', { name: 'Stáhnout z webu' }).click()
      const dialog = screen.getByRole('dialog', { name: 'Stáhnout stránku z webu' })
      await expect.element(dialog).toBeVisible()
      const option = dialog.getByRole('checkbox', { name: 'Stáhnout z webu i přílohy' })
      const confirm = () => dialog.getByRole('button', { name: 'Stáhnout z webu' }).click()
      return { screen, dialog, option, confirm }
    }

    it('is ticked, names both groups and leaves the ones used elsewhere', async () => {
      vi.mocked(unpublish_document).mockResolvedValue({ data: { ...own, status: 'draft' } })
      const { screen, dialog, option, confirm } = await open_dialog()
      await expect.element(option).toBeChecked()
      await expect.element(option).toHaveAccessibleDescription('„Formulář“')
      await expect
        .element(dialog)
        .toHaveTextContent('„Leták“ (Dokumenty v patičce, stránka „Standardy“)')
      await confirm()

      await expect.element(screen.getByRole('button', { name: 'Zveřejnit' })).toHaveFocus()
      expect(vi.mocked(unpublish_document).mock.calls).toEqual([['7']])
      expect(toast_texts()).toEqual(['Stránka i její přílohy byly staženy z webu.'])

      // Publishing the page again brings its attachment back too.
      vi.mocked(publish_document).mockResolvedValue({ data: own })
      vi.mocked(publish_page).mockResolvedValue({ data: page })
      await screen.getByRole('button', { name: 'Zveřejnit' }).click()
      await vi.waitFor(() => expect(publish_page).toHaveBeenCalled())
      expect(vi.mocked(publish_document).mock.calls).toEqual([['7']])
    })

    it('leaves every attachment when it is unticked', async () => {
      const { screen, option, confirm } = await open_dialog()
      await option.click()
      await confirm()
      await expect.element(screen.getByRole('button', { name: 'Zveřejnit' })).toHaveFocus()
      expect(unpublish_document).not.toHaveBeenCalled()
      expect(toast_texts()).toEqual(['Stránka byla stažena z webu.'])
    })

    it('changes nothing when the dialog is cancelled', async () => {
      const { dialog } = await open_dialog()
      await dialog.getByRole('button', { name: 'Zrušit' }).click()
      await expect.element(dialog).not.toBeInTheDocument()
      expect(unpublish_page).not.toHaveBeenCalled()
      expect(unpublish_document).not.toHaveBeenCalled()
    })

    it('is not offered when every attachment is used elsewhere', async () => {
      const { dialog, option } = await open_dialog([
        { ...own, used_in: { ...own.used_in, placements: ['education'] } },
        shared,
      ])
      await expect.element(dialog).toHaveTextContent('„Formulář“ (Vzdělávání)')
      await expect.element(option).not.toBeInTheDocument()
    })

    it('leaves an attachment that started to be used elsewhere meanwhile', async () => {
      const { screen, confirm } = await open_dialog()
      vi.mocked(get_documents).mockResolvedValue({
        data: [{ ...own, used_in: { ...own.used_in, placements: ['education'] } }, shared],
      })
      await confirm()
      await expect
        .element(screen.getByRole('alert'))
        .toHaveTextContent('Mezitím se začaly používat i jinde: „Formulář“.')
      expect(unpublish_document).not.toHaveBeenCalled()
    })

    it('touches no attachment when the page itself stays on the website', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { screen, confirm } = await open_dialog()
      vi.mocked(unpublish_page).mockRejectedValue(new TypeError('Failed to fetch'))
      await confirm()
      await expect
        .element(screen.getByRole('alert'))
        .toHaveTextContent('Stránku se nepodařilo stáhnout z webu')
      expect(unpublish_document).not.toHaveBeenCalled()
    })

    it('says which attachment stayed public when it could not be taken down', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.mocked(unpublish_document).mockRejectedValue(new TypeError('Failed to fetch'))
      const { screen, confirm } = await open_dialog()
      await confirm()
      await expect
        .element(screen.getByRole('alert'))
        .toHaveTextContent('Stránka už na webu není. Nepodařilo se stáhnout: „Formulář“.')
      await expect.element(screen.getByRole('button', { name: 'Zveřejnit' })).toBeEnabled()
    })

    it('takes an attachment somebody else already took down as done', async () => {
      vi.mocked(unpublish_document).mockRejectedValue(
        new ApiError('Document is not published.', 409)
      )
      const { confirm } = await open_dialog()
      await confirm()
      await vi.waitFor(() =>
        expect(toast_texts()).toEqual(['Stránka i její přílohy byly staženy z webu.'])
      )
    })

    it('leaves the attachments and says so when their use is not known', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { dialog, option, confirm } = await open_dialog(null)
      await expect.element(dialog).toHaveTextContent('Nepodařilo se zjistit, kde všude')
      await expect.element(option).not.toBeInTheDocument()
      await confirm()
      await vi.waitFor(() => expect(unpublish_page).toHaveBeenCalled())
      expect(unpublish_document).not.toHaveBeenCalled()
    })
  })

  it('opens the page about recognising violence with its own address and without deleting', async () => {
    const screen = await render_page(
      make_page({ system_key: 'recognise_violence', slug: 'jak-poznam-nasili' })
    )
    await expect.element(screen.getByText('/jak-poznam-nasili', { exact: true })).toBeVisible()
    await expect.element(screen.getByText(/krátkou větu s linkou pomoci/)).toBeVisible()
    await expect.element(screen.getByRole('button', { name: 'Smazat' })).toBeDisabled()
  })

  it('does not offer to delete a page the website needs', async () => {
    const screen = await render_page(make_page({ system_key: 'privacy' }))
    const remove = screen.getByRole('button', { name: 'Smazat' })
    await expect.element(remove).toBeDisabled()
    await expect.element(remove).toHaveAccessibleDescription(/web potřebuje/)
  })

  it('deletes only after a confirmation and returns to the list', async () => {
    vi.mocked(delete_page).mockResolvedValue(undefined)
    const screen = await render_page()

    await screen.getByRole('button', { name: 'Smazat' }).click()
    const dialog = screen.getByRole('dialog', { name: 'Smazat stránku' })
    expect(delete_page).not.toHaveBeenCalled()
    await dialog.getByRole('button', { name: 'Smazat' }).click()

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/documents'))
    expect(delete_page).toHaveBeenCalledWith('3')
  })

  describe('taking the attachments off the website with a deleted page', () => {
    const here = { id: '3', title: 'Stížnosti', status: 'published' as const }
    const own = { ...make_document('7', 'Formulář'), used_in: { pages: [here], placements: [] } }
    const shared: AdminDocument = {
      ...make_document('8', 'Leták'),
      used_in: { pages: [here], placements: ['education'] },
    }
    const documents = [own, shared]

    async function open_dialog(page = make_page({ ...PUBLISHED, documents }), library = documents) {
      vi.mocked(delete_page).mockResolvedValue(undefined)
      const screen = await render_page(page, library)
      await screen.getByRole('button', { name: 'Smazat' }).click()
      const dialog = screen.getByRole('dialog', { name: 'Smazat stránku' })
      await expect.element(dialog).toBeVisible()
      const option = dialog.getByRole('checkbox', { name: 'Stáhnout z webu i přílohy' })
      const confirm = () => dialog.getByRole('button', { name: 'Smazat' }).click()
      return { screen, dialog, option, confirm }
    }

    it('is ticked, follows the deletion and leaves the ones used elsewhere', async () => {
      vi.mocked(unpublish_document).mockResolvedValue({ data: { ...own, status: 'draft' } })
      const { dialog, option, confirm } = await open_dialog()
      await expect.element(option).toBeChecked()
      await expect.element(option).toHaveAccessibleDescription('„Formulář“')
      await expect.element(dialog).toHaveTextContent('„Leták“ (Vzdělávání)')
      await confirm()

      await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/documents'))
      expect(vi.mocked(unpublish_document).mock.calls).toEqual([['7']])
      expect(vi.mocked(delete_page).mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(unpublish_document).mock.invocationCallOrder[0]
      )
      expect(toast_texts()).toEqual(['Stránka byla smazána a její přílohy staženy z webu.'])
    })

    it('leaves every attachment when it is unticked', async () => {
      const { option, confirm } = await open_dialog()
      await option.click()
      await confirm()
      await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/documents'))
      expect(unpublish_document).not.toHaveBeenCalled()
      expect(toast_texts()).toEqual(['Stránka byla smazána.'])
    })

    it('is not offered for a draft', async () => {
      const { option } = await open_dialog(make_page({ documents }))
      await expect.element(option).not.toBeInTheDocument()
    })

    it('touches no attachment when the page could not be deleted', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { screen, confirm } = await open_dialog()
      vi.mocked(delete_page).mockRejectedValue(new ApiError('Page is in use.', 409))
      await confirm()
      await expect
        .element(screen.getByRole('alert'))
        .toHaveTextContent('Stránku se nepodařilo smazat')
      expect(unpublish_document).not.toHaveBeenCalled()
      expect(goto).not.toHaveBeenCalled()
    })

    it('has the list name an attachment that stayed public', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.mocked(unpublish_document).mockRejectedValue(new TypeError('Failed to fetch'))
      const { confirm } = await open_dialog()
      await confirm()
      await vi.waitFor(() =>
        expect(goto).toHaveBeenCalledWith('/documents', {
          state: {
            notice: {
              title: 'Některé přílohy zůstaly na webu',
              text: expect.stringContaining(
                'Stránka je smazaná. Nepodařilo se stáhnout: „Formulář“.'
              ),
            },
          },
        })
      )
      expect(toast_texts()).toEqual(['Stránka byla smazána.'])
    })
  })
})
