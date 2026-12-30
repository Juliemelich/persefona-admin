import { page } from 'vitest/browser'
import { afterEach, describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-svelte'
import '../../app.css'
import TableHarness from '../testing/TableHarness.svelte'

const ROWS = [
  { id: 'a', title: 'První', status: 'Koncept', slug: 'prvni', place: 'Úvod' },
  { id: 'b', title: 'Druhá', status: 'Zveřejněno', slug: 'druha', place: 'Konec' },
]

afterEach(async () => {
  await page.viewport(1280, 800)
})

describe('Table', () => {
  it('is a table with every column when there is room', async () => {
    const screen = await render(TableHarness, { rows: ROWS })

    await expect.element(screen.getByRole('table', { name: 'Položky' })).toBeVisible()
    expect(screen.getByRole('columnheader').all()).toHaveLength(5)
    await expect.element(screen.getByText('prvni', { exact: true })).toBeVisible()
    expect(screen.getByRole('list').query()).toBeNull()
  })

  it.each([320, 375, 640])('is a list of cards at %i px', async (width) => {
    await page.viewport(width, 800)
    const screen = await render(TableHarness, { rows: ROWS })

    const list = screen.getByRole('list', { name: 'Položky' })
    await expect.element(list).toBeVisible()
    expect(screen.getByRole('table').query()).toBeNull()
    expect(list.getByRole('listitem').all()).toHaveLength(2)

    const card = list.getByRole('listitem').first()
    await expect.element(card.getByRole('link', { name: 'První' })).toBeVisible()
    await expect.element(card.getByText('Koncept')).toBeVisible()
    await expect.element(card.getByRole('term')).toHaveTextContent('Místo:')
    await expect.element(card.getByRole('definition')).toHaveTextContent('1. Úvod')
    // A hidden column is left out, and nothing is there twice.
    expect(screen.getByText('prvni', { exact: true }).query()).toBeNull()
    expect(screen.getByRole('button', { name: 'Smazat První' }).all()).toHaveLength(1)
    const { width: button_width } = card.getByRole('button').element().getBoundingClientRect()
    expect(button_width).toBeGreaterThanOrEqual(44)
  })

  it('changes between the two as the width changes', async () => {
    const screen = await render(TableHarness, { rows: ROWS })
    await expect.element(screen.getByRole('table')).toBeVisible()

    await page.viewport(375, 800)
    await expect.element(screen.getByRole('list')).toBeVisible()
    expect(screen.getByRole('table').query()).toBeNull()

    await page.viewport(1280, 800)
    await expect.element(screen.getByRole('table')).toBeVisible()
  })

  it.each([375, 1280])('says that the list is empty at %i px', async (width) => {
    await page.viewport(width, 800)
    const screen = await render(TableHarness, { rows: [] })

    await expect.element(screen.getByText('Nic tu není.')).toBeVisible()
    expect(screen.getByRole('listitem').query()).toBeNull()
  })

  it('does not widen the page with a long word', async () => {
    await page.viewport(320, 800)
    const screen = await render(TableHarness, {
      rows: [
        { ...ROWS[0], title: 'Nejneobhospodařovávatelnější'.repeat(5), place: 'x'.repeat(200) },
      ],
    })

    await expect.element(screen.getByRole('list')).toBeVisible()
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320)
  })
})
