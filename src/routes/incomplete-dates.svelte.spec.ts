import type { Component } from 'svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { api_fetch } from '$lib/api/fetch'
import {
  INCOMPLETE_DATE_MESSAGE,
  INCOMPLETE_OPTIONAL_DATE_MESSAGE,
  INCOMPLETE_YEAR_MESSAGE,
  INCOMPLETE_TIME_MESSAGE,
} from '$lib/incomplete-input'
import { has_unsaved_changes } from '$lib/unsaved-changes'
import '../app.css'
import AboutPage from './about/+page.svelte'
import ContactsPage from './contacts/+page.svelte'
import TextPage from './documents/pages/[id]/+page.svelte'
import FeedbackPage from './feedbacks/[id]/+page.svelte'
import MediaPage from './media/[id]/+page.svelte'
import ProjectPage from './projects/[id]/+page.svelte'

vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn() }))
vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_API_BASE_URL: 'https://api.example.test' },
}))
vi.mock('$lib/api/fetch', async (import_original) => ({
  ...(await import_original<typeof import('$lib/api/fetch')>()),
  api_fetch: vi.fn(),
}))

const RECORD = { id: '7', status: 'draft', position: 0, published_at: null }
const PROJECT = {
  ...RECORD,
  title: 'Projekt',
  perex: 'Popis',
  starts_on: '2025-01-01',
  ends_on: '2026-05-31',
  funder_id: null,
  funder_name: null,
  years: [],
}
const FEEDBACK = {
  ...RECORD,
  is_on_website: false,
  quote: '[PRACOVNÍ TEXT] test',
  signature: '',
  course: '',
  consent_given_on: '2026-05-04',
  consent_form: null,
  consent_confirmed: false,
}
const MEDIA = {
  ...RECORD,
  outlet: 'Testovací médium',
  title: 'Testovací titulek',
  date: '2026-05-04',
  kind: 'Rozhovor',
  url: 'https://medium.example.test/rozhovor',
}
const TEXT_PAGE = {
  ...RECORD,
  system_key: null,
  slug: 'stranka',
  title: 'Stránka',
  lead: '',
  content_html: '',
  effective_on: '2026-05-04',
  placements: [],
  documents: [],
}
const CONTACTS = {
  office_hours: [{ day: 1, opens_at: '09:00', closes_at: '17:00' }],
  office_note: '',
  directions_html: '',
  outreach_html: '',
  translations: {
    en: {
      status: 'missing',
      is_outdated: false,
      office_note: '',
      directions_html: '',
      outreach_html: '',
    },
  },
}

const ABOUT = {
  text_html: '<p>Text</p>',
  stats: [],
  photo_url: null,
  photo_url_large: null,
  photo_alt: '',
  translations: {
    en: {
      status: 'missing',
      is_outdated: false,
      text_html: '',
      photo_alt: '',
      stats_labels: [],
    },
  },
}

// Label of the field, the response of the API by path, the button that saves and the message.
const FIELDS: [string, unknown, Record<string, unknown>, string, string][] = [
  [
    'Konec (nepovinné)',
    ProjectPage,
    { '/v1/admin/projects/7': PROJECT, '/v1/admin/funders': [] },
    'Uložit',
    INCOMPLETE_OPTIONAL_DATE_MESSAGE,
  ],
  [
    'Začátek',
    ProjectPage,
    { '/v1/admin/projects/7': PROJECT, '/v1/admin/funders': [] },
    'Uložit',
    INCOMPLETE_DATE_MESSAGE,
  ],
  [
    'Datum souhlasu',
    FeedbackPage,
    { '/v1/admin/course-feedbacks/7': FEEDBACK },
    'Uložit jako koncept',
    INCOMPLETE_OPTIONAL_DATE_MESSAGE,
  ],
  [
    'Datum vydání',
    MediaPage,
    { '/v1/admin/media/7': MEDIA },
    'Uložit jako koncept',
    INCOMPLETE_DATE_MESSAGE,
  ],
  [
    'Platí od',
    TextPage,
    { '/v1/admin/pages/7': TEXT_PAGE, '/v1/admin/documents': [] },
    'Uložit jako koncept',
    INCOMPLETE_OPTIONAL_DATE_MESSAGE,
  ],
  ['Od', ContactsPage, { '/v1/admin/contacts-page': CONTACTS }, 'Uložit', INCOMPLETE_TIME_MESSAGE],
  ['Do', ContactsPage, { '/v1/admin/contacts-page': CONTACTS }, 'Uložit', INCOMPLETE_TIME_MESSAGE],
]

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.resetAllMocks()
  vi.restoreAllMocks()
})

