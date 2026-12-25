import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { get_support_years, unpublish_support_year } from '$lib/api/support-years'
import { toast } from '$lib/toast.svelte'
import '../../app.css'
import type { AdminSupportYear } from '../../types/support'
import Page from './+page.svelte'

vi.mock('$lib/api/support-years', () => ({
  get_support_years: vi.fn(),
  publish_support_year: vi.fn(),
  unpublish_support_year: vi.fn(),
  delete_support_year: vi.fn(),
}))

const PROJECT = { id: '1', title: 'P', starts_on: '2026-01-01', ends_on: null, funder_name: null }

function make_year(id: string, year: number, overrides: Partial<AdminSupportYear> = {}) {
  return {
    id,
    year,
    intro: '',
    status: 'draft',
    published_at: null,
    projects: [PROJECT],
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  } satisfies AdminSupportYear
}

afterEach(() => {
  toast.clear()
  vi.mocked(get_support_years).mockReset()
  vi.mocked(unpublish_support_year).mockReset()
  vi.restoreAllMocks()
})

describe('support years page', () => {
  it('marks a published year without projects as hidden on the website', async () => {
    vi.mocked(get_support_years).mockResolvedValue({
      data: [
        make_year('5', 2026, { status: 'published', published_at: '2026-12-01T10:00:00Z' }),
        make_year('4', 2025, { status: 'published', projects: [] }),
        make_year('3', 2024, { projects: [] }),
      ],
    })
    const screen = await render(Page)

    await expect.element(screen.getByRole('table', { name: /Všechny roky/ })).toBeVisible()
    await expect.element(screen.getByText(/Rok 2025: Rok je publikovaný, ale nemá/)).toBeVisible()
    await expect.element(screen.getByText('Na webu není vidět', { exact: true })).toBeVisible()
    // A draft without projects cannot be published yet.
    await expect.element(screen.getByRole('button', { name: 'Publikovat rok 2024' })).toBeDisabled()
  })

  it('takes a year off the website only after a confirmation', async () => {
    vi.mocked(get_support_years).mockResolvedValue({
      data: [make_year('5', 2026, { status: 'published' })],
    })
    vi.mocked(unpublish_support_year).mockResolvedValue({ data: make_year('5', 2026) })
    const screen = await render(Page)

    await screen.getByRole('button', { name: 'Stáhnout z webu rok 2026' }).click()
    const dialog = screen.getByRole('dialog', { name: 'Stáhnout rok z webu' })
    await expect.element(dialog).toBeVisible()
    expect(unpublish_support_year).not.toHaveBeenCalled()
    await dialog.getByRole('button', { name: 'Stáhnout z webu' }).click()

    expect(unpublish_support_year).toHaveBeenCalledWith('5')
    expect(toast.items.map(({ text }) => text)).toContain('Rok byl stažen z webu.')
  })
})
