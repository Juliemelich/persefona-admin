import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { get_documents } from '$lib/api/documents'
import { get_pages } from '$lib/api/pages'
import { ApiError } from '$lib/errors'
import '../../app.css'
import Page from './+page.svelte'

const app_state = vi.hoisted(() => ({ page: { state: {} as App.PageState } }))

vi.mock('$app/state', () => ({ ...app_state, navigating: { to: null } }))
vi.mock('$lib/api/pages', () => ({ get_pages: vi.fn() }))
vi.mock('$lib/api/documents', () => ({ get_documents: vi.fn() }))

const RECORD = { status: 'published', updated_at: '2026-12-01T10:00:00Z' }

afterEach(() => {
  vi.resetAllMocks()
  vi.restoreAllMocks()
  app_state.page.state = {}
})

describe('pages and documents', () => {
  it('lists both by title with their kind and places', async () => {
    vi.mocked(get_pages).mockResolvedValue({
      data: [
        { ...RECORD, id: '3', system_key: null, title: 'Stížnosti', placements: ['legal'] },
        { ...RECORD, id: '2', system_key: 'recognise_violence', title: 'Jak', placements: [] },
      ],
    } as never)
    vi.mocked(get_documents).mockResolvedValue({
      data: [
        {
          ...RECORD,
          id: '3',
          title: 'Čestné prohlášení',
          language: 'cs',
          file_size_bytes: 245_760,
          used_in: { placements: ['help_anger'], pages: [{ id: '3', title: 'Stížnosti' }] },
        },
      ],
    } as never)
    const screen = await render(Page)

    await expect.element(screen.getByRole('link', { name: 'Čestné prohlášení' })).toBeVisible()
    const rows = screen
      .getByRole('row')
      .elements()
      .slice(1)
      .map((row) => row.textContent?.replace(/\s+/g, ' '))
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatch(/Čestné.*PDF, 245,8 kB.*zvládání vzteku.*Příloha stránky Stížnosti/)
    expect(rows[1]).toMatch(/Jak.*Stránka.*Nikde/)
    expect(rows[2]).toMatch(/Stížnosti.*Stránka.*Dokumenty v patičce/)
    await expect
      .element(screen.getByRole('link', { name: 'Čestné prohlášení' }))
      .toHaveAttribute('href', '/documents/files/3')
    await expect
      .element(screen.getByRole('link', { name: 'Stížnosti' }))
      .toHaveAttribute('href', '/documents/pages/3')
  })

  it('says what was left on the website after a page was deleted', async () => {
    vi.mocked(get_pages).mockResolvedValue({ data: [] })
    vi.mocked(get_documents).mockResolvedValue({ data: [] })
    const text = `„${'x'.repeat(120)}“`
    app_state.page.state = { notice: { title: 'Přílohy zůstaly', text } }
    const screen = await render(Page)
    const alert = screen.getByRole('alert')
    await expect.element(alert).toHaveTextContent(`Přílohy zůstaly ${text}`)
    // A long word must not widen the page.
    expect(alert.element().scrollWidth).toBeLessThanOrEqual(alert.element().clientWidth)
  })

  it('does not present an outage as an empty list', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_pages).mockRejectedValue(new ApiError('Internal server error.', 500))
    vi.mocked(get_documents).mockResolvedValue({ data: [] })
    const screen = await render(Page)
    await expect.element(screen.getByRole('alert')).toHaveTextContent('nepodařilo načíst')
  })
})
