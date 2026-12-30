import type { Component } from 'svelte'
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { render, type RenderResult } from 'vitest-browser-svelte'
import { beforeNavigate, goto } from '$app/navigation'
import { api_fetch } from '$lib/api/fetch'
import { user } from '$lib/stores/auth'
import { try_to_leave } from '$lib/testing/leave'
import { toast } from '$lib/toast.svelte'
import { has_unsaved_changes } from '$lib/unsaved-changes'
import '../app.css'
import AboutPage from './about/+page.svelte'
import AnnualReportPage from './annual-reports/[id]/+page.svelte'
import NewAnnualReportPage from './annual-reports/new/+page.svelte'
import ArticlePage from './articles/[id]/+page.svelte'
import NewArticlePage from './articles/new/+page.svelte'
import ContactsPage from './contacts/+page.svelte'
import CoursesPage from './courses/+page.svelte'
import CoursePage from './courses/[id]/+page.svelte'
import NewCoursePage from './courses/new/+page.svelte'
import DocumentPage from './documents/files/[id]/+page.svelte'
import NewDocumentPage from './documents/files/new/+page.svelte'
import DocumentsOrderPage from './documents/order/+page.svelte'
import TextPage from './documents/pages/[id]/+page.svelte'
import NewTextPage from './documents/pages/new/+page.svelte'
import EducationPage from './education/+page.svelte'
import FeedbackPage from './feedbacks/[id]/+page.svelte'
import NewFeedbackPage from './feedbacks/new/+page.svelte'
import FeedbacksOrderPage from './feedbacks/order/+page.svelte'
import FunderPage from './funders/[id]/+page.svelte'
import NewFunderPage from './funders/new/+page.svelte'
import MediaPage from './media/[id]/+page.svelte'
import NewMediaPage from './media/new/+page.svelte'
import ProfilePage from './profile/+page.svelte'
import ProjectPage from './projects/[id]/+page.svelte'
import NewProjectPage from './projects/new/+page.svelte'
import ServicePage from './services/[id]/+page.svelte'
import NewServicePage from './services/new/+page.svelte'
import ServicesOrderPage from './services/order/+page.svelte'
import SupportYearPage from './support-years/[id]/+page.svelte'
import NewSupportYearPage from './support-years/new/+page.svelte'

vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn() }))
vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_API_BASE_URL: 'https://api.example.test' },
}))
vi.mock('$lib/api/fetch', async (import_original) => ({
  ...(await import_original<typeof import('$lib/api/fetch')>()),
  api_fetch: vi.fn(),
}))

const DATES = {
  published_at: null,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
}
const RECORD = { id: '7', author_id: 1, status: 'draft', position: 0, ...DATES }
const TRANSLATIONS = (texts: object) => ({
  en: { status: 'missing', is_outdated: false, ...texts },
})

const article = {
  ...RECORD,
  language: 'cs',
  slug: 'clanek',
  title: 'Článek',
  perex: 'Perex',
  content_html: '<p>Text</p>',
  reading_minutes: 1,
  is_machine_translated: false,
  cover_image_url: null,
  cover_image_alt: null,
}
const course = {
  ...RECORD,
  slug: 'kurz',
  field: '',
  title: 'Kurz',
  lead: '',
  hours: '',
  meta: [],
  detail_lead: '',
  for_whom: [],
  outcome: [],
  program: [],
  lektor: '',
  first_published_at: null,
}
const text_page = {
  ...RECORD,
  system_key: null,
  slug: 'stranka',
  title: 'Stránka',
  lead: '',
  content_html: '',
  effective_on: null,
  placements: [],
  documents: [],
}
const pdf = {
  ...RECORD,
  title: 'Dokument',
  language: 'cs',
  file_url: null,
  file_size_bytes: null,
  used_in: { pages: [], placements: [] },
}
const report = { ...RECORD, year: 2024, title: '2024', file_url: null, file_size_bytes: null }
const project = {
  id: '12',
  title: 'Projekt',
  perex: 'Popis',
  starts_on: '2025-01-01',
  ends_on: null,
  funder_id: null,
  funder_name: null,
  years: [],
  ...DATES,
}
const support_year = { ...RECORD, year: 2025, intro: '', projects: [project] }
const funder = { id: '7', name: 'Ministerstvo', logo_url: null, logo_alt: null, project_count: 0 }
const feedback = {
  ...RECORD,
  is_on_website: false,
  quote: '[PRACOVNÍ TEXT] test',
  signature: '',
  course: '',
  consent_given_on: null,
  consent_form: null,
  consent_confirmed: false,
}
const media_item = {
  ...RECORD,
  outlet: 'Testovací médium',
  title: 'Testovací titulek',
  date: '2026-12-01',
  kind: 'Rozhovor',
  url: 'https://medium.example.test/rozhovor',
}
const SERVICE_TEXTS = { title: 'Služba', eyebrow: '', description: '', tags: [], detail_html: '' }
const service = {
  ...RECORD,
  group: 'violence',
  ...SERVICE_TEXTS,
  translations: TRANSLATIONS({ ...SERVICE_TEXTS, title: '' }),
}
const about_page = {
  text_html: '<p>Text</p>',
  stats_year: null,
  stats: [],
  photo_url: null,
  photo_url_large: null,
  photo_alt: '',
  ...DATES,
  translations: TRANSLATIONS({ text_html: '', stats_labels: [], photo_alt: '' }),
}
const contacts_page = {
  office_hours: [],
  office_note: '',
  directions_html: '',
  outreach_html: '',
  ...DATES,
  translations: TRANSLATIONS({ office_note: '', directions_html: '', outreach_html: '' }),
}
const education_page = {
  status: 'draft',
  steps: [],
  photo_url: null,
  photo_url_large: null,
  photo_alt: '',
  ...DATES,
}
const link = { kind: 'page', id: '7', title: 'Stránka', status: 'draft' }
const two = <T extends object>(item: T) => [item, { ...item, id: '8', title: 'Druhý záznam' }]

