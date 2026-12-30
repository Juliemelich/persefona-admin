// The forms on the screen that may hold unsaved changes. Every LeaveGuard is here while its form is
// shown, so logging out, which is not a navigation yet when it starts, can ask too.
const checks = new Set<() => boolean>()

export function watch_unsaved_changes(check: () => boolean) {
  checks.add(check)
  return () => {
    checks.delete(check)
  }
}

export function has_unsaved_changes() {
  return [...checks].some((check) => check())
}
