import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import '../../app.css'
import OrderList from './OrderList.svelte'

function render_order() {
  return render(OrderList, {
    id: 'order',
    item_noun: 'Kurz',
    items: [
      { id: '3', title: 'Právo v praxi' },
      { id: '7', title: 'Práce s agresí' },
      { id: '9', title: 'Trauma' },
    ],
  })
}

const titles = (screen: Awaited<ReturnType<typeof render_order>>) =>
  screen
    .getByRole('listitem')
    .all()
    .map((item) => item.element().textContent?.replace(/\s+/g, ' ').trim())

describe('OrderList', () => {
  it('moves a course up by keyboard, keeps the focus and announces the place', async () => {
    const screen = await render_order()

    const up = screen.getByRole('button', { name: 'Posunout nahoru: Trauma' })
    await up.element().focus()
    await userEvent.keyboard('{Enter}')

    expect(titles(screen)).toEqual(['1. Právo v praxi', '2. Trauma', '3. Práce s agresí'])
    await expect.element(up).toHaveFocus()
    await expect
      .element(screen.getByRole('status'))
      .toHaveTextContent('Kurz Trauma je na 2. místě ze 3.')

    // At the top the up button cannot act, so the focus moves to the down button.
    await userEvent.keyboard('{Enter}')
    expect(titles(screen)[0]).toBe('1. Trauma')
    await expect
      .element(screen.getByRole('button', { name: 'Posunout dolů: Trauma' }))
      .toHaveFocus()
  })

  it('leaves the order alone at either end', async () => {
    const screen = await render_order()

    const first_up = screen.getByRole('button', { name: 'Posunout nahoru: Právo v praxi' })
    await expect.element(first_up).toHaveAttribute('aria-disabled', 'true')
    // Playwright will not click a control marked disabled, so the keyboard presses it instead.
    await first_up.element().focus()
    await userEvent.keyboard('{Enter}')

    expect(titles(screen)).toEqual(['1. Právo v praxi', '2. Práce s agresí', '3. Trauma'])
  })
})