const RESPONSES: Record<string, unknown> = {
  '/v1/admin/articles/7': article,
  '/v1/admin/courses/7': course,
  '/v1/admin/courses': two(course),
  '/v1/admin/about-page': about_page,
  '/v1/admin/contacts-page': contacts_page,
  '/v1/admin/pages/7': text_page,
  '/v1/admin/documents/7': pdf,
  '/v1/admin/documents': [],
  '/v1/admin/placements/legal': { placement: 'legal', items: two(link) },
  '/v1/admin/placements/help_violence': { placement: 'help_violence', items: [] },
  '/v1/admin/placements/help_anger': { placement: 'help_anger', items: [] },
  '/v1/admin/placements/education': { placement: 'education', items: [] },
  '/v1/admin/annual-reports/7': report,
  '/v1/admin/support-years/7': support_year,
  '/v1/admin/projects/7': { ...project, id: '7' },
  '/v1/admin/projects': [project],
  '/v1/admin/funders/7': funder,
  '/v1/admin/funders': [funder],
  '/v1/admin/services/7': service,
  '/v1/admin/services': two(service),
  '/v1/admin/course-feedbacks/7': feedback,
  '/v1/admin/course-feedbacks': two(feedback),
  '/v1/admin/media/7': media_item,
  '/v1/admin/media': [media_item],
  '/v1/admin/education-page': education_page,
}

type Screen = RenderResult<Component>

const type = (label: string, text: string) => (screen: Screen) =>
  screen.getByRole('textbox', { name: label, exact: true }).fill(text)
const type_year = (screen: Screen) => screen.getByRole('spinbutton', { name: 'Rok' }).fill('2023')
// The input of a picker is hidden behind its button.
const pick = (name: string, type: string) => async (screen: Screen) => {
  const input = await vi.waitFor(() => {
    const found = screen.container.querySelector<HTMLInputElement>('input[type="file"]')
    expect(found).not.toBeNull()
    return found!
  })
  const files = new DataTransfer()
  files.items.add(new File(['x'], name, { type }))
  input.files = files.files
  input.dispatchEvent(new Event('change', { bubbles: true }))
}
const type_password = (label: string) => (screen: Screen) =>
  screen.getByLabelText(label, { exact: true }).first().fill('tajne-heslo')
const move_first_down = (screen: Screen) =>
  screen.getByRole('button', { name: 'Posunout dolů' }).first().click()
const in_english = (edit: (screen: Screen) => Promise<void>) => async (screen: Screen) => {
  await screen.getByRole('tab', { name: 'English' }).click()
  await edit(screen)
}

