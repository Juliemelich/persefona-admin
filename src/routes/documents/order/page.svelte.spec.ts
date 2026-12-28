import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { userEvent } from 'vitest/browser'
import { get_placement, put_placement } from '$lib/api/placements'
import { ApiError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../../app.css'
import type { AdminPlacementItem } from '../../../types/page'
import Page from './+page.svelte'

vi.mock('$lib/api/placements', () => ({ get_placement: vi.fn(), put_placement: vi.fn() }))

// The page and the document share an id on purpose: the lists must tell them apart.
const PAGE: AdminPlacementItem = { kind: 'page', id: '3', title: 'Stížnosti', status: 'published' }
const FORM: AdminPlacementItem = { kind: 'document', id: '3', title: 'Formulář', status: 'draft' }
const LATER: AdminPlacementItem = { kind: 'page', id: '9', title: 'Nová', status: 'published' }

let legal: AdminPlacementItem[]

async function render_page() {
  legal = [PAGE, FORM]
  vi.mocked(get_placement).mockImplementation(async (placement) => ({
    data: { placement, items: placement === 'legal' ? legal : [] },
  }))
  vi.mocked(put_placement).mockImplementation(async (placement, { items }) => ({
    data: {
      placement,
      items: items.map(({ kind, id }) =>
        [PAGE, FORM, LATER].find((item) => item.kind === kind && item.id === id)!
      ),
    },
  }))
  const screen = await render(Page)
  await expect.element(screen.getByText('Stížnosti')).toBeVisible()
  return screen
}

afterEach(() => {
  toast.clear()
  vi.resetAllMocks()
  vi.restoreAllMocks()
})

describe('order of links', () => {
  it('moves by keyboard and saves only the changed list, keeping a link added meanwhile', async () => {
    const screen = await render_page()
    const save = screen.getByRole('button', { name: 'Uložit pořadí' })
    await expect.element(save).toBeDisabled()

    const up = screen.getByRole('button', { name: 'Posunout nahoru: Formulář' })
    ;(up.element() as HTMLElement).focus()
    await userEvent.keyboard('{Enter}')
    await expect
      .element(screen.getByText('Odkaz Formulář je na 1. místě ze 2.'))
      .toBeInTheDocument()

    legal = [PAGE, FORM, LATER]
    await save.click()

    await vi.waitFor(() =>
      expect(put_placement).toHaveBeenCalledExactlyOnceWith('legal', {
        items: [
          { kind: 'document', id: '3' },
          { kind: 'page', id: '3' },
          { kind: 'page', id: '9' },
        ],
      })
    )
    await expect.element(save).toBeDisabled()
    await expect.element(screen.getByText('Nová')).toBeVisible()
  })

  it('has arrows at least 44 px in both directions', async () => {
    const screen = await render_page()
    for (const name of ['Posunout nahoru: Formulář', 'Posunout dolů: Formulář']) {
      const { width, height } = screen
        .getByRole('button', { name })
        .element()
        .getBoundingClientRect()
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(44)
    }
  })

  it('says when the lists cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_placement).mockRejectedValue(new ApiError('Internal server error.', 500))
    const screen = await render(Page)
    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Pořadí se nepodařilo načíst.')
  })
})
