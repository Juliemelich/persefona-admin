import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { goto } from '$app/navigation'
import {
  delete_annual_report,
  get_annual_report,
  patch_annual_report,
  publish_annual_report,
  put_annual_report_file,
} from '$lib/api/annual-reports'
import { ApiError, ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../../app.css'
import type { AdminAnnualReport } from '../../../types/annual-report'
import Page from './+page.svelte'

vi.mock('$lib/api/annual-reports', () => ({
  get_annual_report: vi.fn(),
  patch_annual_report: vi.fn(),
  put_annual_report_file: vi.fn(),
  publish_annual_report: vi.fn(),
  unpublish_annual_report: vi.fn(),
  delete_annual_report: vi.fn(),
  get_annual_report_file_url: (id: string) =>
    `https://api.example.test/v1/admin/annual-reports/${id}/file`,
}))
// The PDF link checks the session through it before it opens the file.
vi.mock('$lib/api/auth', () => ({ get_session: vi.fn() }))
vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn().mockResolvedValue(undefined),
}))

function make_report(overrides: Partial<AdminAnnualReport> = {}): AdminAnnualReport {
  return {
    id: '7',
    year: 2024,
    title: 'Výroční zpráva 2024',
    status: 'draft',
    file_url: null,
    file_size_bytes: null,
    published_at: null,
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-01-02T03:04:05Z',
    ...overrides,
  }
}

const WITH_FILE = {
  file_url: 'https://api.example.test/files/annual-reports/7/x.pdf',
  file_size_bytes: 2_457_600,
}

const PDF = new File([new Uint8Array([37, 80, 68, 70])], 'zprava.pdf', { type: 'application/pdf' })

const toast_texts = () => toast.items.map(({ text }) => text)

async function render_page(report = make_report()) {
  vi.mocked(get_annual_report).mockResolvedValue({ data: report })
  const screen = await render(Page, { params: { id: '7' } } as never)
  await expect.element(screen.getByRole('spinbutton', { name: 'Rok' })).toBeVisible()
  return screen
}

afterEach(() => {
  toast.clear()
  vi.mocked(get_annual_report).mockReset()
  vi.mocked(patch_annual_report).mockReset()
  vi.mocked(put_annual_report_file).mockReset()
  vi.mocked(publish_annual_report).mockReset()
  vi.mocked(delete_annual_report).mockReset()
  vi.mocked(goto).mockClear()
  vi.restoreAllMocks()
})

describe('annual report page', () => {
  it('keeps Publish disabled without a file and says why', async () => {
    const screen = await render_page()

    const publish = screen.getByRole('button', { name: 'Publikovat' })
    await expect.element(publish).toBeDisabled()
    await expect
      .element(publish)
      .toHaveAccessibleDescription('Publikovat půjde, až nahrajete soubor PDF.')
    await expect.element(screen.getByText('PDF neobsahuje osobní údaje klientů.')).toBeVisible()
    await expect.element(screen.getByLabelText('Vybrat PDF')).toBeVisible()
  })

  it('uploads the PDF as soon as it is picked and then allows publishing', async () => {
    vi.mocked(put_annual_report_file).mockResolvedValue({ data: make_report(WITH_FILE) })
    const screen = await render_page()

    await screen.getByLabelText('Vybrat PDF').upload(PDF)

    expect(put_annual_report_file).toHaveBeenCalledWith('7', expect.any(File), expect.any(Object))
    await expect.element(screen.getByText('Nahraný soubor: PDF, 2,5 MB')).toBeVisible()
    await expect
      .element(screen.getByRole('link', { name: /Otevřít PDF/ }))
      .toHaveAttribute('href', 'https://api.example.test/v1/admin/annual-reports/7/file')
    await expect.element(screen.getByRole('button', { name: 'Publikovat' })).toBeEnabled()
    await expect.element(screen.getByLabelText('Vybrat jiné PDF')).toBeVisible()
    expect(toast_texts()).toEqual(['Soubor byl nahrán. Zprávu teď můžete publikovat.'])
  })

  it('explains a refused file in Czech and offers to send it again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(put_annual_report_file).mockRejectedValueOnce(
      new ApiValidationError('Validation failed.', [
        { field: 'file', message: 'The file is not a valid PDF.' },
      ])
    )
    const screen = await render_page()

    await screen.getByLabelText('Vybrat PDF').upload(PDF)

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Soubor není platné PDF. Uložte zprávu znovu jako PDF a zkuste to znovu.')
    await expect
      .element(screen.getByRole('button', { name: 'Nahrát vybraný soubor znovu' }))
      .toBeVisible()
  })

  it('saves a changed year and shows the API refusal in Czech', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(patch_annual_report)
      .mockRejectedValueOnce(
        new ApiValidationError('Validation failed.', [
          { field: 'year', message: 'An annual report for this year already exists.' },
        ])
      )
      .mockResolvedValueOnce({ data: make_report({ year: 2022, title: 'Výroční zpráva 2022' }) })
    const screen = await render_page()
    const year = screen.getByRole('spinbutton', { name: 'Rok' })
    const save = screen.getByRole('button', { name: 'Uložit' })

    await expect.element(save).toBeDisabled()
    await year.fill('2023')
    await save.click()

    expect(patch_annual_report).toHaveBeenCalledWith('7', { year: 2023 })
    await expect
      .element(year)
      .toHaveAccessibleDescription(
        'Zpráva za tento rok už existuje. Najdete ji v seznamu výročních zpráv.'
      )

    await year.fill('2022')
    await save.click()

    await expect.element(screen.getByRole('heading', { name: 'Výroční zpráva 2022' })).toBeVisible()
    await expect.element(save).toBeDisabled()
    expect(toast_texts()).toEqual(['Rok byl uložen.'])
  })

  it('publishes a report with a file and moves focus to its opposite', async () => {
    vi.mocked(publish_annual_report).mockResolvedValue({
      data: make_report({
        ...WITH_FILE,
        status: 'published',
        published_at: '2026-03-01T10:00:00Z',
      }),
    })
    const screen = await render_page(make_report(WITH_FILE))

    await screen.getByRole('button', { name: 'Publikovat' }).click()

    expect(publish_annual_report).toHaveBeenCalledWith('7')
    await expect.element(screen.getByRole('button', { name: 'Stáhnout z webu' })).toHaveFocus()
    expect(toast_texts()).toEqual(['Zpráva byla publikována.'])
  })

  it('deletes only after a confirmation and returns to the list', async () => {
    vi.mocked(delete_annual_report).mockResolvedValue(undefined)
    const screen = await render_page(make_report(WITH_FILE))

    await screen.getByRole('button', { name: 'Smazat' }).click()
    const dialog = screen.getByRole('dialog', { name: 'Smazat zprávu' })
    await expect.element(dialog).toBeVisible()
    expect(delete_annual_report).not.toHaveBeenCalled()
    await dialog.getByRole('button', { name: 'Smazat' }).click()

    expect(delete_annual_report).toHaveBeenCalledWith('7')
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/annual-reports'))
  })

  it('says when the report does not exist', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_annual_report).mockRejectedValue(new ApiError('Not found.', 404))

    const screen = await render(Page, { params: { id: '7' } } as never)

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Zpráva nebyla nalezena.')
  })
})
