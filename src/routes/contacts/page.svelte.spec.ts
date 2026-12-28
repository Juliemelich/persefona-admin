import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import {
  delete_contacts_page_translation,
  get_contacts_page,
  patch_contacts_page,
  publish_contacts_page_translation,
  put_contacts_page_translation,
  unpublish_contacts_page_translation,
} from '$lib/api/contacts-page'
import { MESSAGES } from '$lib/contacts/contacts-form'
import { NO_TEXT_MESSAGE } from '$lib/contacts/contacts-translation-form'
import { ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../app.css'
import type { AdminContactsPage, AdminContactsPageTranslation } from '../../types/contacts-page'
import Page from './+page.svelte'

vi.mock('$lib/api/contacts-page', () => ({
  get_contacts_page: vi.fn(),
  patch_contacts_page: vi.fn(),
  delete_contacts_page_translation: vi.fn(),
  publish_contacts_page_translation: vi.fn(),
  put_contacts_page_translation: vi.fn(),
  unpublish_contacts_page_translation: vi.fn(),
}))
vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_WEB_BASE_URL: 'https://web.example.test/' },
}))

const MISSING: AdminContactsPageTranslation = {
  status: 'missing',
  is_outdated: false,
  office_note: '',
  directions_html: '',
  outreach_html: '',
  published_at: null,
  created_at: null,
  updated_at: null,
}
const DRAFT: AdminContactsPageTranslation = {
  ...MISSING,
  status: 'draft',
  office_note: 'Closed on Friday',
  directions_html: '<ul><li><p>Tram</p></li></ul>',
  created_at: '2026-01-02T03:04:05Z',
  updated_at: '2026-01-02T03:04:05Z',
}

function make_page(overrides: Partial<AdminContactsPage> = {}): AdminContactsPage {
  return {
    office_hours: [{ day: 1, opens_at: '09:00', closes_at: '17:00' }],
    office_note: 'V pátek zavřeno',
    directions_html: '<ul><li>Tramvaj</li></ul>',
    outreach_html: '',
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-01-02T03:04:05Z',
    translations: { en: MISSING },
    ...overrides,
  }
}

async function render_page(page = make_page()) {
  vi.mocked(get_contacts_page).mockResolvedValue({ data: page })
  const screen = await render(Page)
  await expect.element(screen.getByRole('textbox', { name: 'Popis cesty' })).toBeVisible()
  return screen
}

async function render_english(en: Partial<AdminContactsPageTranslation> = {}) {
  const screen = await render_page(make_page({ translations: { en: { ...DRAFT, ...en } } }))
  await screen.getByRole('tab', { name: /English/ }).click()
  return screen
}

afterEach(() => {
  toast.clear()
  for (const mock of [
    get_contacts_page,
    patch_contacts_page,
    delete_contacts_page_translation,
    publish_contacts_page_translation,
    put_contacts_page_translation,
    unpublish_contacts_page_translation,
  ]) {
    vi.mocked(mock).mockReset()
  }
  vi.restoreAllMocks()
})

describe('contacts page', () => {
  it('shows the warnings, the public link and an unchanged form', async () => {
    const screen = await render_page()

    await expect.element(screen.getByText('Doba linky pomoci se tady nemění.')).toBeVisible()
    await expect
      .element(
        screen.getByText('Nepište konkrétní místa a časy, kde se scházíte s klienty.').first()
      )
      .toBeVisible()
    await expect
      .element(screen.getByRole('link', { name: /Zobrazit na webu/ }))
      .toHaveAttribute('href', 'https://web.example.test/kontakty')
    // The stored `<li>` differs from the editor's own form, which must not count as an edit.
    await expect.element(screen.getByRole('button', { name: 'Uložit', exact: true })).toBeDisabled()
  })

  it('offers lists, but no headings or quotes in both editors', async () => {
    const screen = await render_page()

    for (const toolbar of screen.getByRole('toolbar', { name: 'Formátování textu' }).all()) {
      if (toolbar.element().closest('[hidden]')) {
        continue
      }
      expect(
        toolbar
          .getByRole('button')
          .elements()
          .map((button) => button.getAttribute('aria-label') ?? button.textContent?.trim())
      ).toEqual([
        'Tučně (Ctrl+B)',
        'Kurzíva (Ctrl+I)',
        'Odrážkový seznam',
        'Číslovaný seznam',
        'Zalomení řádku (Shift+Enter)',
        'Odkaz',
      ])
    }
  })

  it('adds the next day with the same times, moves focus to it and saves only the hours', async () => {
    vi.mocked(patch_contacts_page).mockImplementation((request) =>
      Promise.resolve({ data: make_page({ office_hours: request.office_hours }) })
    )
    const screen = await render_page()

    await screen.getByRole('button', { name: 'Přidat hodiny' }).click()
    const second = screen.getByRole('group', { name: 'Řádek 2' })
    await expect.element(second.getByRole('combobox', { name: 'Den' })).toHaveFocus()
    await expect.element(second.getByLabelText('Od', { exact: true })).toHaveValue('09:00')
    await second.getByRole('combobox', { name: 'Den' }).selectOptions('pátek')
    await second.getByLabelText('Do', { exact: true }).fill('12:00')
    await screen.getByRole('button', { name: 'Uložit', exact: true }).click()

    expect(patch_contacts_page).toHaveBeenCalledWith({
      office_hours: [
        { day: 1, opens_at: '09:00', closes_at: '17:00' },
        { day: 5, opens_at: '09:00', closes_at: '12:00' },
      ],
    })
    await expect.element(screen.getByRole('button', { name: 'Uložit', exact: true })).toBeDisabled()
    expect(toast.items.map(({ text }) => text)).toEqual([
      'Změny byly uloženy. Na webu jsou hned vidět.',
    ])
  })

  it('has no buttons for an order the API would not keep', async () => {
    const screen = await render_page()

    await expect.element(screen.getByRole('button', { name: 'Odebrat řádek 1' })).toBeVisible()
    await expect.element(screen.getByRole('button', { name: /Posunout/ })).not.toBeInTheDocument()
  })

  it('stops a save the API would refuse and shows the reason at the field', async () => {
    const screen = await render_page()

    await screen.getByLabelText('Do', { exact: true }).fill('08:00')
    await screen.getByRole('button', { name: 'Uložit', exact: true }).click()

    await expect.element(screen.getByText(MESSAGES.closes_after)).toBeVisible()
    await expect
      .element(screen.getByLabelText('Do', { exact: true }))
      .toHaveAttribute('aria-invalid', 'true')
    expect(patch_contacts_page).not.toHaveBeenCalled()
  })

  it('shows the API reasons in Czech at their fields and keeps the edits', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(patch_contacts_page).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        {
          field: 'office_hours[0].opens_at',
          message: 'Overlaps another interval of the same day.',
        },
      ])
    )
    const screen = await render_page()

    await screen.getByRole('textbox', { name: 'Poznámka k hodinám' }).fill('Nová')
    await screen.getByRole('button', { name: 'Uložit', exact: true }).click()

    await expect.element(screen.getByText(MESSAGES.overlap)).toBeVisible()
    await expect.element(screen.getByText(/^Overlaps/)).not.toBeInTheDocument()
    await expect
      .element(screen.getByRole('textbox', { name: 'Poznámka k hodinám' }))
      .toHaveValue('Nová')
  })

  it('says so when the page cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_contacts_page).mockRejectedValue(new TypeError('Failed to fetch'))
    const screen = await render(Page)

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Stránku Kontakty se nepodařilo načíst.')
  })
})

