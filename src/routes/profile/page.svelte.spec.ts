import { get } from 'svelte/store'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { goto } from '$app/navigation'
import { patch_profile_email, patch_profile_password } from '$lib/api/auth'
import { ApiError, ApiValidationError } from '$lib/errors'
import { user } from '$lib/stores/auth'
import { toast } from '$lib/toast.svelte'
import Page from './+page.svelte'

vi.mock('$lib/api/auth', () => ({
  patch_profile_email: vi.fn(),
  patch_profile_password: vi.fn(),
}))
vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn().mockResolvedValue(undefined),
}))

const staff = { id: 1, email: 'staff@example.test', full_name: 'Staff Member' }
const CURRENT = 'current passphrase'
const NEXT = 'a brand new passphrase'

function session_body(email = staff.email) {
  return {
    data: { staff: { ...staff, email }, access_expires_in: 900, refresh_expires_in: 604800 },
  }
}

async function render_page() {
  const screen = await render(Page)
  const email_form = screen.getByRole('form', { name: 'Změna e-mailu' })
  const password_form = screen.getByRole('form', { name: 'Změna hesla' })
  const email = {
    form: email_form,
    email: email_form.getByLabelText('E-mail', { exact: true }),
    current: email_form.getByLabelText('Současné heslo', { exact: true }),
    submit: email_form.getByRole('button', { name: 'Uložit e-mail' }),
  }
  const password = {
    form: password_form,
    current: password_form.getByLabelText('Současné heslo', { exact: true }),
    next: password_form.getByLabelText('Nové heslo', { exact: true }),
    confirm: password_form.getByLabelText('Nové heslo znovu', { exact: true }),
    submit: password_form.getByRole('button', { name: 'Změnit heslo' }),
  }
  await expect.element(email.email).toBeVisible()
  return { screen, email, password }
}

beforeEach(() => {
  user.set(staff)
})

const toast_texts = () => toast.items.map(({ text }) => text)

afterEach(() => {
  toast.clear()
})

afterEach(() => {
  vi.mocked(patch_profile_email).mockReset()
  vi.mocked(patch_profile_password).mockReset()
  vi.mocked(goto).mockClear()
  vi.restoreAllMocks()
  user.set(null)
  localStorage.clear()
  sessionStorage.clear()
})

describe('profile page', () => {
  it('shows two separate forms with the right autocomplete hints', async () => {
    const { screen, email, password } = await render_page()

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Profil')
    await expect.element(email.email).toHaveValue('staff@example.test')
    await expect.element(email.email).toHaveAttribute('autocomplete', 'email')
    await expect.element(email.email).toHaveAttribute('type', 'email')
    await expect.element(email.current).toHaveAttribute('autocomplete', 'current-password')
    await expect.element(email.current).toHaveAttribute('type', 'password')
    await expect.element(password.current).toHaveAttribute('autocomplete', 'current-password')
    await expect.element(password.next).toHaveAttribute('autocomplete', 'new-password')
    await expect.element(password.confirm).toHaveAttribute('autocomplete', 'new-password')
    await expect
      .element(password.next)
      .toHaveAccessibleDescription('Alespoň 12 znaků, nejvýše 72 bajtů.')
    // Password managers pair the new password with the account they see in the same form.
    const username = password.form.element().querySelector('input[autocomplete="username"]')
    expect(username).toHaveProperty('value', 'staff@example.test')
  })
})

