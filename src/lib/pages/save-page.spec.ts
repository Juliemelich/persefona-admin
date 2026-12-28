import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as documents_api from '$lib/api/documents'
import * as pages_api from '$lib/api/pages'
import type { AdminDocument, AdminPage, AdminPageDocument } from '../../types/page'
import { save_document } from './save-document'
import {
  AttachmentError,
  create_attachment,
  has_attachment_changes,
  rename_attachment,
  save_page,
  to_attachment,
  validate_attachments,
  type Attachment,
} from './save-page'

vi.mock('$lib/api/pages', () => ({
  post_page: vi.fn(),
  put_page: vi.fn(),
  put_page_documents: vi.fn(),
  put_page_placements: vi.fn(),
  publish_page: vi.fn(),
}))
vi.mock('$lib/api/documents', () => ({
  post_document: vi.fn(),
  put_document: vi.fn(),
  put_document_file: vi.fn(),
  put_document_placements: vi.fn(),
  publish_document: vi.fn(),
}))

const TIMES = { published_at: null, created_at: '', updated_at: '' }
const FORM = { title: 'Stížnosti', lead: 'Perex', content_html: '<p>x</p>', effective_on: '' }
const PDF = new File(['%PDF'], 'formular.pdf', { type: 'application/pdf' })

// A small API: it keeps one page and the documents, and writes down every call.
let calls: string[]
let page: AdminPage
let library: Record<string, AdminDocument>

const make_page = (overrides: Partial<AdminPage> = {}): AdminPage => ({
  id: '3',
  system_key: null,
  slug: 'stiznosti',
  ...FORM,
  effective_on: null,
  status: 'draft',
  placements: [],
  documents: [],
  ...TIMES,
  ...overrides,
})
const make_document = (id: string, overrides: Partial<AdminDocument> = {}): AdminDocument => ({
  id,
  title: `D${id}`,
  language: 'cs',
  status: 'draft',
  file_url: null,
  file_size_bytes: null,
  used_in: { pages: [], placements: [] },
  ...TIMES,
  ...overrides,
})

beforeEach(() => {
  calls = []
  page = make_page()
  library = {}
  const page_call = (name: string, changes: () => Partial<AdminPage>) => async () => {
    calls.push(name)
    page = { ...page, ...changes() }
    return { data: page }
  }
  vi.mocked(pages_api.post_page).mockImplementation(page_call('create page', () => ({})))
  vi.mocked(pages_api.put_page).mockImplementation(page_call('update page', () => ({})))
  vi.mocked(pages_api.publish_page).mockImplementation(
    page_call('publish page', () => ({ status: 'published' }))
  )
  vi.mocked(pages_api.put_page_documents).mockImplementation(async (_, { document_ids }) => {
    calls.push(`attach ${document_ids.join()}`)
    page = { ...page, documents: document_ids.map((id) => library[id] as AdminPageDocument) }
    return { data: page }
  })
  vi.mocked(pages_api.put_page_placements).mockImplementation(async (_, { placements }) => {
    calls.push(`place page ${placements.join()}`)
    page = { ...page, placements }
    return { data: page }
  })
  const change = (name: string, id: string, changes: Partial<AdminDocument>) => {
    calls.push(`${name} ${id}`)
    library[id] = { ...(library[id] ?? make_document(id)), ...changes }
    return { data: library[id] }
  }
  vi.mocked(documents_api.post_document).mockImplementation(async (request) =>
    change('create', String(Object.keys(library).length + 7), request)
  )
  vi.mocked(documents_api.put_document).mockImplementation(async (id, request) =>
    change('update', id, request)
  )
  vi.mocked(documents_api.put_document_file).mockImplementation(async (id) =>
    change('upload', id, { file_size_bytes: 9 })
  )
  vi.mocked(documents_api.put_document_placements).mockImplementation(async (id, { placements }) =>
    change('place', id, { used_in: { pages: [], placements } })
  )
  vi.mocked(documents_api.publish_document).mockImplementation(async (id) =>
    change('publish', id, { status: 'published' })
  )
})

const added = () => rename_attachment(create_attachment('new-1', PDF), 'Formulář')
const no_steps = { onstored: () => {}, onattachment: () => {}, onfilestored: () => {} }

