import { get_session } from '$lib/api/auth'
import { is_session_ended } from '$lib/api/fetch'
import { user } from '$lib/stores/auth'

// Asks the API who the session cookie belongs to, every time: a user cached in memory may outlive
// its session. Any failure - no cookie, an expired session or an unreachable API - counts as signed
// out, so a protected page is never shown on a guess.
export async function load_session() {
  if (is_session_ended()) return null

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
