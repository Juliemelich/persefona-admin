import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { post_login } from '$lib/api/auth'
import { ApiError, ApiValidationError } from '$lib/errors'
import Page from './+page.svelte'

vi.mock('$lib/api/auth', () => ({ post_login: vi.fn(), get_session: vi.fn() }))
vi.mock('$app/navigation', () => ({ goto: vi.fn().mockResolvedValue(undefined) }))

afterEach(() => {
  vi.mocked(post_login).mockReset()
  vi.restoreAllMocks()
})

async function submit_login(error: Error) {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(post_login).mockRejectedValue(error)
  const screen = await render(Page)
  const email = screen.getByLabelText('E-mail', { exact: true })
  const password = screen.getByLabelText('Heslo', { exact: true })
  await email.fill('staff@example.test')
  await password.fill('heslo')
  await screen.getByRole('button', { name: 'Přihlásit se' }).click()
  return { screen, email, password }
}

describe('login errors', () => {
  it('shows a known API field message in Czech next to its field', async () => {
    const { screen, password } = await submit_login(
      new ApiValidationError('Invalid request body.', [
        { field: 'password', message: 'Password must not exceed 72 bytes.' },
      ])
    )

    await expect.element(screen.getByText('Heslo může mít nejvýše 72 bajtů.')).toBeVisible()
    await expect.element(password).toHaveAttribute('aria-invalid', 'true')
    await expect.element(password).toHaveFocus()
    expect(screen.getByText('Password must').query()).toBeNull()
    expect(screen.getByRole('alert').query()).toBeNull()
  })

  it('gives an unknown API field message the field’s general Czech text', async () => {
    const { screen, email } = await submit_login(
      new ApiValidationError('Invalid request body.', [
        { field: 'email', message: 'Email looks suspicious.' },
      ])
    )

    await expect.element(screen.getByText('Zkontrolujte e-mail.')).toBeVisible()
    await expect.element(email).toHaveFocus()
    expect(screen.getByText('suspicious').query()).toBeNull()
  })

  it('explains a refusal for no known field above the form, in Czech', async () => {
    const { screen } = await submit_login(
      new ApiValidationError('Invalid request body.', [{ field: 'other', message: 'Nope.' }])
    )

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Zkontrolujte zadané údaje a zkuste to znovu.')
  })

  it('keeps the wrong-credentials message', async () => {
    const { screen } = await submit_login(new ApiError('Invalid email or password.', 401))

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Neplatný e-mail nebo heslo.')
  })
})