describe('changing the email', () => {
  it('sends the trimmed email with the current password and shows the API result', async () => {
    vi.mocked(patch_profile_email).mockResolvedValue({
      data: { ...staff, email: 'new@example.test' },
    })
    const write_to_storage = vi.spyOn(Storage.prototype, 'setItem')
    const { screen, email } = await render_page()

    await email.email.fill('  New@Example.test ')
    await email.current.fill(CURRENT)
    await email.submit.click()

    await vi.waitFor(() =>
      expect(patch_profile_email).toHaveBeenCalledExactlyOnceWith({
        email: 'New@Example.test',
        current_password: CURRENT,
      })
    )
    await expect.poll(toast_texts).toContain('E-mail byl změněn.')
    expect(get(user)).toEqual({ ...staff, email: 'new@example.test' })
    await expect.element(email.email).toHaveValue('new@example.test')
    await expect.element(email.current).toHaveValue('')
    expect(goto).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').query()).toBeNull()
    expect(write_to_storage).not.toHaveBeenCalled()
  })

  it('validates before sending', async () => {
    const { email } = await render_page()

    await email.email.fill('')
    await email.submit.click()
    await expect.element(email.form.getByText('Zadejte e-mail.')).toBeVisible()
    await expect.element(email.email).toHaveAttribute('aria-invalid', 'true')
    await expect.element(email.email).toHaveAccessibleDescription('Zadejte e-mail.')

    await email.email.fill('not-an-email')
    await email.submit.click()
    await expect
      .element(email.form.getByText('Zadejte e-mail ve tvaru jmeno@domena.cz.'))
      .toBeVisible()

    await email.email.fill('new@example.test')
    await email.submit.click()
    await expect.element(email.current).toHaveAccessibleDescription('Zadejte současné heslo.')
    expect(patch_profile_email).not.toHaveBeenCalled()
  })

  it('marks a wrong current password, clears it, and keeps the session', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(patch_profile_email).mockRejectedValue(
      new ApiError('Current password is incorrect.', 403)
    )
    const { email } = await render_page()

    await email.email.fill('new@example.test')
    await email.current.fill('wrong passphrase')
    await email.submit.click()

    await expect.element(email.current).toHaveAccessibleDescription('Současné heslo není správné.')
    await expect.element(email.current).toHaveValue('')
    await expect.element(email.current).toHaveFocus()
    await expect.element(email.email).toHaveValue('new@example.test')
    expect(get(user)).toEqual(staff)
    expect(goto).not.toHaveBeenCalled()
  })

  it('explains an email that cannot be used', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(patch_profile_email).mockRejectedValue(new ApiError('Email is already in use.', 409))
    const { email } = await render_page()

    await email.email.fill('taken@example.test')
    await email.current.fill(CURRENT)
    await email.submit.click()

    await expect.element(email.email).toHaveAccessibleDescription(/už používá jiný účet/)
    expect(get(user)).toEqual(staff)
  })

  it('maps API validation errors to the fields', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(patch_profile_email).mockRejectedValue(
      new ApiValidationError('Invalid request body.', [
        { field: 'email', message: 'Email is invalid.' },
      ])
    )
    const { email } = await render_page()

    await email.email.fill('new@example.test')
    await email.current.fill(CURRENT)
    await email.submit.click()

    await expect.element(email.email).toHaveAccessibleDescription('Zadejte platný e-mail.')
  })

  it('tells the user to wait when attempts are throttled', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(patch_profile_email).mockRejectedValue(new ApiError('Too many.', 429))
    const { email } = await render_page()

    await email.email.fill('new@example.test')
    await email.current.fill(CURRENT)
    await email.submit.click()

    await expect
      .element(email.form.getByRole('alert'))
      .toHaveTextContent('Příliš mnoho neúspěšných pokusů')
    expect(goto).not.toHaveBeenCalled()
  })

  it('is busy while saving, sends once, and can be retried after a network failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let fail!: (error: unknown) => void
    vi.mocked(patch_profile_email).mockReturnValueOnce(new Promise((_, reject) => (fail = reject)))
    const { email } = await render_page()

    await email.email.fill('new@example.test')
    await email.current.fill(CURRENT)
    await email.submit.click()

    await expect.element(email.submit).toBeDisabled()
    await expect.element(email.form.getByRole('status')).toHaveTextContent('Ukládání…')
    expect(patch_profile_email).toHaveBeenCalledOnce()

    fail(new TypeError('Failed to fetch'))
    await expect
      .element(email.form.getByRole('alert'))
      .toHaveTextContent('Zkontrolujte připojení k internetu a zkuste to znovu.')
    await expect.element(email.submit).toBeEnabled()
    await expect.element(email.current).toHaveValue(CURRENT)

    vi.mocked(patch_profile_email).mockResolvedValue({
      data: { ...staff, email: 'new@example.test' },
    })
    await email.submit.click()
    await expect.poll(toast_texts).toContain('E-mail byl změněn.')
    expect(patch_profile_email).toHaveBeenCalledTimes(2)
  })
})