describe('a date or time typed only in part', () => {
  it.each(FIELDS)('is not saved as empty: %s', async (label, page, responses, button, message) => {
    vi.mocked(api_fetch).mockImplementation(
      async (path) => ({ data: structuredClone(responses[path]) }) as never
    )
    const screen = await render(page as Component, { params: { id: '7' } } as never)
    const field = screen.getByLabelText(label, { exact: true })
    await expect.element(field).toBeInTheDocument()
    const input = field.element() as HTMLInputElement
    expect(input.value).not.toBe('')
    expect(has_unsaved_changes()).toBe(false)

    // Deletes the first part, the day or the hour, and leaves the rest.
    input.focus()
    await userEvent.keyboard('{Backspace}')
    expect(input.value).toBe('')
    expect(input.validity.badInput).toBe(true)
    await vi.waitFor(() => expect(has_unsaved_changes()).toBe(true))

    await screen.getByRole('button', { name: button, exact: true }).click()
    await expect.element(screen.getByText(message)).toBeVisible()
    await expect.element(field).toHaveAttribute('aria-invalid', 'true')
    for (const [, options] of vi.mocked(api_fetch).mock.calls) {
      expect(options?.method ?? 'GET').toBe('GET')
    }
  })

  it('counts as a change also in a field that was empty', async () => {
    vi.mocked(api_fetch).mockImplementation(
      async (path) => ({ data: path.endsWith('/7') ? { ...PROJECT, ends_on: null } : [] }) as never
    )
    const screen = await render(ProjectPage as Component, { params: { id: '7' } } as never)
    const field = screen.getByLabelText('Konec (nepovinné)')
    await expect.element(field).toBeInTheDocument()
    ;(field.element() as HTMLInputElement).focus()
    await userEvent.keyboard('1')
    await vi.waitFor(() => expect(has_unsaved_changes()).toBe(true))
    await userEvent.keyboard('{Backspace}')
    await vi.waitFor(() => expect(has_unsaved_changes()).toBe(false))
  })
})

describe('the year of the figures on Kdo jsme', () => {
  // Without figures the year is optional, so an empty one would be stored without a word.
  it.each([2025, null])('is not saved as empty when it is not a number: %s', async (stats_year) => {
    vi.mocked(api_fetch).mockResolvedValue({ data: { ...ABOUT, stats_year } } as never)
    const screen = await render(AboutPage as Component)
    const field = screen.getByRole('spinbutton', { name: 'Rok' })
    await expect.element(field).toBeInTheDocument()
    const input = field.element() as HTMLInputElement
    expect(has_unsaved_changes()).toBe(false)

    input.focus()
    await userEvent.keyboard('{End}e')
    expect(input.value).toBe('')
    expect(input.validity.badInput).toBe(true)
    await vi.waitFor(() => expect(has_unsaved_changes()).toBe(true))

    await screen.getByRole('button', { name: 'Uložit', exact: true }).click()
    await expect.element(screen.getByText(INCOMPLETE_YEAR_MESSAGE)).toBeVisible()
    await expect.element(field).toHaveAttribute('aria-invalid', 'true')
    for (const [, options] of vi.mocked(api_fetch).mock.calls) {
      expect(options?.method ?? 'GET').toBe('GET')
    }

    // Without the stray character it is a year again, or an empty field.
    input.focus()
    await userEvent.keyboard('{End}{Backspace}')
    await vi.waitFor(() => expect(has_unsaved_changes()).toBe(false))
    expect(screen.getByText(INCOMPLETE_YEAR_MESSAGE).query()).toBeNull()
  })
})
