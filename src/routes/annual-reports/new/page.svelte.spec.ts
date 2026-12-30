import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { goto } from '$app/navigation'
import { post_annual_report } from '$lib/api/annual-reports'
import { ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../../app.css'
import Page from './+page.svelte'

vi.mock('$lib/api/annual-reports', () => ({ post_annual_report: vi.fn() }))
vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn().mockResolvedValue(undefined),
}))

const CURRENT_YEAR = new Date().getFullYear()

afterEach(() => {
  toast.clear()
  vi.mocked(post_annual_report).mockReset()
  vi.mocked(goto).mockClear()
  vi.restoreAllMocks()
})

describe('new annual report page', () => {
  it('creates a draft for the year and opens it for editing', async () => {
    vi.mocked(post_annual_report).mockResolvedValue({
      data: {
        id: '12',
        year: 2024,
        title: 'Výroční zpráva 2024',
        status: 'draft',
        file_url: null,
        file_size_bytes: null,
        published_at: null,
        created_at: '2026-01-02T03:04:05Z',
        updated_at: '2026-01-02T03:04:05Z',
      },
    })
    const screen = await render(Page)

    await screen.getByRole('spinbutton', { name: 'Rok' }).fill('2024')
    await screen.getByRole('button', { name: 'Vytvořit koncept' }).click()

    expect(post_annual_report).toHaveBeenCalledWith({ year: 2024 })
    await vi.waitFor(() =>
      expect(goto).toHaveBeenCalledWith('/annual-reports/12', { replaceState: true })
    )
    expect(toast.items.map(({ text }) => text)).toEqual([
      'Koncept zprávy byl vytvořen. Teď nahrajte soubor PDF.',
    ])
  })

  it('refuses a future year before sending it', async () => {
    const screen = await render(Page)
    const year = screen.getByRole('spinbutton', { name: 'Rok' })

    await year.fill(String(CURRENT_YEAR + 1))
    await screen.getByRole('button', { name: 'Vytvořit koncept' }).click()

    expect(post_annual_report).not.toHaveBeenCalled()
    await expect
      .element(year)
      .toHaveAccessibleDescription(`Rok musí být celé číslo od 1990 do ${CURRENT_YEAR}.`)
    await expect.element(year).toHaveFocus()
  })

  it('shows the API refusal of a taken year in Czech at the field', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(post_annual_report).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'year', message: 'An annual report for this year already exists.' },
      ])
    )
    const screen = await render(Page)
    const year = screen.getByRole('spinbutton', { name: 'Rok' })

    await year.fill('2023')
    await screen.getByRole('button', { name: 'Vytvořit koncept' }).click()

    await expect
      .element(year)
      .toHaveAccessibleDescription(
        'Zpráva za tento rok už existuje. Najdete ji v seznamu výročních zpráv.'
      )
    expect(goto).not.toHaveBeenCalled()
  })
})
