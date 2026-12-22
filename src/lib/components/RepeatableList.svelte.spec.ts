import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import '../../app.css'
import RepeatableList from './RepeatableList.svelte'

function render_list(values: string[], max_items = 6, errors: Record<string, string> = {}) {
  return render(RepeatableList, {
    id: 'meta',
    field: 'meta',
    label: 'Štítky',
    hint: 'Rozsah sem nepište.',
    items: values.map((value, index) => ({ key: 1000 + index, value })),
    max_items,
    add_label: 'Přidat štítek',
    errors,
  })
}

describe('RepeatableList', () => {
  it('names every row and its buttons for assistive technology', async () => {
    const screen = await render_list(['Akreditace MPSV', 'Optimálně 15 účastníků'])

    await expect.element(screen.getByRole('group', { name: 'Štítky' })).toBeVisible()
    await expect
      .element(screen.getByRole('textbox', { name: 'Štítky, položka 2' }))
      .toHaveValue('Optimálně 15 účastníků')
    await expect
      .element(screen.getByRole('button', { name: 'Posunout položku 1 nahoru' }))
      .toHaveAttribute('aria-disabled', 'true')
    await expect
      .element(screen.getByRole('button', { name: 'Posunout položku 2 dolů' }))
      .toHaveAttribute('aria-disabled', 'true')
  })

  it('focuses a new row after adding it', async () => {
    const screen = await render_list(['A'])

    await screen.getByRole('button', { name: 'Přidat štítek' }).click()

    const added = screen.getByRole('textbox', { name: 'Štítky, položka 2' })
    await expect.element(added).toHaveFocus()
    await userEvent.keyboard('Nový štítek')
    await expect.element(added).toHaveValue('Nový štítek')
  })

  it('moves a row by keyboard, keeps the focus on its button and announces the new place', async () => {
    const screen = await render_list(['A', 'B', 'C'])

    const down = screen.getByRole('button', { name: 'Posunout položku 1 dolů' })
    await down.element().focus()
    await userEvent.keyboard('{Enter}')

    await expect
      .element(screen.getByRole('textbox', { name: 'Štítky, položka 2' }))
      .toHaveValue('A')
    await expect
      .element(screen.getByRole('button', { name: 'Posunout položku 2 dolů' }))
      .toHaveFocus()
    await expect
      .element(screen.getByRole('status'))
      .toHaveTextContent('Položka „A“ je na 2. místě ze 3.')

    // At the bottom the down button cannot act, so the focus moves to the up button.
    await userEvent.keyboard('{Enter}')
    await expect
      .element(screen.getByRole('button', { name: 'Posunout položku 3 nahoru' }))
      .toHaveFocus()
    await expect
      .element(screen.getByRole('textbox', { name: 'Štítky, položka 3' }))
      .toHaveValue('A')
  })

  it('focuses the neighbouring row after a removal, and the add button once the list is empty', async () => {
    const screen = await render_list(['A', 'B'])

    await screen.getByRole('button', { name: 'Odebrat položku 2' }).click()
    await expect.element(screen.getByRole('textbox', { name: 'Štítky, položka 1' })).toHaveFocus()

    await screen.getByRole('button', { name: 'Odebrat položku 1' }).click()
    await expect.element(screen.getByRole('button', { name: 'Přidat štítek' })).toHaveFocus()
    await expect.element(screen.getByRole('status')).toHaveTextContent('Položka 1 byla odebrána.')
  })

  it('stops adding at the limit and says why', async () => {
    const screen = await render_list(['A', 'B'], 2)

    await expect.element(screen.getByRole('button', { name: 'Přidat štítek' })).toBeDisabled()
    await expect.element(screen.getByText('Víc položek přidat nejde, nejvýše 2.')).toBeVisible()
  })

  it('ties an error to its row', async () => {
    const screen = await render_list(['A', 'A'], 6, {
      'meta[1]': 'Stejná položka už je v seznamu výš.',
    })

    const row = screen.getByRole('textbox', { name: 'Štítky, položka 2' })
    await expect.element(row).toHaveAttribute('aria-invalid', 'true')
    await expect.element(row).toHaveAccessibleDescription('Stejná položka už je v seznamu výš.')
  })
})
