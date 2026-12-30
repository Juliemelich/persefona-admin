import { page } from 'vitest/browser'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import AnnualReportTable from '$lib/components/AnnualReportTable.svelte'
import ArticleTable from '$lib/components/ArticleTable.svelte'
import type { AdminAnnualReport } from '../types/annual-report'
import type { AdminArticle } from '../types/article'
import '../app.css'

vi.mock('$lib/api/annual-reports', () => ({
  get_annual_report_file_url: (id: string) => `https://api.example.test/reports/${id}/file`,
}))
vi.mock('$lib/api/auth', () => ({ get_session: vi.fn() }))

const ARTICLE = {
  id: '7',
  title: 'Jak si říct o pomoc',
  slug: 'jak-si-rict-o-pomoc',
  status: 'draft',
  published_at: null,
  updated_at: '2026-12-01T10:00:00Z',
} as unknown as AdminArticle

const REPORT = {
  id: '3',
  year: 2024,
  title: 'Výroční zpráva 2024',
  status: 'draft',
  file_size_bytes: null,
  updated_at: '2026-12-01T10:00:00Z',
} as unknown as AdminAnnualReport

beforeEach(async () => {
  await page.viewport(375, 800)
})

afterEach(async () => {
  await page.viewport(1280, 800)
})

describe('lists on a phone', () => {
  it('shows an article without its slug, with actions a finger can hit', async () => {
    const onaction = vi.fn()
    const screen = await render(ArticleTable, {
      articles: [ARTICLE],
      status: 'draft',
      empty_text: 'Žádné koncepty.',
      onaction,
    })

    const card = screen.getByRole('listitem')
    await expect.element(card).toHaveTextContent('Koncept')
    await expect.element(card).toHaveTextContent('Naposledy upraveno:')
    expect(screen.getByText('jak-si-rict-o-pomoc').query()).toBeNull()

    const title = card.getByRole('link', { name: 'Jak si říct o pomoc', exact: true })
    const edit = card.getByRole('link', { name: 'Upravit článek Jak si říct o pomoc' })
    const publish = card.getByRole('button', { name: 'Zveřejnit článek Jak si říct o pomoc' })
    const remove = card.getByRole('button', { name: 'Smazat článek Jak si říct o pomoc' })
    for (const control of [title, edit, publish, remove]) {
      const box = control.element().getBoundingClientRect()
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.height).toBeGreaterThanOrEqual(44)
    }

    await publish.click()
    expect(onaction).toHaveBeenCalledWith('publish', ARTICLE)
  })

  it('still says why a report without a file cannot be published', async () => {
    const screen = await render(AnnualReportTable, { reports: [REPORT], onaction: vi.fn() })

    const publish = screen.getByRole('button', { name: 'Zveřejnit zprávu 2024' })
    await expect.element(publish).toBeDisabled()
    await expect.element(publish).toHaveAccessibleDescription('Chybí PDF')
  })
})
