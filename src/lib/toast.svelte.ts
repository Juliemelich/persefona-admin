// Confirmations of a finished step ("Změny byly uloženy."), shown by the Toaster in the root layout.
// Only successes go here: progress stays next to its button and errors next to their fields, where
// they cannot disappear before they are read.
//
// Named like svelte-french-toast's `toast.success` used in the reference admins, so the call sites
// would not change if the admin ever switched to it. See 00-pracovni-postup.md for why it does not.

export const TOAST_DURATION_MS = 6000

export type Toast = { id: number; text: string }

type Timer = { remaining: number; started_at: number; handle: ReturnType<typeof setTimeout> | null }

class ToastQueue {
  items = $state<Toast[]>([])
  #next_id = 1
  #timers = new Map<number, Timer>()
  #is_paused = false

  success(text: string) {
    const id = this.#next_id++
    this.items.push({ id, text })
    this.#timers.set(id, { remaining: TOAST_DURATION_MS, started_at: 0, handle: null })
    if (!this.#is_paused) {
      this.#start(id)
    }
    return id
  }

  dismiss(id: number) {
    const timer = this.#timers.get(id)
    if (timer?.handle) {
      clearTimeout(timer.handle)
    }
    this.#timers.delete(id)
    this.items = this.items.filter((item) => item.id !== id)
  }

  clear() {
    for (const { id } of this.items) {
      this.dismiss(id)
    }
    this.#is_paused = false
  }

  // Every toast waits while the pointer or the keyboard focus is on any of them.
  pause() {
    if (this.#is_paused) {
      return
    }
    this.#is_paused = true
    const now = Date.now()
    for (const timer of this.#timers.values()) {
      if (timer.handle) {
        clearTimeout(timer.handle)
        timer.handle = null
        timer.remaining -= now - timer.started_at
      }
    }
  }

  resume() {
    if (!this.#is_paused) {
      return
    }
    this.#is_paused = false
    for (const id of this.#timers.keys()) {
      this.#start(id)
    }
  }

  #start(id: number) {
    const timer = this.#timers.get(id)
    if (!timer) {
      return
    }
    timer.started_at = Date.now()
    timer.handle = setTimeout(() => this.dismiss(id), Math.max(timer.remaining, 0))
  }
}

export const toast = new ToastQueue()
