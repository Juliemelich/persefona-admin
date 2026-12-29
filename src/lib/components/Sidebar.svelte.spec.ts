import { expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import '../../app.css'
import Sidebar from './Sidebar.svelte'

vi.mock('$app/state', () => ({
  page: { url: new URL('https://admin.example.test/feedbacks/7') },
}))
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }))

it('groups the screens of the education page', async () => {
  const screen = await render(Sidebar, {
    is_open: true,
    is_inert: false,
    is_logging_out: false,
    onclose: () => {},
    onlogout: () => {},
  })
  const group = screen.getByRole('list', { name: 'Vzdělávání' })
  expect(
    group
      .getByRole('link')
      .elements()
      .map((link) => [link.textContent?.trim(), link.getAttribute('href')])
  ).toEqual([
    ['Kurzy', '/courses'],
    ['Texty stránky', '/education'],
    ['Zpětné vazby', '/feedbacks'],
  ])
  await expect
    .element(group.getByRole('link', { name: 'Zpětné vazby' }))
    .toHaveAttribute('aria-current', 'page')
})

it('has the media items right below the articles', async () => {
  const screen = await render(Sidebar, {
    is_open: true,
    is_inert: false,
    is_logging_out: false,
    onclose: () => {},
    onlogout: () => {},
  })
  const addresses = screen
    .getByRole('navigation')
    .getByRole('link')
    .elements()
    .map((link) => link.getAttribute('href'))
  expect(addresses.slice(0, 2)).toEqual(['/articles', '/media'])
})
