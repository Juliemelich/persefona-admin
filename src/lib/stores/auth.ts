import { derived, writable } from 'svelte/store'
import type { Staff } from '../../types/staff'

// Only the signed-in staff member is kept here. The session itself lives in HttpOnly cookies
// that JavaScript can never read, so there is no token to store.
export const user = writable<Staff | null>(null)
export const is_authenticated = derived(user, ($user) => !!$user)