describe('save_document', () => {
  const changes = {
    form: { title: 'Formulář', language: 'cs' as const },
    placements: ['education' as const, 'legal' as const],
    file: PDF,
    publish: true,
  }

  it('stores everything and publishes last', async () => {
    const saved = await save_document(null, changes, no_steps)
    expect(calls).toEqual(['create 7', 'upload 7', 'place 7', 'publish 7'])
    expect(saved.status).toBe('published')
    expect(documents_api.put_document_placements).toHaveBeenCalledWith('7', {
      placements: ['legal', 'education'],
    })
  })

  it('carries on after a failure without a second document', async () => {
    vi.mocked(documents_api.put_document_file).mockRejectedValueOnce(new TypeError('network'))
    let stored: AdminDocument | null = null
    const steps = { ...no_steps, onstored: (document: AdminDocument) => (stored = document) }
    await expect(save_document(null, changes, steps)).rejects.toThrow('network')
    await save_document(stored, changes, steps)
    expect(calls).toEqual(['create 7', 'upload 7', 'place 7', 'publish 7'])
  })

  it('sends only what changed', async () => {
    const stored = make_document('7', {
      title: 'Formulář',
      status: 'published',
      used_in: { pages: [], placements: ['legal', 'education'] },
    })
    await save_document(stored, { ...changes, file: null, publish: false }, no_steps)
    expect(calls).toEqual([])
  })
})

describe('save_page', () => {
  const changes = (attachments: Attachment[], publish: boolean) => ({
    form: FORM,
    are_texts_changed: false,
    attachments,
    placements: ['legal' as const],
    publish,
  })

  it('stores a new page with a new PDF and publishes the page last', async () => {
    const saved = await save_page(null, changes([added()], true), no_steps)
    expect(calls).toEqual([
      'create page',
      'create 7',
      'upload 7',
      'attach 7',
      'place page legal',
      'publish 7',
      'publish page',
    ])
    expect(saved.status).toBe('published')
  })

  it('leaves the new PDF a draft together with the page', async () => {
    await save_page(null, changes([added()], false), no_steps)
    expect(calls.filter((call) => call.startsWith('publish'))).toEqual([])
  })

  it('on a published page publishes the PDF added now, not one taken off the website', async () => {
    library = { 5: make_document('5') }
    page = make_page({ status: 'published', placements: ['legal'], documents: [library[5]] })
    const saved = await save_page(
      page,
      changes([to_attachment(library[5]), added()], false),
      no_steps
    )
    expect(calls.filter((call) => call.startsWith('publish'))).toEqual(['publish 8'])
    expect(saved.documents.map(({ status }) => status)).toEqual(['draft', 'published'])
  })

  it('publishes the drafts among the attachments with the page', async () => {
    library = { 5: make_document('5') }
    page = make_page({ placements: ['legal'], documents: [library[5]] })
    await save_page(page, changes([to_attachment(library[5])], true), no_steps)
    expect(calls).toEqual(['publish 5', 'publish page'])
  })

  it('says which attachment failed and carries on from there', async () => {
    vi.mocked(documents_api.put_document_file).mockRejectedValueOnce(new TypeError('network'))
    let stored: AdminPage | null = null
    let rows = [added()]
    const steps = {
      onstored: (value: AdminPage) => (stored = value),
      onattachment: (row: Attachment) => (rows = [row]),
    }
    const failure = await save_page(null, changes(rows, true), steps).catch((error) => error)
    expect(failure).toBeInstanceOf(AttachmentError)
    expect(failure.attachment_id).toBe('new-1')
    expect(page.status).toBe('draft')

    calls = []
    await save_page(stored, changes(rows, true), steps)
    expect(calls).toEqual([
      'update 7',
      'upload 7',
      'attach 7',
      'place page legal',
      'publish 7',
      'publish page',
    ])
  })
})

describe('attachments', () => {
  it('knows a new, moved and removed attachment', () => {
    const [a, b] = [make_document('5'), make_document('6')]
    const rows = [to_attachment(a), to_attachment(b)]
    expect(has_attachment_changes(rows, [a, b])).toBe(false)
    expect(has_attachment_changes(rows, [b, a])).toBe(true)
    expect(has_attachment_changes([rows[0]], [a, b])).toBe(true)
    expect(has_attachment_changes([...rows, added()], [a, b])).toBe(true)
  })

  it('needs a title, and a PDF for a draft that is to be published', () => {
    const unnamed = create_attachment('new-1', PDF)
    const draft = make_document('5')
    const rows = [unnamed, to_attachment(draft)]
    expect(validate_attachments(rows, [draft], { is_public: false, publish: false })).toEqual({
      'new-1': 'Vyplňte název.',
    })
    expect(
      validate_attachments(rows, [draft], { is_public: true, publish: true })['document-5']
    ).toContain('chybí soubor PDF')
  })
})
