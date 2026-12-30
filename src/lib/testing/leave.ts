import { vi } from 'vitest'
import { beforeNavigate } from '$app/navigation'

export const LEAVE_URL = new URL('https://admin.example.test/somewhere-else')

// Follows a link away from the rendered page. Returns whether a form stopped it to ask first. The
// spec mocks `beforeNavigate` of `$app/navigation` with `vi.fn()`.
export function try_to_leave(pathname = LEAVE_URL.pathname) {
  const cancel = vi.fn()
  for (const [guard] of vi.mocked(beforeNavigate).mock.calls) {
    guard({
      type: 'link',
      willUnload: false,
      to: { url: new URL(pathname, LEAVE_URL) },
      cancel,
    } as never)
  }
  return cancel.mock.calls.length > 0
}