describe('changing the password', () => {
  async function fill(fields: Awaited<ReturnType<typeof render_page>>['password']) {
    await fields.current.fill(CURRENT)
    await fields.next.fill(NEXT)
    await fields.confirm.fill(NEXT)
  }

  it('changes the password, keeps the user signed in, and clears every field', async () => {
    vi.mocked(patch_profile_password).mockResolvedValue(session_body())
    const write_to_storage = vi.spyOn(Storage.prototype, 'setItem')
    const { screen, password } = await render_page()

    await fill(password)
    await password.submit.click()

    await vi.waitFor(() =>
      expect(patch_profile_password).toHaveBeenCalledExactlyOnceWith({
        current_password: CURRENT,
        new_password: NEXT,
      })
    )
    await expect
      .poll(toast_texts)
      .toContain('Heslo bylo změněno. Ostatní přihlášení byla ukončena.')
    expect(get(user)).toEqual(staff)
    expect(goto).not.toHaveBeenCalled()
    await expect.element(password.current).toHaveValue('')
    await expect.element(password.next).toHaveValue('')
    await expect.element(password.confirm).toHaveValue('')
    expect(screen.getByRole('alert').query()).toBeNull()
    expect(write_to_storage).not.toHaveBeenCalled()
  })

  it('updates the signed-in user from the API answer', async () => {
    vi.mocked(patch_profile_password).mockResolvedValue(session_body('renamed@example.test'))
    const { password } = await render_page()

    await fill(password)
    await password.submit.click()

    await vi.waitFor(() => expect(get(user)?.email).toBe('renamed@example.test'))
  })

  it('counts Unicode characters, limits bytes, and never trims', async () => {
    vi.mocked(patch_profile_password).mockResolvedValue(session_body())
    const { password } = await render_page()

    await password.current.fill(CURRENT)
    await password.next.fill('ěščřžýáíéůú')
    await password.confirm.fill('ěščřžýáíéůú')
    await password.submit.click()
    await expect
      .element(password.next)
      .toHaveAccessibleDescription('Nové heslo musí mít alespoň 12 znaků.')

    await password.next.fill('ž'.repeat(37))
    await password.confirm.fill('ž'.repeat(37))
    await password.submit.click()
    await expect
      .element(password.next)
      .toHaveAccessibleDescription('Nové heslo může mít nejvýše 72 bajtů.')
    expect(patch_profile_password).not.toHaveBeenCalled()

    await password.next.fill(' ěščřžýáíéůú ')
    await password.confirm.fill(' ěščřžýáíéůú ')
    await password.submit.click()
    await vi.waitFor(() =>
      expect(patch_profile_password).toHaveBeenCalledExactlyOnceWith({
        current_password: CURRENT,
        new_password: ' ěščřžýáíéůú ',
      })
    )
  })

  it('requires every field, a matching confirmation and a new value', async () => {
    const { password } = await render_page()

    await password.submit.click()
    await expect.element(password.current).toHaveAccessibleDescription('Zadejte současné heslo.')

    await password.current.fill(CURRENT)
    await password.next.fill(NEXT)
    await password.confirm.fill('something else entirely')
    await password.submit.click()
    await expect.element(password.confirm).toHaveAccessibleDescription('Hesla se neshodují.')
    await expect.element(password.confirm).toHaveAttribute('aria-invalid', 'true')

    await password.next.fill(CURRENT)
    await password.confirm.fill(CURRENT)
    await password.submit.click()
    await expect
      .element(password.next)
      .toHaveAccessibleDescription('Nové heslo se musí lišit od současného.')
    expect(patch_profile_password).not.toHaveBeenCalled()
  })

  it('marks a wrong current password without signing out or refreshing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(patch_profile_password).mockRejectedValue(
      new ApiError('Current password is incorrect.', 403)
    )
    const { password } = await render_page()

    await fill(password)
    await password.submit.click()

    await expect
      .element(password.current)
      .toHaveAccessibleDescription('Současné heslo není správné.')
    await expect.element(password.current).toHaveValue('')
    await expect.element(password.current).toHaveFocus()
    expect(get(user)).toEqual(staff)
    expect(goto).not.toHaveBeenCalled()
  })

  it('tells the user to wait when attempts are throttled', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(patch_profile_password).mockRejectedValue(new ApiError('Too many.', 429))
    const { password } = await render_page()

    await fill(password)
    await password.submit.click()

    await expect
      .element(password.form.getByRole('alert'))
      .toHaveTextContent('Příliš mnoho neúspěšných pokusů')
  })

  it('asks for a reload when the account changed meanwhile', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(patch_profile_password).mockRejectedValue(new ApiError('Changed.', 409))
    const { password } = await render_page()

    await fill(password)
    await password.submit.click()

    await expect
      .element(password.form.getByRole('alert'))
      .toHaveTextContent('Účet byl mezitím změněn')
  })

  it('is busy while saving and keeps the values for a retry after a failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let fail!: (error: unknown) => void
    vi.mocked(patch_profile_password).mockReturnValueOnce(
      new Promise((_, reject) => (fail = reject))
    )
    const { password } = await render_page()

    await fill(password)
    await password.submit.click()

    await expect.element(password.submit).toBeDisabled()
    await expect.element(password.form.getByRole('status')).toHaveTextContent('Ukládání…')

    fail(new ApiError('Internal server error.', 500))
    await expect
      .element(password.form.getByRole('alert'))
      .toHaveTextContent('Heslo se nepodařilo změnit')
    await expect.element(password.submit).toBeEnabled()
    await expect.element(password.next).toHaveValue(NEXT)
    expect(patch_profile_password).toHaveBeenCalledOnce()
  })
})