describe('English translation', () => {
  it('shows the originals, lists included, and marks the English fields with lang', async () => {
    const screen = await render_english()

    const original = screen.getByRole('group', { name: 'Český originál: Jak se k nám dostat' })
    await expect.element(original.getByRole('listitem')).toHaveTextContent('Tramvaj')
    for (const name of [
      'Anglická poznámka',
      'Anglický popis cesty',
      'Anglický text o terénních službách',
    ]) {
      await expect.element(screen.getByRole('textbox', { name })).toHaveAttribute('lang', 'en')
    }
  })

  it('saves the whole translation and nothing Czech', async () => {
    vi.mocked(put_contacts_page_translation).mockImplementation((request) =>
      Promise.resolve({ data: make_page({ translations: { en: { ...DRAFT, ...request } } }) })
    )
    const screen = await render_english()
    const save = screen.getByRole('button', { name: 'Uložit překlad' })
    await expect.element(save).toBeDisabled()

    await screen.getByRole('textbox', { name: 'Anglická poznámka' }).fill(' Open ')
    await save.click()

    expect(put_contacts_page_translation).toHaveBeenCalledWith({
      office_note: 'Open',
      directions_html: DRAFT.directions_html,
      outreach_html: '',
    })
    expect(patch_contacts_page).not.toHaveBeenCalled()
    await expect.element(save).toBeDisabled()
  })

  it('does not publish a marked or an empty translation and says why', async () => {
    const marked = await render_english({ office_note: '[WORKING DRAFT] Closed' })
    await marked.getByRole('button', { name: 'Publikovat překlad' }).click()
    await expect.element(marked.getByText(/^Text je pracovní\./)).toBeVisible()
    await marked.unmount()

    const empty = await render_english({ office_note: '', directions_html: '' })
    await empty.getByRole('button', { name: 'Publikovat překlad' }).click()
    await expect.element(empty.getByRole('alert')).toHaveTextContent(NO_TEXT_MESSAGE)
    expect(publish_contacts_page_translation).not.toHaveBeenCalled()
  })

  it('publishes and links to the English page', async () => {
    vi.mocked(publish_contacts_page_translation).mockResolvedValue({
      data: make_page({ translations: { en: { ...DRAFT, status: 'published' } } }),
    })
    const screen = await render_english()

    await screen.getByRole('button', { name: 'Publikovat překlad' }).click()

    await expect
      .element(screen.getByRole('link', { name: /Zobrazit anglickou stránku/ }))
      .toHaveAttribute('href', 'https://web.example.test/en/contacts')
  })

  it('confirms an outdated translation by saving it unchanged', async () => {
    vi.mocked(put_contacts_page_translation).mockResolvedValue({
      data: make_page({ translations: { en: DRAFT } }),
    })
    const screen = await render_english({ is_outdated: true })
    const notice = screen.getByText('Český text se změnil, zkontrolujte překlad.')
    await expect.element(notice).toBeVisible()

    await screen.getByRole('button', { name: 'Uložit překlad' }).click()

    await expect.element(notice).not.toBeInTheDocument()
  })
})
