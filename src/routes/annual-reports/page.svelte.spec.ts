import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import {
  delete_annual_report,
  get_annual_reports,
  publish_annual_report,
  unpublish_annual_report,
} from '$lib/api/annual-reports'
import { ApiError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../app.css'
import type { AdminAnnualReport } from '../../types/annual-report'
import Page from './+page.svelte'

vi.mock('$lib/api/annual-reports', () => ({
  get_annual_reports: vi.fn(),
  publish_annual_report: vi.fn(),
  unpublish_annual_report: vi.fn(),
  delete_annual_report: vi.fn(),
  get_annual_report_file_url: (id: string) =>
    `https://api.example.test/v1/admin/annual-reports/${id}/file`,
}))

// The PDF link checks the session through it before it opens the file.
vi.mock('$lib/api/auth', () => ({ get_session: vi.fn() }))

function make_report(
  id: number,
  year: number,
  overrides: Partial<AdminAnnualReport> = {}
): AdminAnnualReport {
  return {
    id: String(id),
    year,
    title: `Výroční zpráva ${year}`,
    status: 'draft',
    file_url: null,
    file_size_bytes: null,
    published_at: null,
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-02-01T08:00:00Z',
    ...overrides,
  }
}

const WITH_FILE = {
  file_url: 'https://api.example.test/files/annual-reports/2/x.pdf',
  file_size_bytes: 2_457_600,
}

const toast_texts = () => toast.items.map(({ text }) => text)

afterEach(() => {
  toast.clear()
  vi.mocked(get_annual_reports).mockReset()
  vi.mocked(publish_annual_report).mockReset()
  vi.mocked(unpublish_annual_report).mockReset()
  vi.mocked(delete_annual_report).mockReset()
  vi.restoreAllMocks()
})

describe('annual reports page', () => {
  it('lists the reports with their file and the staff link to open it', async () => {
    vi.mocked(get_annual_reports).mockResolvedValue({
      data: [make_report(2, 2024, { ...WITH_FILE, status: 'published' }), make_report(1, 2023)],
    })

    const screen = await render(Page)

    const table = screen.getByRole('table', { name: /Všechny zprávy/ })
    await expect.element(table).toBeVisible()
    const rows = table.getByRole('row').all()
    expect(rows[1].element().textContent).toContain('PDF, 2,5 MB')
    expect(rows[2].element().textContent).toContain('Chybí PDF')
    await expect
      .element(screen.getByRole('link', { name: /Otevřít PDF zprávy 2024/ }))
      .toHaveAttribute('href', 'https://api.example.test/v1/admin/annual-reports/2/file')
    await expect.element(screen.getByRole('link', { name: 'Přidat zprávu' })).toBeVisible()
  })

  it('does not offer to publish a report without a file', async () => {
    vi.mocked(get_annual_reports).mockResolvedValue({ data: [make_report(1, 2023)] })

    const screen = await render(Page)

    const publish = screen.getByRole('button', { name: 'Publikovat zprávu 2023' })
    await expect.element(publish).toBeDisabled()
    await expect.element(publish).toHaveAccessibleDescription('Chybí PDF')
  })

  it('publishes a report with a file and reloads the list', async () => {
    vi.mocked(get_annual_reports)
      .mockResolvedValueOnce({ data: [make_report(2, 2024, WITH_FILE)] })
      .mockResolvedValueOnce({
        data: [make_report(2, 2024, { ...WITH_FILE, status: 'published' })],
      })
    vi.mocked(publish_annual_report).mockResolvedValue({
      data: make_report(2, 2024, { ...WITH_FILE, status: 'published' }),
    })

    const screen = await render(Page)
    await screen.getByRole('button', { name: 'Publikovat zprávu 2024' }).click()

    expect(publish_annual_report).toHaveBeenCalledWith('2')
    await expect
      .element(screen.getByRole('button', { name: 'Stáhnout z webu zprávu 2024' }))
      .toBeVisible()
    expect(toast_texts()).toEqual(['Zpráva byla publikována.'])
  })

  it('takes a report off the site only after a confirmation', async () => {
    const published = make_report(2, 2024, { ...WITH_FILE, status: 'published' })
    vi.mocked(get_annual_reports).mockResolvedValue({ data: [published] })
    vi.mocked(unpublish_annual_report).mockResolvedValue({ data: make_report(2, 2024, WITH_FILE) })

    const screen = await render(Page)
    await screen.getByRole('button', { name: 'Stáhnout z webu zprávu 2024' }).click()

    const dialog = screen.getByRole('dialog', { name: 'Stáhnout zprávu z webu' })
    await expect.element(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Zrušit' }).click()
    expect(unpublish_annual_report).not.toHaveBeenCalled()

    await screen.getByRole('button', { name: 'Stáhnout z webu zprávu 2024' }).click()
    await screen
      .getByRole('dialog', { name: 'Stáhnout zprávu z webu' })
      .getByRole('button', { name: 'Stáhnout z webu' })
      .click()
    expect(unpublish_annual_report).toHaveBeenCalledWith('2')
  })

  it('deletes a report only after a confirmation and explains a failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_annual_reports).mockResolvedValue({ data: [make_report(1, 2023)] })
    vi.mocked(delete_annual_report).mockRejectedValue(new ApiError('Not found.', 404))

    const screen = await render(Page)
    await screen.getByRole('button', { name: 'Smazat zprávu 2023' }).click()
    const dialog = screen.getByRole('dialog', { name: 'Smazat zprávu' })
    await expect.element(dialog).toHaveTextContent('Smazat výroční zprávu 2023?')
    await dialog.getByRole('button', { name: 'Smazat' }).click()

    expect(delete_annual_report).toHaveBeenCalledWith('1')
    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Zpráva už neexistuje. Mohl ji mezitím smazat někdo jiný.')
  })

  it('shows an empty list and an error state', async () => {
    vi.mocked(get_annual_reports).mockResolvedValueOnce({ data: [] })
    const empty = await render(Page)
    await expect.element(empty.getByText('Zatím tu není žádná výroční zpráva.')).toBeVisible()
    empty.unmount()

    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_annual_reports).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const failed = await render(Page)
    await expect
      .element(failed.getByRole('alert'))
      .toHaveTextContent('Výroční zprávy se nepodařilo načíst.')
  })
})
