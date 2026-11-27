import { get_session } from '$lib/api/auth'
import { user } from '$lib/stores/auth'

// Asks the API who the session cookie belongs to, every time: a user cached in memory may outlive
// its session. Any failure - no cookie, an expired session or an unreachable API - counts as signed
// out, so a protected page is never shown on a guess.
export async function load_session() {
  try {
    const { data } = await get_session()
    user.set(data)
    return data
  } catch (error) {
    console.error(error)
    user.set(null)
    return null
  }
}