// Every form of the administration. A new one belongs here.
const FORMS: [string, unknown, (screen: Screen) => Promise<unknown>][] = [
  ['new article', NewArticlePage, type('Název', 'Jiný')],
  // Without a title there is no draft to upload the picture to, so it waits in the form.
  ['picked picture of a new article', NewArticlePage, pick('fotka.jpg', 'image/jpeg')],
  ['article', ArticlePage, type('Název', 'Jiný')],
  ['new course', NewCoursePage, type('Název', 'Jiný')],
  ['course', CoursePage, type('Název', 'Jiný')],
  [
    'order of courses',
    CoursesPage,
    async (screen) => {
      await screen.getByRole('button', { name: 'Upravit pořadí' }).click()
      expect(try_to_leave()).toBe(false)
      await move_first_down(screen)
    },
  ],
  ['about page', AboutPage, type('Popis fotky pro čtečky', 'Čekárna')],
  [
    'English about page',
    AboutPage,
    in_english(async (screen) => {
      await screen
        .getByRole('tabpanel', { name: /English/ })
        .getByRole('textbox')
        .first()
        .fill('Text')
    }),
  ],
  [
    'contacts page',
    ContactsPage,
    (screen) =>
      screen
        .getByRole('textbox', { name: /Poznámka/ })
        .first()
        .fill('Zavřeno'),
  ],
  [
    'English contacts page',
    ContactsPage,
    in_english(async (screen) => {
      await screen
        .getByRole('tabpanel', { name: /English/ })
        .getByRole('textbox')
        .first()
        .fill('Closed')
    }),
  ],
  ['new text page', NewTextPage, type('Název', 'Jiný')],
  ['text page', TextPage, type('Název', 'Jiný')],
  ['new document', NewDocumentPage, type('Název', 'Jiný')],
  ['picked PDF of a new document', NewDocumentPage, pick('zprava.pdf', 'application/pdf')],
  ['document', DocumentPage, type('Název', 'Jiný')],
  ['order of pages and documents', DocumentsOrderPage, move_first_down],
  ['new annual report', NewAnnualReportPage, type_year],
  ['annual report', AnnualReportPage, type_year],
  ['new support year', NewSupportYearPage, type_year],
  ['support year', SupportYearPage, type_year],
  [
    'projects of a support year',
    SupportYearPage,
    async (screen) => {
      await screen
        .getByRole('button', { name: /^Odebrat/ })
        .first()
        .click()
      await screen
        .getByRole('dialog')
        .getByRole('button', { name: /^Odebrat/ })
        .click()
    },
  ],
  ['new project', NewProjectPage, type('Název', 'Jiný')],
  ['project', ProjectPage, type('Název', 'Jiný')],
  ['new funder', NewFunderPage, type('Jméno', 'Jiné')],
  ['funder', FunderPage, type('Jméno', 'Jiné')],
  ['e-mail of the profile', ProfilePage, type('E-mail', 'jiny@example.test')],
  ['password of the profile', ProfilePage, type_password('Nové heslo')],
  ['new service', NewServicePage, type('Název', 'Jiný')],
  ['service', ServicePage, type('Název', 'Jiný')],
  ['order of services', ServicesOrderPage, move_first_down],
  ['education page', EducationPage, type('Popis fotky pro čtečky', 'Učebna')],
  ['new feedback', NewFeedbackPage, type('Podpis', 'sociální práce')],
  ['feedback', FeedbackPage, type('Podpis', 'sociální práce')],
  ['order of feedbacks', FeedbacksOrderPage, move_first_down],
  ['new media item', NewMediaPage, type('Titulek', 'Jiný')],
  ['media item', MediaPage, type('Titulek', 'Jiný')],
]

beforeEach(() => {
  user.set({ id: 1, email: 'staff@example.test', full_name: 'Staff Member' })
  vi.mocked(goto).mockResolvedValue(undefined)
  vi.mocked(api_fetch).mockImplementation(async (path) => {
    const [pathname] = path.split('?')
    if (!(pathname in RESPONSES)) {
      throw new Error(`No response for ${path}`)
    }
    return { data: structuredClone(RESPONSES[pathname]) } as never
  })
})

afterEach(() => {
  toast.clear()
  vi.resetAllMocks()
  user.set(null)
})

describe('leaving a form with unsaved changes', () => {
  it.each(FORMS)('asks first: %s', async (_name, page, edit) => {
    const screen = (await render(page as Component, { params: { id: '7' } } as never)) as Screen
    // An untouched form asks nothing, loaded or not.
    expect(try_to_leave()).toBe(false)
    await edit(screen)

    await vi.waitFor(() => expect(has_unsaved_changes()).toBe(true))
    // Logging out and an expired session are never held back here.
    expect(try_to_leave('/login')).toBe(false)
    expect(try_to_leave()).toBe(true)

    const dialog = screen.getByRole('dialog', { name: 'Odejít bez uložení' })
    await expect.element(dialog.getByRole('button', { name: 'Zrušit' })).toHaveFocus()
    await dialog.getByRole('button', { name: 'Odejít bez uložení' }).click()
    await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce())
    expect(try_to_leave()).toBe(false)
  })

  it('forgets a form that is no longer shown', async () => {
    const screen = await render(NewFunderPage)
    await screen.getByRole('textbox', { name: 'Jméno', exact: true }).fill('Jiné')
    await vi.waitFor(() => expect(has_unsaved_changes()).toBe(true))
    await screen.unmount()
    expect(has_unsaved_changes()).toBe(false)
  })
})

describe('leaving after the form was stored', () => {
  const NEW: [string, unknown, (screen: Screen) => Promise<unknown>, unknown, string][] = [
    ['annual report', NewAnnualReportPage, type_year, report, 'Vytvořit koncept'],
    ['support year', NewSupportYearPage, type_year, support_year, 'Vytvořit koncept'],
    ['funder', NewFunderPage, type('Jméno', 'Jiné'), funder, 'Vytvořit poskytovatele'],
  ]

  it.each(NEW)('opens a new record without asking: %s', async (_name, page, edit, data, label) => {
    vi.mocked(api_fetch).mockResolvedValue({ data })
    let was_stopped: boolean | null = null
    vi.mocked(goto).mockImplementation(async () => {
      was_stopped = try_to_leave()
    })
    const screen = (await render(page as Component)) as Screen
    await edit(screen)
    await screen.getByRole('button', { name: label }).click()
    await vi.waitFor(() => expect(was_stopped).toBe(false))
    expect(vi.mocked(beforeNavigate)).toHaveBeenCalled()
  })
})
