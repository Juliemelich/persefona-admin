import { createRawSnippet } from 'svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { goto } from '$app/navigation'
import { post_logout } from '$lib/api/auth'
import { user } from '$lib/stores/auth'
import { watch_unsaved_changes } from '$lib/unsaved-changes'
import '../app.css'
import Layout from './+layout.svelte'

const app_page = vi.hoisted(() => ({ url: new URL('https://admin.example.test/support-years/4') }))

vi.mock('$app/state', () => ({ page: app_page }))
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }))
vi.mock('$app/navigation', () => ({
  goto: vi.fn().mockResolvedValue(undefined),
  onNavigate: vi.fn(),
}))
vi.mock('$lib/api/auth', () => ({ post_logout: vi.fn() }))

const STAFF = { id: 1, email: 'staff@example.test', full_name: 'Staff Member' }

// Stands in for a page that loads its data when it is mounted.
async function render_layout(on_mount: () => void) {
  const children = createRawSnippet(() => ({
    render: () => '<p>Obsah stránky</p>',
    setup: () => on_mount(),
  }))
  return await render(Layout, { children })
}

afterEach(() => {
  vi.clearAllMocks()
  user.set(null)
  app_page.url = new URL('https://admin.example.test/support-years/4')
})

describe('root layout', () => {
  // Logout and a failed session refresh both end with the user cleared before /login is reached.
  it('does not mount a protected page again when the session ends', async () => {
    user.set(STAFF)
    const on_mount = vi.fn()
    const screen = await render_layout(on_mount)

    await expect.element(screen.getByText('Obsah stránky')).toBeVisible()
    expect(on_mount).toHaveBeenCalledOnce()

    user.set(null)

    await expect.element(screen.getByText('Obsah stránky')).not.toBeInTheDocument()
    expect(on_mount).toHaveBeenCalledOnce()
  })

  it('shows the login page without a session', async () => {
    app_page.url = new URL('https://admin.example.test/login')
    const screen = await render_layout(() => {})

    await expect.element(screen.getByText('Obsah stránky')).toBeVisible()
  })
})

describe('logging out', () => {
  async function click_logout() {
    user.set(STAFF)
    const screen = await render_layout(() => {})
    // The narrow test window has the menu closed off screen.
    await screen.getByRole('button', { name: 'Otevřít navigaci' }).click()
    await screen.getByRole('button', { name: 'Odhlásit se', exact: true }).click()
    return screen
  }

  it('asks nothing without unsaved changes', async () => {
    await click_logout()
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/login'))
    expect(post_logout).toHaveBeenCalledOnce()
  })

  it('asks before the session ends and keeps it after a no', async () => {
    const forget = watch_unsaved_changes(() => true)
    const screen = await click_logout()
    const dialog = screen.getByRole('dialog', { name: 'Odhlásit se bez uložení' })
    await dialog.getByRole('button', { name: 'Zrušit' }).click()
    expect(post_logout).not.toHaveBeenCalled()
    await expect.element(screen.getByText('Obsah stránky')).toBeInTheDocument()

    await screen.getByRole('button', { name: 'Odhlásit se', exact: true }).click()
    await dialog.getByRole('button', { name: 'Odhlásit se bez uložení' }).click()
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/login'))
    expect(post_logout).toHaveBeenCalledOnce()
    forget()
  })
})
